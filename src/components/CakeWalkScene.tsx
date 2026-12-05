import { useCallback, useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Mic, MicOff, Sparkles, Wind } from 'lucide-react';
import { CakeStage } from './CakeStage';
import { audioEngine } from '../audio';
import { useBlowDetector } from '../hooks/useBlowDetector';

interface CakeWalkSceneProps {
  onCandlesBlown: () => void;
}

export function CakeWalkScene({ onCandlesBlown }: CakeWalkSceneProps) {
  const [walkComplete, setWalkComplete] = useState(false);
  const [tapBlowProgress, setTapBlowProgress] = useState(0);
  const [tapBlowing, setTapBlowing] = useState(false);
  const completedRef = useRef(false);
  const tapRafRef = useRef<number | null>(null);

  const handleWalkArrive = useCallback(() => {
    setWalkComplete(true);
  }, []);

  const triggerBlown = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    audioEngine.setMicDuck(false);
    audioEngine.playCandlePuff();
    onCandlesBlown();
  }, [onCandlesBlown]);

  const {
    status: micStatus,
    intensity,
    progress,
    errorMessage,
    startListening,
    stopListening,
  } = useBlowDetector(triggerBlown);

  useEffect(() => {
    audioEngine.setMicDuck(micStatus === 'listening');
    return () => audioEngine.setMicDuck(false);
  }, [micStatus]);

  useEffect(() => {
    return () => {
      stopListening();
      if (tapRafRef.current !== null) cancelAnimationFrame(tapRafRef.current);
      audioEngine.setMicDuck(false);
    };
  }, [stopListening]);

  const isMicError =
    micStatus === 'denied' || micStatus === 'unsupported' || micStatus === 'insecure';

  /** Only when mic is unavailable — small fallback in place of retry-only path */
  const startTapBlow = useCallback(() => {
    if (completedRef.current || tapBlowing || !isMicError) return;
    setTapBlowing(true);
    setTapBlowProgress(0);
    const start = performance.now();
    const duration = 900;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = t * t * (3 - 2 * t);
      setTapBlowProgress(eased);
      if (t < 1) {
        tapRafRef.current = requestAnimationFrame(tick);
      } else {
        setTapBlowing(false);
        setTapBlowProgress(1);
        triggerBlown();
      }
    };
    tapRafRef.current = requestAnimationFrame(tick);
  }, [isMicError, tapBlowing, triggerBlown]);

  const displayProgress = Math.max(progress, tapBlowProgress);
  const displayIntensity = Math.max(
    intensity,
    tapBlowing ? 0.55 + tapBlowProgress * 0.45 : 0,
  );
  const showBlowMeter =
    walkComplete && (micStatus === 'listening' || tapBlowing || displayProgress > 0.02);

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#090D1A]">
      <CakeStage
        flamesLit={true}
        blowIntensity={displayIntensity}
        blowProgress={displayProgress}
        motionMode="walk"
        onWalkArrive={handleWalkArrive}
      />

      <div className="scene-safe-padding pointer-events-none relative z-10 flex h-full w-full flex-col justify-between">
        <header className="flex items-center justify-between pr-12">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#E7D4A3]/25 bg-[#090D1A]/65 px-3 py-1.5 backdrop-blur-md">
            <span className="h-1.5 w-1.5 rounded-full bg-[#FACC15] shadow-[0_0_8px_#FACC15]" />
            <span className="font-telemetry text-[10px] tracking-[0.2em] text-[#E7D4A3] uppercase">
              MAKE A WISH // LAP 24
            </span>
          </div>
          <span className="rounded-full border border-white/15 bg-[#090D1A]/60 px-2.5 py-1 font-telemetry text-[10px] tracking-[0.16em] text-[#FACC15] backdrop-blur-md uppercase">
            #24
          </span>
        </header>

        <div className="pointer-events-auto shrink-0">
          <AnimatePresence mode="wait">
            {!walkComplete ? (
              <motion.div
                key="walking-note"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                className="flex items-center justify-center gap-2.5 rounded-2xl border border-[#E7D4A3]/30 bg-[#090D1A]/70 px-4 py-3 text-center shadow-[0_14px_38px_rgba(0,0,0,0.5)] backdrop-blur-xl sm:py-3.5"
              >
                <Sparkles className="h-4 w-4 shrink-0 text-[#FACC15]" />
                <p className="font-editorial text-lg font-medium text-[#E7D4A3] sm:text-xl">
                  Munchkin is bringing out your cake...
                </p>
              </motion.div>
            ) : (
              <motion.div
                key="blow-prompt"
                initial={{ opacity: 0, y: 20, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                className="rounded-3xl border border-[#E7D4A3]/32 bg-[#090D1A]/74 px-4 py-3.5 shadow-[0_20px_54px_rgba(0,0,0,0.62),inset_0_1px_0_rgba(231,212,163,0.18)] backdrop-blur-xl sm:px-5 sm:py-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="font-editorial text-[22px] leading-tight font-semibold text-white sm:text-[25px]">
                      Make a wish, Cookie
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-200/90">
                      Blow into your mic to blow out the candles
                    </p>
                  </div>
                  <span className="shrink-0 rounded-full border border-[#FACC15]/40 bg-[#FACC15]/12 px-2.5 py-0.5 font-telemetry text-[10px] font-semibold tracking-wider text-[#FACC15]">
                    24 LIT
                  </span>
                </div>

                {showBlowMeter && (
                  <div className="mt-2.5">
                    <div className="mb-1 flex items-center justify-between font-telemetry text-[10px] tracking-wider text-[#E7D4A3]/90 uppercase">
                      <span className="flex items-center gap-1.5">
                        <Wind className="h-3 w-3 text-[#FACC15]" />
                        {displayProgress > 0.08 ? 'Keep blowing!' : 'Airflow Sensor'}
                      </span>
                      <span className="tabular-nums">{Math.round(displayProgress * 100)}%</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-white/12">
                      <motion.div
                        className="h-full rounded-full bg-gradient-to-r from-[#E7D4A3] via-[#FACC15] to-[#E10600]"
                        style={{
                          width: `${Math.max(6, Math.round(Math.max(displayProgress, displayIntensity * 0.35) * 100))}%`,
                        }}
                      />
                    </div>
                    {displayProgress > 0.12 && displayProgress < 0.98 && (
                      <p className="mt-1.5 text-center text-[11px] text-[#FEF08A]/90">
                        <Sparkles className="mr-1 inline h-3 w-3" />
                        Almost there — keep going!
                      </p>
                    )}
                  </div>
                )}

                {errorMessage && (
                  <div className="mt-2.5 flex items-start gap-2 rounded-xl border border-amber-300/30 bg-amber-400/12 px-3 py-2 text-[11px] leading-snug text-amber-100">
                    <MicOff className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" />
                    <span>{errorMessage}</span>
                  </div>
                )}

                <motion.button
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  onClick={() => {
                    audioEngine.unlockFromGesture();
                    if (micStatus === 'listening') {
                      stopListening();
                    } else {
                      void startListening();
                    }
                  }}
                  disabled={micStatus === 'requesting' || tapBlowing}
                  className={`mt-3 flex min-h-[48px] w-full touch-manipulation items-center justify-center gap-2.5 rounded-2xl border px-4 text-sm font-semibold tracking-wide transition-colors sm:min-h-[52px] ${
                    micStatus === 'listening'
                      ? 'border-[#E10600]/80 bg-gradient-to-r from-[#E10600]/85 to-[#B91C1C]/85 text-white shadow-[0_0_24px_rgba(225,6,0,0.42)]'
                      : 'border-[#FACC15]/60 bg-gradient-to-r from-[#EAB308]/28 via-[#FACC15]/22 to-[#E10600]/24 text-[#FEF08A] shadow-[0_10px_28px_rgba(250,204,21,0.18),inset_0_1px_0_rgba(255,255,255,0.2)] hover:brightness-110'
                  }`}
                >
                  <Mic
                    className={`h-4 w-4 ${
                      micStatus === 'listening'
                        ? 'animate-pulse text-[#FEF08A]'
                        : 'text-[#FACC15]'
                    }`}
                  />
                  <span>
                    {micStatus === 'requesting'
                      ? 'Starting Microphone...'
                      : micStatus === 'listening'
                        ? 'Listening — Blow Steadily...'
                        : isMicError
                          ? 'Retry Blow into Mic'
                          : 'Blow into Mic'}
                  </span>
                </motion.button>

                {/* Small tap fallback ONLY when mic is denied / unavailable / insecure */}
                {isMicError && (
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.97 }}
                    onClick={() => {
                      audioEngine.unlockFromGesture();
                      startTapBlow();
                    }}
                    disabled={tapBlowing}
                    className="mt-2 flex min-h-[40px] w-full touch-manipulation items-center justify-center gap-2 rounded-xl border border-white/12 bg-white/5 px-3 text-xs font-medium text-slate-200 transition-colors hover:border-[#E7D4A3]/35 hover:bg-white/10 disabled:opacity-50"
                  >
                    <Wind className="h-3.5 w-3.5 text-[#E7D4A3]" />
                    <span>{tapBlowing ? 'Blowing...' : 'Tap to Blow Out'}</span>
                  </motion.button>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
