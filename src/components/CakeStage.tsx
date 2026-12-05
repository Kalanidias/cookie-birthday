import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { ASSETS, CAKE_WALK_FRAMES } from '../assets';
import { audioEngine } from '../audio';
import {
  CAKE_BLOWN_OUT_ANCHORS,
  CAKE_COVER_OBJECT_POSITION,
  CAKE_FRAME_CANDLE_ANCHORS,
  CAKE_FRAME_FLAME_COVERS,
  CAKE_FRAME_REGISTRATION,
  CAKE_IMAGE_ASPECT_RATIO,
  CELEBRATION_FRAME_INDEX,
  type FlameCoverPatch,
} from '../data/cakeCalibration';
import type { CandleAnchor } from '../types/scenes';

interface CakeStageProps {
  /** 'walk' = Scene 3 one-shot 4-frame approach; 'celebrate' = Scene 4 static blown-out */
  motionMode: 'walk' | 'celebrate';
  flamesLit: boolean;
  /** Live blow intensity 0..1 from microphone / tap blow */
  blowIntensity?: number;
  /** Sustained blow progress 0..1 — flames bend harder as it fills */
  blowProgress?: number;
  /** Shows rising smoke wisps + blown-out image once candles are out */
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

/** Continuous walk 1→4 over this duration (stop on frame 4) */
const WALK_TOTAL_MS = 3400;
const WALK_SEGMENTS = CAKE_WALK_FRAMES.length - 1; // 3 blends across 4 frames
const BLOWN_CROSSFADE_MS = 520;

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

/** Hold each pose, then ease-blend only in the last portion of the segment */
const WALK_BLEND_START = 0.58;

function segmentBlend(local: number): number {
  const t = Math.max(0, Math.min(1, local));
  if (t <= WALK_BLEND_START) return 0;
  return easeInOutCubic((t - WALK_BLEND_START) / (1 - WALK_BLEND_START));
}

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

/** Registered per-frame wick tips — Y stays ~constant; X eases with cake depth */
function sampleWalkAnchors(progress: number): CandleAnchor[] {
  const p = Math.max(0, Math.min(1, progress));
  const f = p * WALK_SEGMENTS;
  const i0 = Math.min(WALK_SEGMENTS, Math.floor(f));
  const i1 = Math.min(WALK_SEGMENTS, i0 + 1);
  const local = segmentBlend(f - i0);
  return lerpAnchors(
    CAKE_FRAME_CANDLE_ANCHORS[i0],
    CAKE_FRAME_CANDLE_ANCHORS[i1],
    local,
  );
}

function sampleWalkCovers(progress: number): FlameCoverPatch[] {
  const p = Math.max(0, Math.min(1, progress));
  const f = p * WALK_SEGMENTS;
  const i0 = Math.min(WALK_SEGMENTS, Math.floor(f));
  const i1 = Math.min(WALK_SEGMENTS, i0 + 1);
  const local = segmentBlend(f - i0);
  return lerpCovers(
    CAKE_FRAME_FLAME_COVERS[i0],
    CAKE_FRAME_FLAME_COVERS[i1],
    local,
  );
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
  const [walkProgress, setWalkProgress] = useState(
    motionMode === 'celebrate' ? 1 : 0,
  );
  const [framesReady, setFramesReady] = useState(motionMode !== 'walk');
  const [calibratedAnchors, setCalibratedAnchors] = useState<
    readonly CandleAnchor[] | null
  >(null);
  const [calibNextIdx, setCalibNextIdx] = useState(0);
  const [sparkleBurst, setSparkleBurst] = useState(false);
  const showBlownOut = showSmoke || motionMode === 'celebrate' || !flamesLit;

  const arrivedRef = useRef(false);
  const birthdayPlayedRef = useRef(false);
  const prevSmokeRef = useRef(false);
  const onWalkArriveRef = useRef(onWalkArrive);
  onWalkArriveRef.current = onWalkArrive;

  // Per-frame registered wick tips (interpolated) — sit on the "2"/"4" candles
  const displayAnchors = useMemo(() => {
    if (calibratedAnchors) return calibratedAnchors;
    if (showBlownOut) return CAKE_BLOWN_OUT_ANCHORS.map((a) => ({ ...a }));
    return sampleWalkAnchors(walkProgress);
  }, [calibratedAnchors, showBlownOut, walkProgress]);

  const displayCovers = useMemo(
    () => sampleWalkCovers(walkProgress),
    [walkProgress],
  );

  // Keep stage transform constant during walk so registered wick screen position
  // does not drift from a zoom/pan tween (body motion lives in the frame blend).
  const walkStageTween = useMemo(
    () => ({
      scale: 1.045,
      y: 0,
    }),
    [],
  );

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

  // Preload walk frames + blown-out
  useEffect(() => {
    let cancelled = false;
    setFramesReady(false);
    void preloadImages([...CAKE_WALK_FRAMES, ASSETS.cakeBlownOut]).then(() => {
      if (!cancelled) setFramesReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Continuous one-shot walk 1→2→3→4 (progress 0..1), then hold on frame 4.
  useEffect(() => {
    arrivedRef.current = false;
    birthdayPlayedRef.current = false;

    const finishWalk = () => {
      setWalkProgress(1);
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
      setWalkProgress(1);
      return;
    }

    if (!framesReady) return;

    if (shouldReduceMotion) {
      const id = window.setTimeout(finishWalk, 80);
      return () => window.clearTimeout(id);
    }

    setWalkProgress(0);
    audioEngine.playSparkle();
    const start = performance.now();
    let lastChimeSeg = -1;
    let raf = 0;
    const tick = (now: number) => {
      // Linear timeline; local easeInOutCubic applied in sampleWalk*/frameOpacities
      const raw = Math.min(1, (now - start) / WALK_TOTAL_MS);
      setWalkProgress(raw);
      const seg = Math.min(WALK_SEGMENTS - 1, Math.floor(raw * WALK_SEGMENTS));
      if (seg !== lastChimeSeg && seg > 0) {
        lastChimeSeg = seg;
        audioEngine.playSparkle();
      }
      if (raw < 1) {
        raf = requestAnimationFrame(tick);
      } else {
        finishWalk();
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [motionMode, shouldReduceMotion, framesReady]);

  // Sparkle burst once when candles extinguish
  useEffect(() => {
    if (showSmoke && !prevSmokeRef.current) {
      setSparkleBurst(true);
      audioEngine.playSparkle();
      const id = window.setTimeout(() => setSparkleBurst(false), 1400);
      prevSmokeRef.current = true;
      return () => window.clearTimeout(id);
    }
    if (!showSmoke) prevSmokeRef.current = false;
  }, [showSmoke]);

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
    const frameIdx = Math.min(
      WALK_SEGMENTS,
      Math.round(walkProgress * WALK_SEGMENTS),
    );
    const base =
      calibratedAnchors ??
      (showBlownOut
        ? CAKE_BLOWN_OUT_ANCHORS
        : CAKE_FRAME_CANDLE_ANCHORS[frameIdx]);
    const next = base.map((anchor, idx) =>
      idx === calibNextIdx ? { ...anchor, xPercent, yPercent } : anchor,
    );
    setCalibratedAnchors(next);
    setCalibNextIdx((prev) => (prev + 1) % next.length);
    console.info(
      `[CakeStage ?calibrate=1 frame=${showBlownOut ? 'blown' : frameIdx}] Updated candle "${base[calibNextIdx].id}" ->`,
      next,
    );
  };

  const flameScale = Math.max(0.76, Math.min(1.18, coverBox.height / 844));
  const clampedBlow = Math.max(0, Math.min(1, blowIntensity));
  const clampedProgress = Math.max(0, Math.min(1, blowProgress));
  const air = Math.max(clampedBlow, clampedProgress * 0.85);
  const blownFadeMs = shouldReduceMotion ? 0 : BLOWN_CROSSFADE_MS;
  const showWalkLayers = motionMode === 'walk' && !showBlownOut;
  // While extinguishing: keep walk4 visible under blown-out during crossfade
  const showWalkUnderBlown = motionMode === 'walk' && showBlownOut;

  /** Continuous crossfade weights for frames 0..3 from walkProgress */
  const frameOpacities = useMemo(() => {
    if (!showWalkLayers) {
      return CAKE_WALK_FRAMES.map((_, idx) =>
        showWalkUnderBlown && idx === CELEBRATION_FRAME_INDEX ? 1 : 0,
      );
    }
    const f = walkProgress * WALK_SEGMENTS;
    const i0 = Math.min(WALK_SEGMENTS, Math.floor(f));
    const i1 = Math.min(WALK_SEGMENTS, i0 + 1);
    const blend = segmentBlend(f - i0);
    return CAKE_WALK_FRAMES.map((_, idx) => {
      if (idx === i0 && idx === i1) return 1;
      if (idx === i0) return 1 - blend;
      if (idx === i1) return blend;
      return 0;
    });
  }, [showWalkLayers, showWalkUnderBlown, walkProgress]);

  return (
    <div
      ref={stageRef}
      className="pointer-events-none absolute inset-0 overflow-hidden bg-[#060913]"
      data-cake-stage
      data-blown={showBlownOut ? '1' : '0'}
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
              ? { scale: walkStageTween.scale, y: walkStageTween.y }
              : {
                  scale: [1.05, 1.062, 1.05],
                  y: [0, -4, 0],
                }
        }
        transition={
          motionMode === 'walk'
            ? { duration: 0.05, ease: 'linear' }
            : { duration: 2.8, repeat: Infinity, ease: 'easeInOut' }
        }
      >
        {/* Single character/stage wrapper — walk frames, blown-out, flames share this box */}
        <div
          data-cake-image-box
          onClick={calibrationMode ? handleCalibrateClick : undefined}
          className={
            calibrationMode
              ? 'pointer-events-auto absolute overflow-hidden'
              : 'absolute overflow-hidden'
          }
          style={{
            width: `${coverBox.width}px`,
            height: `${coverBox.height}px`,
            left: `${coverBox.left}px`,
            top: `${coverBox.top}px`,
            // Sky-edge fallback if any subpixel gap remains after cover scale
            backgroundColor: 'rgb(120, 175, 215)',
          }}
        >
          {/* Stacked walk frames — registered (translate) so mid-wick stays put, then opacity-blend */}
          {ASSETS.cakeWalkFrames.map((frameSrc, idx) => {
            const opacity = showBlownOut
              ? idx === CELEBRATION_FRAME_INDEX
                ? 0
                : 0
              : (frameOpacities[idx] ?? 0);
            const isVisible = opacity > 0.02;
            const reg = CAKE_FRAME_REGISTRATION[idx] ?? {
              translatePct: { x: 0, y: 0 },
              scale: 1,
              originPct: { x: 50, y: 50 },
            };
            return (
              <img
                key={frameSrc}
                src={frameSrc}
                alt={
                  isVisible && flamesLit && idx === Math.round(walkProgress * WALK_SEGMENTS)
                    ? 'Munchkin walking toward Cookie carrying a glowing Formula 1 24 birthday cake'
                    : ''
                }
                aria-hidden={!isVisible || showBlownOut}
                draggable={false}
                decoding="async"
                loading="eager"
                fetchPriority={idx === 0 ? 'high' : 'auto'}
                data-cake-layer={idx === CELEBRATION_FRAME_INDEX ? 'walk4' : `walk${idx + 1}`}
                data-walk-opacity={opacity.toFixed(3)}
                data-reg-tx={reg.translatePct.x}
                data-reg-ty={reg.translatePct.y}
                data-reg-scale={reg.scale.toFixed(4)}
                className="absolute inset-0 h-full w-full max-w-none select-none object-cover"
                style={{
                  opacity: showBlownOut && idx === CELEBRATION_FRAME_INDEX ? 0 : opacity,
                  zIndex: isVisible ? 2 : 1,
                  transformOrigin: `${reg.originPct.x}% ${reg.originPct.y}%`,
                  transform: `translate(${reg.translatePct.x}%, ${reg.translatePct.y}%) scale(${reg.scale})`,
                  transition: showBlownOut
                    ? `opacity ${blownFadeMs}ms ease-in-out`
                    : undefined,
                  willChange: 'opacity, transform',
                }}
              />
            );
          })}

          {/* Blown-out image — same box, object-cover, crossfade with zero layout shift */}
          <img
            src={ASSETS.cakeBlownOut}
            alt={
              showBlownOut
                ? 'Munchkin holding Cookie’s birthday cake with the candles blown out'
                : ''
            }
            aria-hidden={!showBlownOut}
            draggable={false}
            decoding="async"
            loading="eager"
            data-cake-layer="blown-out"
            className="absolute inset-0 h-full w-full select-none object-cover will-change-[opacity]"
            style={{
              opacity: showBlownOut ? 1 : 0,
              zIndex: 3,
              transition: `opacity ${blownFadeMs}ms ease-in-out`,
            }}
          />

          {/* Lit-only tip covers (hide painted walk flames under animated overlays) */}
          {flamesLit &&
            displayCovers.map((patch) => (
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
              transition={{
                duration: Math.max(0.22, 0.65 - air * 0.35),
                repeat: Infinity,
                ease: 'easeInOut',
              }}
            />
          )}

          {/* Breath wind shimmer particles while blowing */}
          {flamesLit && air > 0.12 && !shouldReduceMotion && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{ zIndex: 7 }}
            >
              {[0, 1, 2, 3, 4].map((p) => (
                <motion.div
                  key={p}
                  className="absolute h-1.5 w-1.5 rounded-full bg-[#FEF08A]/70"
                  style={{
                    left: `${candleCenter.xPercent + (p - 2) * 1.8}%`,
                    top: `${candleCenter.yPercent - 2}%`,
                  }}
                  animate={{
                    opacity: [0, 0.7 * air, 0],
                    x: [(p - 2) * 4, (p - 2) * 18 - air * 12],
                    y: [0, -20 - air * 28 - p * 4],
                    scale: [0.4, 1.1, 0.3],
                  }}
                  transition={{
                    duration: 0.55 + p * 0.08,
                    repeat: Infinity,
                    ease: 'easeOut',
                    delay: p * 0.05,
                  }}
                />
              ))}
            </div>
          )}

          {/* Flame / smoke mounts (percentage of image box; lerp with walk → blown) */}
          {frameAnchors.map((candle, idx) => (
            <div
              key={candle.id}
              data-wick={candle.id}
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
                        : {
                            opacity: [0.55, 0.95, 0.65],
                            scale: [0.92, 1.08, 0.96],
                          }
                    }
                    transition={{
                      duration: Math.max(0.2, 0.7 - air * 0.4),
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
                              -2 + air * 16,
                              3 + air * 22,
                              -3 + air * 18,
                              2 + air * 20,
                            ],
                            skewX: [
                              -2 + air * (idx === 0 ? 20 : 26),
                              4 + air * (idx === 0 ? 28 : 34),
                              -3 + air * (idx === 0 ? 22 : 28),
                            ],
                          }
                    }
                    transition={{
                      duration: Math.max(0.1, 0.4 - air * 0.28),
                      repeat: Infinity,
                      repeatType: 'mirror',
                      ease: 'easeInOut',
                      delay: idx * 0.09,
                    }}
                  >
                    <motion.div
                      className="relative h-8 w-[18px] origin-bottom rounded-t-full rounded-b-[28%]"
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
                                1 - air * 0.42,
                                1.18 - air * 0.46,
                                0.9 - air * 0.4,
                                1.12 - air * 0.44,
                              ],
                              scaleX: [
                                1 + air * 0.18,
                                0.88 + air * 0.2,
                                1.1 + air * 0.22,
                                0.92 + air * 0.18,
                              ],
                            }
                      }
                      transition={{
                        duration: Math.max(0.08, 0.32 - air * 0.22),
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
                          duration: Math.max(0.12, 0.28 - air * 0.12),
                          repeat: Infinity,
                          ease: 'easeInOut',
                        }}
                      />
                    </motion.div>
                  </motion.div>
                  {/* No extra stub while lit — flame base sits on the painted wick tip */}
                </div>
              ) : (
                <div
                  className="relative flex flex-col items-center"
                  style={{
                    transform: `scale(${flameScale})`,
                    transformOrigin: 'bottom center',
                  }}
                >
                  {/* Extinguished wick only */}
                  <div className="h-2 w-[2.5px] rounded-full bg-[#1C1410]/0" />

                  {/* Animated smoke ONLY after blow-out, above wicks on blown-out coords */}
                  {showSmoke && (
                    <div className="pointer-events-none absolute bottom-2 left-1/2 -translate-x-1/2">
                      {(shouldReduceMotion ? [0] : [0, 1, 2]).map((wisp) => (
                        <motion.div
                          key={wisp}
                          initial={{ opacity: 0, y: 0, x: 0, scale: 0.45 }}
                          animate={
                            shouldReduceMotion
                              ? { opacity: 0.35, y: -28, x: idx === 0 ? -6 : 6, scale: 1.2 }
                              : {
                                  opacity: [0, 0.5, 0.28, 0],
                                  y: [-2, -36 - wisp * 12, -78 - wisp * 18],
                                  x: [
                                    0,
                                    (idx === 0 ? -8 : 8) + wisp * 5,
                                    (idx === 0 ? 10 : -10) + wisp * 3,
                                  ],
                                  scale: [0.45, 1.4, 2.4],
                                  rotate: [0, idx === 0 ? -18 : 18, idx === 0 ? 10 : -12],
                                }
                          }
                          transition={
                            shouldReduceMotion
                              ? { duration: 0.4 }
                              : {
                                  duration: 2.5 + wisp * 0.4,
                                  delay: wisp * 0.32 + idx * 0.12,
                                  repeat: Infinity,
                                  repeatDelay: 0.55,
                                  ease: 'easeOut',
                                }
                          }
                          className="absolute bottom-0 left-1/2 h-5 w-5 -translate-x-1/2 rounded-full bg-slate-200/50 blur-[3.5px]"
                        />
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}

          {/* Subtle sparkle burst on extinguish */}
          {sparkleBurst && !shouldReduceMotion && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{ zIndex: 12 }}
            >
              {Array.from({ length: 12 }).map((_, i) => {
                const ang = (i / 12) * Math.PI * 2;
                return (
                  <motion.div
                    key={i}
                    className="absolute h-1.5 w-1.5 rounded-full bg-[#FEF08A]"
                    style={{
                      left: `${candleCenter.xPercent}%`,
                      top: `${candleCenter.yPercent}%`,
                    }}
                    initial={{ opacity: 1, x: 0, y: 0, scale: 1 }}
                    animate={{
                      opacity: [1, 0],
                      x: Math.cos(ang) * (40 + (i % 3) * 18),
                      y: Math.sin(ang) * (40 + (i % 3) * 18) - 20,
                      scale: [1, 0.2],
                    }}
                    transition={{ duration: 0.9, ease: 'easeOut' }}
                  />
                );
              })}
            </div>
          )}

          {calibrationMode && (
            <div className="pointer-events-none absolute top-3 left-3 z-20 rounded-lg border border-[#FACC15]/70 bg-black/80 px-2.5 py-1.5 font-telemetry text-[10px] text-[#FEF08A]">
              CALIBRATE{' '}
              {showBlownOut
                ? 'BLOWN'
                : `F${Math.round(walkProgress * WALK_SEGMENTS)}`}{' '}
              — Click wick
              &ldquo;{frameAnchors[calibNextIdx].id}&rdquo;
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
