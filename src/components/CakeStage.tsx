import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { ASSETS, CAKE_WALK_FRAMES } from '../assets';
import { audioEngine } from '../audio';
import {
  CAKE_COVER_OBJECT_POSITION,
  CAKE_FRAME_CANDLE_ANCHORS,
  CAKE_FRAME_FLAME_COVERS,
  CAKE_IMAGE_ASPECT_RATIO,
  CELEBRATION_FRAME_INDEX,
  type FlameCoverPatch,
} from '../data/cakeCalibration';
import type { CandleAnchor } from '../types/scenes';

interface CakeStageProps {
  /** 'walk' = Scene 3 one-shot 4-frame approach; 'celebrate' = Scene 4 static presentation frame */
  motionMode: 'walk' | 'celebrate';
  flamesLit: boolean;
  /** Live blow intensity 0..1 from microphone / tap blow */
  blowIntensity?: number;
  /** Sustained blow progress 0..1 — flames bend harder as it fills */
  blowProgress?: number;
  /** Shows rising smoke wisps only once blown out */
  showSmoke?: boolean;
  /** Fires once the walk finishes on cake-walk4 */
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

/** Natural walking pace with overlapping ease-in-out crossfade (no snap/dip) */
const WALK_FRAME_INTERVAL_MS = 820;
const WALK_CROSSFADE_MS = 480;

function lerpAnchors(
  from: readonly CandleAnchor[],
  to: readonly CandleAnchor[],
  t: number,
): CandleAnchor[] {
  return to.map((a, i) => {
    const prev = from[i] ?? a;
    return {
      id: a.id,
      xPercent: prev.xPercent + (a.xPercent - prev.xPercent) * t,
      yPercent: prev.yPercent + (a.yPercent - prev.yPercent) * t,
    };
  });
}

function lerpCovers(
  from: readonly FlameCoverPatch[],
  to: readonly FlameCoverPatch[],
  t: number,
): FlameCoverPatch[] {
  return to.map((a, i) => {
    const prev = from[i] ?? a;
    return {
      ...a,
      xPercent: prev.xPercent + (a.xPercent - prev.xPercent) * t,
      yPercent: prev.yPercent + (a.yPercent - prev.yPercent) * t,
      widthPercent: prev.widthPercent + (a.widthPercent - prev.widthPercent) * t,
      heightPercent: prev.heightPercent + (a.heightPercent - prev.heightPercent) * t,
    };
  });
}

function preloadImages(urls: readonly string[]): Promise<void> {
  return Promise.all(
    urls.map(
      (src) =>
        new Promise<void>((resolve) => {
          const img = new Image();
          img.decoding = 'async';
          img.onload = () => {
            if (typeof img.decode === 'function') {
              void img.decode().then(() => resolve()).catch(() => resolve());
            } else {
              resolve();
            }
          };
          img.onerror = () => resolve();
          img.src = src;
        }),
    ),
  ).then(() => undefined);
}

export function CakeStage({
  motionMode,
  flamesLit,
  blowIntensity = 0,
  blowProgress = 0,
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
  const [framesReady, setFramesReady] = useState(motionMode !== 'walk');
  const [calibratedAnchors, setCalibratedAnchors] = useState<
    readonly CandleAnchor[] | null
  >(null);
  const [calibNextIdx, setCalibNextIdx] = useState(0);
  const initialAnchors =
    CAKE_FRAME_CANDLE_ANCHORS[
      motionMode === 'celebrate' ? CELEBRATION_FRAME_INDEX : 0
    ];
  const [displayAnchors, setDisplayAnchors] = useState<readonly CandleAnchor[]>(
    () => initialAnchors.map((a) => ({ ...a })),
  );
  const [displayCovers, setDisplayCovers] = useState<readonly FlameCoverPatch[]>(
    () =>
      CAKE_FRAME_FLAME_COVERS[
        motionMode === 'celebrate' ? CELEBRATION_FRAME_INDEX : 0
      ].map((c) => ({ ...c })),
  );
  const displayAnchorsRef = useRef<readonly CandleAnchor[]>(displayAnchors);
  const displayCoversRef = useRef<readonly FlameCoverPatch[]>(displayCovers);
  const arrivedRef = useRef(false);
  const birthdayPlayedRef = useRef(false);
  const onWalkArriveRef = useRef(onWalkArrive);
  onWalkArriveRef.current = onWalkArrive;

  const calibrationMode = useMemo(() => {
    if (calibrationProp !== undefined) return calibrationProp;
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('calibrate') === '1';
  }, [calibrationProp]);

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

  // Preload + decode all 4 walk frames before starting the sequence
  useEffect(() => {
    if (motionMode !== 'walk') {
      setFramesReady(true);
      return;
    }
    let cancelled = false;
    setFramesReady(false);
    void preloadImages(CAKE_WALK_FRAMES).then(() => {
      if (!cancelled) setFramesReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, [motionMode]);

  // One-shot cake-walk1 → 2 → 3 → 4, then stay on frame 4 (no loop).
  useEffect(() => {
    arrivedRef.current = false;
    birthdayPlayedRef.current = false;

    const finishWalk = () => {
      setActiveFrame(CELEBRATION_FRAME_INDEX);
      if (!arrivedRef.current) {
        arrivedRef.current = true;
        onWalkArriveRef.current?.();
        if (!birthdayPlayedRef.current) {
          birthdayPlayedRef.current = true;
          audioEngine.playBirthdayWarmth();
        }
      }
    };

    if (motionMode !== 'walk') {
      setActiveFrame(CELEBRATION_FRAME_INDEX);
      return;
    }

    if (!framesReady) return;

    if (shouldReduceMotion) {
      const id = window.setTimeout(finishWalk, 80);
      return () => window.clearTimeout(id);
    }

    setActiveFrame(0);
    audioEngine.playSparkle();

    let frame = 0;
    const timer = window.setInterval(() => {
      frame += 1;
      if (frame >= CAKE_WALK_FRAMES.length - 1) {
        window.clearInterval(timer);
        finishWalk();
        return;
      }
      setActiveFrame(frame);
      audioEngine.playSparkle();
    }, WALK_FRAME_INTERVAL_MS);

    return () => window.clearInterval(timer);
  }, [motionMode, shouldReduceMotion, framesReady]);

  // Interpolate wick anchors + flame cover patches across walk crossfades
  useEffect(() => {
    const targetAnchors =
      calibratedAnchors ??
      CAKE_FRAME_CANDLE_ANCHORS[activeFrame] ??
      CAKE_FRAME_CANDLE_ANCHORS[CELEBRATION_FRAME_INDEX];
    const targetCovers =
      CAKE_FRAME_FLAME_COVERS[activeFrame] ??
      CAKE_FRAME_FLAME_COVERS[CELEBRATION_FRAME_INDEX];

    if (shouldReduceMotion) {
      const nextA = targetAnchors.map((a) => ({ ...a }));
      const nextC = targetCovers.map((c) => ({ ...c }));
      displayAnchorsRef.current = nextA;
      displayCoversRef.current = nextC;
      setDisplayAnchors(nextA);
      setDisplayCovers(nextC);
      return;
    }

    const fromA = displayAnchorsRef.current;
    const fromC = displayCoversRef.current;
    const start = performance.now();
    const dur = WALK_CROSSFADE_MS;
    let raf = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / dur);
      const e = t * t * (3 - 2 * t);
      const nextA = lerpAnchors(fromA, targetAnchors, e);
      const nextC = lerpCovers(fromC, targetCovers, e);
      displayAnchorsRef.current = nextA;
      displayCoversRef.current = nextC;
      setDisplayAnchors(nextA);
      setDisplayCovers(nextC);
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [activeFrame, calibratedAnchors, shouldReduceMotion]);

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

  const frameAnchors = displayAnchors;

  const candleCenter = useMemo(() => {
    const avgX =
      frameAnchors.reduce((sum, a) => sum + a.xPercent, 0) /
      Math.max(1, frameAnchors.length);
    const avgY =
      frameAnchors.reduce((sum, a) => sum + a.yPercent, 0) /
      Math.max(1, frameAnchors.length);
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

  const flameScale = Math.max(0.76, Math.min(1.18, coverBox.height / 844));
  const clampedBlow = Math.max(0, Math.min(1, blowIntensity));
  const clampedProgress = Math.max(0, Math.min(1, blowProgress));
  const air = Math.max(clampedBlow, clampedProgress * 0.85);
  const crossfadeMs = shouldReduceMotion ? 60 : WALK_CROSSFADE_MS;

  return (
    <div
      ref={stageRef}
      className="pointer-events-none absolute inset-0 overflow-hidden bg-[#060913]"
    >
      <motion.div
        className="absolute inset-0 will-change-transform"
        initial={
          motionMode === 'walk' && !shouldReduceMotion
            ? { scale: 1.0, y: 10 }
            : { scale: 1.045, y: 0 }
        }
        animate={
          shouldReduceMotion
            ? { scale: 1.045, y: 0 }
            : motionMode === 'walk'
              ? { scale: 1.05, y: 0 }
              : {
                  scale: [1.05, 1.062, 1.05],
                  y: [0, -4, 0],
                }
        }
        transition={
          motionMode === 'walk'
            ? { duration: 3.2, ease: [0.22, 1, 0.36, 1] }
            : { duration: 2.8, repeat: Infinity, ease: 'easeInOut' }
        }
      >
        {/* Single character/stage wrapper — all frames + flames share this box */}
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
          {/* Stacked absolute walk frames with overlapping opacity crossfade */}
          {ASSETS.cakeWalkFrames.map((frameSrc, idx) => {
            const isActive = idx === activeFrame;
            return (
              <img
                key={frameSrc}
                src={frameSrc}
                alt={
                  isActive
                    ? 'Munchkin walking toward Cookie carrying a glowing Formula 1 24 birthday cake'
                    : ''
                }
                aria-hidden={!isActive}
                draggable={false}
                decoding="async"
                loading="eager"
                fetchPriority={idx === 0 ? 'high' : 'auto'}
                className="absolute inset-0 h-full w-full select-none object-cover will-change-[opacity]"
                style={{
                  opacity: isActive ? 1 : 0,
                  zIndex: isActive ? 2 : 1,
                  transition: `opacity ${crossfadeMs}ms ease-in-out`,
                }}
              />
            );
          })}

          {/* Soft patches hide baked painted flames + smoke (always on; no double/ghost) */}
          {displayCovers.map((patch) => (
            <div
              key={patch.id}
              data-flame-cover={patch.id}
              aria-hidden="true"
              className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2"
              style={{
                left: `${patch.xPercent}%`,
                top: `${patch.yPercent}%`,
                width: `${patch.widthPercent}%`,
                height: `${patch.heightPercent}%`,
                zIndex: 5,
                background: patch.gradient,
                filter: 'blur(0.85px)',
              }}
            />
          ))}

          {/* Warm golden candlelight glow — only while lit */}
          {flamesLit && (
            <motion.div
              aria-hidden="true"
              className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full"
              style={{
                left: `${candleCenter.xPercent}%`,
                top: `${candleCenter.yPercent}%`,
                width: `${240 * flameScale}px`,
                height: `${240 * flameScale}px`,
                zIndex: 6,
                background:
                  'radial-gradient(circle, rgba(255, 224, 128, 0.38) 0%, rgba(255, 168, 52, 0.18) 42%, transparent 72%)',
              }}
              animate={
                shouldReduceMotion
                  ? { opacity: 0.85, scale: 1 }
                  : {
                      opacity: [
                        0.7 - air * 0.22,
                        0.98 - air * 0.18,
                        0.76 - air * 0.22,
                      ],
                      scale: [0.94 - air * 0.08, 1.1 - air * 0.1, 0.97 - air * 0.08],
                    }
              }
              transition={{ duration: 0.65, repeat: Infinity, ease: 'easeInOut' }}
            />
          )}

          {/* Persistent flame mounts (percentage of image box; lerp with walk) */}
          {frameAnchors.map((candle, idx) => (
            <div
              key={candle.id}
              className="pointer-events-none absolute -translate-x-1/2 -translate-y-full will-change-transform"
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
                  <motion.div
                    aria-hidden="true"
                    className="absolute -top-5 h-14 w-14 rounded-full blur-md"
                    style={{
                      background:
                        'radial-gradient(circle, rgba(255,222,122,0.62) 0%, rgba(255,134,36,0.18) 55%, transparent 75%)',
                    }}
                    animate={
                      shouldReduceMotion
                        ? { opacity: 0.8 }
                        : { opacity: [0.55, 0.95, 0.65], scale: [0.92, 1.08, 0.96] }
                    }
                    transition={{
                      duration: 0.7 - air * 0.25,
                      repeat: Infinity,
                      ease: 'easeInOut',
                      delay: idx * 0.07,
                    }}
                  />

                  <motion.div
                    className="relative origin-bottom"
                    animate={
                      shouldReduceMotion
                        ? { rotate: 0, skewX: 0 }
                        : {
                            rotate: [
                              -2 + air * 14,
                              3 + air * 20,
                              -3 + air * 16,
                              2 + air * 18,
                            ],
                            skewX: [
                              -2 + air * (idx === 0 ? 18 : 24),
                              4 + air * (idx === 0 ? 26 : 32),
                              -3 + air * (idx === 0 ? 20 : 26),
                            ],
                          }
                    }
                    transition={{
                      duration: Math.max(0.12, 0.42 - air * 0.24),
                      repeat: Infinity,
                      repeatType: 'mirror',
                      ease: 'easeInOut',
                      delay: idx * 0.09,
                    }}
                  >
                    <motion.div
                      className="relative h-8 w-[18px] origin-bottom rounded-t-full rounded-b-[55%]"
                      style={{
                        background:
                          'radial-gradient(ellipse at 50% 78%, rgba(255,180,60,0.95) 0%, #F97316 55%, rgba(225,6,0,0.75) 100%)',
                        boxShadow:
                          '0 0 14px rgba(250, 204, 21, 0.85), 0 0 28px rgba(249, 115, 22, 0.5)',
                      }}
                      animate={
                        shouldReduceMotion
                          ? { scaleY: 1, scaleX: 1 }
                          : {
                              scaleY: [
                                1 - air * 0.38,
                                1.16 - air * 0.42,
                                0.92 - air * 0.36,
                                1.1 - air * 0.4,
                              ],
                              scaleX: [
                                1 + air * 0.16,
                                0.9 + air * 0.18,
                                1.08 + air * 0.2,
                                0.94 + air * 0.16,
                              ],
                            }
                      }
                      transition={{
                        duration: Math.max(0.1, 0.34 - air * 0.2),
                        repeat: Infinity,
                        repeatType: 'mirror',
                        ease: 'easeInOut',
                      }}
                    >
                      <div
                        className="absolute bottom-[3px] left-1/2 h-5 w-[10px] -translate-x-1/2 rounded-t-full rounded-b-[50%]"
                        style={{
                          background:
                            'radial-gradient(ellipse at 50% 70%, #FEF08A 0%, #FDBA74 60%, transparent 100%)',
                        }}
                      />
                      <motion.div
                        className="absolute bottom-[5px] left-1/2 h-3.5 w-[5px] -translate-x-1/2 rounded-full bg-white/95 blur-[0.3px]"
                        animate={
                          shouldReduceMotion
                            ? { opacity: 1 }
                            : { opacity: [0.75, 1, 0.85], scaleY: [0.9, 1.12, 0.95] }
                        }
                        transition={{
                          duration: 0.28,
                          repeat: Infinity,
                          ease: 'easeInOut',
                        }}
                      />
                    </motion.div>
                  </motion.div>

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
                  {/* Extinguished wick only — no ember flash */}
                  <div className="h-2 w-[2.5px] rounded-full bg-[#1C1410]" />

                  {/* Animated smoke ONLY after blow-out */}
                  {showSmoke && (
                    <div className="pointer-events-none absolute bottom-2 left-1/2 -translate-x-1/2">
                      {(shouldReduceMotion ? [0] : [0, 1, 2]).map((wisp) => (
                        <motion.div
                          key={wisp}
                          initial={{ opacity: 0, y: 0, x: 0, scale: 0.45 }}
                          animate={{
                            opacity: [0, 0.5, 0.28, 0],
                            y: [-2, -36 - wisp * 12, -78 - wisp * 18],
                            x: [
                              0,
                              (idx === 0 ? -8 : 8) + wisp * 5,
                              (idx === 0 ? 10 : -10) + wisp * 3,
                            ],
                            scale: [0.45, 1.4, 2.4],
                            rotate: [0, idx === 0 ? -18 : 18, idx === 0 ? 10 : -12],
                          }}
                          transition={{
                            duration: 2.5 + wisp * 0.4,
                            delay: wisp * 0.32 + idx * 0.12,
                            repeat: Infinity,
                            repeatDelay: 0.55,
                            ease: 'easeOut',
                          }}
                          className="absolute bottom-0 left-1/2 h-5 w-5 -translate-x-1/2 rounded-full bg-slate-200/50 blur-[3.5px]"
                        />
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}

          {calibrationMode && (
            <div className="pointer-events-none absolute top-3 left-3 z-20 rounded-lg border border-[#FACC15]/70 bg-black/80 px-2.5 py-1.5 font-telemetry text-[10px] text-[#FEF08A]">
              CALIBRATE F{activeFrame} — Click wick &ldquo;{frameAnchors[calibNextIdx].id}&rdquo;
              <br />
              {frameAnchors.map((a) => `${a.id}:(${a.xPercent}%,${a.yPercent}%)`).join(' ')}
            </div>
          )}
        </div>
      </motion.div>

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
