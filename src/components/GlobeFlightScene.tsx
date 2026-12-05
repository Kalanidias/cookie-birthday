import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type WheelEvent as ReactWheelEvent,
} from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { Globe2, Heart, RotateCcw, Sparkles } from 'lucide-react';
import { ASSETS } from '../assets';
import { audioEngine } from '../audio';
import { WORLD_LANDMASSES } from '../data/worldLandmarks';

interface GlobeFlightSceneProps {
  onContinue: () => void;
}

type FlightPhase = 'idle' | 'flying' | 'arrived';

interface GeoPoint {
  lat: number;
  lon: number;
}

interface GlobeView {
  centerLon: number;
  centerLat: number;
  zoom: number;
}

interface ProjectedPoint {
  x: number;
  y: number;
  visible: boolean;
  /** Depth cosine on unit sphere: +1 at viewer center, 0 at horizon limb, <0 on far side */
  cosC: number;
  /** Normalized 3D position on sphere in camera space (x right, y down, z toward viewer) */
  nx: number;
  ny: number;
  nz: number;
}

const DEG2RAD = Math.PI / 180;

const SRI_LANKA: GeoPoint = { lat: 7.87, lon: 80.77 };
const PERTH: GeoPoint = { lat: -31.95, lon: 115.86 };

/** Default view framing the entire Indian Ocean corridor with Sri Lanka & Perth clearly visible */
const DEFAULT_VIEW: GlobeView = {
  centerLon: 98.5,
  centerLat: -11.5,
  zoom: 1,
};

/** Consistent upper-left key sunlight direction shared by both the Earth shader and chibi lighting */
const SUN_DIR = (() => {
  const sx = -0.44;
  const sy = -0.4;
  const sz = 0.804;
  const len = Math.hypot(sx, sy, sz);
  return { x: sx / len, y: sy / len, z: sz / len };
})();

const MIN_ZOOM = 0.88;
const MAX_ZOOM = 2.4;
const FLIGHT_DURATION_MS = 2700;
const AUTO_ADVANCE_DELAY_MS = 3800;

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function normalizeLon(lon: number): number {
  let out = ((lon + 180) % 360 + 360) % 360 - 180;
  if (out === -180) out = 180;
  return out;
}

function shortestLonDelta(fromLon: number, toLon: number): number {
  return ((toLon - fromLon + 540) % 360) - 180;
}

/** Orthographic projection of (lat, lon) onto a 3D sphere centered at (cx, cy) with radius R */
function projectOrthographic(
  latDeg: number,
  lonDeg: number,
  centerLatDeg: number,
  centerLonDeg: number,
  cx: number,
  cy: number,
  radius: number,
): ProjectedPoint {
  const phi = latDeg * DEG2RAD;
  const lam = lonDeg * DEG2RAD;
  const phi0 = centerLatDeg * DEG2RAD;
  const lam0 = centerLonDeg * DEG2RAD;
  const dLam = lam - lam0;

  const cosPhi = Math.cos(phi);
  const sinPhi = Math.sin(phi);
  const cosPhi0 = Math.cos(phi0);
  const sinPhi0 = Math.sin(phi0);

  const cosC = sinPhi0 * sinPhi + cosPhi0 * cosPhi * Math.cos(dLam);
  const nx = cosPhi * Math.sin(dLam);
  const ny = -(cosPhi0 * sinPhi - sinPhi0 * cosPhi * Math.cos(dLam));
  const nz = cosC;

  return {
    x: cx + radius * nx,
    y: cy + radius * ny,
    visible: cosC > 0,
    cosC,
    nx,
    ny,
    nz,
  };
}

/** Spherical linear interpolation (great-circle route) between two lat/lon coordinates */
function sampleGreatCircle(a: GeoPoint, b: GeoPoint, t: number): GeoPoint {
  const toVec = (p: GeoPoint) => {
    const phi = p.lat * DEG2RAD;
    const lam = p.lon * DEG2RAD;
    return [
      Math.cos(phi) * Math.cos(lam),
      Math.cos(phi) * Math.sin(lam),
      Math.sin(phi),
    ] as const;
  };
  const v0 = toVec(a);
  const v1 = toVec(b);
  const dot = clamp(v0[0] * v1[0] + v0[1] * v1[1] + v0[2] * v1[2], -1, 1);
  const omega = Math.acos(dot);
  if (omega < 1e-5) return a;
  const sinOmega = Math.sin(omega);
  const w0 = Math.sin((1 - t) * omega) / sinOmega;
  const w1 = Math.sin(t * omega) / sinOmega;

  const x = w0 * v0[0] + w1 * v1[0];
  const y = w0 * v0[1] + w1 * v1[1];
  const z = w0 * v0[2] + w1 * v1[2];

  return {
    lat: Math.asin(clamp(z, -1, 1)) / DEG2RAD,
    lon: Math.atan2(y, x) / DEG2RAD,
  };
}

/** Compute physically grounded lighting, atmospheric fade, and depth scale for a sprite on the sphere */
function getCharacterLighting(p: ProjectedPoint, zoom: number) {
  // Smooth fade out as the character rotates toward and behind the globe horizon
  const horizonOpacity = smoothstep(0.05, 0.34, p.cosC);
  // Subtle perspective foreshortening across the curved Earth surface
  const depthScale = (0.83 + 0.17 * clamp(p.cosC, 0, 1)) * (0.88 + 0.16 * clamp(zoom, 0.88, 1.8));
  // Real dot product against the same upper-left sunlight illuminating the Earth canvas
  const sunDot = p.nx * SUN_DIR.x + p.ny * SUN_DIR.y + p.nz * SUN_DIR.z;
  const lit = smoothstep(-0.28, 0.78, sunDot);
  const brightness = 0.7 + 0.33 * lit;
  const saturate = 0.8 + 0.22 * lit;
  const rimAlpha = 0.18 + 0.28 * lit;
  // Shadow offset subtly shifts away from the upper-left sun
  const shadowOffsetX = 2.5 + (1 - lit) * 1.5;
  const shadowOpacity = (0.28 + 0.1 * lit) * horizonOpacity;

  return {
    horizonOpacity,
    depthScale,
    brightness,
    saturate,
    rimAlpha,
    shadowOffsetX,
    shadowOpacity,
    lit,
  };
}

/**
 * Interactive 3D Orthographic Earth Canvas — lit sphere with directional sun shading,
 * soft cloud drifts, light Fresnel atmosphere glow, and soft
 * integration with the midnight-navy/champagne-gold F1 background.
 */
function EarthGlobeCanvas({
  size,
  view,
}: {
  size: number;
  view: GlobeView;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || size <= 0) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(size * dpr);
    canvas.height = Math.round(size * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.scale(dpr, dpr);
    // Soft light atmosphere fill (never leave transparent dark corners that read as a halo)
    ctx.fillStyle = 'rgba(28, 72, 120, 0.18)';
    ctx.fillRect(0, 0, size, size);

    const cx = size / 2;
    const cy = size / 2;
    const baseR = size * 0.43;
    const R = baseR * view.zoom;

    // 1. Soft light atmospheric glow only (no dark ring / under-globe shadow)
    const outerAtmo = ctx.createRadialGradient(cx, cy, R * 0.92, cx, cy, R * 1.2);
    outerAtmo.addColorStop(0, 'rgba(140, 220, 255, 0.28)');
    outerAtmo.addColorStop(0.55, 'rgba(100, 190, 245, 0.12)');
    outerAtmo.addColorStop(1, 'rgba(100, 190, 245, 0)');
    ctx.fillStyle = outerAtmo;
    ctx.beginPath();
    ctx.arc(cx, cy, R * 1.2, 0, Math.PI * 2);
    ctx.fill();

    // Clip to planet disc
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.clip();

    // 2. Flat bright ocean (even lighting — no terminator / night-side)
    const sunX = cx - R * 0.2;
    const sunY = cy - R * 0.18;
    ctx.fillStyle = '#4DB8E8';
    ctx.fillRect(0, 0, size, size);
    // Tiny soft highlight only (still light blues — never darkens the limb)
    const oceanGrad = ctx.createRadialGradient(sunX, sunY, R * 0.05, sunX, sunY, R * 0.85);
    oceanGrad.addColorStop(0, 'rgba(180, 236, 255, 0.35)');
    oceanGrad.addColorStop(0.55, 'rgba(120, 210, 245, 0.12)');
    oceanGrad.addColorStop(1, 'rgba(120, 210, 245, 0)');
    ctx.fillStyle = oceanGrad;
    ctx.fillRect(0, 0, size, size);

    // 3. Subtle latitude / longitude graticule (faint cartographic depth)
    ctx.strokeStyle = 'rgba(155, 224, 255, 0.085)';
    ctx.lineWidth = 0.75;
    for (let lat = -60; lat <= 60; lat += 30) {
      ctx.beginPath();
      let started = false;
      for (let lon = -180; lon <= 180; lon += 5) {
        const pt = projectOrthographic(lat, lon, view.centerLat, view.centerLon, cx, cy, R);
        if (pt.visible) {
          if (!started) {
            ctx.moveTo(pt.x, pt.y);
            started = true;
          } else {
            ctx.lineTo(pt.x, pt.y);
          }
        } else {
          started = false;
        }
      }
      ctx.stroke();
    }
    for (let lon = -180; lon < 180; lon += 30) {
      ctx.beginPath();
      let started = false;
      for (let lat = -85; lat <= 85; lat += 5) {
        const pt = projectOrthographic(lat, lon, view.centerLat, view.centerLon, cx, cy, R);
        if (pt.visible) {
          if (!started) {
            ctx.moveTo(pt.x, pt.y);
            started = true;
          } else {
            ctx.lineTo(pt.x, pt.y);
          }
        } else {
          started = false;
        }
      }
      ctx.stroke();
    }

    // 4. Projected continents with regional biome shading & shallow turquoise shelf
    for (const land of WORLD_LANDMASSES) {
      const projected = land.coords.map(([lat, lon]) =>
        projectOrthographic(lat, lon, view.centerLat, view.centerLon, cx, cy, R),
      );
      if (!projected.some((p) => p.visible)) continue;

      ctx.beginPath();
      let started = false;
      for (let i = 0; i < projected.length; i++) {
        const p = projected[i];
        let px = p.x;
        let py = p.y;
        if (!p.visible) {
          const dx = px - cx;
          const dy = py - cy;
          const dist = Math.hypot(dx, dy) || 1;
          px = cx + (dx / dist) * (R + 1.5);
          py = cy + (dy / dist) * (R + 1.5);
        }
        if (!started) {
          ctx.moveTo(px, py);
          started = true;
        } else {
          ctx.lineTo(px, py);
        }
      }
      ctx.closePath();

      // Shallow turquoise coastal shelf halo
      ctx.save();
      ctx.strokeStyle = 'rgba(72, 206, 224, 0.25)';
      ctx.lineWidth = Math.max(1.8, R * 0.02);
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = land.fill;
      ctx.fill();

      // Rich warm Australian terracotta outback & lush Indian subcontinent biome tint
      if (land.name === 'Australia') {
        const ausCenter = projectOrthographic(-25, 134, view.centerLat, view.centerLon, cx, cy, R);
        const ausGrad = ctx.createRadialGradient(
          ausCenter.x,
          ausCenter.y,
          R * 0.03,
          ausCenter.x,
          ausCenter.y,
          R * 0.34,
        );
        ausGrad.addColorStop(0, '#cf8850');
        ausGrad.addColorStop(0.55, '#ab6e42');
        ausGrad.addColorStop(1, '#507d4c');
        ctx.fillStyle = ausGrad;
        ctx.fill();
      } else if (land.name === 'India') {
        const indN = projectOrthographic(30, 77, view.centerLat, view.centerLon, cx, cy, R);
        const indS = projectOrthographic(10, 79, view.centerLat, view.centerLon, cx, cy, R);
        const indGrad = ctx.createLinearGradient(indN.x, indN.y, indS.x, indS.y);
        indGrad.addColorStop(0, '#6e8a52');
        indGrad.addColorStop(0.55, '#468654');
        indGrad.addColorStop(1, '#2f6d46');
        ctx.fillStyle = indGrad;
        ctx.fill();
      }

      ctx.strokeStyle = land.stroke;
      ctx.lineWidth = land.name === 'SriLanka' ? 1.5 : 0.85;
      ctx.stroke();
    }

    // 5. Delicate atmospheric cloud bands anchored to globe coordinates
    const cloudBands: readonly { lat: number; lon: number; rx: number; ry: number; rot: number }[] = [
      { lat: -4, lon: 68, rx: 0.21, ry: 0.045, rot: -0.25 },
      { lat: -18, lon: 94, rx: 0.26, ry: 0.05, rot: 0.16 },
      { lat: 14, lon: 108, rx: 0.2, ry: 0.04, rot: -0.18 },
      { lat: -36, lon: 132, rx: 0.24, ry: 0.048, rot: 0.22 },
      { lat: 24, lon: 62, rx: 0.19, ry: 0.038, rot: 0.12 },
    ];
    for (const band of cloudBands) {
      const pt = projectOrthographic(
        band.lat,
        band.lon,
        view.centerLat,
        view.centerLon,
        cx,
        cy,
        R,
      );
      if (pt.cosC <= 0.12) continue;
      const alpha = smoothstep(0.12, 0.65, pt.cosC) * 0.16;
      ctx.save();
      ctx.translate(pt.x, pt.y);
      ctx.rotate(band.rot);
      const cg = ctx.createRadialGradient(0, 0, 0, 0, 0, R * band.rx);
      cg.addColorStop(0, `rgba(240, 249, 255, ${alpha})`);
      cg.addColorStop(0.6, `rgba(216, 238, 255, ${alpha * 0.45})`);
      cg.addColorStop(1, 'rgba(216, 238, 255, 0)');
      ctx.scale(1, band.ry / band.rx);
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.arc(0, 0, R * band.rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 6. Soft sun specular glint across the Indian Ocean
    const specGrad = ctx.createRadialGradient(
      sunX + R * 0.06,
      sunY + R * 0.06,
      R * 0.02,
      sunX + R * 0.06,
      sunY + R * 0.06,
      R * 0.56,
    );
    specGrad.addColorStop(0, 'rgba(255, 252, 235, 0.22)');
    specGrad.addColorStop(0.45, 'rgba(180, 232, 255, 0.08)');
    specGrad.addColorStop(1, 'rgba(180, 232, 255, 0)');
    ctx.fillStyle = specGrad;
    ctx.fillRect(0, 0, size, size);

    // 7. Soft light Fresnel atmosphere only (bright edge, never dark)
    const rimGrad = ctx.createRadialGradient(cx, cy, R * 0.82, cx, cy, R);
    rimGrad.addColorStop(0, 'rgba(180, 236, 255, 0)');
    rimGrad.addColorStop(0.75, 'rgba(190, 240, 255, 0.08)');
    rimGrad.addColorStop(1, 'rgba(235, 250, 255, 0.36)');
    ctx.fillStyle = rimGrad;
    ctx.fillRect(0, 0, size, size);

    // 8. Warm golden sunlight kiss (light only)
    const warmRimGrad = ctx.createRadialGradient(
      cx - R * 0.72,
      cy - R * 0.72,
      R * 0.04,
      cx - R * 0.58,
      cy - R * 0.58,
      R * 0.85,
    );
    warmRimGrad.addColorStop(0, 'rgba(254, 240, 188, 0.2)');
    warmRimGrad.addColorStop(0.45, 'rgba(231, 212, 163, 0.07)');
    warmRimGrad.addColorStop(1, 'rgba(231, 212, 163, 0)');
    ctx.fillStyle = warmRimGrad;
    ctx.fillRect(0, 0, size, size);

    ctx.restore();

    // 9. Soft light atmospheric limb ring (no dark halo)
    ctx.strokeStyle = 'rgba(180, 234, 255, 0.42)';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();
  }, [size, view]);

  return (
    <canvas
      ref={canvasRef}
      style={{ width: size, height: size }}
      className="pointer-events-none block select-none"
    />
  );
}

export function GlobeFlightScene({ onContinue }: GlobeFlightSceneProps) {
  const shouldReduceMotion = useReducedMotion();
  const [phase, setPhase] = useState<FlightPhase>('idle');
  const [progress, setProgress] = useState(0);
  const [view, setView] = useState<GlobeView>(DEFAULT_VIEW);
  const [stageSize, setStageSize] = useState(330);

  const stageWrapRef = useRef<HTMLDivElement | null>(null);
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchStartRef = useRef<{ dist: number; zoom: number } | null>(null);
  const dragStartRef = useRef<{
    x: number;
    y: number;
    lon: number;
    lat: number;
  } | null>(null);
  const isDraggingRef = useRef(false);

  const rafRef = useRef<number | null>(null);
  const focusRafRef = useRef<number | null>(null);
  const advanceTimerRef = useRef<number | null>(null);
  const lastChimeRef = useRef(0);

  const playTravelChimeThrottled = useCallback((minGapMs = 420) => {
    const now = performance.now();
    if (now - lastChimeRef.current < minGapMs) return;
    lastChimeRef.current = now;
    audioEngine.playTravelChime();
  }, []);

  // Responsive square globe size that fits cleanly on 360x640, 390x844, 430x932 & desktop
  useEffect(() => {
    const el = stageWrapRef.current;
    if (!el) return;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      const s = Math.floor(Math.min(rect.width, rect.height, 400));
      if (s >= 220) setStageSize(s);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Pre-sample 64 points along the real Sri Lanka -> Perth great circle
  const greatCirclePoints = useMemo(() => {
    const pts: GeoPoint[] = [];
    const steps = 64;
    for (let i = 0; i <= steps; i++) {
      pts.push(sampleGreatCircle(SRI_LANKA, PERTH, i / steps));
    }
    return pts;
  }, []);

  const cx = stageSize / 2;
  const cy = stageSize / 2;
  const R = stageSize * 0.43 * view.zoom;

  const slProj = projectOrthographic(
    SRI_LANKA.lat,
    SRI_LANKA.lon,
    view.centerLat,
    view.centerLon,
    cx,
    cy,
    R,
  );
  const perthProj = projectOrthographic(
    PERTH.lat,
    PERTH.lon,
    view.centerLat,
    view.centerLon,
    cx,
    cy,
    R,
  );

  // Project the great-circle flight arc into elevated screen coordinates (subtle cruise altitude arc)
  const projectedArc = useMemo(() => {
    return greatCirclePoints.map((geo, idx) => {
      const t = idx / (greatCirclePoints.length - 1);
      const liftR = R * (1 + Math.sin(Math.PI * t) * 0.055);
      return projectOrthographic(
        geo.lat,
        geo.lon,
        view.centerLat,
        view.centerLon,
        cx,
        cy,
        liftR,
      );
    });
  }, [greatCirclePoints, view.centerLat, view.centerLon, cx, cy, R]);

  const buildSvgPath = (pts: ProjectedPoint[], maxIndex?: number) => {
    const end = maxIndex ?? pts.length - 1;
    let d = '';
    let drawing = false;
    for (let i = 0; i <= end; i++) {
      const p = pts[i];
      if (p.cosC > 0.02) {
        d += `${drawing ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)} `;
        drawing = true;
      } else {
        drawing = false;
      }
    }
    return d.trim();
  };

  const fullArcD = buildSvgPath(projectedArc);
  const activeIdx = Math.min(
    projectedArc.length - 1,
    Math.floor(progress * (projectedArc.length - 1)),
  );
  const traveledArcD = phase === 'idle' ? '' : buildSvgPath(projectedArc, activeIdx);

  // Live plane screen position & heading tangent
  const planeGeo = sampleGreatCircle(SRI_LANKA, PERTH, progress);
  const planeAheadGeo = sampleGreatCircle(
    SRI_LANKA,
    PERTH,
    Math.min(1, progress + 0.02),
  );
  const planeLiftR = R * (1 + Math.sin(Math.PI * progress) * 0.055);
  const planeProj = projectOrthographic(
    planeGeo.lat,
    planeGeo.lon,
    view.centerLat,
    view.centerLon,
    cx,
    cy,
    planeLiftR,
  );
  const planeAheadProj = projectOrthographic(
    planeAheadGeo.lat,
    planeAheadGeo.lon,
    view.centerLat,
    view.centerLon,
    cx,
    cy,
    planeLiftR,
  );
  const planeAngleDeg =
    (Math.atan2(planeAheadProj.y - planeProj.y, planeAheadProj.x - planeProj.x) *
      180) /
    Math.PI;

  const isDefaultView =
    Math.abs(shortestLonDelta(view.centerLon, DEFAULT_VIEW.centerLon)) < 1.2 &&
    Math.abs(view.centerLat - DEFAULT_VIEW.centerLat) < 1.2 &&
    Math.abs(view.zoom - DEFAULT_VIEW.zoom) < 0.03;

  const smoothAnimateViewTo = useCallback(
    (target: GlobeView, durationMs = 460) => {
      if (focusRafRef.current) cancelAnimationFrame(focusRafRef.current);
      const startTime = performance.now();
      let startView: GlobeView | null = null;

      const step = (now: number) => {
        setView((curr) => {
          if (!startView) startView = curr;
          const raw = clamp((now - startTime) / durationMs, 0, 1);
          const eased = 1 - Math.pow(1 - raw, 3);
          const dLon = shortestLonDelta(startView.centerLon, target.centerLon);
          const next: GlobeView = {
            centerLon: normalizeLon(startView.centerLon + dLon * eased),
            centerLat:
              startView.centerLat + (target.centerLat - startView.centerLat) * eased,
            zoom: startView.zoom + (target.zoom - startView.zoom) * eased,
          };
          if (raw < 1) {
            focusRafRef.current = requestAnimationFrame(step);
          } else {
            focusRafRef.current = null;
          }
          return next;
        });
      };

      focusRafRef.current = requestAnimationFrame(step);
    },
    [],
  );

  // Pointer drag + two-finger pinch-zoom handlers
  const handlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (phase === 'arrived') return;
    if ((e.target as HTMLElement).closest('button')) return;

    if (focusRafRef.current) {
      cancelAnimationFrame(focusRafRef.current);
      focusRafRef.current = null;
    }

    e.currentTarget.setPointerCapture(e.pointerId);
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    playTravelChimeThrottled(520);

    if (pointersRef.current.size === 1) {
      isDraggingRef.current = true;
      dragStartRef.current = {
        x: e.clientX,
        y: e.clientY,
        lon: view.centerLon,
        lat: view.centerLat,
      };
      pinchStartRef.current = null;
    } else if (pointersRef.current.size === 2) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      pinchStartRef.current = { dist: Math.max(10, dist), zoom: view.zoom };
      dragStartRef.current = null;
    }
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!pointersRef.current.has(e.pointerId)) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointersRef.current.size === 2 && pinchStartRef.current) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const nextZoom = clamp(
        pinchStartRef.current.zoom * (dist / pinchStartRef.current.dist),
        MIN_ZOOM,
        MAX_ZOOM,
      );
      setView((curr) => ({ ...curr, zoom: nextZoom }));
      return;
    }

    if (pointersRef.current.size === 1 && dragStartRef.current) {
      const dx = e.clientX - dragStartRef.current.x;
      const dy = e.clientY - dragStartRef.current.y;
      const sensitivity = 0.42 / Math.max(0.8, view.zoom);
      const nextLon = normalizeLon(dragStartRef.current.lon - dx * sensitivity);
      const nextLat = clamp(dragStartRef.current.lat + dy * sensitivity, -68, 68);
      setView((curr) => ({ ...curr, centerLon: nextLon, centerLat: nextLat }));
    }
  };

  const handlePointerUpOrCancel = (e: ReactPointerEvent<HTMLDivElement>) => {
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) {
      pinchStartRef.current = null;
    }
    if (pointersRef.current.size === 1) {
      const [rem] = Array.from(pointersRef.current.values());
      dragStartRef.current = {
        x: rem.x,
        y: rem.y,
        lon: view.centerLon,
        lat: view.centerLat,
      };
    } else {
      dragStartRef.current = null;
      isDraggingRef.current = false;
    }
  };

  const handleWheel = (e: ReactWheelEvent<HTMLDivElement>) => {
    if (phase === 'arrived') return;
    const factor = e.deltaY < 0 ? 1.08 : 0.92;
    playTravelChimeThrottled(380);
    setView((curr) => ({
      ...curr,
      zoom: clamp(curr.zoom * factor, MIN_ZOOM, MAX_ZOOM),
    }));
  };

  const startFlight = () => {
    if (phase !== 'idle') return;
    audioEngine.unlockFromGesture();
    audioEngine.playTravelChime();
    audioEngine.playTakeoffWhoosh();
    smoothAnimateViewTo(DEFAULT_VIEW, 480);
    setPhase('flying');

    const startTime = performance.now();
    const tick = (now: number) => {
      const elapsed = now - startTime;
      const raw = Math.min(1, elapsed / FLIGHT_DURATION_MS);
      const eased =
        raw < 0.5 ? 2 * raw * raw : 1 - Math.pow(-2 * raw + 2, 2) / 2;
      setProgress(eased);

      if (raw < 1) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        setPhase('arrived');
      }
    };
    rafRef.current = requestAnimationFrame(tick);
  };

  useEffect(() => {
    if (phase !== 'arrived') return;
    advanceTimerRef.current = window.setTimeout(() => {
      onContinue();
    }, AUTO_ADVANCE_DELAY_MS);

    return () => {
      if (advanceTimerRef.current) clearTimeout(advanceTimerRef.current);
    };
  }, [phase, onContinue]);

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (focusRafRef.current) cancelAnimationFrame(focusRafRef.current);
      if (advanceTimerRef.current) clearTimeout(advanceTimerRef.current);
    };
  }, []);

  const kmCovered = Math.round(progress * 5740);
  const spriteBaseHeight = clamp(Math.round(stageSize * 0.255), 76, 98);

  const slLight = getCharacterLighting(slProj, view.zoom);
  const perthLight = getCharacterLighting(perthProj, view.zoom);

  // Round to whole CSS pixels to avoid sub-pixel jitter on chibis / plane
  const slX = Math.round(slProj.x);
  const slY = Math.round(slProj.y);
  const perthX = Math.round(perthProj.x);
  const perthY = Math.round(perthProj.y);
  const planeX = Math.round(planeProj.x);
  const planeY = Math.round(planeProj.y);

  return (
    <div className="scene-safe-padding relative flex h-full w-full flex-col justify-between overflow-hidden bg-[#060B18]">
      {/* Cosmic midnight-navy + subtle champagne-gold F1 ambient backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 38% 36%, rgba(44, 108, 184, 0.28) 0%, rgba(16, 30, 62, 0.58) 40%, rgba(6, 11, 24, 0.98) 78%), radial-gradient(circle at 72% 76%, rgba(231, 212, 163, 0.08) 0%, transparent 52%)',
        }}
      />

      {/* Twinkling starfield */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-60"
        style={{
          backgroundImage:
            'radial-gradient(1.5px 1.5px at 14% 18%, rgba(255,255,255,0.85), transparent), radial-gradient(1.5px 1.5px at 82% 24%, rgba(231,212,163,0.8), transparent), radial-gradient(1.2px 1.2px at 26% 74%, rgba(255,255,255,0.75), transparent), radial-gradient(1.5px 1.5px at 78% 82%, rgba(255,255,255,0.7), transparent), radial-gradient(1px 1px at 56% 12%, rgba(186,230,253,0.9), transparent), radial-gradient(1px 1px at 90% 56%, rgba(255,255,255,0.65), transparent), radial-gradient(1.2px 1.2px at 10% 52%, rgba(231,212,163,0.65), transparent)',
        }}
      />

      {/* Top Flight Telemetry Header */}
      <header className="relative z-20 flex items-center justify-between border-b border-white/10 pr-12 pb-2.5">
        <div className="flex items-center gap-2">
          <Globe2 className="h-3.5 w-3.5 text-[#E7D4A3]" />
          <span className="font-telemetry text-[10px] tracking-[0.2em] text-[#E7D4A3]/90 uppercase">
            CMB ✈ PER // {kmCovered.toLocaleString()} KM
          </span>
        </div>
        <div className="flex items-center gap-2">
          {!isDefaultView && phase !== 'arrived' && (
            <button
              type="button"
              onClick={() => {
                playTravelChimeThrottled(200);
                smoothAnimateViewTo(DEFAULT_VIEW);
              }}
              className="flex items-center gap-1 rounded-full border border-[#E7D4A3]/40 bg-[#10172A]/85 px-2.5 py-0.5 font-telemetry text-[9px] tracking-[0.14em] text-[#E7D4A3] uppercase transition-colors hover:border-[#FACC15]"
            >
              <RotateCcw className="h-2.5 w-2.5" />
              Reset
            </button>
          )}
          <span className="font-telemetry text-[10px] tracking-[0.16em] text-slate-400 uppercase">
            {phase === 'idle'
              ? 'Drag & Zoom'
              : phase === 'flying'
                ? 'In Flight'
                : 'Arrived'}
          </span>
        </div>
      </header>

      {/* Center Interactive 3D Globe Stage */}
      <div
        ref={stageWrapRef}
        className="relative z-10 my-1 flex min-h-0 flex-1 items-center justify-center"
      >
        <AnimatePresence mode="wait">
          {phase !== 'arrived' ? (
            <motion.div
              key="interactive-globe"
              initial={{ opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.92 }}
              transition={{ duration: 0.5 }}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUpOrCancel}
              onPointerCancel={handlePointerUpOrCancel}
              onWheel={handleWheel}
              style={{ width: stageSize, height: stageSize, touchAction: 'none' }}
              className="relative cursor-grab select-none overflow-hidden rounded-full active:cursor-grabbing"
            >
              {/* Soft light atmospheric glow only — no dark box-shadow / vignette */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-[4%] rounded-full"
                style={{
                  boxShadow: '0 0 48px 8px rgba(110, 200, 255, 0.22)',
                }}
              />

              {/* Interactive 3D Orthographic Earth Canvas */}
              <EarthGlobeCanvas size={stageSize} view={view} />

              {/* Projected Great-Circle Flight Arc + Glowing Contrail + Surface Location Anchors */}
              <svg
                viewBox={`0 0 ${stageSize} ${stageSize}`}
                className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
              >
                <defs>
                  <linearGradient id="flightArcGlow" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#FACC15" />
                    <stop offset="55%" stopColor="#FDE68A" />
                    <stop offset="100%" stopColor="#E10600" />
                  </linearGradient>
                  <filter id="arcSoftGlow" x="-25%" y="-25%" width="150%" height="150%">
                    <feGaussianBlur stdDeviation="2.8" result="blur" />
                    <feMerge>
                      <feMergeNode in="blur" />
                      <feMergeNode in="SourceGraphic" />
                    </feMerge>
                  </filter>
                </defs>

                {fullArcD && (
                  <path
                    d={fullArcD}
                    fill="none"
                    stroke="rgba(250, 204, 21, 0.36)"
                    strokeWidth="2"
                    strokeDasharray="5 6"
                    strokeLinecap="round"
                  />
                )}

                {traveledArcD && (
                  <path
                    d={traveledArcD}
                    fill="none"
                    stroke="url(#flightArcGlow)"
                    strokeWidth="3.2"
                    strokeLinecap="round"
                    filter="url(#arcSoftGlow)"
                  />
                )}

                {/* Subtle glowing surface anchor dots at Sri Lanka & Perth */}
                {slProj.cosC > 0.05 && (
                  <g opacity={slLight.horizonOpacity}>
                    <circle
                      cx={slProj.x}
                      cy={slProj.y}
                      r={4.2}
                      fill="rgba(250, 204, 21, 0.25)"
                    />
                    <circle
                      cx={slProj.x}
                      cy={slProj.y}
                      r={2.2}
                      fill="#FEF08A"
                      stroke="#0A1833"
                      strokeWidth="0.9"
                    />
                  </g>
                )}
                {perthProj.cosC > 0.05 && (
                  <g opacity={perthLight.horizonOpacity}>
                    <circle
                      cx={perthProj.x}
                      cy={perthProj.y}
                      r={4.2}
                      fill="rgba(225, 6, 0, 0.28)"
                    />
                    <circle
                      cx={perthProj.x}
                      cy={perthProj.y}
                      r={2.2}
                      fill="#FCA5A5"
                      stroke="#0A1833"
                      strokeWidth="0.9"
                    />
                  </g>
                )}
              </svg>

              {/* MUNCHKIN (Chibi Girl) standing directly on Sri Lanka */}
              {slLight.horizonOpacity > 0.02 && phase === 'idle' && (
                <div
                  className="pointer-events-none absolute z-20"
                  style={{
                    left: slX,
                    top: slY,
                    transform: `translate3d(-50%, -100%, 0) scale(${slLight.depthScale.toFixed(3)})`,
                    transformOrigin: 'bottom center',
                    opacity: slLight.horizonOpacity,
                    willChange: 'transform, opacity',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => {
                      playTravelChimeThrottled(200);
                      startFlight();
                    }}
                    aria-label="Tap Munchkin in Sri Lanka to fly to Perth"
                    className="group pointer-events-auto relative flex touch-manipulation flex-col items-center focus:outline-none"
                  >
                    {/* Floating Tap Callout above Munchkin */}
                    <motion.span
                      animate={
                        shouldReduceMotion ? { y: 0 } : { y: [0, -3.5, 0] }
                      }
                      transition={{
                        duration: 1.7,
                        repeat: Infinity,
                        ease: 'easeInOut',
                      }}
                      className="mb-0.5 rounded-full border border-[#FACC15]/80 bg-[#0A1326]/92 px-2.5 py-0.5 font-telemetry text-[9px] font-bold tracking-[0.14em] whitespace-nowrap text-[#FEF08A] shadow-[0_4px_14px_rgba(0,0,0,0.6)] uppercase backdrop-blur-sm"
                    >
                      Tap Munchkin
                    </motion.span>

                    {/* Character + synchronized contact shadow grounded on the curved surface */}
                    <div className="relative flex flex-col items-center">
                      {/* Soft dual-layer contact shadow under shoes on globe surface */}
                      <motion.div
                        aria-hidden="true"
                        animate={
                          shouldReduceMotion
                            ? { scaleX: 1, opacity: slLight.shadowOpacity }
                            : {
                                scaleX: [1, 1.06, 0.86, 1.03, 1],
                                opacity: [
                                  slLight.shadowOpacity,
                                  slLight.shadowOpacity * 1.06,
                                  slLight.shadowOpacity * 0.68,
                                  slLight.shadowOpacity * 0.96,
                                  slLight.shadowOpacity,
                                ],
                              }
                        }
                        transition={{
                          duration: 3.4,
                          times: [0, 0.42, 0.56, 0.7, 1],
                          repeat: Infinity,
                          ease: 'easeInOut',
                        }}
                        style={{
                          transform: `translate(${slLight.shadowOffsetX}px, 2px)`,
                        }}
                        className="pointer-events-none absolute -bottom-1 h-2.5 w-11 rounded-full bg-[#030918]/80 blur-[3px]"
                      />
                      <div
                        aria-hidden="true"
                        style={{ opacity: slLight.shadowOpacity * 0.85 }}
                        className="pointer-events-none absolute -bottom-0.5 h-1.5 w-7 rounded-full bg-[#020612]/90 blur-[1.2px]"
                      />

                      {/* Smooth GPU-only idle: breathing + gentle sway/hop (no layout thrash) */}
                      <motion.div
                        animate={
                          shouldReduceMotion
                            ? { y: 0, rotate: 0, scaleY: 1, scaleX: 1 }
                            : {
                                y: [0, -1.2, -5, -0.8, 0],
                                rotate: [0, -1.4, 1.6, -0.8, 0],
                                scaleY: [1, 1.014, 0.988, 1.01, 1],
                                scaleX: [1, 0.992, 1.012, 0.995, 1],
                              }
                        }
                        transition={{
                          duration: 3.6,
                          times: [0, 0.42, 0.56, 0.72, 1],
                          repeat: Infinity,
                          ease: 'easeInOut',
                        }}
                        style={{ transformOrigin: 'bottom center' }}
                        className="relative will-change-transform"
                      >
                        <img
                          src={ASSETS.munchkinFull}
                          alt="Munchkin standing on Sri Lanka"
                          draggable={false}
                          style={{
                            height: spriteBaseHeight,
                            filter: `brightness(${slLight.brightness.toFixed(2)}) saturate(${slLight.saturate.toFixed(2)}) drop-shadow(-1.5px -2px 3.5px rgba(186,232,255,${slLight.rimAlpha.toFixed(2)})) drop-shadow(2.5px 4px 6px rgba(3,8,22,0.68))`,
                          }}
                          className="w-auto max-w-none select-none object-contain transition-transform group-active:scale-95"
                        />
                      </motion.div>
                    </div>

                    {/* Location Chip positioned cleanly below feet without offsetting shoe anchor */}
                    <span className="pointer-events-none absolute top-full left-1/2 mt-1 -translate-x-1/2 rounded-full border border-white/15 bg-[#081022]/88 px-2 py-0.5 font-telemetry text-[8.5px] font-semibold tracking-wider whitespace-nowrap text-slate-200 backdrop-blur-sm">
                      Sri Lanka
                    </span>
                  </button>
                </div>
              )}

              {/* COOKIE (Chibi Boy) waiting on Perth, Australia */}
              {perthLight.horizonOpacity > 0.02 && (
                <div
                  className="pointer-events-none absolute z-20 flex flex-col items-center"
                  style={{
                    left: perthX,
                    top: perthY,
                    transform: `translate3d(-50%, -100%, 0) scale(${perthLight.depthScale.toFixed(3)})`,
                    transformOrigin: 'bottom center',
                    opacity: perthLight.horizonOpacity,
                    willChange: 'transform, opacity',
                  }}
                >
                  <div className="relative flex flex-col items-center">
                    {/* Soft dual-layer contact shadow under shoes on Perth */}
                    <motion.div
                      aria-hidden="true"
                      animate={
                        shouldReduceMotion
                          ? { scaleX: 1, opacity: perthLight.shadowOpacity }
                          : {
                              scaleX: [1, 0.9, 1.05, 1],
                              opacity: [
                                perthLight.shadowOpacity,
                                perthLight.shadowOpacity * 0.78,
                                perthLight.shadowOpacity * 1.05,
                                perthLight.shadowOpacity,
                              ],
                            }
                      }
                      transition={{
                        duration: 2.6,
                        repeat: Infinity,
                        ease: 'easeInOut',
                      }}
                      style={{
                        transform: `translate(${perthLight.shadowOffsetX}px, 2px)`,
                      }}
                      className="pointer-events-none absolute -bottom-1 h-2.5 w-11 rounded-full bg-[#030918]/80 blur-[3px]"
                    />
                    <div
                      aria-hidden="true"
                      style={{ opacity: perthLight.shadowOpacity * 0.85 }}
                      className="pointer-events-none absolute -bottom-0.5 h-1.5 w-7 rounded-full bg-[#020612]/90 blur-[1.2px]"
                    />

                    {/* Smooth GPU-only idle: breathing & gentle bob */}
                    <motion.div
                      animate={
                        shouldReduceMotion
                          ? { y: 0, rotate: 0, scaleY: 1, scaleX: 1 }
                          : {
                              y: [0, -3, -0.4, -1.6, 0],
                              rotate: [0, 1.4, -1.1, 0.9, 0],
                              scaleY: [1, 1.014, 0.99, 1.008, 1],
                              scaleX: [1, 0.992, 1.01, 0.996, 1],
                            }
                      }
                      transition={{
                        duration: 2.9,
                        repeat: Infinity,
                        ease: 'easeInOut',
                        delay: 0.45,
                      }}
                      style={{ transformOrigin: 'bottom center' }}
                      className="relative will-change-transform"
                    >
                      <img
                        src={ASSETS.cookieFull}
                        alt="Cookie waiting in Perth, Australia"
                        draggable={false}
                        style={{
                          height: spriteBaseHeight,
                          filter: `brightness(${perthLight.brightness.toFixed(2)}) saturate(${perthLight.saturate.toFixed(2)}) drop-shadow(-1.5px -2px 3.5px rgba(186,232,255,${perthLight.rimAlpha.toFixed(2)})) drop-shadow(2.5px 4px 6px rgba(3,8,22,0.68))`,
                        }}
                        className="w-auto max-w-none select-none object-contain"
                      />
                    </motion.div>
                  </div>

                  {/* Location Chip positioned cleanly below feet without offsetting shoe anchor */}
                  <span className="pointer-events-none absolute top-full left-1/2 mt-1 -translate-x-1/2 rounded-full border border-[#E10600]/45 bg-[#081022]/88 px-2 py-0.5 font-telemetry text-[8.5px] font-semibold tracking-wider whitespace-nowrap text-red-100 backdrop-blur-sm">
                    Cookie • Perth
                  </span>
                </div>
              )}

              {/* F1-themed sleek racing plane on the great-circle arc */}
              {phase === 'flying' && planeProj.cosC > 0 && (
                <div
                  className="pointer-events-none absolute z-30"
                  style={{
                    left: planeX,
                    top: planeY,
                    transform: `translate3d(-50%, -50%, 0) rotate(${planeAngleDeg}deg)`,
                    willChange: 'transform',
                  }}
                >
                  <svg
                    width="58"
                    height="30"
                    viewBox="0 0 116 60"
                    aria-hidden="true"
                    className="drop-shadow-[0_0_10px_rgba(250,204,21,0.55)]"
                  >
                    {/* Sleek F1-themed racing airplane (swept wings + fuselage + tail — not a rocket) */}
                    {/* Main navy fuselage */}
                    <ellipse cx="58" cy="30" rx="44" ry="8.5" fill="#0B1A36" stroke="#E7D4A3" strokeWidth="1.15" />
                    {/* Red racing stripe */}
                    <path d="M20 30 H96" stroke="#E10600" strokeWidth="3" strokeLinecap="round" />
                    {/* Gold accent */}
                    <path d="M24 26.5 H92" stroke="#FACC15" strokeWidth="1.3" strokeLinecap="round" opacity="0.92" />
                    {/* Aero swept main wings */}
                    <path
                      d="M52 30 L18 10 L34 30 L18 50 Z"
                      fill="#122447"
                      stroke="#E7D4A3"
                      strokeWidth="1"
                    />
                    <path
                      d="M64 30 L98 10 L82 30 L98 50 Z"
                      fill="#122447"
                      stroke="#E7D4A3"
                      strokeWidth="1"
                    />
                    {/* Cockpit canopy */}
                    <ellipse cx="76" cy="27.5" rx="9" ry="4.2" fill="#7DD3FC" opacity="0.88" />
                    {/* Pointed nose */}
                    <path d="M96 30 L112 30 L100 25.5 L100 34.5 Z" fill="#E10600" stroke="#FACC15" strokeWidth="0.8" />
                    {/* Vertical tail fin */}
                    <path d="M22 30 L10 12 L16 30 L10 48 Z" fill="#E10600" stroke="#FACC15" strokeWidth="0.9" />
                    {/* Horizontal stabilizers */}
                    <path d="M24 30 L14 22 L18 30 L14 38 Z" fill="#1A2F55" stroke="#E7D4A3" strokeWidth="0.7" />
                    {/* Number 24 */}
                    <text
                      x="54"
                      y="33.5"
                      textAnchor="middle"
                      fontSize="9"
                      fontFamily="ui-monospace, monospace"
                      fontWeight="700"
                      fill="#FEF08A"
                    >
                      24
                    </text>
                  </svg>
                </div>
              )}
            </motion.div>
          ) : (
            /* Arrival Celebration — Warm Couple Artwork Reveal */
            <motion.div
              key="arrival-artwork"
              initial={{ opacity: 0, scale: 0.9, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
              className="relative flex w-full max-w-[330px] flex-col items-center"
            >
              <div className="relative aspect-square w-full overflow-hidden rounded-[28px] border border-[#E7D4A3]/45 bg-[#090D1A] shadow-[0_24px_60px_rgba(0,0,0,0.72)]">
                <img
                  src={ASSETS.globeCouple}
                  alt="Munchkin and Cookie reunited across the globe"
                  className="h-full w-full object-cover"
                />
                <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#090D1A]/90 via-[#090D1A]/30 to-transparent p-4">
                  <div className="inline-flex items-center gap-1.5 rounded-full border border-[#E7D4A3]/40 bg-[#090D1A]/80 px-3 py-1 font-telemetry text-[10px] tracking-[0.16em] text-[#FEF08A] uppercase">
                    <Heart className="h-3 w-3 fill-[#E10600] text-[#E10600]" />
                    <span>Touchdown • Perth</span>
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Bottom Narrative Banner & Action Button */}
      <div className="relative z-20 flex flex-col gap-3">
        <div className="glass-keepsake rounded-2xl px-4 py-3.5 text-center">
          <AnimatePresence mode="wait">
            {phase === 'idle' && (
              <motion.div
                key="copy-idle"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
              >
                <p className="font-editorial text-[21px] leading-snug text-white">
                  From Sri Lanka to Perth — spin the globe &amp; tap Munchkin to fly
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  Drag to rotate Earth • Pinch to zoom • Tap Munchkin for takeoff
                </p>
              </motion.div>
            )}

            {phase === 'flying' && (
              <motion.div
                key="copy-flying"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
              >
                <p className="font-editorial text-[21px] leading-snug text-[#FEF08A]">
                  Crossing the Indian Ocean at full race pace...
                </p>
                <p className="mt-1 font-telemetry text-[11px] tabular-nums text-slate-300">
                  FLIGHT PROGRESS {Math.round(progress * 100)}% • CLEAR SKIES AHEAD
                </p>
              </motion.div>
            )}

            {phase === 'arrived' && (
              <motion.div
                key="copy-arrived"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
              >
                <p className="font-editorial text-[22px] leading-snug text-white">
                  No distance could stop Munchkin from celebrating Cookie&apos;s 24th!
                </p>
                <p className="mt-1 text-xs text-[#E7D4A3]/85">
                  Now bringing out something special...
                </p>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {phase === 'idle' && (
          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            onClick={startFlight}
            className="flex min-h-[50px] w-full touch-manipulation items-center justify-center gap-2 rounded-2xl border border-[#FACC15]/50 bg-gradient-to-r from-[#17223B] via-[#1C2A4A] to-[#17223B] px-5 text-sm font-semibold text-[#FEF08A] shadow-[0_10px_28px_rgba(0,0,0,0.45)] transition-colors hover:border-[#FACC15]"
          >
            <span className="inline-flex h-4 w-5 items-center justify-center">
              <svg width="18" height="10" viewBox="0 0 108 56" aria-hidden="true">
                <ellipse cx="54" cy="28" rx="42" ry="9" fill="#FACC15" />
                <path d="M18 28 H90" stroke="#E10600" strokeWidth="4" />
              </svg>
            </span>
            <span>Fly Munchkin to Perth</span>
          </motion.button>
        )}

        {phase === 'arrived' && (
          <motion.button
            type="button"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            whileTap={{ scale: 0.97 }}
            onClick={() => {
              if (advanceTimerRef.current) clearTimeout(advanceTimerRef.current);
              onContinue();
            }}
            className="flex min-h-[50px] w-full touch-manipulation items-center justify-center gap-2 rounded-2xl border border-[#E7D4A3]/45 bg-gradient-to-r from-[#E10600] to-[#B90500] px-5 text-sm font-semibold text-white shadow-[0_12px_28px_rgba(225,6,0,0.4)]"
          >
            <Sparkles className="h-4 w-4 text-[#FEF08A]" />
            <span>Bring Out the Birthday Cake</span>
          </motion.button>
        )}
      </div>
    </div>
  );
}
