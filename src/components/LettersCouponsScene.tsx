import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Mail,
  RotateCcw,
  Sparkles,
  Ticket,
  X,
} from 'lucide-react';
import { audioEngine } from '../audio';
import {
  BIRTHDAY_LETTERS,
  PIT_STOP_COUPONS,
  PIT_STOP_COUPONS_META,
  type BirthdayLetter,
} from '../data/lettersData';

interface LettersCouponsSceneProps {
  redeemedCoupons: Record<string, boolean>;
  onToggleCoupon: (couponId: string) => void;
  onReplay: () => void;
}

type ActiveSheet =
  | { kind: 'none' }
  | { kind: 'letter'; index: number }
  | { kind: 'coupons' };

export function LettersCouponsScene({
  redeemedCoupons,
  onToggleCoupon,
  onReplay,
}: LettersCouponsSceneProps) {
  const [sheet, setSheet] = useState<ActiveSheet>({ kind: 'none' });

  const claimedCount = PIT_STOP_COUPONS.filter((c) => redeemedCoupons[c.id]).length;

  // Coupons modal uses Championship Joy; letters hub / letter reader stay on Cozy Lo-Fi
  useEffect(() => {
    if (sheet.kind === 'coupons') {
      audioEngine.setSceneTheme('championship');
    } else {
      audioEngine.setSceneTheme('letters');
    }
  }, [sheet.kind]);

  useEffect(() => {
    if (sheet.kind === 'none') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        audioEngine.playPaperClose();
        setSheet({ kind: 'none' });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [sheet.kind]);

  const activeLetter: BirthdayLetter | null =
    sheet.kind === 'letter' ? BIRTHDAY_LETTERS[sheet.index] ?? null : null;

  const closeSheet = () => {
    audioEngine.playPaperClose();
    setSheet({ kind: 'none' });
  };

  const goPrevLetter = () => {
    if (sheet.kind !== 'letter') return;
    audioEngine.playCardSwitch();
    const prevIdx =
      (sheet.index - 1 + BIRTHDAY_LETTERS.length) % BIRTHDAY_LETTERS.length;
    setSheet({ kind: 'letter', index: prevIdx });
  };

  const goNextLetter = () => {
    if (sheet.kind !== 'letter') return;
    audioEngine.playCardSwitch();
    const nextIdx = (sheet.index + 1) % BIRTHDAY_LETTERS.length;
    setSheet({ kind: 'letter', index: nextIdx });
  };

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden bg-carbon-weave">
      {/* Subtle midnight radial ambient glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 8%, rgba(231, 212, 163, 0.12) 0%, rgba(16, 23, 42, 0.72) 48%, #090D1A 100%)',
        }}
      />

      {/* Scrollable Hub Container */}
      <div className="keepsake-scroll scene-safe-padding relative z-10 flex h-full flex-col overflow-y-auto">
        {/* Top Bar */}
        <header className="flex items-center justify-between border-b border-white/10 pr-12 pb-2.5">
          <div className="flex items-center gap-2">
            <span className="h-1.5 w-1.5 rounded-full bg-[#E7D4A3] shadow-[0_0_8px_#E7D4A3]" />
            <span className="font-telemetry text-[10px] tracking-[0.2em] text-[#E7D4A3]/85 uppercase">
              Paddock Keepsakes // #24
            </span>
          </div>
          <span className="font-telemetry text-[10px] tracking-[0.16em] text-slate-400 uppercase">
            For Cookie
          </span>
        </header>

        {/* Editorial Title */}
        <div className="mt-4 mb-4 text-center">
          <h1 className="font-editorial text-[32px] leading-tight font-semibold text-white">
            Birthday Letters &amp; Perks
          </h1>
          <p className="mt-1 text-xs text-[#E7D4A3]/80">
            Tap any sealed envelope or your VIP pit pass to open
          </p>
        </div>

        {/* Exact 4 Keepsake Cards */}
        <div className="flex flex-1 flex-col gap-3">
          {BIRTHDAY_LETTERS.map((letter, idx) => {
            const crestClasses =
              letter.accentColor === 'crimson'
                ? 'border-[#E10600]/60 bg-[#E10600]/15 text-red-200'
                : letter.accentColor === 'gold'
                  ? 'border-[#FACC15]/55 bg-[#FACC15]/15 text-[#FEF08A]'
                  : 'border-[#E7D4A3]/45 bg-[#E7D4A3]/12 text-[#E7D4A3]';

            return (
              <motion.button
                key={letter.id}
                type="button"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: idx * 0.07, duration: 0.4 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => {
                  audioEngine.playPaperOpen();
                  setSheet({ kind: 'letter', index: idx });
                }}
                className="group glass-keepsake relative flex w-full touch-manipulation items-center gap-3.5 rounded-2xl p-4 text-left transition-all hover:border-[#E7D4A3]/40"
              >
                {/* Wax-seal crest */}
                <div
                  className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full border font-editorial text-lg font-bold shadow-inner ${crestClasses}`}
                >
                  {letter.badgeLabel}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 font-telemetry text-[9px] tracking-[0.18em] text-[#E7D4A3]/75 uppercase">
                    <Mail className="h-3 w-3" />
                    <span>{letter.envelopeTag}</span>
                  </div>
                  <h2 className="mt-0.5 font-editorial text-[21px] leading-snug font-semibold text-white transition-colors group-hover:text-[#FEF08A]">
                    {letter.title}
                  </h2>
                  <p className="mt-0.5 line-clamp-1 text-xs text-slate-400">
                    {letter.subtitle}
                  </p>
                </div>

                <ChevronRight className="h-4 w-4 shrink-0 text-slate-500 transition-transform group-hover:translate-x-0.5 group-hover:text-[#E7D4A3]" />
              </motion.button>
            );
          })}

          {/* 4th Card: Pit Stop Coupons / Birthday Perks */}
          <motion.button
            type="button"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.24, duration: 0.4 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => {
              audioEngine.playTicketClaim();
              setSheet({ kind: 'coupons' });
            }}
            className="group relative flex w-full touch-manipulation items-center gap-3.5 rounded-2xl border border-dashed border-[#FACC15]/45 bg-gradient-to-br from-[#17223B]/90 via-[#10172A]/95 to-[#090D1A]/95 p-4 text-left shadow-[0_14px_34px_rgba(0,0,0,0.45)] transition-all hover:border-[#FACC15]/75"
          >
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-[#FACC15]/40 bg-[#FACC15]/12 text-[#FACC15]">
              <Ticket className="h-5 w-5" />
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="font-telemetry text-[9px] tracking-[0.18em] text-[#FACC15]/90 uppercase">
                  {PIT_STOP_COUPONS_META.tag}
                </span>
                <span className="shrink-0 rounded-full border border-[#FACC15]/35 bg-[#FACC15]/12 px-2 py-0.5 font-telemetry text-[9px] font-semibold tabular-nums text-[#FEF08A]">
                  {claimedCount}/{PIT_STOP_COUPONS.length} Claimed
                </span>
              </div>
              <h2 className="mt-0.5 font-editorial text-[21px] leading-snug font-semibold text-white transition-colors group-hover:text-[#FEF08A]">
                {PIT_STOP_COUPONS_META.title}
              </h2>
              <p className="mt-0.5 line-clamp-1 text-xs text-slate-400">
                {PIT_STOP_COUPONS_META.subtitle}
              </p>
            </div>

            <ChevronRight className="h-4 w-4 shrink-0 text-slate-500 transition-transform group-hover:translate-x-0.5 group-hover:text-[#FACC15]" />
          </motion.button>
        </div>

        {/* Replay Experience Footer */}
        <div className="mt-5 shrink-0 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom,0px))]">
          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            onClick={onReplay}
            className="flex min-h-[48px] w-full touch-manipulation items-center justify-center gap-2 rounded-2xl border border-[#E7D4A3]/30 bg-[#10172A]/75 px-4 text-xs font-semibold tracking-wider text-[#E7D4A3] uppercase transition-colors hover:border-[#E7D4A3]/60 hover:bg-[#17223B]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Replay Experience</span>
          </motion.button>
        </div>
      </div>

      {/* Modal Reader / Coupons Sheet Overlay */}
      <AnimatePresence>
        {sheet.kind !== 'none' && (
          <motion.div
            key="sheet-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22 }}
            onClick={closeSheet}
            className="modal-safe-padding absolute inset-0 z-40 flex items-center justify-center bg-black/75 backdrop-blur-sm"
          >
            {sheet.kind === 'letter' && activeLetter && (
              <motion.div
                key={activeLetter.id}
                initial={{ opacity: 0, scale: 0.94, y: 16 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 12 }}
                transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                onClick={(e) => e.stopPropagation()}
                className="glass-keepsake flex max-h-[84dvh] w-full flex-col overflow-hidden rounded-[28px] border border-[#E7D4A3]/30"
              >
                {/* Sticky Sheet Header */}
                <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-8 w-8 items-center justify-center rounded-full border border-[#E7D4A3]/40 bg-[#E7D4A3]/10 font-editorial text-sm font-bold text-[#FEF08A]">
                      {activeLetter.badgeLabel}
                    </span>
                    <span className="font-telemetry text-[10px] tracking-[0.18em] text-[#E7D4A3]/85 uppercase">
                      {activeLetter.envelopeTag}
                    </span>
                  </div>
                  <button
                    type="button"
                    aria-label="Close letter"
                    onClick={closeSheet}
                    className="flex h-10 w-10 touch-manipulation items-center justify-center rounded-full border border-white/10 bg-white/5 text-slate-300 hover:border-white/25 hover:text-white"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                {/* Scrollable Letter Content */}
                <div className="keepsake-scroll keepsake-readable flex-1 overflow-y-auto px-5 py-5 select-text sm:px-6">
                  <h3 className="font-editorial text-[26px] leading-tight font-semibold text-white sm:text-[28px]">
                    {activeLetter.title}
                  </h3>
                  <div className="my-3 h-px w-16 bg-gradient-to-r from-[#E7D4A3]/70 to-transparent" />

                  <p className="font-editorial text-xl text-[#E7D4A3]">
                    {activeLetter.salutation}
                  </p>

                  <div className="mt-4 whitespace-pre-line text-[14.5px] leading-7 text-slate-200">
                    {activeLetter.body}
                  </div>

                  <div className="mt-6 border-t border-white/10 pt-4">
                    <p className="whitespace-pre-line font-editorial text-[20px] leading-snug font-medium text-[#FEF08A]">
                      {activeLetter.closing}
                    </p>
                  </div>
                </div>

                {/* Sticky Footer: Smooth Prev/Next Letter Switcher */}
                <div className="flex items-center justify-between gap-2 border-t border-white/10 bg-[#090D1A]/70 px-4 py-3">
                  <button
                    type="button"
                    onClick={goPrevLetter}
                    className="flex min-h-[42px] touch-manipulation items-center gap-1 rounded-xl border border-white/10 bg-white/5 px-3 text-xs font-medium text-slate-200 hover:border-[#E7D4A3]/40 hover:text-white"
                  >
                    <ChevronLeft className="h-4 w-4" />
                    <span>Prev</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      audioEngine.playTicketClaim();
                      setSheet({ kind: 'coupons' });
                    }}
                    className="flex min-h-[42px] touch-manipulation items-center gap-1.5 rounded-xl border border-[#FACC15]/30 bg-[#FACC15]/10 px-3 font-telemetry text-[10px] tracking-wider text-[#FEF08A] uppercase hover:bg-[#FACC15]/20"
                  >
                    <Ticket className="h-3.5 w-3.5" />
                    <span>
                      {sheet.index + 1}/{BIRTHDAY_LETTERS.length} • Perks
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={goNextLetter}
                    className="flex min-h-[42px] touch-manipulation items-center gap-1 rounded-xl border border-white/10 bg-white/5 px-3 text-xs font-medium text-slate-200 hover:border-[#E7D4A3]/40 hover:text-white"
                  >
                    <span>Next</span>
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </motion.div>
            )}

            {sheet.kind === 'coupons' && (
              <motion.div
                key="coupons-sheet"
                initial={{ opacity: 0, scale: 0.94, y: 16 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 12 }}
                transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                onClick={(e) => e.stopPropagation()}
                className="glass-keepsake flex max-h-[84dvh] w-full flex-col overflow-hidden rounded-[28px] border border-[#FACC15]/35"
              >
                {/* Header */}
                <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
                  <div>
                    <div className="flex items-center gap-1.5 font-telemetry text-[10px] tracking-[0.18em] text-[#FACC15] uppercase">
                      <Sparkles className="h-3 w-3" />
                      <span>{PIT_STOP_COUPONS_META.tag}</span>
                    </div>
                    <h3 className="mt-0.5 font-editorial text-2xl font-semibold text-white">
                      Pit Stop Coupons
                    </h3>
                  </div>
                  <button
                    type="button"
                    aria-label="Close coupons"
                    onClick={closeSheet}
                    className="flex h-10 w-10 touch-manipulation items-center justify-center rounded-full border border-white/10 bg-white/5 text-slate-300 hover:border-white/25 hover:text-white"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                {/* Coupons Deck */}
                <div className="keepsake-scroll flex-1 space-y-3 overflow-y-auto px-4 py-4">
                  <p className="px-1 text-xs text-slate-300">
                    Tap any birthday perk card to stamp it{' '}
                    <span className="font-semibold text-[#FEF08A]">Claimed</span> (tap
                    again anytime to undo).
                  </p>

                  {PIT_STOP_COUPONS.map((coupon) => {
                    const isClaimed = Boolean(redeemedCoupons[coupon.id]);

                    return (
                      <motion.button
                        key={coupon.id}
                        type="button"
                        whileTap={{ scale: 0.975 }}
                        onClick={() => {
                          audioEngine.playTicketClaim();
                          onToggleCoupon(coupon.id);
                        }}
                        className={`relative flex w-full touch-manipulation flex-col overflow-hidden rounded-2xl border p-4 text-left transition-all ${
                          isClaimed
                            ? 'border-[#FACC15]/60 bg-gradient-to-br from-[#1C2742]/95 to-[#10172A]/95 shadow-[0_0_24px_rgba(250,204,21,0.16)]'
                            : 'border-white/12 bg-[#10172A]/80 hover:border-[#E7D4A3]/40'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="max-w-full rounded-md border border-[#E7D4A3]/20 bg-white/5 px-2 py-0.5 font-telemetry text-[9.5px] font-semibold tracking-wide text-[#E7D4A3]">
                            {coupon.category}
                          </span>

                          {isClaimed ? (
                            <motion.span
                              key="claimed-stamp"
                              initial={{ scale: 1.45, rotate: -14, opacity: 0 }}
                              animate={{ scale: 1, rotate: -6, opacity: 1 }}
                              transition={{ type: 'spring', stiffness: 420, damping: 22 }}
                              className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#FACC15]/80 bg-[#E10600]/85 px-2.5 py-0.5 font-telemetry text-[10px] font-bold tracking-[0.14em] text-[#FEF08A] shadow-[0_4px_14px_rgba(225,6,0,0.45)] uppercase"
                            >
                              <Check className="h-3 w-3" />
                              Redeemed
                            </motion.span>
                          ) : (
                            <span className="shrink-0 rounded-full border border-[#E7D4A3]/30 bg-[#E7D4A3]/10 px-2.5 py-0.5 font-telemetry text-[10px] tracking-wider text-[#E7D4A3] uppercase">
                              Tap to Claim
                            </span>
                          )}
                        </div>

                        <h4 className="mt-2 font-editorial text-[21px] leading-snug font-semibold text-white">
                          {coupon.title}
                        </h4>
                        <p className="mt-1 text-xs leading-relaxed text-slate-300">
                          {coupon.description}
                        </p>
                        <div className="mt-3 flex items-center justify-between gap-2 border-t border-dashed border-white/12 pt-2 font-telemetry text-[10px] text-slate-400">
                          <span>{coupon.validityLabel}</span>
                          <span className={isClaimed ? 'font-semibold text-[#4ADE80]' : 'text-slate-400'}>
                            {isClaimed ? 'CLAIMED' : 'AVAILABLE'}
                          </span>
                        </div>
                      </motion.button>
                    );
                  })}
                </div>

                {/* Footer */}
                <div className="flex items-center justify-between border-t border-white/10 bg-[#090D1A]/75 px-5 py-3">
                  <span className="font-telemetry text-[11px] tabular-nums text-[#E7D4A3]">
                    {claimedCount} of {PIT_STOP_COUPONS.length} Claimed
                  </span>
                  <button
                    type="button"
                    onClick={closeSheet}
                    className="flex min-h-[44px] touch-manipulation items-center justify-center rounded-xl border border-white/15 bg-white/10 px-4 text-xs font-semibold text-white hover:bg-white/15"
                  >
                    Done
                  </button>
                </div>
              </motion.div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
