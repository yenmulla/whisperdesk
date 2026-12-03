import { useCallback, useEffect, useRef, useState } from 'react';

export interface UseScreenRecorderOptions {
  onSaved: (filePath: string) => void;
  onError: (message: string) => void;
}

export function useScreenRecorder({ onSaved, onError }: UseScreenRecorderOptions) {
  const [isRecording, setIsRecording] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamsRef = useRef<MediaStream[]>([]);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);

  const cleanup = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    for (const s of streamsRef.current) {
      s.getTracks().forEach((t) => t.stop());
    }
    streamsRef.current = [];
    recorderRef.current = null;
    setIsRecording(false);
    setElapsedSec(0);
  }, []);

  const startRecording = useCallback(async () => {
    try {
      const displayStream = await navigator.mediaDevices.getDisplayMedia({
        video: {
          width: { ideal: 1920 },
          height: { ideal: 1080 },
          frameRate: { ideal: 30 },
        },
        audio: true,
      });

      streamsRef.current = [displayStream];
      const combinedTracks: MediaStreamTrack[] = [...displayStream.getTracks()];

      // Optionally mix in mic audio if available
      try {
        const micStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
        streamsRef.current.push(micStream);
        // If we have both system audio and mic, mix them via AudioContext
        const sysAudio = displayStream.getAudioTracks();
        const micAudio = micStream.getAudioTracks();
        if (sysAudio.length > 0 && micAudio.length > 0) {
          const ctx = new AudioContext();
          const dest = ctx.createMediaStreamDestination();
          ctx.createMediaStreamSource(new MediaStream(sysAudio)).connect(dest);
          ctx.createMediaStreamSource(new MediaStream(micAudio)).connect(dest);
          const videoTracks = displayStream.getVideoTracks();
          combinedTracks.length = 0;
          combinedTracks.push(...videoTracks, ...dest.stream.getAudioTracks());
        } else if (micAudio.length > 0) {
          combinedTracks.push(...micAudio);
        }
      } catch {
        // Proceed with display + system audio only if mic is unavailable
      }

      const finalStream = new MediaStream(combinedTracks);
      const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
        ? 'video/webm;codecs=vp9,opus'
        : MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus')
          ? 'video/webm;codecs=vp8,opus'
          : 'video/webm';

      chunksRef.current = [];
      const recorder = new MediaRecorder(finalStream, {
        mimeType,
        videoBitsPerSecond: 3_500_000,
      });
      recorderRef.current = recorder;

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
      };

      recorder.onstop = async () => {
        const blob = new Blob(chunksRef.current, { type: 'video/webm' });
        cleanup();
        if (blob.size === 0) return;

        try {
          const arrayBuffer = await blob.arrayBuffer();
          const res = await window.notemotion.saveRecording(new Uint8Array(arrayBuffer));
          if (!res.canceled && res.filePath) {
            onSaved(res.filePath);
          }
        } catch (err) {
          onError(err instanceof Error ? err.message : String(err));
        }
      };

      // Handle user stopping stream externally
      displayStream.getVideoTracks()[0]?.addEventListener('ended', () => {
        if (recorder.state !== 'inactive') recorder.stop();
      });

      recorder.start(1000);
      setIsRecording(true);
      setElapsedSec(0);
      timerRef.current = window.setInterval(() => {
        setElapsedSec((prev) => prev + 1);
      }, 1000);
    } catch (err) {
      cleanup();
      onError(`Screen recording failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  }, [cleanup, onError, onSaved]);

  const stopRecording = useCallback(() => {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    } else {
      cleanup();
    }
  }, [cleanup]);

  const toggleRecording = useCallback(() => {
    if (isRecording) {
      stopRecording();
    } else {
      startRecording();
    }
  }, [isRecording, startRecording, stopRecording]);

  useEffect(() => {
    return () => cleanup();
  }, [cleanup]);

  return {
    isRecording,
    elapsedSec,
    startRecording,
    stopRecording,
    toggleRecording,
  };
}
