import type { MouseEvent } from 'react';
import { motion } from 'framer-motion';
import { ASSETS } from '../assets';
import { CAKE_IMAGE_ASPECT_RATIO, CANDLE_ANCHORS } from '../data/cakeCalibration';

interface CakeStageProps {
  flamesLit: boolean;
  showSmoke?: boolean;
  /** Live breath airflow 0..1 that leans and flutters flames */
  blowIntensity?: number;
  /** Enables direct tapping on the "24" candles */
  interactive?: boolean;
  onTapCandles?: () => void;
}

export function CakeStage({
  flamesLit,
  showSmoke = false,
  blowIntensity = 0,
  interactive = false,
  onTapCandles,
}: CakeStageProps) {
  const isCalibrateMode =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('calibrate') === '1';

  const handleCalibrateClick = (e: MouseEvent<HTMLDivElement>) => {
    if (!isCalibrateMode) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const xPercent = +(((e.clientX - rect.left) / rect.width) * 100).toFixed(2);
    const yPercent = +(((e.clientY - rect.top) / rect.height) * 100).toFixed(2);
    console.info('[CakeStage Calibrate]', { xPercent, yPercent });
  };

  // Dynamic flame lean when blowing into mic
  const flameLeanDeg = blowIntensity * 26;
  const flameScaleY = Math.max(0.55, 1 - blowIntensity * 0.4);

  return (
    <div
      onClick={handleCalibrateClick}
      style={{ aspectRatio: CAKE_IMAGE_ASPECT_RATIO }}
      className="relative w-[min(100%,390px,45dvh)] overflow-hidden rounded-[26px] border border-[#E7D4A3]/30 bg-[#090D1A] shadow-[0_24px_65px_rgba(0,0,0,0.7)] sm:rounded-[28px]"
    >
      <img
        src={ASSETS.cakeWalk}
        alt="Munchkin holding Cookie's 24th birthday F1 cake on the race track"
        decoding="async"
        className="h-full w-full object-cover"
        draggable={false}
      />

      {/* Soft cinematic vignette around edges */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 48%, transparent 62%, rgba(9, 13, 26, 0.35) 100%)',
        }}
      />

      {/* Candle Anchors: Flickering Flames (Scene 3) OR Extinguished Ember + Smoke Wisps (Scene 4) */}
      {CANDLE_ANCHORS.map((anchor, index) => (
        <div
          key={anchor.id}
          className="pointer-events-none absolute"
          style={{
            left: `${anchor.xPercent}%`,
            top: `${anchor.yPercent}%`,
            transform: 'translate(-50%, -100%)',
          }}
        >
          {flamesLit ? (
            <motion.div
              className="relative flex flex-col items-center origin-bottom"
              animate={{
                rotate: [
                  -3 + flameLeanDeg,
                  3.5 + flameLeanDeg,
                  -2 + flameLeanDeg * 0.85,
                  2.5 + flameLeanDeg * 1.05,
                  -3 + flameLeanDeg,
                ],
                scaleY: [
                  flameScaleY,
                  flameScaleY * 1.16,
                  flameScaleY * 0.92,
                  flameScaleY * 1.1,
                  flameScaleY,
                ],
                scaleX: [1, 0.92, 1.06, 0.95, 1],
              }}
              transition={{
                duration: blowIntensity > 0.25 ? 0.24 : 0.72 + index * 0.12,
                repeat: Infinity,
                ease: 'easeInOut',
              }}
            >
              {/* Warm golden ambient halo */}
              <div className="absolute -top-3 h-10 w-10 rounded-full bg-amber-400/45 blur-[8px]" />
              {/* Outer orange-amber teardrop */}
              <svg
                width="18"
                height="26"
                viewBox="0 0 18 26"
                className="relative drop-shadow-[0_0_8px_rgba(251,191,36,0.95)]"
              >
                <defs>
                  <linearGradient id={`flameOuter-${anchor.id}`} x1="50%" y1="0%" x2="50%" y2="100%">
                    <stop offset="0%" stopColor="#FFF7CC" />
                    <stop offset="40%" stopColor="#FACC15" />
                    <stop offset="85%" stopColor="#F97316" />
                    <stop offset="100%" stopColor="#EA580C" />
                  </linearGradient>
                </defs>
                <path
                  d="M9 1 C12.6 8.5, 16 13.8, 15.2 19 C14.5 23.2, 12 25.5, 9 25.5 C6 25.5, 3.5 23.2, 2.8 19 C2 13.8, 5.4 8.5, 9 1 Z"
                  fill={`url(#flameOuter-${anchor.id})`}
                />
                {/* Bright inner core */}
                <path
                  d="M9 10 C11 14, 12.2 17.5, 11.6 20.6 C11.1 22.8, 10.2 24, 9 24 C7.8 24, 6.9 22.8, 6.4 20.6 C5.8 17.5, 7 14, 9 10 Z"
                  fill="#FFFBEB"
                />
              </svg>
            </motion.div>
          ) : (
            <div className="relative flex flex-col items-center">
              {/* Soft midnight-navy blend over the static painted flame on cake-walk.jpeg so candles genuinely appear blown out */}
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.25 }}
                className="h-7 w-5 rounded-full blur-[2px]"
                style={{
                  background:
                    'radial-gradient(ellipse at 50% 58%, rgba(23, 35, 66, 0.98) 56%, rgba(23, 35, 66, 0.78) 80%, transparent 100%)',
                }}
              />
              {/* Tiny cooling ember dot at the wick tip */}
              <motion.span
                initial={{ opacity: 0.95, scale: 1.15 }}
                animate={{ opacity: [0.95, 0.5, 0.15], scale: [1.15, 0.85, 0.65] }}
                transition={{ duration: 1.8, ease: 'easeOut' }}
                className="absolute bottom-0.5 h-1.5 w-1.5 rounded-full bg-orange-400 shadow-[0_0_6px_rgba(251,146,60,0.9)]"
              />

              {/* Delicate rising smoke wisps */}
              {showSmoke &&
                [0, 1, 2].map((wispIdx) => (
                  <motion.span
                    key={wispIdx}
                    className="absolute bottom-1 rounded-full bg-slate-200/60 blur-[3px]"
                    style={{
                      width: 10 + wispIdx * 3,
                      height: 10 + wispIdx * 3,
                    }}
                    initial={{ opacity: 0, y: 0, x: 0, scale: 0.45 }}
                    animate={{
                      opacity: [0, 0.62, 0.34, 0],
                      y: [0, -24, -48, -74],
                      x:
                        index === 0
                          ? [0, -6 - wispIdx * 2, 5, -8]
                          : [0, 6 + wispIdx * 2, -5, 8],
                      scale: [0.45, 1.05, 1.6, 2.1],
                    }}
                    transition={{
                      duration: 2.5,
                      delay: wispIdx * 0.38 + index * 0.14,
                      repeat: Infinity,
                      repeatDelay: 0.55,
                      ease: 'easeOut',
                    }}
                  />
                ))}
            </div>
          )}

          {/* Optional dev calibration crosshair */}
          {isCalibrateMode && (
            <span className="absolute bottom-0 left-1/2 h-2 w-2 -translate-x-1/2 translate-y-1/2 rounded-full border border-cyan-300 bg-cyan-400/70" />
          )}
        </div>
      ))}

      {/* Direct Interactive Candle Tap Hitbox (Scene 3 after walk finishes) */}
      {flamesLit && interactive && onTapCandles && (
        <motion.button
          type="button"
          onClick={onTapCandles}
          aria-label="Tap the 24 birthday candles to blow them out"
          initial={{ opacity: 0, scale: 0.85 }}
          animate={{ opacity: 1, scale: 1 }}
          whileTap={{ scale: 0.94 }}
          style={{ left: '50%', top: '53.5%' }}
          className="absolute z-20 flex h-[86px] w-[108px] -translate-x-1/2 -translate-y-1/2 touch-manipulation items-center justify-center rounded-full focus:outline-none"
        >
          <motion.span
            aria-hidden="true"
            className="h-full w-full rounded-full border border-[#FACC15]/55 bg-[#FACC15]/5 shadow-[0_0_24px_rgba(250,204,21,0.22)]"
            animate={{ scale: [0.95, 1.08, 0.95], opacity: [0.45, 0.9, 0.45] }}
            transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
          />
        </motion.button>
      )}
    </div>
  );
}
