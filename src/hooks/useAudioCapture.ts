import { useCallback, useEffect, useRef, useState } from 'react';

export interface UseAudioCaptureOptions {
  chunkDurationSec: number;
  onTranscript: (speaker: 'Call' | 'You', text: string, meta?: { turnEnded: boolean }) => void;
  onSpeechStateChange?: (speaker: 'Call' | 'You', speaking: boolean) => void;
  onError: (message: string) => void;
}

interface CaptureChannel {
  speaker: 'Call' | 'You';
  stream: MediaStream;
  recorder: MediaRecorder | null;
  audioCtx: AudioContext;
  analyser: AnalyserNode;
  peakRms: number;
  isSpeaking: boolean;
  speechStartedAt: number | null;
  lastVoiceAt: number;
  segmentStartedAt: number;
  stopReason: 'turn-end' | 'max-duration' | 'idle-rotate' | 'manual';
  timer: number | null;
  rafId: number | null;
}

const SPEECH_RMS_THRESHOLD = 0.015;
const SILENCE_END_MS = 850;  // 0.85s of silence marks snappy natural end of a question/turn
const MIN_SPEECH_MS = 280;   // ignore brief clicks/pops
const IDLE_ROTATE_MS = 4000; // rotate silent buffer cleanly so segments stay lightweight

async function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = reader.result as string;
      const idx = result.indexOf(',');
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

function getSupportedAudioMime(): string {
  const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus'];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) return mime;
  }
  return 'audio/webm';
}

export function useAudioCapture({
  chunkDurationSec,
  onTranscript,
  onSpeechStateChange,
  onError,
}: UseAudioCaptureOptions) {
  const [isListening, setIsListening] = useState(false);
  const [captureSystem, setCaptureSystem] = useState(true);
  const [captureMic, setCaptureMic] = useState(true);
  const [audioLevel, setAudioLevel] = useState(0);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [interviewerSpeaking, setInterviewerSpeaking] = useState(false);
  const [userSpeaking, setUserSpeaking] = useState(false);

  const channelsRef = useRef<CaptureChannel[]>([]);
  const activeRef = useRef(false);
  const onTranscriptRef = useRef(onTranscript);
  const onSpeechStateChangeRef = useRef(onSpeechStateChange);
  const onErrorRef = useRef(onError);
  const chunkSecRef = useRef(chunkDurationSec);

  onTranscriptRef.current = onTranscript;
  onSpeechStateChangeRef.current = onSpeechStateChange;
  onErrorRef.current = onError;
  chunkSecRef.current = chunkDurationSec;

  const updateSpeakerState = useCallback((speaker: 'Call' | 'You', speaking: boolean) => {
    if (speaker === 'Call') {
      setInterviewerSpeaking(speaking);
    } else {
      setUserSpeaking(speaking);
    }
    onSpeechStateChangeRef.current?.(speaker, speaking);
  }, []);

  const stopListening = useCallback(() => {
    activeRef.current = false;
    for (const ch of channelsRef.current) {
      ch.stopReason = 'manual';
      if (ch.timer !== null) window.clearTimeout(ch.timer);
      if (ch.rafId !== null) window.cancelAnimationFrame(ch.rafId);
      if (ch.recorder && ch.recorder.state !== 'inactive') {
        try {
          ch.recorder.stop();
        } catch {
          // ignore
        }
      }
      ch.stream.getTracks().forEach((t) => t.stop());
      ch.audioCtx.close().catch(() => {});
    }
    channelsRef.current = [];
    setIsListening(false);
    setAudioLevel(0);
    setInterviewerSpeaking(false);
    setUserSpeaking(false);
  }, []);

  const setupChannel = useCallback(
    (stream: MediaStream, speaker: 'Call' | 'You') => {
      const audioCtx = new AudioContext();
      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 512;
      source.connect(analyser);

      const dataArray = new Uint8Array(analyser.fftSize);
      const now = Date.now();
      const channel: CaptureChannel = {
        speaker,
        stream,
        recorder: null,
        audioCtx,
        analyser,
        peakRms: 0,
        isSpeaking: false,
        speechStartedAt: null,
        lastVoiceAt: 0,
        segmentStartedAt: now,
        stopReason: 'idle-rotate',
        timer: null,
        rafId: null,
      };

      const mimeType = getSupportedAudioMime();

      const flushRecorder = (reason: CaptureChannel['stopReason']) => {
        if (channel.recorder && channel.recorder.state === 'recording') {
          channel.stopReason = reason;
          try {
            channel.recorder.stop();
          } catch {
            // ignore
          }
        }
      };

      const recordSegment = () => {
        if (!activeRef.current) return;
        channel.peakRms = 0;
        channel.speechStartedAt = null;
        channel.segmentStartedAt = Date.now();
        channel.stopReason = 'idle-rotate';
        const chunks: Blob[] = [];

        let recorder: MediaRecorder;
        try {
          recorder = new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 24000 });
        } catch {
          recorder = new MediaRecorder(stream);
        }
        channel.recorder = recorder;

        recorder.ondataavailable = (e) => {
          if (e.data && e.data.size > 0) chunks.push(e.data);
        };

        recorder.onstop = async () => {
          const reason = channel.stopReason;
          const hadSpeech =
            channel.peakRms > SPEECH_RMS_THRESHOLD &&
            channel.speechStartedAt !== null &&
            channel.lastVoiceAt - channel.speechStartedAt >= MIN_SPEECH_MS;

          if (activeRef.current && reason !== 'manual') {
            recordSegment();
          }

          if (!hadSpeech || chunks.length === 0 || reason === 'idle-rotate') return;

          const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
          if (blob.size < 1200) return;

          try {
            setIsTranscribing(true);
            const base64Audio = await blobToBase64(blob);
            const cleanMime = (recorder.mimeType || 'audio/webm').split(';')[0];
            const text = await window.notemotion.transcribeAudio({
              base64Audio,
              mimeType: cleanMime,
            });
            if (text && text.trim()) {
              onTranscriptRef.current(speaker, text.trim(), {
                turnEnded: reason === 'turn-end',
              });
            }
          } catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            onErrorRef.current(msg);
          } finally {
            setIsTranscribing(false);
          }
        };

        recorder.start();
      };

      // Continuous Voice Activity Detection (VAD) loop
      const monitorLevel = () => {
        if (!activeRef.current) return;
        analyser.getByteTimeDomainData(dataArray);
        let sum = 0;
        for (let i = 0; i < dataArray.length; i++) {
          const v = (dataArray[i] - 128) / 128;
          sum += v * v;
        }
        const rms = Math.sqrt(sum / dataArray.length);
        if (rms > channel.peakRms) channel.peakRms = rms;
        setAudioLevel((prev) => Math.max(rms * 3.5, prev * 0.85));

        const t = Date.now();
        // Max continuous segment before mid-speech flush (allows long multi-sentence questions)
        const maxSpeechMs = Math.max(8, Math.min(20, (chunkSecRef.current || 5) * 2.4)) * 1000;

        if (rms > SPEECH_RMS_THRESHOLD) {
          channel.lastVoiceAt = t;
          if (channel.speechStartedAt === null) {
            channel.speechStartedAt = t;
          }
          if (!channel.isSpeaking) {
            channel.isSpeaking = true;
            updateSpeakerState(speaker, true);
          }
          // If speaker talks continuously past maxSpeechMs, flush a live chunk while keeping speaking=true
          if (t - channel.segmentStartedAt >= maxSpeechMs) {
            flushRecorder('max-duration');
          }
        } else {
          // Currently quiet
          if (channel.isSpeaking && t - channel.lastVoiceAt >= SILENCE_END_MS) {
            // Natural pause detected -> end of speaker's question/turn
            channel.isSpeaking = false;
            updateSpeakerState(speaker, false);
            flushRecorder('turn-end');
          } else if (
            !channel.isSpeaking &&
            channel.speechStartedAt === null &&
            t - channel.segmentStartedAt >= IDLE_ROTATE_MS
          ) {
            // Rotate silent recorder so dead air never accumulates in memory
            flushRecorder('idle-rotate');
          }
        }

        channel.rafId = window.requestAnimationFrame(monitorLevel);
      };

      recordSegment();
      channel.rafId = window.requestAnimationFrame(monitorLevel);
      channelsRef.current.push(channel);
    },
    [updateSpeakerState]
  );

  const startListening = useCallback(async () => {
    if (!captureSystem && !captureMic) {
      onErrorRef.current('Enable at least System Audio or Microphone before listening.');
      return;
    }

    stopListening();
    activeRef.current = true;
    let startedAny = false;
    const isMac = Boolean(window.notemotion?.isMac);

    if (isMac && window.notemotion?.ensureMacPermissions) {
      try {
        const perms = await window.notemotion.ensureMacPermissions();
        if (captureMic && (perms.mic === 'denied' || perms.mic === 'restricted')) {
          onErrorRef.current(
            'Microphone permission denied on macOS. Enable WhisperDesk in System Settings → Privacy & Security → Microphone.'
          );
        }
      } catch {
        // continue to normal capture flow
      }
    }

    if (captureSystem) {
      try {
        const displayStream = await navigator.mediaDevices.getDisplayMedia({
          video: true,
          audio: true,
        });
        displayStream.getVideoTracks().forEach((t) => t.stop());
        const audioTracks = displayStream.getAudioTracks();
        if (audioTracks.length > 0) {
          const audioOnly = new MediaStream(audioTracks);
          setupChannel(audioOnly, 'Call');
          startedAny = true;
        } else {
          onErrorRef.current(
            isMac
              ? 'System audio loopback unavailable. Enable Screen & System Audio Recording for WhisperDesk in System Settings → Privacy & Security (macOS 13+), then restart.'
              : 'System audio loopback track was not available.'
          );
        }
      } catch (err) {
        onErrorRef.current(
          isMac
            ? 'System audio capture blocked on macOS. Enable WhisperDesk in System Settings → Privacy & Security → Screen & System Audio Recording, then restart.'
            : `System audio capture failed: ${err instanceof Error ? err.message : String(err)}`
        );
      }
    }

    if (captureMic) {
      try {
        const micStream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
          video: false,
        });
        setupChannel(micStream, 'You');
        startedAny = true;
      } catch (err) {
        onErrorRef.current(
          `Microphone capture failed: ${err instanceof Error ? err.message : String(err)}`
        );
      }
    }

    if (startedAny) {
      setIsListening(true);
    } else {
      activeRef.current = false;
      setIsListening(false);
    }
  }, [captureMic, captureSystem, setupChannel, stopListening]);

  const toggleListening = useCallback(() => {
    if (isListening) {
      stopListening();
    } else {
      startListening();
    }
  }, [isListening, startListening, stopListening]);

  useEffect(() => {
    return () => {
      stopListening();
    };
  }, [stopListening]);

  return {
    isListening,
    isTranscribing,
    interviewerSpeaking,
    userSpeaking,
    audioLevel,
    captureSystem,
    setCaptureSystem,
    captureMic,
    setCaptureMic,
    startListening,
    stopListening,
    toggleListening,
  };
}
