import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { ASSETS, CAKE_WALK_FRAMES } from '../assets';
import {
  CAKE_COVER_OBJECT_POSITION,
  CAKE_FRAME_CANDLE_ANCHORS,
  CAKE_IMAGE_ASPECT_RATIO,
  CELEBRATION_FRAME_INDEX,
} from '../data/cakeCalibration';
import type { CandleAnchor } from '../types/scenes';

interface CakeStageProps {
  /** 'walk' = Scene 3 animated 4-frame approach + gentle idle sway; 'celebrate' = Scene 4 static presentation frame */
  motionMode: 'walk' | 'celebrate';
  flamesLit: boolean;
  /** Live blow intensity 0..1 from microphone audio energy */
  blowIntensity?: number;
  /** Shows subtle extinguished wicks & rising smoke wisps once blown out */
  showSmoke?: boolean;
  /** Fires once the brief initial walk-in finishes so Scene 3 reveals the Blow into Mic card */
  onWalkArrive?: () => void;
  /** Enable ?calibrate=1 click-to-measure overlay in dev */
  calibrationMode?: boolean;
}

interface CoverBox {
  width: number;
  height: number;
  left: number;
  top: number;
}

const WALK_FRAME_INTERVAL_MS = 420;
const WALK_ARRIVE_DELAY_MS = 1650;

export function CakeStage({
  motionMode,
  flamesLit,
  blowIntensity = 0,
  showSmoke = false,
  onWalkArrive,
  calibrationMode: calibrationProp,
}: CakeStageProps) {
  const shouldReduceMotion = useReducedMotion();
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [stageSize, setStageSize] = useState({ width: 390, height: 844 });
  const [activeFrame, setActiveFrame] = useState<number>(
    motionMode === 'celebrate' ? CELEBRATION_FRAME_INDEX : 0,
  );
  const [calibratedAnchors, setCalibratedAnchors] = useState<
    readonly CandleAnchor[] | null
  >(null);
  const [calibNextIdx, setCalibNextIdx] = useState(0);

  const calibrationMode = useMemo(() => {
    if (calibrationProp !== undefined) return calibrationProp;
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('calibrate') === '1';
  }, [calibrationProp]);

  // Signal Scene 3 to reveal the "Blow into Mic" prompt after the opening walk-in beats
  useEffect(() => {
    if (motionMode !== 'walk' || !onWalkArrive) return;
    const delay = shouldReduceMotion ? 350 : WALK_ARRIVE_DELAY_MS;
    const id = window.setTimeout(onWalkArrive, delay);
    return () => window.clearTimeout(id);
  }, [motionMode, onWalkArrive, shouldReduceMotion]);

  useLayoutEffect(() => {
    const el = stageRef.current;
    if (!el) return;

    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setStageSize({ width: rect.width, height: rect.height });
      }
    };

    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Sequence cake-walk1..4 smoothly in Scene 3; lock to cake-walk4 in Scene 4 or reduced-motion mode
  useEffect(() => {
    if (motionMode !== 'walk' || shouldReduceMotion) {
      setActiveFrame(CELEBRATION_FRAME_INDEX);
      return;
    }

    setActiveFrame(0);
    const timer = window.setInterval(() => {
      setActiveFrame((prev) => (prev + 1) % CAKE_WALK_FRAMES.length);
    }, WALK_FRAME_INTERVAL_MS);

    return () => window.clearInterval(timer);
  }, [motionMode, shouldReduceMotion]);

  // Exact object-cover rectangle for the 1:1 cake artwork inside the full-bleed viewport
  const coverBox: CoverBox = useMemo(() => {
    const { width: vw, height: vh } = stageSize;
    const viewportRatio = vw / Math.max(1, vh);
    const imgRatio = CAKE_IMAGE_ASPECT_RATIO;

    let width: number;
    let height: number;
    if (viewportRatio > imgRatio) {
      width = vw;
      height = vw / imgRatio;
    } else {
      height = vh;
      width = vh * imgRatio;
    }

    const left = (vw - width) * CAKE_COVER_OBJECT_POSITION.x;
    const top = (vh - height) * CAKE_COVER_OBJECT_POSITION.y;
    return { width, height, left, top };
  }, [stageSize]);

  const frameAnchors =
    calibratedAnchors ??
    CAKE_FRAME_CANDLE_ANCHORS[activeFrame] ??
    CAKE_FRAME_CANDLE_ANCHORS[CELEBRATION_FRAME_INDEX];

  // Center point between the "2" and "4" candle wicks for the warm radial candlelight glow
  const candleCenter = useMemo(() => {
    const avgX =
      frameAnchors.reduce((sum, a) => sum + a.xPercent, 0) / frameAnchors.length;
    const avgY =
      frameAnchors.reduce((sum, a) => sum + a.yPercent, 0) / frameAnchors.length;
    return { xPercent: avgX, yPercent: avgY };
  }, [frameAnchors]);

  const handleCalibrateClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!calibrationMode) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const xPercent = Number((((e.clientX - rect.left) / rect.width) * 100).toFixed(1));
    const yPercent = Number((((e.clientY - rect.top) / rect.height) * 100).toFixed(1));
    const base = calibratedAnchors ?? CAKE_FRAME_CANDLE_ANCHORS[activeFrame];
    const next = base.map((anchor, idx) =>
      idx === calibNextIdx ? { ...anchor, xPercent, yPercent } : anchor,
    );
    setCalibratedAnchors(next);
    setCalibNextIdx((prev) => (prev + 1) % next.length);
    console.info(
      `[CakeStage ?calibrate=1 frame=${activeFrame}] Updated candle "${base[calibNextIdx].id}" ->`,
      next,
    );
  };

  // Scale flame dimensions proportionally to the rendered 1:1 artwork box
  const flameScale = Math.max(0.76, Math.min(1.18, coverBox.height / 844));
  const clampedBlow = Math.max(0, Math.min(1, blowIntensity));

  return (
    <div
      ref={stageRef}
      className="pointer-events-none absolute inset-0 overflow-hidden bg-[#060913]"
    >
      {/* Animated full-bleed camera rig — artwork + candle anchors move as one unit */}
      <motion.div
        className="absolute inset-0 will-change-transform"
        initial={
          motionMode === 'walk' && !shouldReduceMotion
            ? { scale: 1.0, y: 12 }
            : { scale: 1.045, y: 0 }
        }
        animate={
          shouldReduceMotion
            ? { scale: 1.045, y: 0, rotate: 0 }
            : motionMode === 'walk'
              ? {
                  scale: [1.0, 1.055, 1.048, 1.058, 1.05],
                  y: [12, -2, 2, -2, 0],
                  rotate: [0, -0.35, 0.35, -0.25, 0],
                }
              : {
                  scale: [1.05, 1.068, 1.05],
                  y: [0, -5, 0],
                  rotate: 0,
                }
        }
        transition={
          motionMode === 'walk'
            ? {
                scale: { duration: 2.8, ease: [0.22, 1, 0.36, 1] },
                y: {
                  duration: 2.2,
                  repeat: Infinity,
                  repeatType: 'mirror',
                  ease: 'easeInOut',
                },
                rotate: {
                  duration: 2.6,
                  repeat: Infinity,
                  repeatType: 'mirror',
                  ease: 'easeInOut',
                },
              }
            : {
                duration: 2.6,
                repeat: Infinity,
                ease: 'easeInOut',
              }
        }
      >
        {/* Exact 1:1 coordinate frame matching the preloaded cake-walk1..4 frames */}
        <div
          onClick={calibrationMode ? handleCalibrateClick : undefined}
          className={calibrationMode ? 'pointer-events-auto absolute' : 'absolute'}
          style={{
            width: `${coverBox.width}px`,
            height: `${coverBox.height}px`,
            left: `${coverBox.left}px`,
            top: `${coverBox.top}px`,
          }}
        >
          {/* Preloaded 4-frame sequence stacked for flicker-free crossfade */}
          {ASSETS.cakeWalkFrames.map((frameSrc, idx) => {
            const isActive = idx === activeFrame;
            return (
              <img
                key={frameSrc}
                src={frameSrc}
                alt={
                  idx === activeFrame
                    ? 'Munchkin walking toward Cookie carrying a glowing Formula 1 24 birthday cake'
                    : ''
                }
                aria-hidden={!isActive}
                draggable={false}
                decoding="async"
                loading="eager"
                className="absolute inset-0 h-full w-full select-none object-cover transition-opacity duration-[220ms] ease-in-out will-change-[opacity]"
                style={{
                  opacity: isActive ? 1 : 0,
                  zIndex: isActive ? 2 : 1,
                }}
              />
            );
          })}

          {/* Warm golden candlelight glow radiating from the "24" candles */}
          {flamesLit && (
            <motion.div
              aria-hidden="true"
              className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full transition-[left,top] duration-200 ease-out"
              style={{
                left: `${candleCenter.xPercent}%`,
                top: `${candleCenter.yPercent}%`,
                width: `${230 * flameScale}px`,
                height: `${230 * flameScale}px`,
                zIndex: 6,
                background:
                  'radial-gradient(circle, rgba(255, 224, 128, 0.34) 0%, rgba(255, 168, 52, 0.16) 42%, transparent 72%)',
              }}
              animate={
                shouldReduceMotion
                  ? { opacity: 0.85, scale: 1 }
                  : {
                      opacity: [
                        0.72 - clampedBlow * 0.28,
                        0.96 - clampedBlow * 0.24,
                        0.78 - clampedBlow * 0.28,
                      ],
                      scale: [
                        0.95 - clampedBlow * 0.1,
                        1.08 - clampedBlow * 0.12,
                        0.97 - clampedBlow * 0.1,
                      ],
                    }
              }
              transition={{ duration: 0.72, repeat: Infinity, ease: 'easeInOut' }}
            />
          )}

          {/* Individual Candle Flames & Post-Blow Smoke locked to per-frame wicks */}
          {frameAnchors.map((candle, idx) => (
            <div
              key={candle.id}
              className="pointer-events-none absolute -translate-x-1/2 -translate-y-full transition-[left,top] duration-200 ease-out"
              style={{
                left: `${candle.xPercent}%`,
                top: `${candle.yPercent}%`,
                zIndex: 8,
              }}
            >
              {flamesLit ? (
                <div
                  className="relative flex flex-col items-center"
                  style={{
                    transform: `scale(${flameScale})`,
                    transformOrigin: 'bottom center',
                  }}
                >
                  {/* Soft ambient flame halo */}
                  <div
                    className="absolute -top-4 h-12 w-12 rounded-full blur-md"
                    style={{
                      background:
                        'radial-gradient(circle, rgba(255,222,122,0.58) 0%, rgba(255,134,36,0.16) 58%, transparent 75%)',
                    }}
                  />

                  {/* Flickering tear-drop outer flame leaning away from breath */}
                  <motion.div
                    className="relative h-7 w-4 origin-bottom rounded-t-full rounded-b-[55%]"
                    style={{
                      background:
                        'radial-gradient(ellipse at 50% 72%, #FFFFFF 0%, #FEF08A 34%, #F97316 74%, rgba(225,6,0,0.6) 100%)',
                      boxShadow:
                        '0 0 12px rgba(250, 204, 21, 0.9), 0 0 24px rgba(249, 115, 22, 0.55)',
                    }}
                    animate={
                      shouldReduceMotion
                        ? { scaleY: 1, scaleX: 1, skewX: 0 }
                        : {
                            scaleY: [
                              1 - clampedBlow * 0.42,
                              1.14 - clampedBlow * 0.46,
                              0.94 - clampedBlow * 0.4,
                              1.08 - clampedBlow * 0.44,
                            ],
                            scaleX: [
                              1 + clampedBlow * 0.14,
                              0.92 + clampedBlow * 0.16,
                              1.06 + clampedBlow * 0.18,
                              0.96 + clampedBlow * 0.14,
                            ],
                            skewX: [
                              -3 + clampedBlow * (idx === 0 ? 20 : 26),
                              4 + clampedBlow * (idx === 0 ? 30 : 34),
                              -4 + clampedBlow * (idx === 0 ? 22 : 28),
                            ],
                            rotate: [
                              -2 + clampedBlow * 16,
                              3 + clampedBlow * 22,
                              -2 + clampedBlow * 16,
                            ],
                          }
                    }
                    transition={{
                      duration: Math.max(0.11, 0.36 - clampedBlow * 0.22),
                      repeat: Infinity,
                      repeatType: 'mirror',
                      ease: 'easeInOut',
                      delay: idx * 0.08,
                    }}
                  >
                    {/* Hot white-blue inner core */}
                    <div className="absolute bottom-1 left-1/2 h-3.5 w-1.5 -translate-x-1/2 rounded-full bg-white/95 blur-[0.4px]" />
                  </motion.div>

                  {/* Tiny wick */}
                  <div className="-mt-0.5 h-1.5 w-[2px] rounded-full bg-[#3A2416]" />
                </div>
              ) : (
                <div
                  className="relative flex flex-col items-center"
                  style={{
                    transform: `scale(${flameScale})`,
                    transformOrigin: 'bottom center',
                  }}
                >
                  {/* Darkened extinguished wick + faint cooling ember */}
                  <div className="h-2 w-[2.5px] rounded-full bg-[#1C1410] shadow-[0_0_4px_rgba(0,0,0,0.7)]" />
                  <motion.div
                    initial={{ opacity: 0.9, scale: 1 }}
                    animate={{ opacity: 0, scale: 0.5 }}
                    transition={{ duration: 1.8, ease: 'easeOut' }}
                    className="-mt-2 h-1.5 w-1.5 rounded-full bg-orange-400 blur-[0.8px]"
                  />

                  {/* Delicate rising smoke wisps */}
                  {showSmoke && !shouldReduceMotion && (
                    <div className="absolute bottom-2 left-1/2 -translate-x-1/2">
                      {[0, 1, 2].map((wisp) => (
                        <motion.div
                          key={wisp}
                          initial={{
                            opacity: 0,
                            y: 0,
                            x: 0,
                            scale: 0.55,
                          }}
                          animate={{
                            opacity: [0, 0.55, 0.32, 0],
                            y: [-2, -32 - wisp * 10, -72 - wisp * 16],
                            x: [
                              0,
                              (idx === 0 ? -7 : 7) + wisp * 4,
                              (idx === 0 ? 9 : -8) + wisp * 3,
                            ],
                            scale: [0.55, 1.35, 2.25],
                          }}
                          transition={{
                            duration: 2.3 + wisp * 0.45,
                            delay: wisp * 0.36 + idx * 0.14,
                            repeat: Infinity,
                            repeatDelay: 0.7,
                            ease: 'easeOut',
                          }}
                          className="absolute bottom-0 left-1/2 h-4 w-4 -translate-x-1/2 rounded-full bg-slate-200/55 blur-[3.5px]"
                        />
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}

          {/* Optional ?calibrate=1 HUD */}
          {calibrationMode && (
            <div className="pointer-events-none absolute top-3 left-3 z-20 rounded-lg border border-[#FACC15]/70 bg-black/80 px-2.5 py-1.5 font-telemetry text-[10px] text-[#FEF08A]">
              CALIBRATE F{activeFrame} — Click wick &ldquo;{frameAnchors[calibNextIdx].id}&rdquo;
              <br />
              {frameAnchors.map((a) => `${a.id}:(${a.xPercent}%,${a.yPercent}%)`).join(' ')}
            </div>
          )}
        </div>
      </motion.div>

      {/* Subtle top & bottom readability vignettes so HUD floats cleanly over full-bleed art */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-[#060913]/80 via-[#060913]/30 to-transparent"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-[#060913]/85 via-[#060913]/35 to-transparent"
      />
    </div>
  );
}
