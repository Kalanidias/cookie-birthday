import { useLayoutEffect, useRef, useState } from 'react';
import type { MouseEvent } from 'react';
import { motion } from 'framer-motion';
import { ASSETS } from '../assets';
import {
  CAKE_COVER_OBJECT_POSITION,
  CAKE_IMAGE_ASPECT_RATIO,
  CANDLE_ANCHORS,
} from '../data/cakeCalibration';

interface CakeStageProps {
  flamesLit: boolean;
  showSmoke?: boolean;
  /** Live breath airflow 0..1 that leans and flutters flames */
  blowIntensity?: number;
  /** Scene motion mode: continuous walking arrival in Scene 3, or joyful cheer bounce in Scene 4 */
  motionMode?: 'walk' | 'celebrate';
  /** Called once Munchkin finishes walking into frame in Scene 3 */
  onWalkArrive?: () => void;
}

interface CoverLayout {
  width: number;
  height: number;
  left: number;
  top: number;
}

const COVER_BLEED_SCALE = 1.04;

function computeCoverLayout(containerW: number, containerH: number): CoverLayout {
  const safeW = Math.max(containerW, 1);
  const safeH = Math.max(containerH, 1);
  const baseW = Math.max(safeW, safeH * CAKE_IMAGE_ASPECT_RATIO);
  const renderedW = baseW * COVER_BLEED_SCALE;
  const renderedH = renderedW / CAKE_IMAGE_ASPECT_RATIO;
  const left = (safeW - renderedW) * CAKE_COVER_OBJECT_POSITION.x;
  const top = (safeH - renderedH) * CAKE_COVER_OBJECT_POSITION.y;
  return { width: renderedW, height: renderedH, left, top };
}

export function CakeStage({
  flamesLit,
  showSmoke = false,
  blowIntensity = 0,
  motionMode = 'walk',
  onWalkArrive,
}: CakeStageProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [cover, setCover] = useState<CoverLayout>(() =>
    typeof window !== 'undefined'
      ? computeCoverLayout(Math.min(window.innerWidth, 430), window.innerHeight)
      : computeCoverLayout(390, 844),
  );
  const [arrived, setArrived] = useState(motionMode !== 'walk');
  const arrivedRef = useRef(motionMode !== 'walk');

  useLayoutEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setCover(computeCoverLayout(rect.width, rect.height));
      }
    };

    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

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

  // Scale flames and extinguished wick masks proportionally to the rendered 1:1 artwork size
  const artworkScale = Math.max(0.82, Math.min(1.5, cover.width / 690));
  const flameLeanDeg = blowIntensity * 28;
  const flameScaleY = Math.max(0.5, 1 - blowIntensity * 0.42);

  // Continuous walk motion: arrival walk-in followed by gentle endless step-bob & sway
  const stageInitial =
    motionMode === 'walk'
      ? { scale: 1.0, y: 12, x: 0, rotate: 0, opacity: 0.92 }
      : { scale: 1.06, y: 0, x: 0, rotate: 0, opacity: 1 };

  const stageAnimate =
    motionMode === 'walk'
      ? !arrived
        ? {
            scale: [1.0, 1.015, 1.028, 1.042, 1.055, 1.065],
            y: [12, 5, 9, 2, 6, 0],
            x: [0, -3.5, 3, -3, 2.5, 0],
            rotate: [0, -0.75, 0.7, -0.6, 0.55, 0],
            opacity: 1,
          }
        : {
            scale: [1.065, 1.088, 1.072, 1.09, 1.065],
            y: [0, -5, 0, -4.5, 0],
            x: [-3, 3, -2.5, 2.5, -3],
            rotate: [-0.55, 0.55, -0.45, 0.45, -0.55],
            opacity: 1,
          }
      : {
          y: [0, -12, 0, -7, 0, -3, 0],
          rotate: [0, -1.1, 1.1, -0.65, 0.55, -0.2, 0],
          scale: [1.065, 1.1, 1.06, 1.082, 1.065],
          x: 0,
          opacity: 1,
        };

  const stageTransition =
    motionMode === 'walk'
      ? !arrived
        ? { duration: 2.2, ease: 'easeInOut' as const }
        : { duration: 3.4, repeat: Infinity, ease: 'easeInOut' as const }
      : { duration: 1.25, ease: [0.22, 1, 0.36, 1] as const };

  return (
    <div
      ref={containerRef}
      className="absolute inset-0 h-full w-full overflow-hidden bg-[#090D1A]"
    >
      {/* Full-bleed 1:1 cover box so artwork, candle flames, glow, and smoke transform as one rigid unit */}
      <motion.div
        onClick={handleCalibrateClick}
        initial={stageInitial}
        animate={stageAnimate}
        transition={stageTransition}
        onAnimationComplete={() => {
          if (motionMode === 'walk' && !arrivedRef.current) {
            arrivedRef.current = true;
            setArrived(true);
            onWalkArrive?.();
          }
        }}
        style={{
          position: 'absolute',
          width: cover.width,
          height: cover.height,
          left: cover.left,
          top: cover.top,
          transformOrigin: '50% 44%',
        }}
      >
        <img
          src={ASSETS.cakeWalk}
          alt="Munchkin walking forward holding Cookie's 24th birthday F1 cake"
          decoding="async"
          className="block h-full w-full select-none object-cover"
          draggable={false}
        />

        {/* Warm flickering candlelight glow over the "24" cake and Munchkin */}
        {flamesLit && (
          <motion.div
            aria-hidden="true"
            className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full"
            style={{
              left: '50%',
              top: '51.8%',
              width: cover.width * 0.34,
              height: cover.height * 0.26,
              background:
                'radial-gradient(circle, rgba(251, 191, 36, 0.34) 0%, rgba(249, 115, 22, 0.14) 44%, transparent 74%)',
              mixBlendMode: 'screen',
            }}
            animate={{
              opacity: [0.68, 0.96, 0.74, 0.92, 0.68],
              scale: [0.96, 1.06, 0.98, 1.04, 0.96],
            }}
            transition={{
              duration: blowIntensity > 0.25 ? 0.26 : 1.15,
              repeat: Infinity,
              ease: 'easeInOut',
            }}
          />
        )}

        {/* Candle Anchors: Flickering Flames (Scene 3) OR Extinguished Ember + Smoke Wisps (Scene 4) */}
        {CANDLE_ANCHORS.map((anchor, index) => (
          <div
            key={anchor.id}
            className="pointer-events-none absolute"
            style={{
              left: `${anchor.xPercent}%`,
              top: `${anchor.yPercent}%`,
              transform: `translate(-50%, -100%) scale(${artworkScale})`,
              transformOrigin: '50% 100%',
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
                <div className="absolute -top-3.5 h-11 w-11 rounded-full bg-amber-400/50 blur-[9px]" />
                {/* Outer orange-amber teardrop */}
                <svg
                  width="20"
                  height="28"
                  viewBox="0 0 18 26"
                  className="relative drop-shadow-[0_0_10px_rgba(251,191,36,0.95)]"
                >
                  <defs>
                    <linearGradient
                      id={`flameOuter-${anchor.id}`}
                      x1="50%"
                      y1="0%"
                      x2="50%"
                      y2="100%"
                    >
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
                  className="h-8 w-6 rounded-full blur-[2px]"
                  style={{
                    background:
                      'radial-gradient(ellipse at 50% 58%, rgba(23, 35, 66, 0.98) 58%, rgba(23, 35, 66, 0.8) 82%, transparent 100%)',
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
                      className="absolute bottom-1 rounded-full bg-slate-200/65 blur-[3px]"
                      style={{
                        width: 11 + wispIdx * 3,
                        height: 11 + wispIdx * 3,
                      }}
                      initial={{ opacity: 0, y: 0, x: 0, scale: 0.45 }}
                      animate={{
                        opacity: [0, 0.65, 0.36, 0],
                        y: [0, -26, -52, -80],
                        x:
                          index === 0
                            ? [0, -6 - wispIdx * 2, 5, -8]
                            : [0, 6 + wispIdx * 2, -5, 8],
                        scale: [0.45, 1.05, 1.65, 2.15],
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
      </motion.div>

      {/* Subtle top & bottom readability gradients that preserve Munchkin and the cake */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-28"
        style={{
          background:
            'linear-gradient(to bottom, rgba(9, 13, 26, 0.72) 0%, rgba(9, 13, 26, 0.25) 55%, transparent 100%)',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-56"
        style={{
          background:
            'linear-gradient(to top, rgba(9, 13, 26, 0.88) 0%, rgba(9, 13, 26, 0.42) 52%, transparent 100%)',
        }}
      />
    </div>
  );
}
