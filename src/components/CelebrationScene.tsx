import { motion } from 'framer-motion';
import { MailOpen, Sparkles } from 'lucide-react';
import { CakeStage } from './CakeStage';
import { ConfettiCanvas } from './ConfettiCanvas';

interface CelebrationSceneProps {
  onOpenLetters: () => void;
}

export function CelebrationScene({ onOpenLetters }: CelebrationSceneProps) {
  return (
    <div className="relative h-full w-full overflow-hidden bg-[#090D1A]">
      {/* Matching full-bleed 100dvh CakeStage with extinguished wicks, smoke & joyful cheer bounce */}
      <CakeStage flamesLit={false} showSmoke={true} motionMode="celebrate" />

      {/* Celebratory warm champagne-gold bloom over full-bleed stage */}
      <motion.div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        initial={{ opacity: 0.25 }}
        animate={{ opacity: [0.3, 0.62, 0.38] }}
        transition={{ duration: 1.8, ease: 'easeOut' }}
        style={{
          background:
            'radial-gradient(circle at 50% 42%, rgba(250, 204, 21, 0.16) 0%, rgba(225, 6, 0, 0.06) 40%, transparent 72%)',
        }}
      />

      {/* Multi-color classy confetti burst overlay */}
      <ConfettiCanvas />

      {/* Safe-Area UI Layer: Floating Top Telemetry + Frosted Keepsake Card */}
      <div className="scene-safe-padding pointer-events-none relative z-30 flex h-full w-full flex-col justify-between">
        <header className="flex items-center justify-between pr-12">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#E7D4A3]/25 bg-[#090D1A]/65 px-3 py-1.5 backdrop-blur-md">
            <span className="h-1.5 w-1.5 rounded-full bg-[#22C55E] shadow-[0_0_8px_#22C55E]" />
            <span className="font-telemetry text-[10px] tracking-[0.2em] text-[#E7D4A3] uppercase">
              CHECKERED FLAG // HAPPY 24TH
            </span>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full border border-[#FACC15]/30 bg-[#090D1A]/65 px-2.5 py-1 font-telemetry text-[10px] tracking-[0.16em] text-[#FACC15] backdrop-blur-md uppercase">
            <Sparkles className="h-3 w-3" />
            P1
          </span>
        </header>

        {/* Bottom Celebration Frosted Keepsake Card + Open Birthday Letters CTA */}
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.25, duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
          className="pointer-events-auto shrink-0"
        >
          <div className="rounded-3xl border border-[#E7D4A3]/32 bg-[#090D1A]/76 px-4 py-3.5 text-center shadow-[0_20px_54px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(231,212,163,0.18)] backdrop-blur-xl sm:px-5 sm:py-4">
            <p className="font-telemetry text-[10px] tracking-[0.22em] text-[#FACC15] uppercase">
              Wish Locked In • Candles Out
            </p>
            <h2 className="mt-1 font-editorial text-[24px] leading-tight font-semibold text-white sm:text-[28px]">
              Happy 24th Birthday, Cookie!
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-200/90">
              Munchkin put together a few keepsake notes and pit stop perks just for you.
            </p>

            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              onClick={onOpenLetters}
              className="mt-3 flex min-h-[48px] w-full touch-manipulation items-center justify-center gap-2.5 rounded-2xl border border-[#FACC15]/55 bg-gradient-to-r from-[#E10600] via-[#C81010] to-[#991B1B] px-5 text-sm font-semibold tracking-wide text-white shadow-[0_12px_32px_rgba(225,6,0,0.4),inset_0_1px_0_rgba(255,255,255,0.28)] transition-all hover:brightness-110 sm:mt-3.5 sm:min-h-[52px]"
            >
              <MailOpen className="h-4 w-4 text-[#FEF08A]" />
              <span>Open Birthday Letters</span>
            </motion.button>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
