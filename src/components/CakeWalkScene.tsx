import { useCallback, useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Flame, Mic, MicOff, Sparkles, Wind } from 'lucide-react';
import { CakeStage } from './CakeStage';
import { useBlowDetector } from '../hooks/useBlowDetector';

interface CakeWalkSceneProps {
  onCandlesBlown: () => void;
}

export function CakeWalkScene({ onCandlesBlown }: CakeWalkSceneProps) {
  const [walkComplete, setWalkComplete] = useState(false);
  const completedRef = useRef(false);

  const triggerBlown = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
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

  const handleTapCandles = useCallback(() => {
    stopListening();
    triggerBlown();
  }, [stopListening, triggerBlown]);

  useEffect(() => {
    return () => {
      stopListening();
    };
  }, [stopListening]);

  const isMicFallback =
    micStatus === 'denied' || micStatus === 'unsupported' || micStatus === 'insecure';

  return (
    <div className="scene-safe-padding relative flex h-full w-full flex-col justify-between overflow-hidden bg-carbon-weave">
      {/* Subtle paddock spotlight glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 34%, rgba(250, 204, 21, 0.1) 0%, rgba(16, 23, 42, 0.72) 55%, #090D1A 100%)',
        }}
      />

      {/* Top Paddock Header */}
      <header className="relative z-10 flex items-center justify-between border-b border-white/10 pb-2.5">
        <div className="flex items-center gap-2">
          <span className="h-1.5 w-1.5 rounded-full bg-[#FACC15] shadow-[0_0_8px_#FACC15]" />
          <span className="font-telemetry text-[10px] tracking-[0.2em] text-[#E7D4A3]/85 uppercase">
            {walkComplete ? 'Make A Wish // Lap 24' : 'Pit Lane // Approaching'}
          </span>
        </div>
        <span className="font-telemetry text-[10px] tracking-[0.16em] text-slate-400 uppercase">
          {walkComplete ? '24 Lit' : 'Incoming'}
        </span>
      </header>

      {/* Center Stage: Munchkin Walking Forward with 24 Cake */}
      <div className="relative z-10 flex min-h-0 flex-1 flex-col items-center justify-center py-1.5 sm:py-2">
        <motion.div
          className="flex w-full justify-center"
          initial={{ scale: 0.72, y: 24, rotate: 0, opacity: 0.84 }}
          animate={{
            scale: [0.72, 0.78, 0.83, 0.88, 0.93, 0.97, 1],
            y: [24, 14, 19, 9, 13, 4, 0],
            rotate: [0, -1.2, 1.1, -0.9, 0.8, -0.4, 0],
            opacity: [0.84, 1],
          }}
          transition={{
            duration: 2.5,
            ease: 'easeInOut',
          }}
          onAnimationComplete={() => {
            setWalkComplete(true);
          }}
        >
          <CakeStage
            flamesLit={true}
            blowIntensity={intensity}
            interactive={walkComplete}
            onTapCandles={handleTapCandles}
          />
        </motion.div>
      </div>

      {/* Bottom Prompt Card (pops up once Munchkin reaches the front) */}
      <div className="relative z-10 shrink-0 pt-1">
        <AnimatePresence mode="wait">
          {!walkComplete ? (
            <motion.div
              key="walking-note"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              className="glass-keepsake flex items-center justify-center gap-2.5 rounded-2xl px-4 py-3.5 text-center sm:py-4"
            >
              <Sparkles className="h-4 w-4 text-[#FACC15]" />
              <p className="font-editorial text-xl font-medium text-[#E7D4A3]">
                Munchkin is bringing out your cake...
              </p>
            </motion.div>
          ) : (
            <motion.div
              key="blow-prompt"
              initial={{ opacity: 0, y: 22, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
              className="glass-keepsake rounded-3xl px-4 py-3.5 sm:py-4"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="font-editorial text-[24px] leading-tight font-semibold text-white">
                    Make a wish, Cookie
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-300">
                    {micStatus === 'listening'
                      ? 'Blow steadily toward your mic to extinguish the 24 candles!'
                      : 'Blow into your mic or tap the candles directly'}
                  </p>
                </div>
                <span className="shrink-0 rounded-full border border-[#FACC15]/35 bg-[#FACC15]/10 px-2.5 py-1 font-telemetry text-[10px] font-semibold tracking-wider text-[#FACC15]">
                  #24
                </span>
              </div>

              {/* Live Blow Meter when mic is active */}
              {micStatus === 'listening' && (
                <div className="mt-3">
                  <div className="mb-1 flex items-center justify-between font-telemetry text-[10px] tracking-wider text-[#E7D4A3]/85 uppercase">
                    <span className="flex items-center gap-1.5">
                      <Wind className="h-3 w-3 text-[#FACC15]" />
                      Airflow Sensor
                    </span>
                    <span className="tabular-nums">{Math.round(progress * 100)}%</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                    <motion.div
                      className="h-full rounded-full bg-gradient-to-r from-[#E7D4A3] via-[#FACC15] to-[#E10600]"
                      style={{
                        width: `${Math.max(6, Math.round(Math.max(progress, intensity * 0.45) * 100))}%`,
                      }}
                    />
                  </div>
                </div>
              )}

              {/* Graceful fallback note when mic is denied, unsupported, or HTTP */}
              {errorMessage && (
                <div className="mt-2.5 flex items-center gap-2 rounded-xl border border-amber-300/25 bg-amber-400/10 px-3 py-2 text-[11px] leading-snug text-amber-100">
                  <MicOff className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                  <span>{errorMessage}</span>
                </div>
              )}

              {/* Dual Action Buttons */}
              <div className="mt-3.5 grid grid-cols-2 gap-2.5">
                {!isMicFallback ? (
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.96 }}
                    onClick={() => {
                      if (micStatus === 'listening') {
                        stopListening();
                      } else {
                        void startListening();
                      }
                    }}
                    disabled={micStatus === 'requesting'}
                    className={`flex min-h-[48px] touch-manipulation items-center justify-center gap-2 rounded-2xl border px-3 text-xs font-semibold tracking-wide transition-colors ${
                      micStatus === 'listening'
                        ? 'border-[#E10600]/80 bg-[#E10600]/20 text-white shadow-[0_0_20px_rgba(225,6,0,0.3)]'
                        : 'border-[#FACC15]/55 bg-gradient-to-r from-[#EAB308]/25 to-[#FACC15]/20 text-[#FEF08A] hover:bg-[#FACC15]/30'
                    }`}
                  >
                    <Mic
                      className={`h-4 w-4 ${
                        micStatus === 'listening' ? 'animate-pulse text-[#F87171]' : 'text-[#FACC15]'
                      }`}
                    />
                    <span>
                      {micStatus === 'requesting'
                        ? 'Starting Mic...'
                        : micStatus === 'listening'
                          ? 'Listening...'
                          : 'Blow into Mic'}
                    </span>
                  </motion.button>
                ) : (
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.96 }}
                    onClick={() => void startListening()}
                    className="flex min-h-[48px] touch-manipulation items-center justify-center gap-2 rounded-2xl border border-white/12 bg-white/5 px-3 text-xs font-medium text-slate-300 transition-colors hover:border-white/25 hover:text-white"
                  >
                    <Mic className="h-4 w-4 text-slate-400" />
                    <span>Retry Mic</span>
                  </motion.button>
                )}

                <motion.button
                  type="button"
                  whileTap={{ scale: 0.96 }}
                  onClick={handleTapCandles}
                  className={`flex min-h-[48px] touch-manipulation items-center justify-center gap-2 rounded-2xl border px-3 text-xs font-semibold tracking-wide transition-colors ${
                    isMicFallback
                      ? 'border-[#FACC15]/65 bg-gradient-to-r from-[#E10600]/80 to-[#B91C1C]/85 text-white shadow-[0_8px_24px_rgba(225,6,0,0.35)]'
                      : 'border-white/15 bg-[#17223B]/85 text-slate-100 hover:border-[#E7D4A3]/45'
                  }`}
                >
                  <Flame className="h-4 w-4 text-[#FACC15]" />
                  <span>Tap the Candles</span>
                </motion.button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
