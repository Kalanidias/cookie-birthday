import { useCallback, useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Mic, MicOff, Sparkles, Wind } from 'lucide-react';
import { CakeStage } from './CakeStage';
import { audioEngine } from '../audio';
import { useBlowDetector } from '../hooks/useBlowDetector';

interface CakeWalkSceneProps {
  onCandlesBlown: () => void;
}

function blowCue(progress: number, blowing: boolean): string {
  if (progress >= 0.98) return 'Wish locked in!';
  if (progress >= 0.65) return 'Almost there!';
  if (blowing || progress > 0.05) return 'Keep blowing!';
  return 'Airflow Sensor';
}

export function CakeWalkScene({ onCandlesBlown }: CakeWalkSceneProps) {
  const [walkComplete, setWalkComplete] = useState(false);
  const [candlesBlown, setCandlesBlown] = useState(false);
  const [tapBlowProgress, setTapBlowProgress] = useState(0);
  const [tapBlowing, setTapBlowing] = useState(false);
  const completedRef = useRef(false);
  const tapRafRef = useRef<number | null>(null);
  const tapHoldRef = useRef(false);
  const tapProgressRef = useRef(0);

  const handleWalkArrive = useCallback(() => {
    setWalkComplete(true);
  }, []);

  /** Extinguish locally — do not auto-advance; user taps existing next CTA */
  const triggerBlown = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    audioEngine.setMicDuck(false);
    audioEngine.playCandlePuff();
    setCandlesBlown(true);
    setTapBlowing(false);
  }, []);

  const {
    status: micStatus,
    intensity,
    progress,
    errorMessage,
    startListening,
    stopListening,
  } = useBlowDetector(triggerBlown);

  useEffect(() => {
    if (candlesBlown) stopListening();
  }, [candlesBlown, stopListening]);

  useEffect(() => {
    audioEngine.setMicDuck(micStatus === 'listening' && !candlesBlown);
    return () => audioEngine.setMicDuck(false);
  }, [micStatus, candlesBlown]);

  useEffect(() => {
    return () => {
      stopListening();
      tapHoldRef.current = false;
      if (tapRafRef.current !== null) cancelAnimationFrame(tapRafRef.current);
      audioEngine.setMicDuck(false);
    };
  }, [stopListening]);

  const isMicError =
    micStatus === 'denied' || micStatus === 'unsupported' || micStatus === 'insecure';

  /** Press-and-hold fallback — only when mic unavailable; decays on release */
  const stopTapHold = useCallback(() => {
    tapHoldRef.current = false;
    setTapBlowing(false);
  }, []);

  const startTapHold = useCallback(() => {
    if (completedRef.current || !isMicError) return;
    tapHoldRef.current = true;
    setTapBlowing(true);
    if (tapRafRef.current !== null) cancelAnimationFrame(tapRafRef.current);

    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (tapHoldRef.current) {
        tapProgressRef.current = Math.min(1, tapProgressRef.current + dt * 0.85);
      } else {
        tapProgressRef.current = Math.max(0, tapProgressRef.current - dt * 0.45);
      }
      setTapBlowProgress(tapProgressRef.current);
      if (tapProgressRef.current >= 1) {
        tapHoldRef.current = false;
        setTapBlowing(false);
        triggerBlown();
        return;
      }
      if (tapHoldRef.current || tapProgressRef.current > 0.01) {
        tapRafRef.current = requestAnimationFrame(tick);
      } else {
        setTapBlowing(false);
        tapRafRef.current = null;
      }
    };
    tapRafRef.current = requestAnimationFrame(tick);
  }, [isMicError, triggerBlown]);

  const displayProgress = Math.max(progress, tapBlowProgress);
  const displayIntensity = Math.max(
    intensity,
    tapBlowing ? 0.45 + tapBlowProgress * 0.55 : tapBlowProgress * 0.35,
  );
  const isBlowingLive =
    micStatus === 'listening' || tapBlowing || displayIntensity > 0.08;
  const showBlowMeter =
    walkComplete && !candlesBlown && (isBlowingLive || displayProgress > 0.02);
  const cue = blowCue(displayProgress, isBlowingLive);

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#090D1A]">
      <CakeStage
        flamesLit={!candlesBlown}
        showSmoke={candlesBlown}
        blowIntensity={candlesBlown ? 0 : displayIntensity}
        blowProgress={candlesBlown ? 1 : displayProgress}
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
            ) : candlesBlown ? (
              <motion.div
                key="blown-advance"
                initial={{ opacity: 0, y: 20, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                className="rounded-3xl border border-[#E7D4A3]/32 bg-[#090D1A]/74 px-4 py-3.5 shadow-[0_20px_54px_rgba(0,0,0,0.62),inset_0_1px_0_rgba(231,212,163,0.18)] backdrop-blur-xl sm:px-5 sm:py-4"
              >
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  onClick={() => {
                    audioEngine.unlockFromGesture();
                    onCandlesBlown();
                  }}
                  className="flex min-h-[48px] w-full touch-manipulation items-center justify-center gap-2.5 rounded-2xl border border-[#FACC15]/55 bg-gradient-to-r from-[#E10600] via-[#C81010] to-[#991B1B] px-5 text-sm font-semibold tracking-wide text-white shadow-[0_12px_32px_rgba(225,6,0,0.4),inset_0_1px_0_rgba(255,255,255,0.28)] transition-all hover:brightness-110 sm:min-h-[52px]"
                >
                  <Sparkles className="h-4 w-4 text-[#FEF08A]" />
                  <span>Open Birthday Letters</span>
                </motion.button>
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
                        <AnimatePresence mode="wait">
                          <motion.span
                            key={cue}
                            initial={{ opacity: 0, y: 4 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -4 }}
                            transition={{ duration: 0.18 }}
                          >
                            {cue}
                          </motion.span>
                        </AnimatePresence>
                      </span>
                      <span className="tabular-nums">{Math.round(displayProgress * 100)}%</span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/12">
                      <motion.div
                        className="h-full rounded-full bg-gradient-to-r from-[#E7D4A3] via-[#FACC15] to-[#E10600]"
                        style={{
                          width: `${Math.max(
                            4,
                            Math.round(
                              Math.max(displayProgress, displayIntensity * 0.28) * 100,
                            ),
                          )}%`,
                        }}
                        transition={{ type: 'tween', duration: 0.08 }}
                      />
                    </div>
                    {/* Live breath intensity gauge */}
                    <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-white/8">
                      <div
                        className="h-full rounded-full bg-[#FEF08A]/70"
                        style={{
                          width: `${Math.round(displayIntensity * 100)}%`,
                          transition: 'width 80ms linear',
                        }}
                      />
                    </div>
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

                {/* Press-and-hold fallback ONLY when mic is denied / unavailable / insecure */}
                {isMicError && (
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.97 }}
                    onPointerDown={(e) => {
                      e.preventDefault();
                      audioEngine.unlockFromGesture();
                      startTapHold();
                    }}
                    onPointerUp={stopTapHold}
                    onPointerLeave={stopTapHold}
                    onPointerCancel={stopTapHold}
                    className="mt-2 flex min-h-[40px] w-full touch-manipulation select-none items-center justify-center gap-2 rounded-xl border border-white/12 bg-white/5 px-3 text-xs font-medium text-slate-200 transition-colors hover:border-[#E7D4A3]/35 hover:bg-white/10"
                  >
                    <Wind className="h-3.5 w-3.5 text-[#E7D4A3]" />
                    <span>{tapBlowing ? 'Keep holding...' : 'Press & Hold to Blow Out'}</span>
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
