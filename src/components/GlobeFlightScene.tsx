import { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence, animate, useMotionValue } from 'framer-motion';
import { ArrowRight, Plane, Sparkles } from 'lucide-react';
import { ASSETS } from '../assets';

interface GlobeFlightSceneProps {
  onContinue: () => void;
}

type FlightPhase = 'ready' | 'flying' | 'arrived';

interface GeoPoint {
  lat: number;
  lng: number;
}

// Orthographic projection centered over the Indian Ocean so Sri Lanka & Perth sit clearly in view
const CENTER_LAT = -12.5;
const CENTER_LNG = 95.5;
const GLOBE_VIEW = 340;
const GLOBE_CX = GLOBE_VIEW / 2;
const GLOBE_CY = GLOBE_VIEW / 2;
const GLOBE_R = 148;

const SRI_LANKA: GeoPoint = { lat: 7.4, lng: 80.7 };
const PERTH: GeoPoint = { lat: -31.95, lng: 115.86 };
const TOTAL_DISTANCE_KM = 5742;

const DEG = Math.PI / 180;

function projectLatLng(lat: number, lng: number, cx = GLOBE_CX, cy = GLOBE_CY, r = GLOBE_R) {
  const phi = lat * DEG;
  const lambda = lng * DEG;
  const phi0 = CENTER_LAT * DEG;
  const lambda0 = CENTER_LNG * DEG;

  const cosC =
    Math.sin(phi0) * Math.sin(phi) +
    Math.cos(phi0) * Math.cos(phi) * Math.cos(lambda - lambda0);

  const x = cx + r * Math.cos(phi) * Math.sin(lambda - lambda0);
  const y =
    cy -
    r *
      (Math.cos(phi0) * Math.sin(phi) -
        Math.sin(phi0) * Math.cos(phi) * Math.cos(lambda - lambda0));

  return { x, y, visible: cosC >= -0.05 };
}

// Accurate regional landmass polygons (lat, lng) for the Indian Ocean hemisphere
const LANDMASSES: readonly {
  name: string;
  fill: string;
  stroke: string;
  coords: readonly [number, number][];
}[] = [
  // Indian Subcontinent & Southern Asia
  {
    name: 'India',
    fill: '#3c7a4e',
    stroke: '#88c999',
    coords: [
      [34, 71], [32, 77], [28, 84], [26, 90], [22, 91], [21, 87], [17, 83],
      [13, 80.3], [9.2, 79.2], [8.1, 77.5], [10.5, 76], [15, 74], [20, 72.7],
      [23, 69], [25, 67], [29, 68],
    ],
  },
  // Sri Lanka (highlighted jewel island)
  {
    name: 'SriLanka',
    fill: '#58a96a',
    stroke: '#facc15',
    coords: [
      [9.8, 80.1], [8.8, 81.2], [7.3, 81.8], [6.0, 81.0], [5.9, 80.2], [7.2, 79.8], [8.9, 79.8],
    ],
  },
  // Southeast Asia & Malay Peninsula
  {
    name: 'SEAsia',
    fill: '#35744a',
    stroke: '#7ab98d',
    coords: [
      [26, 92], [23, 98], [21, 106], [16, 108], [11, 109], [8.7, 105], [13.5, 100.5],
      [9.5, 99.8], [5.5, 103.3], [1.4, 103.9], [3.0, 101.3], [7.5, 99.2], [12.5, 98.5],
      [16.5, 96.5], [18, 94.2], [22, 91.5],
    ],
  },
  // Sumatra
  {
    name: 'Sumatra',
    fill: '#3c7f51',
    stroke: '#82be94',
    coords: [
      [5.5, 95.3], [3.5, 99.2], [0.5, 103.3], [-3.0, 105.8], [-5.9, 105.4],
      [-4.2, 102.2], [-1.0, 100.2], [2.5, 97.5],
    ],
  },
  // Java
  {
    name: 'Java',
    fill: '#438958',
    stroke: '#88c599',
    coords: [
      [-6.1, 105.8], [-6.8, 109.5], [-7.5, 113.5], [-8.6, 114.5], [-8.3, 111.0], [-7.3, 106.5],
    ],
  },
  // Borneo
  {
    name: 'Borneo',
    fill: '#35764b',
    stroke: '#77b78a',
    coords: [
      [6.8, 116.8], [4.5, 118.8], [1.0, 118.5], [-3.4, 116.2], [-3.2, 111.5],
      [0.5, 109.0], [3.5, 113.0],
    ],
  },
  // Australia (warm terracotta outback + lush coastal rim matching globe-couple.jpeg)
  {
    name: 'Australia',
    fill: '#b57b4c',
    stroke: '#e7d4a3',
    coords: [
      [-12.2, 130.8], [-11.5, 136.5], [-15.8, 136.5], [-16.8, 141.0], [-11.2, 142.5],
      [-19.5, 147.8], [-25.5, 153.1], [-33.9, 151.3], [-37.8, 149.8], [-38.5, 144.8],
      [-35.5, 138.5], [-32.0, 132.5], [-33.5, 123.5], [-35.0, 117.9], [-34.2, 115.0],
      [-31.9, 115.7], [-27.8, 114.1], [-22.4, 113.9], [-20.2, 118.6], [-17.9, 122.2],
      [-14.5, 126.5],
    ],
  },
  // Madagascar & East Africa edge
  {
    name: 'Madagascar',
    fill: '#477c52',
    stroke: '#7db48a',
    coords: [
      [-12.5, 49.2], [-16.0, 50.2], [-25.0, 47.0], [-25.2, 44.0], [-18.5, 44.2],
    ],
  },
  {
    name: 'EastAfrica',
    fill: '#6d7a4a',
    stroke: '#9cb078',
    coords: [
      [15, 42], [11.5, 51], [2, 45.5], [-6, 39.5], [-18, 37], [-28, 32], [-10, 32], [8, 36],
    ],
  },
  // Arabian Peninsula edge
  {
    name: 'Arabia',
    fill: '#9e845c',
    stroke: '#cfb892',
    coords: [
      [29, 48], [26, 56], [22.5, 59.8], [16, 52.5], [12.8, 44], [20, 40], [27, 42],
    ],
  },
];

const SPACE_STARS = Array.from({ length: 42 }, (_, i) => ({
  x: ((i * 37 + 13) % 94) + 3,
  y: ((i * 53 + 7) % 92) + 4,
  size: i % 5 === 0 ? 2.2 : i % 2 === 0 ? 1.5 : 1,
  delay: (i % 7) * 0.45,
}));

function EarthGlobeCanvas() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = GLOBE_VIEW * dpr;
    canvas.height = GLOBE_VIEW * dpr;
    ctx.scale(dpr, dpr);

    ctx.clearRect(0, 0, GLOBE_VIEW, GLOBE_VIEW);

    // Clip to Earth sphere
    ctx.save();
    ctx.beginPath();
    ctx.arc(GLOBE_CX, GLOBE_CY, GLOBE_R, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();

    // 1. Deep Indian Ocean satellite bathymetry base
    const oceanGrad = ctx.createRadialGradient(
      GLOBE_CX - 48,
      GLOBE_CY - 52,
      18,
      GLOBE_CX,
      GLOBE_CY,
      GLOBE_R * 1.15,
    );
    oceanGrad.addColorStop(0, '#1e76b8');
    oceanGrad.addColorStop(0.38, '#134e8a');
    oceanGrad.addColorStop(0.75, '#0b2c59');
    oceanGrad.addColorStop(1, '#051530');
    ctx.fillStyle = oceanGrad;
    ctx.fillRect(0, 0, GLOBE_VIEW, GLOBE_VIEW);

    // 2. Subtle ocean current & turquoise continental shelf glow
    const shelfGrad = ctx.createRadialGradient(
      GLOBE_CX + 38,
      GLOBE_CY + 34,
      10,
      GLOBE_CX + 38,
      GLOBE_CY + 34,
      86,
    );
    shelfGrad.addColorStop(0, 'rgba(56, 189, 248, 0.22)');
    shelfGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = shelfGrad;
    ctx.fillRect(0, 0, GLOBE_VIEW, GLOBE_VIEW);

    // 3. Fine navigation graticule (latitude & longitude hairlines)
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.11)';
    ctx.lineWidth = 0.7;

    for (let lat = -60; lat <= 60; lat += 20) {
      ctx.beginPath();
      let started = false;
      for (let lng = 15; lng <= 175; lng += 3) {
        const pt = projectLatLng(lat, lng);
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

    for (let lng = 30; lng <= 165; lng += 20) {
      ctx.beginPath();
      let started = false;
      for (let lat = -80; lat <= 80; lat += 3) {
        const pt = projectLatLng(lat, lng);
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

    // 4. Projected Landmasses with satellite shading
    for (const land of LANDMASSES) {
      const projected = land.coords.map(([lat, lng]) => projectLatLng(lat, lng));
      if (!projected.some((p) => p.visible)) continue;

      ctx.beginPath();
      projected.forEach((p, idx) => {
        if (idx === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      });
      ctx.closePath();

      // Subtle shallow-water halo around coastlines
      ctx.save();
      ctx.shadowColor = 'rgba(56, 189, 248, 0.45)';
      ctx.shadowBlur = 7;
      ctx.fillStyle = land.fill;
      ctx.fill();
      ctx.restore();

      // Inner vegetation/desert gradient highlight for Australia & India
      if (land.name === 'Australia') {
        const ausGrad = ctx.createRadialGradient(
          GLOBE_CX + 62,
          GLOBE_CY + 38,
          6,
          GLOBE_CX + 62,
          GLOBE_CY + 38,
          65,
        );
        ausGrad.addColorStop(0, '#c8804e');
        ausGrad.addColorStop(0.65, '#8c7e4a');
        ausGrad.addColorStop(1, '#3f7b4c');
        ctx.fillStyle = ausGrad;
        ctx.fill();
      } else if (land.name === 'India') {
        const indGrad = ctx.createLinearGradient(
          GLOBE_CX - 65,
          GLOBE_CY - 120,
          GLOBE_CX - 25,
          GLOBE_CY - 30,
        );
        indGrad.addColorStop(0, '#708a52');
        indGrad.addColorStop(0.55, '#468452');
        indGrad.addColorStop(1, '#2f7245');
        ctx.fillStyle = indGrad;
        ctx.fill();
      }

      ctx.strokeStyle = land.stroke;
      ctx.lineWidth = land.name === 'SriLanka' ? 1.5 : 0.9;
      ctx.stroke();
    }

    // 5. Realistic translucent satellite cloud swirls
    const drawCloudBand = (
      x: number,
      y: number,
      rx: number,
      ry: number,
      rot: number,
      alpha: number,
    ) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      const grad = ctx.createRadialGradient(0, 0, rx * 0.1, 0, 0, rx);
      grad.addColorStop(0, `rgba(255, 255, 255, ${alpha})`);
      grad.addColorStop(0.6, `rgba(226, 242, 255, ${alpha * 0.45})`);
      grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    drawCloudBand(GLOBE_CX - 54, GLOBE_CY + 14, 52, 13, -0.35, 0.28);
    drawCloudBand(GLOBE_CX + 12, GLOBE_CY - 38, 44, 11, 0.25, 0.22);
    drawCloudBand(GLOBE_CX - 10, GLOBE_CY + 72, 60, 14, 0.18, 0.26);
    drawCloudBand(GLOBE_CX + 58, GLOBE_CY - 8, 36, 10, -0.4, 0.2);

    // 6. 3D spherical lighting: sunlit upper-left highlight & deep nocturnal limb shadow
    const specular = ctx.createRadialGradient(
      GLOBE_CX - 58,
      GLOBE_CY - 58,
      8,
      GLOBE_CX - 40,
      GLOBE_CY - 40,
      118,
    );
    specular.addColorStop(0, 'rgba(224, 242, 254, 0.22)');
    specular.addColorStop(0.5, 'rgba(186, 230, 253, 0.05)');
    specular.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = specular;
    ctx.fillRect(0, 0, GLOBE_VIEW, GLOBE_VIEW);

    const terminator = ctx.createRadialGradient(
      GLOBE_CX - 34,
      GLOBE_CY - 34,
      GLOBE_R * 0.45,
      GLOBE_CX + 12,
      GLOBE_CY + 12,
      GLOBE_R * 1.05,
    );
    terminator.addColorStop(0, 'rgba(2, 6, 23, 0)');
    terminator.addColorStop(0.7, 'rgba(2, 6, 23, 0.24)');
    terminator.addColorStop(1, 'rgba(2, 6, 23, 0.78)');
    ctx.fillStyle = terminator;
    ctx.fillRect(0, 0, GLOBE_VIEW, GLOBE_VIEW);

    // 7. Crisp atmospheric rim inside clip
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.5)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(GLOBE_CX, GLOBE_CY, GLOBE_R - 1, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();
  }, []);

  return (
    <canvas
      ref={canvasRef}
      style={{ width: '100%', height: '100%' }}
      className="block rounded-full"
    />
  );
}

export function GlobeFlightScene({ onContinue }: GlobeFlightSceneProps) {
  const [phase, setPhase] = useState<FlightPhase>('ready');
  const [planePos, setPlanePos] = useState({ x: 0, y: 0, angle: 35, progress: 0 });
  const [showTouchdown, setShowTouchdown] = useState(false);

  const progressMv = useMotionValue(0);
  const flightControlsRef = useRef<ReturnType<typeof animate> | null>(null);
  const touchdownTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      flightControlsRef.current?.stop();
      if (touchdownTimerRef.current !== null) {
        window.clearTimeout(touchdownTimerRef.current);
      }
    };
  }, []);

  const route = useMemo(() => {
    const start = projectLatLng(SRI_LANKA.lat, SRI_LANKA.lng);
    const end = projectLatLng(PERTH.lat, PERTH.lng);
    // Graceful elevated arch curving gently northeast over the Indian Ocean
    const ctrl = {
      x: (start.x + end.x) / 2 + 24,
      y: (start.y + end.y) / 2 - 42,
    };
    const pathD = `M ${start.x.toFixed(1)} ${start.y.toFixed(1)} Q ${ctrl.x.toFixed(
      1,
    )} ${ctrl.y.toFixed(1)} ${end.x.toFixed(1)} ${end.y.toFixed(1)}`;
    return { start, end, ctrl, pathD };
  }, []);

  useEffect(() => {
    const initialDx = route.ctrl.x - route.start.x;
    const initialDy = route.ctrl.y - route.start.y;
    setPlanePos({
      x: route.start.x,
      y: route.start.y,
      angle: Math.atan2(initialDy, initialDx) * (180 / Math.PI),
      progress: 0,
    });
  }, [route]);

  const handleStartFlight = () => {
    if (phase !== 'ready') return;
    setPhase('flying');
    progressMv.set(0);

    flightControlsRef.current = animate(progressMv, 1, {
      duration: 2.5,
      ease: [0.37, 0, 0.63, 1],
      onUpdate: (t) => {
        const omt = 1 - t;
        const x =
          omt * omt * route.start.x +
          2 * omt * t * route.ctrl.x +
          t * t * route.end.x;
        const y =
          omt * omt * route.start.y +
          2 * omt * t * route.ctrl.y +
          t * t * route.end.y;

        const dx =
          2 * omt * (route.ctrl.x - route.start.x) +
          2 * t * (route.end.x - route.ctrl.x);
        const dy =
          2 * omt * (route.ctrl.y - route.start.y) +
          2 * t * (route.end.y - route.ctrl.y);
        const angle = Math.atan2(dy, dx) * (180 / Math.PI);

        setPlanePos({ x, y, angle, progress: t });
      },
      onComplete: () => {
        setShowTouchdown(true);
        touchdownTimerRef.current = window.setTimeout(() => {
          setPhase('arrived');
        }, 520);
      },
    });
  };

  const kmFlown = Math.round(planePos.progress * TOTAL_DISTANCE_KM);

  return (
    <div className="scene-safe-padding relative flex h-full w-full flex-col justify-between overflow-hidden bg-[#050814]">
      {/* Deep cosmic gradient & starfield */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 44%, rgba(14, 34, 68, 0.55) 0%, rgba(7, 11, 24, 0.94) 60%, #050814 100%)',
        }}
      />
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        {SPACE_STARS.map((s, idx) => (
          <motion.span
            key={idx}
            className="absolute rounded-full bg-white"
            style={{
              left: `${s.x}%`,
              top: `${s.y}%`,
              width: s.size,
              height: s.size,
            }}
            animate={{ opacity: [0.18, 0.9, 0.18] }}
            transition={{
              duration: 3.4,
              repeat: Infinity,
              delay: s.delay,
              ease: 'easeInOut',
            }}
          />
        ))}
      </div>

      {/* Top Flight Telemetry Bar */}
      <header className="relative z-10 flex items-center justify-between border-b border-white/10 pb-2.5">
        <div className="flex items-center gap-2">
          <span className="h-1.5 w-1.5 rounded-full bg-[#FACC15] shadow-[0_0_8px_#FACC15]" />
          <span className="font-telemetry text-[10px] tracking-[0.2em] text-[#E7D4A3]/85 uppercase">
            {phase === 'arrived' ? 'Touchdown // Perth' : 'Route // CMB → PER'}
          </span>
        </div>
        <span className="font-telemetry text-[10px] tabular-nums tracking-[0.14em] text-slate-300">
          {phase === 'ready'
            ? '5,742 KM'
            : phase === 'flying'
              ? `${kmFlown.toLocaleString()} KM`
              : 'ARRIVED'}
        </span>
      </header>

      {/* Main Stage: Either Interactive Globe or Reunited Couple Reveal */}
      <div className="relative z-10 flex min-h-0 flex-1 flex-col items-center justify-center py-1.5 sm:py-2">
        <AnimatePresence mode="wait">
          {phase !== 'arrived' ? (
            <motion.div
              key="globe-stage"
              initial={{ opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 1.06 }}
              transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
              className="flex w-full flex-col items-center"
            >
              {/* Title */}
              <div className="mb-2.5 text-center sm:mb-3">
                <h2 className="font-editorial text-[26px] leading-tight font-semibold text-white sm:text-[28px]">
                  Across the Indian Ocean
                </h2>
                <p className="mt-0.5 text-xs text-[#E7D4A3]/80">
                  Sri Lanka to Perth, Australia
                </p>
              </div>

              {/* Realistic Globe Container (scales cleanly on short 640px & tall 932px screens) */}
              <div
                className="relative aspect-square w-[min(82vw,336px,46dvh)] rounded-full"
                style={{
                  boxShadow:
                    '0 0 54px rgba(56, 189, 248, 0.24), 0 0 18px rgba(231, 212, 163, 0.12)',
                }}
              >
                <EarthGlobeCanvas />

                {/* SVG Flight Path, Contrail & F1 Mini Plane */}
                <svg
                  viewBox={`0 0 ${GLOBE_VIEW} ${GLOBE_VIEW}`}
                  className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
                >
                  <defs>
                    <linearGradient id="contrailGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="#E10600" stopOpacity="0.9" />
                      <stop offset="55%" stopColor="#FACC15" stopOpacity="0.95" />
                      <stop offset="100%" stopColor="#FFFFFF" stopOpacity="1" />
                    </linearGradient>
                    <filter id="glowLine">
                      <feGaussianBlur stdDeviation="2.2" result="blur" />
                      <feMerge>
                        <feMergeNode in="blur" />
                        <feMergeNode in="SourceGraphic" />
                      </feMerge>
                    </filter>
                  </defs>

                  {/* Dashed preview route */}
                  <path
                    d={route.pathD}
                    fill="none"
                    stroke="rgba(231, 212, 163, 0.35)"
                    strokeWidth="1.5"
                    strokeDasharray="4 5"
                  />

                  {/* Animated glowing F1 slipstream contrail */}
                  {phase === 'flying' && (
                    <motion.path
                      d={route.pathD}
                      fill="none"
                      stroke="url(#contrailGrad)"
                      strokeWidth="3"
                      strokeLinecap="round"
                      filter="url(#glowLine)"
                      initial={{ pathLength: 0, opacity: 0.9 }}
                      animate={{ pathLength: 1, opacity: 1 }}
                      transition={{ duration: 2.5, ease: [0.37, 0, 0.63, 1] }}
                    />
                  )}

                  {/* Ground pin dots */}
                  <circle
                    cx={route.start.x}
                    cy={route.start.y}
                    r="4"
                    fill="#FACC15"
                    stroke="#090D1A"
                    strokeWidth="1.5"
                  />
                  <circle
                    cx={route.end.x}
                    cy={route.end.y}
                    r="4.5"
                    fill="#E10600"
                    stroke="#FACC15"
                    strokeWidth="1.5"
                  />

                  {/* Touchdown ripple in Perth */}
                  {showTouchdown && (
                    <motion.circle
                      cx={route.end.x}
                      cy={route.end.y}
                      r="6"
                      fill="none"
                      stroke="#FACC15"
                      strokeWidth="2.5"
                      initial={{ r: 6, opacity: 1 }}
                      animate={{ r: 34, opacity: 0 }}
                      transition={{ duration: 0.55, ease: 'easeOut' }}
                    />
                  )}
                </svg>

                {/* Sri Lanka Pin — Munchkin (Artwork Portrait Badge, interactive button) */}
                {phase === 'ready' && (
                  <div
                    className="absolute z-20 -translate-x-1/2 -translate-y-1/2"
                    style={{
                      left: `${(route.start.x / GLOBE_VIEW) * 100}%`,
                      top: `${(route.start.y / GLOBE_VIEW) * 100}%`,
                    }}
                  >
                    <motion.button
                      type="button"
                      onClick={handleStartFlight}
                      whileTap={{ scale: 0.92 }}
                      aria-label="Tap Munchkin in Sri Lanka to fly to Cookie in Perth"
                      className="group relative flex flex-col items-center touch-manipulation focus:outline-none"
                    >
                      {/* Pulsing gold radar halo */}
                      <motion.span
                        aria-hidden="true"
                        className="absolute -inset-2.5 rounded-full border-2 border-[#FACC15]/75"
                        animate={{ scale: [0.92, 1.38], opacity: [0.85, 0] }}
                        transition={{
                          duration: 1.65,
                          repeat: Infinity,
                          ease: 'easeOut',
                        }}
                      />
                      <span className="relative h-14 w-14 overflow-hidden rounded-full border-2 border-[#FACC15] bg-[#090D1A] shadow-[0_0_20px_rgba(250,204,21,0.55)]">
                        <img
                          src={ASSETS.munchkinPin}
                          alt="Munchkin in Sri Lanka"
                          className="h-full w-full object-cover"
                        />
                      </span>
                      <span className="mt-1 rounded-full border border-[#FACC15]/45 bg-[#090D1A]/90 px-2.5 py-0.5 font-telemetry text-[9px] font-semibold tracking-wider text-[#FACC15] shadow-md uppercase whitespace-nowrap">
                        Sri Lanka • Tap
                      </span>
                    </motion.button>
                  </div>
                )}

                {/* Perth Pin — Cookie (Artwork Portrait Badge) */}
                <div
                  className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-1/2"
                  style={{
                    left: `${(route.end.x / GLOBE_VIEW) * 100}%`,
                    top: `${(route.end.y / GLOBE_VIEW) * 100}%`,
                  }}
                >
                  <div className="relative flex flex-col items-center">
                    <motion.span
                      aria-hidden="true"
                      className="absolute -inset-1.5 rounded-full border border-[#E7D4A3]/55"
                      animate={{ scale: [1, 1.24, 1], opacity: [0.5, 0.15, 0.5] }}
                      transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
                    />
                    <span className="relative h-12 w-12 overflow-hidden rounded-full border-2 border-[#E7D4A3] bg-[#090D1A] shadow-[0_0_16px_rgba(231,212,163,0.45)]">
                      <img
                        src={ASSETS.cookiePin}
                        alt="Cookie in Perth"
                        className="h-full w-full object-cover"
                      />
                    </span>
                    <span className="mt-1 rounded-full border border-white/20 bg-[#090D1A]/90 px-2 py-0.5 font-telemetry text-[9px] tracking-wider text-slate-200 uppercase whitespace-nowrap">
                      Perth
                    </span>
                  </div>
                </div>

                {/* Flying F1-Themed Mini Plane + Munchkin Cockpit Badge */}
                {phase === 'flying' && (
                  <div
                    className="pointer-events-none absolute z-30"
                    style={{
                      left: `${(planePos.x / GLOBE_VIEW) * 100}%`,
                      top: `${(planePos.y / GLOBE_VIEW) * 100}%`,
                      transform: 'translate(-50%, -50%)',
                    }}
                  >
                    <div className="relative flex items-center justify-center">
                      {/* Sleek F1 Navy / Red / Yellow Mini Plane SVG rotated along curve tangent */}
                      <div
                        style={{
                          transform: `rotate(${planePos.angle}deg)`,
                        }}
                      >
                        <svg
                          width="56"
                          height="44"
                          viewBox="0 0 64 48"
                          className="drop-shadow-[0_6px_12px_rgba(0,0,0,0.75)]"
                        >
                          {/* Rear F1 spoiler / tailplane */}
                          <path d="M5 17 L15 20 L15 28 L5 31 Z" fill="#E10600" />
                          <rect x="4" y="15" width="3" height="18" rx="1.5" fill="#FACC15" />
                          {/* Swept F1 mini wings */}
                          <path
                            d="M25 22 L19 4 L29 6 L37 22 Z"
                            fill="#0F172A"
                            stroke="#E7D4A3"
                            strokeWidth="0.8"
                          />
                          <path
                            d="M25 26 L19 44 L29 42 L37 26 Z"
                            fill="#0F172A"
                            stroke="#E7D4A3"
                            strokeWidth="0.8"
                          />
                          {/* Red & gold wing racing stripes */}
                          <path d="M22 10 L29 11 L32 19 L25 18 Z" fill="#E10600" />
                          <path d="M22 38 L29 37 L32 29 L25 30 Z" fill="#E10600" />
                          <line x1="21" y1="6.5" x2="29" y2="8" stroke="#FACC15" strokeWidth="1.6" />
                          <line x1="21" y1="41.5" x2="29" y2="40" stroke="#FACC15" strokeWidth="1.6" />
                          {/* Sleek F1 nosecone & fuselage */}
                          <path
                            d="M12 20 C24 17, 46 18, 60 24 C46 30, 24 31, 12 28 Z"
                            fill="#10172A"
                            stroke="#FACC15"
                            strokeWidth="1.1"
                          />
                          {/* Nose racing tip */}
                          <path d="M50 21.5 L60 24 L50 26.5 Z" fill="#FACC15" />
                          {/* Racing center stripe */}
                          <line x1="15" y1="24" x2="50" y2="24" stroke="#E10600" strokeWidth="2.4" />
                        </svg>
                      </div>

                      {/* Munchkin's actual circular artwork portrait riding on board */}
                      <div className="absolute -top-5 left-1/2 h-9 w-9 -translate-x-1/2 overflow-hidden rounded-full border-2 border-[#FACC15] bg-[#090D1A] shadow-[0_0_14px_rgba(250,204,21,0.75)]">
                        <img
                          src={ASSETS.munchkinPin}
                          alt="Munchkin flying"
                          className="h-full w-full object-cover"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </motion.div>
          ) : (
            <motion.div
              key="together-reveal"
              initial={{ opacity: 0, scale: 0.92, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 1.03 }}
              transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
              className="flex h-full w-full flex-col items-center justify-center gap-3"
            >
              {/* Framed globe-couple.jpeg Keepsake Card */}
              <motion.button
                type="button"
                onClick={onContinue}
                whileTap={{ scale: 0.985 }}
                className="group relative flex min-h-0 w-full max-w-[min(290px,42dvh)] flex-1 max-h-[min(470px,62dvh)] flex-col overflow-hidden rounded-[28px] border border-[#E7D4A3]/35 bg-[#090D1A] shadow-[0_22px_60px_rgba(0,0,0,0.75)] touch-manipulation focus:outline-none"
              >
                <img
                  src={ASSETS.globeCouple}
                  alt="Munchkin and Cookie reunited on top of the Earth"
                  className="h-full w-full object-cover object-center transition-transform duration-500 group-hover:scale-[1.02]"
                />
                <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#090D1A] via-[#090D1A]/75 to-transparent px-4 pt-12 pb-4 text-left">
                  <div className="flex items-center gap-1.5 font-telemetry text-[10px] tracking-[0.18em] text-[#FACC15] uppercase">
                    <Sparkles className="h-3 w-3" />
                    <span>Together in Perth</span>
                  </div>
                  <p className="mt-1 font-editorial text-2xl font-semibold text-white">
                    Munchkin &amp; Cookie
                  </p>
                </div>
              </motion.button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Bottom Prompt / CTA Dock */}
      <div className="relative z-10 shrink-0 pt-1">
        <AnimatePresence mode="wait">
          {phase === 'ready' && (
            <motion.div
              key="dock-ready"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              className="glass-keepsake flex items-center justify-between gap-3 rounded-2xl px-4 py-3"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#FACC15]/30 bg-[#FACC15]/10 text-[#FACC15]">
                  <Plane className="h-4 w-4" />
                </div>
                <p className="text-xs leading-snug text-slate-200">
                  <span className="font-semibold text-[#FACC15]">Tap Munchkin</span> in Sri
                  Lanka to fly over to Cookie in Perth
                </p>
              </div>
              <motion.button
                type="button"
                whileTap={{ scale: 0.94 }}
                onClick={handleStartFlight}
                className="shrink-0 rounded-xl border border-[#FACC15]/45 bg-[#FACC15]/15 px-3 py-2 font-telemetry text-[10px] font-semibold tracking-wider text-[#FACC15] uppercase touch-manipulation hover:bg-[#FACC15]/25"
              >
                Fly
              </motion.button>
            </motion.div>
          )}

          {phase === 'flying' && (
            <motion.div
              key="dock-flying"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              className="glass-keepsake rounded-2xl px-4 py-3 text-center"
            >
              <p className="font-telemetry text-[11px] tracking-[0.18em] text-[#E7D4A3] uppercase">
                En route to Perth • Slipstream Active
              </p>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#E10600] via-[#FACC15] to-[#E7D4A3] transition-[width] duration-75"
                  style={{ width: `${Math.round(planePos.progress * 100)}%` }}
                />
              </div>
            </motion.div>
          )}

          {phase === 'arrived' && (
            <motion.button
              key="dock-arrived"
              type="button"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              whileTap={{ scale: 0.97 }}
              onClick={onContinue}
              className="flex min-h-[52px] w-full touch-manipulation items-center justify-center gap-2.5 rounded-2xl border border-[#E7D4A3]/45 bg-gradient-to-r from-[#17223B] via-[#1E2C4C] to-[#17223B] px-5 text-sm font-semibold tracking-wide text-white shadow-[0_12px_30px_rgba(0,0,0,0.5),inset_0_1px_0_rgba(231,212,163,0.3)] transition-colors hover:border-[#FACC15]/70"
            >
              <span>Tap to Continue to the Cake</span>
              <ArrowRight className="h-4 w-4 text-[#FACC15]" />
            </motion.button>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
