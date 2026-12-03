import { useCallback, useEffect, useRef, useState } from 'react';

export interface UseAudioCaptureOptions {
  chunkDurationSec: number;
  onTranscript: (speaker: 'Call' | 'You', text: string) => void;
  onError: (message: string) => void;
}

interface CaptureChannel {
  stream: MediaStream;
  recorder: MediaRecorder | null;
  audioCtx: AudioContext;
  analyser: AnalyserNode;
  peakRms: number;
  timer: number | null;
  rafId: number | null;
}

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
  onError,
}: UseAudioCaptureOptions) {
  const [isListening, setIsListening] = useState(false);
  const [captureSystem, setCaptureSystem] = useState(true);
  const [captureMic, setCaptureMic] = useState(true);
  const [audioLevel, setAudioLevel] = useState(0);
  const [isTranscribing, setIsTranscribing] = useState(false);

  const channelsRef = useRef<CaptureChannel[]>([]);
  const activeRef = useRef(false);
  const onTranscriptRef = useRef(onTranscript);
  const onErrorRef = useRef(onError);
  const chunkSecRef = useRef(chunkDurationSec);

  onTranscriptRef.current = onTranscript;
  onErrorRef.current = onError;
  chunkSecRef.current = chunkDurationSec;

  const stopListening = useCallback(() => {
    activeRef.current = false;
    for (const ch of channelsRef.current) {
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
  }, []);

  const setupChannel = useCallback((stream: MediaStream, speaker: 'Call' | 'You') => {
    const audioCtx = new AudioContext();
    const source = audioCtx.createMediaStreamSource(stream);
    const analyser = audioCtx.createAnalyser();
    analyser.fftSize = 512;
    source.connect(analyser);

    const dataArray = new Uint8Array(analyser.fftSize);
    const channel: CaptureChannel = {
      stream,
      recorder: null,
      audioCtx,
      analyser,
      peakRms: 0,
      timer: null,
      rafId: null,
    };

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
      channel.rafId = window.requestAnimationFrame(monitorLevel);
    };
    channel.rafId = window.requestAnimationFrame(monitorLevel);

    const mimeType = getSupportedAudioMime();

    const recordSegment = () => {
      if (!activeRef.current) return;
      channel.peakRms = 0;
      const chunks: Blob[] = [];

      let recorder: MediaRecorder;
      try {
        recorder = new MediaRecorder(stream, { mimeType });
      } catch {
        recorder = new MediaRecorder(stream);
      }
      channel.recorder = recorder;

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunks.push(e.data);
      };

      recorder.onstop = async () => {
        const hadSpeech = channel.peakRms > 0.012;
        if (activeRef.current) {
          recordSegment();
        }
        if (!hadSpeech || chunks.length === 0) return;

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
            onTranscriptRef.current(speaker, text.trim());
          }
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          onErrorRef.current(msg);
        } finally {
          setIsTranscribing(false);
        }
      };

      recorder.start();
      const durationMs = Math.max(3, Math.min(15, chunkSecRef.current || 5)) * 1000;
      channel.timer = window.setTimeout(() => {
        if (recorder.state === 'recording') {
          recorder.stop();
        }
      }, durationMs);
    };

    recordSegment();
    channelsRef.current.push(channel);
  }, []);

  const startListening = useCallback(async () => {
    if (!captureSystem && !captureMic) {
      onErrorRef.current('Enable at least System Audio or Microphone before listening.');
      return;
    }

    stopListening();
    activeRef.current = true;
    let startedAny = false;

    if (captureSystem) {
      try {
        const displayStream = await navigator.mediaDevices.getDisplayMedia({
          video: true,
          audio: true,
        });
        // Stop video tracks immediately — we only need the Windows WASAPI loopback audio
        displayStream.getVideoTracks().forEach((t) => t.stop());
        const audioTracks = displayStream.getAudioTracks();
        if (audioTracks.length > 0) {
          const audioOnly = new MediaStream(audioTracks);
          setupChannel(audioOnly, 'Call');
          startedAny = true;
        } else {
          onErrorRef.current('System audio loopback track was not available.');
        }
      } catch (err) {
        onErrorRef.current(
          `System audio capture failed: ${err instanceof Error ? err.message : String(err)}`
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
