import { useCallback, useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Delete, Lock, Unlock } from 'lucide-react';
import { ASSETS } from '../assets';
import { audioEngine } from '../audio';

interface VaultSceneProps {
  onUnlock: () => void;
}

const PASSCODE = '1608';
const KEYPAD_ROWS: readonly (readonly string[])[] = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
  ['clear', '0', 'back'],
];

const STARS = [
  { x: 10, y: 12, size: 2, delay: 0.2 },
  { x: 24, y: 7, size: 1.5, delay: 1.1 },
  { x: 78, y: 10, size: 2, delay: 0.6 },
  { x: 89, y: 19, size: 1.5, delay: 1.8 },
  { x: 14, y: 31, size: 1.5, delay: 2.1 },
  { x: 86, y: 36, size: 2, delay: 0.9 },
  { x: 6, y: 55, size: 1.5, delay: 1.5 },
  { x: 92, y: 58, size: 1.5, delay: 0.4 },
  { x: 19, y: 84, size: 2, delay: 1.3 },
  { x: 83, y: 88, size: 1.5, delay: 2.3 },
];

type VaultStatus = 'idle' | 'error' | 'unlocked';

export function VaultScene({ onUnlock }: VaultSceneProps) {
  const [digits, setDigits] = useState('');
  const [status, setStatus] = useState<VaultStatus>('idle');
  const [shakeCount, setShakeCount] = useState(0);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const unlockAudio = useCallback(() => {
    audioEngine.unlockFromGesture();
    audioEngine.setSceneTheme('vault');
  }, []);

  const handleDigit = useCallback(
    (digit: string) => {
      if (status !== 'idle') return;
      if (digits.length >= 4) return;

      unlockAudio();
      audioEngine.playSoftClick(0.05);

      const next = digits + digit;
      setDigits(next);

      // Soft F1 start-light tone as each red light turns on
      audioEngine.playLightTone(next.length - 1);

      if (next.length === 4) {
        if (next === PASSCODE) {
          setStatus('unlocked');
          // Go sound when lights turn green, then latch/unlock
          window.setTimeout(() => audioEngine.playLightsGo(), 40);
          window.setTimeout(() => audioEngine.playUnlockLatch(), 280);
          timerRef.current = window.setTimeout(() => {
            onUnlock();
          }, 1050);
        } else {
          setStatus('error');
          setShakeCount((c) => c + 1);
          timerRef.current = window.setTimeout(() => {
            setDigits('');
            setStatus('idle');
          }, 720);
        }
      }
    },
    [digits, onUnlock, status, unlockAudio],
  );

  const handleBackspace = useCallback(() => {
    if (status !== 'idle') return;
    unlockAudio();
    audioEngine.playSoftClick(0.04);
    setDigits((prev) => prev.slice(0, -1));
  }, [status, unlockAudio]);

  const handleClear = useCallback(() => {
    if (status !== 'idle') return;
    unlockAudio();
    audioEngine.playSoftClick(0.04);
    setDigits('');
  }, [status, unlockAudio]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key >= '0' && e.key <= '9') {
        e.preventDefault();
        handleDigit(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        handleBackspace();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        handleClear();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleBackspace, handleClear, handleDigit]);

  return (
    <div className="scene-safe-padding relative flex h-full w-full flex-col justify-between overflow-hidden bg-carbon-weave">
      {/* Subtle atmospheric F1 starry backdrop */}
      <img
        src={ASSETS.f1Car}
        alt=""
        aria-hidden="true"
        fetchPriority="high"
        decoding="sync"
        className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center opacity-[0.22] mix-blend-lighten"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 24%, rgba(16, 23, 42, 0.35) 0%, rgba(9, 13, 26, 0.88) 62%, rgba(9, 13, 26, 0.97) 100%)',
        }}
      />

      {/* Subtle twinkling starlight */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        {STARS.map((star, idx) => (
          <motion.span
            key={idx}
            className="absolute rounded-full bg-[#E7D4A3]"
            style={{
              left: `${star.x}%`,
              top: `${star.y}%`,
              width: star.size,
              height: star.size,
            }}
            animate={{ opacity: [0.2, 0.85, 0.2], scale: [0.9, 1.35, 0.9] }}
            transition={{
              duration: 3.2,
              repeat: Infinity,
              delay: star.delay,
              ease: 'easeInOut',
            }}
          />
        ))}
      </div>

      {/* Top telemetry header */}
      <header className="relative z-10 flex items-center justify-between border-b border-white/10 pr-12 pb-2.5">
        <div className="flex items-center gap-2">
          <span className="h-1.5 w-1.5 rounded-full bg-[#E10600] shadow-[0_0_8px_#E10600]" />
          <span className="font-telemetry text-[10px] tracking-[0.22em] text-[#E7D4A3]/80 uppercase">
            Lap 24 // Private Vault
          </span>
        </div>
        <div className="flex items-center gap-1.5 font-telemetry text-[10px] tracking-[0.16em] text-slate-400">
          {status === 'unlocked' ? (
            <>
              <Unlock className="h-3.5 w-3.5 text-[#22C55E]" />
              <span className="text-[#22C55E]">OPEN</span>
            </>
          ) : (
            <>
              <Lock className="h-3.5 w-3.5 text-[#E7D4A3]/75" />
              <span>LOCKED</span>
            </>
          )}
        </div>
      </header>

      {/* Center Keepsake Artwork + F1 Lights + Passcode */}
      <div className="relative z-10 flex min-h-0 flex-1 flex-col items-center justify-evenly gap-1.5 py-1.5 sm:gap-2.5 sm:py-2">
        {/* Framed Hug Artwork Card */}
        <motion.div
          animate={
            status === 'unlocked'
              ? { scale: [1, 1.05, 1.02], y: [0, -4, 0] }
              : { scale: [1, 1.018, 1] }
          }
          transition={
            status === 'unlocked'
              ? { duration: 0.65, ease: 'easeOut' }
              : { duration: 3.6, repeat: Infinity, ease: 'easeInOut' }
          }
          className="relative rounded-[22px] border border-[#E7D4A3]/30 bg-gradient-to-b from-[#17223B]/80 to-[#0D1426]/90 p-1.5 shadow-[0_14px_38px_rgba(0,0,0,0.55)] sm:rounded-[24px] sm:p-2"
        >
          <div className="compact-hug-frame relative h-28 w-28 overflow-hidden rounded-[16px] bg-white ring-1 ring-[#E7D4A3]/25 sm:h-32 sm:w-32 sm:rounded-[18px]">
            <img
              src={ASSETS.hugCharacters}
              alt="Munchkin and Cookie hugging"
              fetchPriority="high"
              decoding="sync"
              className="h-full w-full object-contain p-1"
            />
          </div>
          {status === 'unlocked' && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="pointer-events-none absolute -inset-1 rounded-[26px] border border-[#22C55E]/70 shadow-[0_0_26px_rgba(34,197,94,0.45)]"
            />
          )}
        </motion.div>

        {/* 4 F1 Starting Lights Gantry */}
        <div className="flex flex-col items-center gap-2">
          <div
            aria-label={`F1 starting lights: ${
              status === 'unlocked'
                ? 'All 4 green, unlocked'
                : `${digits.length} of 4 red`
            }`}
            className="flex items-center gap-3.5 rounded-full border border-white/12 bg-[#070B14]/90 px-5 py-2.5 shadow-[inset_0_2px_8px_rgba(0,0,0,0.8),0_8px_24px_rgba(0,0,0,0.45)]"
          >
            {[0, 1, 2, 3].map((idx) => {
              const isGreen = status === 'unlocked';
              const isRed = !isGreen && idx < digits.length;

              return (
                <div
                  key={idx}
                  className="flex h-6 w-6 items-center justify-center rounded-full border border-white/10 bg-[#0E1526] p-[2px]"
                >
                  <motion.div
                    className="h-full w-full rounded-full"
                    animate={
                      isGreen
                        ? {
                            backgroundColor: '#22C55E',
                            boxShadow:
                              '0 0 18px rgba(34,197,94,0.95), inset 0 1px 2px rgba(255,255,255,0.6)',
                            scale: [1, 1.15, 1],
                          }
                        : isRed
                          ? {
                              backgroundColor: '#E10600',
                              boxShadow:
                                '0 0 16px rgba(225,6,0,0.9), inset 0 1px 2px rgba(255,255,255,0.5)',
                              scale: [1, 1.12, 1],
                            }
                          : {
                              backgroundColor: '#1E293B',
                              boxShadow: 'inset 0 2px 4px rgba(0,0,0,0.75)',
                              scale: 1,
                            }
                    }
                    transition={{ duration: 0.22 }}
                  />
                </div>
              );
            })}
          </div>

          {/* Prompt & Hint */}
          <div className="text-center">
            <h1 className="font-editorial text-[27px] leading-tight font-semibold tracking-wide text-white sm:text-[30px]">
              Enter Passcode
            </h1>
            <p className="mt-0.5 text-xs tracking-wide text-[#E7D4A3]/85">
              Hint: The day Cookie started talking to Munchkin
            </p>
          </div>
        </div>

        {/* 4 Digit Display Slots */}
        <div className="flex flex-col items-center gap-1.5">
          <motion.div
            key={shakeCount}
            animate={
              status === 'error'
                ? { x: [0, -10, 10, -7, 7, -3, 3, 0] }
                : { x: 0 }
            }
            transition={{ duration: 0.46, ease: 'easeInOut' }}
            className="flex items-center gap-3"
          >
            {[0, 1, 2, 3].map((idx) => {
              const char = digits[idx] ?? '';
              const isActive = status === 'idle' && idx === digits.length;

              return (
                <div
                  key={idx}
                  className={`compact-digit-slot flex h-11 w-11 items-center justify-center rounded-xl border font-telemetry text-lg font-semibold tabular-nums transition-colors ${
                    status === 'unlocked'
                      ? 'border-[#22C55E]/70 bg-[#22C55E]/15 text-[#86EFAC]'
                      : status === 'error'
                        ? 'border-[#E10600]/80 bg-[#E10600]/15 text-red-200'
                        : isActive
                          ? 'border-[#E7D4A3]/65 bg-[#10172A]/90 text-white shadow-[0_0_12px_rgba(231,212,163,0.16)]'
                          : 'border-white/12 bg-[#10172A]/70 text-slate-100'
                  }`}
                >
                  {char ? (
                    <motion.span
                      initial={{ scale: 0.5, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      transition={{ duration: 0.14 }}
                    >
                      {char}
                    </motion.span>
                  ) : (
                    <span className="h-1.5 w-1.5 rounded-full bg-white/20" />
                  )}
                </div>
              );
            })}
          </motion.div>

          {/* Fixed-height feedback line */}
          <div className="flex min-h-[20px] items-center justify-center">
            <AnimatePresence mode="wait">
              {status === 'error' && (
                <motion.p
                  key="error"
                  initial={{ opacity: 0, y: 3 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className="text-xs font-medium text-rose-300"
                >
                  Not quite — try that special day again
                </motion.p>
              )}
              {status === 'unlocked' && (
                <motion.p
                  key="unlocked"
                  initial={{ opacity: 0, y: 3 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className="font-telemetry text-[11px] tracking-[0.14em] text-[#4ADE80] uppercase"
                >
                  Lights out — unlocking vault...
                </motion.p>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>

      {/* Touch-Friendly Numeric Keypad */}
      <div className="relative z-10 shrink-0 pt-1">
        <div className="mx-auto grid max-w-[320px] grid-cols-3 gap-2 sm:gap-2.5">
          {KEYPAD_ROWS.flat().map((key) => {
            if (key === 'clear') {
              return (
                <motion.button
                  key="clear"
                  type="button"
                  whileTap={{ scale: 0.93 }}
                  onClick={handleClear}
                  disabled={status !== 'idle' || digits.length === 0}
                  className="compact-keypad-btn flex min-h-[50px] touch-manipulation items-center justify-center rounded-2xl border border-white/10 bg-[#10172A]/65 font-telemetry text-[11px] font-medium tracking-[0.12em] text-slate-300 uppercase transition-colors hover:border-[#E7D4A3]/35 hover:text-white active:bg-white/15 disabled:opacity-35 sm:min-h-[54px]"
                >
                  Clear
                </motion.button>
              );
            }

            if (key === 'back') {
              return (
                <motion.button
                  key="back"
                  type="button"
                  aria-label="Backspace"
                  whileTap={{ scale: 0.93 }}
                  onClick={handleBackspace}
                  disabled={status !== 'idle' || digits.length === 0}
                  className="compact-keypad-btn flex min-h-[50px] touch-manipulation items-center justify-center rounded-2xl border border-white/10 bg-[#10172A]/65 text-slate-200 transition-colors hover:border-[#E7D4A3]/35 hover:text-white active:bg-white/15 disabled:opacity-35 sm:min-h-[54px]"
                >
                  <Delete className="h-5 w-5" />
                </motion.button>
              );
            }

            return (
              <motion.button
                key={key}
                type="button"
                whileTap={{ scale: 0.93 }}
                onClick={() => handleDigit(key)}
                disabled={status !== 'idle'}
                className="compact-keypad-btn flex min-h-[50px] touch-manipulation items-center justify-center rounded-2xl border border-white/10 bg-[#10172A]/82 text-lg font-semibold tabular-nums text-slate-100 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] transition-colors hover:border-[#E7D4A3]/40 hover:bg-[#17223B]/90 active:bg-[#E7D4A3]/20 disabled:opacity-45 sm:min-h-[54px]"
              >
                {key}
              </motion.button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
