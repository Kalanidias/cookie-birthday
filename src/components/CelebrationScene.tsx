import { motion } from 'framer-motion';
import { MailOpen, Sparkles } from 'lucide-react';
import { CakeStage } from './CakeStage';
import { ConfettiCanvas } from './ConfettiCanvas';

interface CelebrationSceneProps {
  onOpenLetters: () => void;
}

export function CelebrationScene({ onOpenLetters }: CelebrationSceneProps) {
  return (
    <div className="scene-safe-padding relative flex h-full w-full flex-col justify-between overflow-hidden bg-carbon-weave">
      {/* Celebratory warm champagne-gold bloom behind stage */}
      <motion.div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        initial={{ opacity: 0.35 }}
        animate={{ opacity: [0.4, 0.9, 0.65] }}
        transition={{ duration: 1.8, ease: 'easeOut' }}
        style={{
          background:
            'radial-gradient(circle at 50% 38%, rgba(250, 204, 21, 0.2) 0%, rgba(225, 6, 0, 0.08) 38%, rgba(9, 13, 26, 0.96) 76%)',
        }}
      />

      {/* Multi-color classy confetti burst overlay */}
      <ConfettiCanvas />

      {/* Top Checkered Flag Telemetry Header */}
      <header className="relative z-10 flex items-center justify-between border-b border-white/10 pb-2.5">
        <div className="flex items-center gap-2">
          <span className="h-1.5 w-1.5 rounded-full bg-[#22C55E] shadow-[0_0_8px_#22C55E]" />
          <span className="font-telemetry text-[10px] tracking-[0.2em] text-[#E7D4A3] uppercase">
            Checkered Flag // Happy 24th
          </span>
        </div>
        <span className="flex items-center gap-1 font-telemetry text-[10px] tracking-[0.16em] text-[#FACC15] uppercase">
          <Sparkles className="h-3 w-3" />
          P1
        </span>
      </header>

      {/* Center Stage: Seamless cake-walk.jpeg with extinguished candles, rising smoke & joyful cheer bounce */}
      <div className="relative z-10 flex min-h-0 flex-1 flex-col items-center justify-center py-1.5 sm:py-2">
        <motion.div
          className="flex w-full justify-center"
          initial={{ y: 0, scale: 1, rotate: 0 }}
          animate={{
            y: [0, -13, 0, -7, 0, -3, 0],
            rotate: [0, -1.7, 1.7, -1, 0.9, -0.3, 0],
            scale: [1, 1.03, 0.995, 1.018, 1],
          }}
          transition={{
            duration: 1.25,
            ease: [0.22, 1, 0.36, 1],
          }}
        >
          <CakeStage flamesLit={false} showSmoke={true} />
        </motion.div>
      </div>

      {/* Bottom Celebration Keepsake Card + Open Birthday Letters CTA */}
      <motion.div
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.25, duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
        className="relative z-30 shrink-0 pt-1"
      >
        <div className="glass-keepsake rounded-3xl px-4 py-3.5 text-center sm:px-5 sm:py-4">
          <p className="font-telemetry text-[10px] tracking-[0.22em] text-[#FACC15] uppercase">
            Wish Locked In • Candles Out
          </p>
          <h2 className="mt-1 font-editorial text-[25px] leading-tight font-semibold text-white sm:text-[28px]">
            Happy 24th Birthday, Cookie!
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-slate-300">
            Munchkin put together a few keepsake notes and pit stop perks just for you.
          </p>

          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            onClick={onOpenLetters}
            className="mt-3 flex min-h-[48px] w-full touch-manipulation items-center justify-center gap-2.5 rounded-2xl border border-[#FACC15]/55 bg-gradient-to-r from-[#E10600] via-[#C81010] to-[#991B1B] px-5 text-sm font-semibold tracking-wide text-white shadow-[0_12px_32px_rgba(225,6,0,0.4),inset_0_1px_0_rgba(255,255,255,0.28)] transition-all hover:brightness-110 sm:mt-4 sm:min-h-[52px]"
          >
            <MailOpen className="h-4 w-4 text-[#FEF08A]" />
            <span>Open Birthday Letters</span>
          </motion.button>
        </div>
      </motion.div>
    </div>
  );
}
