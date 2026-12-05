import { useCallback, useEffect, useRef, useState } from 'react';

export type MicStatus =
  | 'idle'
  | 'requesting'
  | 'listening'
  | 'blown'
  | 'denied'
  | 'unsupported'
  | 'insecure';

export interface BlowDetectorState {
  status: MicStatus;
  /** Instantaneous normalized airflow intensity (0..1) for reactive flame tilt */
  intensity: number;
  /** Sustained blow progress (0..1); completes at 1 */
  progress: number;
  errorMessage: string | null;
  startListening: () => Promise<void>;
  stopListening: () => void;
}

type WebkitWindow = Window & {
  webkitAudioContext?: typeof AudioContext;
};

export function useBlowDetector(onBlowComplete: () => void): BlowDetectorState {
  const [status, setStatus] = useState<MicStatus>('idle');
  const [intensity, setIntensity] = useState(0);
  const [progress, setProgress] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const onCompleteRef = useRef(onBlowComplete);
  onCompleteRef.current = onBlowComplete;

  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const rafRef = useRef<number | null>(null);
  const activeRef = useRef(false);
  const requestingRef = useRef(false);
  const sessionTokenRef = useRef(0);
  const progressRef = useRef(0);
  const lastFrameRef = useRef(0);

  const teardownAudio = useCallback(() => {
    sessionTokenRef.current += 1;
    activeRef.current = false;
    requestingRef.current = false;

    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }

    if (sourceRef.current) {
      try {
        sourceRef.current.disconnect();
      } catch {
        // Ignore disconnect error if context already closed
      }
      sourceRef.current = null;
    }

    if (analyserRef.current) {
      try {
        analyserRef.current.disconnect();
      } catch {
        // Ignore
      }
      analyserRef.current = null;
    }

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }

    if (audioCtxRef.current) {
      const ctx = audioCtxRef.current;
      audioCtxRef.current = null;
      if (ctx.state !== 'closed') {
        void ctx.close().catch(() => {});
      }
    }
  }, []);

  const stopListening = useCallback(() => {
    teardownAudio();
    progressRef.current = 0;
    setIntensity(0);
    setProgress(0);
    setStatus((prev) => (prev === 'blown' ? prev : 'idle'));
  }, [teardownAudio]);

  const startListening = useCallback(async () => {
    if (activeRef.current || requestingRef.current) return;

    if (typeof window === 'undefined' || !window.isSecureContext) {
      setStatus('insecure');
      setErrorMessage(
        'Microphone access requires HTTPS. Open the secure HTTPS birthday link, then tap the button below to try again.',
      );
      return;
    }

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function'
    ) {
      setStatus('unsupported');
      setErrorMessage(
        'This browser does not support microphone access. Open the HTTPS link in Safari or Chrome, then tap to try again.',
      );
      return;
    }

    const AudioCtxCtor =
      window.AudioContext || (window as WebkitWindow).webkitAudioContext;
    if (!AudioCtxCtor) {
      setStatus('unsupported');
      setErrorMessage(
        'Web Audio is unavailable in this browser. Open the HTTPS link in Safari or Chrome, then tap to try again.',
      );
      return;
    }

    const token = ++sessionTokenRef.current;
    requestingRef.current = true;
    setStatus('requesting');
    setErrorMessage(null);
    progressRef.current = 0;
    setProgress(0);
    setIntensity(0);

    // Create & trigger resume synchronously inside the tap gesture for iOS Safari
    const audioCtx = new AudioCtxCtor();
    audioCtxRef.current = audioCtx;
    const resumePromise =
      audioCtx.state === 'suspended' ? audioCtx.resume().catch(() => {}) : Promise.resolve();

    let stream: MediaStream;
    try {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: false,
            noiseSuppression: false,
            autoGainControl: false,
          },
          video: false,
        });
      } catch (firstErr) {
        // If user explicitly denied permission, do not prompt a second time
        const firstName = firstErr instanceof DOMException ? firstErr.name : '';
        if (firstName === 'NotAllowedError' || firstName === 'PermissionDeniedError') {
          throw firstErr;
        }
        // Fallback for mobile devices rejecting advanced audio constraints
        stream = await navigator.mediaDevices.getUserMedia({
          audio: true,
          video: false,
        });
      }
    } catch (err) {
      if (token !== sessionTokenRef.current) return;
      teardownAudio();
      const name = err instanceof DOMException ? err.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setStatus('denied');
        setErrorMessage(
          'Microphone permission was blocked. Allow microphone access in your browser site settings, then tap the button below to retry.',
        );
      } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        setStatus('unsupported');
        setErrorMessage(
          'No microphone was detected on this device. Connect or enable a microphone, then tap below to retry.',
        );
      } else {
        setStatus('denied');
        setErrorMessage(
          'Could not start the microphone. Check that no other app is using it and allow mic access, then tap below to retry.',
        );
      }
      return;
    }

    // If component unmounted or user switched to tap while permission sheet was open, release stream immediately
    if (token !== sessionTokenRef.current) {
      stream.getTracks().forEach((track) => track.stop());
      return;
    }

    streamRef.current = stream;
    requestingRef.current = false;

    try {
      await resumePromise;
      if (audioCtx.state === 'suspended') {
        await audioCtx.resume();
      }
      if (token !== sessionTokenRef.current) return;

      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 1024;
      analyser.smoothingTimeConstant = 0.72;
      source.connect(analyser);

      sourceRef.current = source;
      analyserRef.current = analyser;
      activeRef.current = true;
      lastFrameRef.current = performance.now();
      setStatus('listening');

      const timeData = new Uint8Array(analyser.fftSize);
      const freqData = new Uint8Array(analyser.frequencyBinCount);
      const nyquist = audioCtx.sampleRate / 2;
      const binWidth = nyquist / analyser.frequencyBinCount;
      const minBin = Math.max(1, Math.floor(80 / binWidth));
      const maxBin = Math.min(analyser.frequencyBinCount - 1, Math.ceil(1800 / binWidth));

      const sampleLoop = (now: number) => {
        if (!activeRef.current || !analyserRef.current || token !== sessionTokenRef.current) {
          return;
        }

        const dt = Math.min(0.1, Math.max(0.008, (now - lastFrameRef.current) / 1000));
        lastFrameRef.current = now;

        analyser.getByteTimeDomainData(timeData);
        let sumSq = 0;
        for (let i = 0; i < timeData.length; i++) {
          const normalized = (timeData[i] - 128) / 128;
          sumSq += normalized * normalized;
        }
        const rms = Math.sqrt(sumSq / timeData.length);

        analyser.getByteFrequencyData(freqData);
        let bandSum = 0;
        const binCount = Math.max(1, maxBin - minBin + 1);
        for (let b = minBin; b <= maxBin; b++) {
          bandSum += freqData[b] / 255;
        }
        const lowMidEnergy = bandSum / binCount;

        // Combine broadband breath RMS + low-to-mid airflow turbulence
        const rawScore = rms * 2.7 + lowMidEnergy * 0.95 - 0.14;
        const normalizedIntensity = Math.min(1, Math.max(0, rawScore / 0.44));
        setIntensity(normalizedIntensity);

        // Build gradually while blowing — does not extinguish instantly
        if (normalizedIntensity > 0.32) {
          const rate = 0.55 + normalizedIntensity * 0.55;
          progressRef.current = Math.min(1, progressRef.current + rate * dt);
        } else {
          progressRef.current = Math.max(0, progressRef.current - 0.42 * dt);
        }

        setProgress(progressRef.current);

        if (progressRef.current >= 1) {
          teardownAudio();
          setStatus('blown');
          setIntensity(1);
          setProgress(1);
          onCompleteRef.current();
          return;
        }

        rafRef.current = requestAnimationFrame(sampleLoop);
      };

      rafRef.current = requestAnimationFrame(sampleLoop);
    } catch {
      teardownAudio();
      setStatus('unsupported');
      setErrorMessage(
        'The microphone audio monitor could not start. Make sure microphone access is allowed over HTTPS, then tap below to retry.',
      );
    }
  }, [teardownAudio]);

  // Immediately release mic tracks if the phone locks, switches tabs, or navigates away
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden' && (activeRef.current || requestingRef.current)) {
        stopListening();
      }
    };
    const handlePageHide = () => {
      if (activeRef.current || requestingRef.current) {
        teardownAudio();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', handlePageHide);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', handlePageHide);
      teardownAudio();
    };
  }, [stopListening, teardownAudio]);

  return {
    status,
    intensity,
    progress,
    errorMessage,
    startListening,
    stopListening,
  };
}
