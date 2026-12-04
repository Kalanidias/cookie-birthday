import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { motion, AnimatePresence, animate, useMotionValue } from 'framer-motion';
import { ArrowRight, Plane, RotateCcw, Sparkles } from 'lucide-react';
import { ASSETS } from '../assets';

interface GlobeFlightSceneProps {
  onContinue: () => void;
}

type FlightPhase = 'ready' | 'flying' | 'arrived';

interface GeoPoint {
  lat: number;
  lng: number;
}

interface GlobeView {
  lat: number;
  lng: number;
  zoom: number;
}

interface ProjectedPoint {
  x: number;
  y: number;
  cosC: number;
  visible: boolean;
  opacity: number;
}

const DEFAULT_VIEW: GlobeView = { lat: -12.5, lng: 95.5, zoom: 1.0 };
const FLIGHT_FOCUS_VIEW: GlobeView = { lat: -12.5, lng: 97.5, zoom: 1.18 };
const MIN_ZOOM = 0.85;
const MAX_ZOOM = 2.4;

const GLOBE_VIEW = 360;
const GLOBE_CX = GLOBE_VIEW / 2;
const GLOBE_CY = GLOBE_VIEW / 2;
const GLOBE_R = 136;

const SRI_LANKA: GeoPoint = { lat: 7.4, lng: 80.7 };
const PERTH: GeoPoint = { lat: -31.95, lng: 115.86 };
const TOTAL_DISTANCE_KM = 5742;

const DEG = Math.PI / 180;

function clamp(val: number, min: number, max: number) {
  return Math.max(min, Math.min(max, val));
}

function wrapLng(lng: number) {
  let wrapped = ((lng + 180) % 360 + 360) % 360 - 180;
  if (wrapped === -180) wrapped = 180;
  return wrapped;
}

function shortestLngDelta(from: number, to: number) {
  let delta = wrapLng(to) - wrapLng(from);
  if (delta > 180) delta -= 360;
  if (delta < -180) delta += 360;
  return delta;
}

function latLngToCartesian(lat: number, lng: number): [number, number, number] {
  const phi = lat * DEG;
  const lambda = lng * DEG;
  return [
    Math.cos(phi) * Math.cos(lambda),
    Math.cos(phi) * Math.sin(lambda),
    Math.sin(phi),
  ];
}

function cartesianToLatLng(x: number, y: number, z: number): GeoPoint {
  const lat = Math.asin(clamp(z, -1, 1)) / DEG;
  const lng = Math.atan2(y, x) / DEG;
  return { lat, lng };
}

/** True 3D great-circle spherical interpolation between two geo coordinates */
function slerpGeo(a: GeoPoint, b: GeoPoint, t: number): GeoPoint {
  const va = latLngToCartesian(a.lat, a.lng);
  const vb = latLngToCartesian(b.lat, b.lng);
  const dot = clamp(va[0] * vb[0] + va[1] * vb[1] + va[2] * vb[2], -1, 1);
  const omega = Math.acos(dot);
  if (omega < 1e-5) return a;
  const sinOmega = Math.sin(omega);
  const s0 = Math.sin((1 - t) * omega) / sinOmega;
  const s1 = Math.sin(t * omega) / sinOmega;
  return cartesianToLatLng(
    s0 * va[0] + s1 * vb[0],
    s0 * va[1] + s1 * vb[1],
    s0 * va[2] + s1 * vb[2],
  );
}

/** Project a lat/lng (plus optional altitude >= 1) into SVG/Canvas view space */
function projectGeo(
  lat: number,
  lng: number,
  view: GlobeView,
  altitude = 1.0,
): ProjectedPoint {
  const phi = lat * DEG;
  const lambda = lng * DEG;
  const phi0 = view.lat * DEG;
  const lambda0 = view.lng * DEG;
  const dLambda = lambda - lambda0;

  const cosC =
    Math.sin(phi0) * Math.sin(phi) +
    Math.cos(phi0) * Math.cos(phi) * Math.cos(dLambda);

  const r = GLOBE_R * view.zoom * altitude;
  const x = GLOBE_CX + r * Math.cos(phi) * Math.sin(dLambda);
  const y =
    GLOBE_CY -
    r *
      (Math.cos(phi0) * Math.sin(phi) -
        Math.sin(phi0) * Math.cos(phi) * Math.cos(dLambda));

  const visible = cosC >= -0.02;
  const opacity =
    cosC <= -0.04 ? 0 : cosC < 0.24 ? (cosC + 0.04) / 0.28 : 1;

  return { x, y, cosC, visible, opacity };
}

/** Pre-sampled 3D great-circle route points from Sri Lanka to Perth with gentle flight arch */
const ROUTE_SAMPLES = 44;
const ROUTE_GEO_POINTS: readonly { lat: number; lng: number; altitude: number; t: number }[] =
  Array.from({ length: ROUTE_SAMPLES + 1 }, (_, idx) => {
    const t = idx / ROUTE_SAMPLES;
    const pt = slerpGeo(SRI_LANKA, PERTH, t);
    const altitude = 1 + 0.13 * Math.sin(Math.PI * t);
    return { ...pt, altitude, t };
  });

// World landmasses so rotating the interactive globe in any direction reveals authentic continents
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
  // East & Central Asia
  {
    name: 'EurasiaEast',
    fill: '#497c54',
    stroke: '#84b790',
    coords: [
      [66, 65], [68, 100], [64, 140], [55, 142], [43, 134], [39, 121], [31, 122],
      [22, 114], [21, 106], [26, 92], [32, 77], [40, 66], [52, 58],
    ],
  },
  // Japan
  {
    name: 'Japan',
    fill: '#3f7d52',
    stroke: '#84c295',
    coords: [
      [44, 143], [39, 142], [35, 139], [31, 131], [34, 132], [38, 139], [42, 140],
    ],
  },
  // Philippines
  {
    name: 'Philippines',
    fill: '#3b7c50',
    stroke: '#7fc092',
    coords: [
      [18.5, 121.5], [14.5, 122.5], [8.0, 126.0], [6.5, 124.0], [12.0, 120.5], [16.5, 120.0],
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
  // New Guinea
  {
    name: 'NewGuinea',
    fill: '#39784c',
    stroke: '#7bb98d',
    coords: [
      [-1.5, 131.5], [-3.0, 141.0], [-9.5, 150.0], [-9.0, 143.0], [-6.0, 138.0], [-3.5, 132.0],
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
  // New Zealand
  {
    name: 'NewZealand',
    fill: '#468757',
    stroke: '#8ec79c',
    coords: [
      [-35.0, 173.5], [-39.0, 177.5], [-46.2, 168.0], [-45.5, 166.5], [-40.5, 172.5], [-36.5, 174.0],
    ],
  },
  // Madagascar
  {
    name: 'Madagascar',
    fill: '#477c52',
    stroke: '#7db48a',
    coords: [
      [-12.5, 49.2], [-16.0, 50.2], [-25.0, 47.0], [-25.2, 44.0], [-18.5, 44.2],
    ],
  },
  // Africa
  {
    name: 'Africa',
    fill: '#7d834f',
    stroke: '#b5b884',
    coords: [
      [35, -6], [36, 10], [31, 32], [15, 42], [11.5, 51], [2, 45.5], [-6, 39.5],
      [-18, 37], [-34, 26], [-34, 18], [-22, 14], [-6, 12], [5, 2], [5, -10],
      [15, -17], [28, -13],
    ],
  },
  // Arabian Peninsula
  {
    name: 'Arabia',
    fill: '#9e845c',
    stroke: '#cfb892',
    coords: [
      [29, 48], [26, 56], [22.5, 59.8], [16, 52.5], [12.8, 44], [20, 40], [27, 42],
    ],
  },
  // Europe
  {
    name: 'Europe',
    fill: '#487954',
    stroke: '#87b892',
    coords: [
      [36, -9], [43, -9], [48, -4], [58, 5], [70, 25], [66, 55], [48, 46],
      [42, 30], [38, 22], [44, 12], [40, 2],
    ],
  },
  // North America
  {
    name: 'NorthAmerica',
    fill: '#4d7c54',
    stroke: '#8ab892',
    coords: [
      [70, -162], [68, -120], [58, -78], [47, -56], [25, -80], [16, -86],
      [8, -78], [16, -98], [32, -117], [50, -128], [60, -148],
    ],
  },
  // South America
  {
    name: 'SouthAmerica',
    fill: '#407b4e',
    stroke: '#82be90',
    coords: [
      [11, -74], [6, -54], [-6, -35], [-23, -43], [-38, -58], [-54, -68],
      [-46, -75], [-18, -71], [-4, -81], [7, -78],
    ],
  },
];

const SPACE_STARS = Array.from({ length: 42 }, (_, i) => ({
  x: ((i * 37 + 13) % 94) + 3,
  y: ((i * 53 + 7) % 92) + 4,
  size: i % 5 === 0 ? 2.2 : i % 2 === 0 ? 1.5 : 1,
  delay: (i % 7) * 0.45,
}));

function EarthGlobeCanvas({ view }: { view: GlobeView }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetSize = Math.round(GLOBE_VIEW * dpr);
    if (canvas.width !== targetSize || canvas.height !== targetSize) {
      canvas.width = targetSize;
      canvas.height = targetSize;
    }

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, GLOBE_VIEW, GLOBE_VIEW);

    const sphereR = GLOBE_R * view.zoom;

    // Outer atmospheric glow behind Earth sphere
    const atmoGrad = ctx.createRadialGradient(
      GLOBE_CX,
      GLOBE_CY,
      sphereR * 0.92,
      GLOBE_CX,
      GLOBE_CY,
      sphereR + 24,
    );
    atmoGrad.addColorStop(0, 'rgba(56, 189, 248, 0.28)');
    atmoGrad.addColorStop(0.55, 'rgba(56, 189, 248, 0.08)');
    atmoGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = atmoGrad;
    ctx.beginPath();
    ctx.arc(GLOBE_CX, GLOBE_CY, sphereR + 24, 0, Math.PI * 2);
    ctx.fill();

    // Clip to Earth sphere
    ctx.save();
    ctx.beginPath();
    ctx.arc(GLOBE_CX, GLOBE_CY, sphereR, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();

    // 1. Deep Indian Ocean satellite bathymetry base
    const oceanGrad = ctx.createRadialGradient(
      GLOBE_CX - sphereR * 0.32,
      GLOBE_CY - sphereR * 0.34,
      sphereR * 0.12,
      GLOBE_CX,
      GLOBE_CY,
      sphereR * 1.15,
    );
    oceanGrad.addColorStop(0, '#1e76b8');
    oceanGrad.addColorStop(0.38, '#134e8a');
    oceanGrad.addColorStop(0.75, '#0b2c59');
    oceanGrad.addColorStop(1, '#051530');
    ctx.fillStyle = oceanGrad;
    ctx.fillRect(0, 0, GLOBE_VIEW, GLOBE_VIEW);

    // 2. Subtle ocean current & turquoise continental shelf glow
    const shelfPt = projectGeo(-18, 108, view);
    if (shelfPt.cosC > -0.3) {
      const shelfGrad = ctx.createRadialGradient(
        shelfPt.x,
        shelfPt.y,
        sphereR * 0.08,
        shelfPt.x,
        shelfPt.y,
        sphereR * 0.6,
      );
      shelfGrad.addColorStop(0, 'rgba(56, 189, 248, 0.22)');
      shelfGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = shelfGrad;
      ctx.fillRect(0, 0, GLOBE_VIEW, GLOBE_VIEW);
    }

    // 3. Fine navigation graticule (latitude & longitude hairlines across full sphere)
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.11)';
    ctx.lineWidth = 0.7;

    for (let lat = -60; lat <= 60; lat += 20) {
      ctx.beginPath();
      let started = false;
      for (let lng = -180; lng <= 180; lng += 5) {
        const pt = projectGeo(lat, lng, view);
        if (pt.cosC >= 0) {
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

    for (let lng = -180; lng < 180; lng += 20) {
      ctx.beginPath();
      let started = false;
      for (let lat = -80; lat <= 80; lat += 5) {
        const pt = projectGeo(lat, lng, view);
        if (pt.cosC >= 0) {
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

    // 4. Projected Landmasses with horizon clamping so polygons stay crisp during rotation
    for (const land of LANDMASSES) {
      const projected = land.coords.map(([lat, lng]) => projectGeo(lat, lng, view));
      if (!projected.some((p) => p.cosC > 0)) continue;

      ctx.beginPath();
      projected.forEach((p, idx) => {
        let px = p.x;
        let py = p.y;
        // Clamp back-hemisphere vertices smoothly onto the horizon limb so polygons don't fold across the front
        if (p.cosC < 0) {
          const dx = px - GLOBE_CX;
          const dy = py - GLOBE_CY;
          const len = Math.hypot(dx, dy) || 1;
          px = GLOBE_CX + (dx / len) * (sphereR + 2);
          py = GLOBE_CY + (dy / len) * (sphereR + 2);
        }
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.closePath();

      ctx.save();
      ctx.shadowColor = 'rgba(56, 189, 248, 0.42)';
      ctx.shadowBlur = 7;
      ctx.fillStyle = land.fill;
      ctx.fill();
      ctx.restore();

      if (land.name === 'Australia') {
        const ausCenter = projectGeo(-25, 134, view);
        const ausGrad = ctx.createRadialGradient(
          ausCenter.x,
          ausCenter.y,
          sphereR * 0.04,
          ausCenter.x,
          ausCenter.y,
          sphereR * 0.46,
        );
        ausGrad.addColorStop(0, '#c8804e');
        ausGrad.addColorStop(0.65, '#8c7e4a');
        ausGrad.addColorStop(1, '#3f7b4c');
        ctx.fillStyle = ausGrad;
        ctx.fill();
      } else if (land.name === 'India') {
        const indN = projectGeo(30, 77, view);
        const indS = projectGeo(10, 79, view);
        const indGrad = ctx.createLinearGradient(indN.x, indN.y, indS.x, indS.y);
        indGrad.addColorStop(0, '#708a52');
        indGrad.addColorStop(0.55, '#468452');
        indGrad.addColorStop(1, '#2f7245');
        ctx.fillStyle = indGrad;
        ctx.fill();
      }

      ctx.strokeStyle = land.stroke;
      ctx.lineWidth = land.name === 'SriLanka' ? 1.6 : 0.9;
      ctx.stroke();
    }

    // 5. Realistic translucent satellite cloud swirls rotating with the Earth
    const drawGeoCloud = (
      lat: number,
      lng: number,
      rx: number,
      ry: number,
      rot: number,
      alpha: number,
    ) => {
      const pt = projectGeo(lat, lng, view);
      if (pt.cosC < 0.05) return;
      const fade = Math.min(1, pt.cosC * 1.6) * alpha;
      const sRx = rx * view.zoom;
      const sRy = ry * view.zoom;
      ctx.save();
      ctx.translate(pt.x, pt.y);
      ctx.rotate(rot);
      const grad = ctx.createRadialGradient(0, 0, sRx * 0.1, 0, 0, sRx);
      grad.addColorStop(0, `rgba(255, 255, 255, ${fade})`);
      grad.addColorStop(0.6, `rgba(226, 242, 255, ${fade * 0.45})`);
      grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(0, 0, sRx, sRy, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    drawGeoCloud(-16, 72, 46, 12, -0.35, 0.25);
    drawGeoCloud(4, 102, 40, 10, 0.25, 0.2);
    drawGeoCloud(-40, 92, 54, 13, 0.18, 0.24);
    drawGeoCloud(-8, 122, 34, 9, -0.4, 0.18);

    // 6. 3D spherical lighting: sunlit upper-left highlight & deep nocturnal limb shadow
    const specular = ctx.createRadialGradient(
      GLOBE_CX - sphereR * 0.38,
      GLOBE_CY - sphereR * 0.38,
      sphereR * 0.06,
      GLOBE_CX - sphereR * 0.26,
      GLOBE_CY - sphereR * 0.26,
      sphereR * 0.8,
    );
    specular.addColorStop(0, 'rgba(224, 242, 254, 0.22)');
    specular.addColorStop(0.5, 'rgba(186, 230, 253, 0.05)');
    specular.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = specular;
    ctx.fillRect(0, 0, GLOBE_VIEW, GLOBE_VIEW);

    const terminator = ctx.createRadialGradient(
      GLOBE_CX - sphereR * 0.22,
      GLOBE_CY - sphereR * 0.22,
      sphereR * 0.45,
      GLOBE_CX + sphereR * 0.08,
      GLOBE_CY + sphereR * 0.08,
      sphereR * 1.05,
    );
    terminator.addColorStop(0, 'rgba(2, 6, 23, 0)');
    terminator.addColorStop(0.7, 'rgba(2, 6, 23, 0.24)');
    terminator.addColorStop(1, 'rgba(2, 6, 23, 0.78)');
    ctx.fillStyle = terminator;
    ctx.fillRect(0, 0, GLOBE_VIEW, GLOBE_VIEW);

    // 7. Crisp atmospheric rim inside clip
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.55)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(GLOBE_CX, GLOBE_CY, sphereR - 1, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();
    ctx.restore();
  }, [view]);

  return (
    <canvas
      ref={canvasRef}
      style={{ width: '100%', height: '100%' }}
      className="pointer-events-none block"
    />
  );
}

export function GlobeFlightScene({ onContinue }: GlobeFlightSceneProps) {
  const [phase, setPhase] = useState<FlightPhase>('ready');
  const [view, setView] = useState<GlobeView>(DEFAULT_VIEW);
  const [flightProgress, setFlightProgress] = useState(0);
  const [showTouchdown, setShowTouchdown] = useState(false);

  const viewRef = useRef<GlobeView>(DEFAULT_VIEW);
  viewRef.current = view;

  const globeContainerRef = useRef<HTMLDivElement | null>(null);
  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchDistRef = useRef<number | null>(null);
  const dragDistanceRef = useRef(0);
  const cameraAnimRef = useRef<ReturnType<typeof animate> | null>(null);
  const flightControlsRef = useRef<ReturnType<typeof animate> | null>(null);
  const touchdownTimerRef = useRef<number | null>(null);

  const progressMv = useMotionValue(0);
  const cameraMv = useMotionValue(0);

  const stopCameraAnim = useCallback(() => {
    cameraAnimRef.current?.stop();
    cameraAnimRef.current = null;
  }, []);

  const animateCameraTo = useCallback(
    (target: GlobeView, duration = 0.6) => {
      stopCameraAnim();
      const start = { ...viewRef.current };
      const dLat = target.lat - start.lat;
      const dLng = shortestLngDelta(start.lng, target.lng);
      const dZoom = target.zoom - start.zoom;

      if (Math.abs(dLat) < 0.05 && Math.abs(dLng) < 0.05 && Math.abs(dZoom) < 0.005) {
        setView(target);
        return;
      }

      cameraMv.set(0);
      cameraAnimRef.current = animate(cameraMv, 1, {
        duration,
        ease: [0.22, 1, 0.36, 1],
        onUpdate: (p) => {
          setView({
            lat: clamp(start.lat + dLat * p, -68, 68),
            lng: wrapLng(start.lng + dLng * p),
            zoom: clamp(start.zoom + dZoom * p, MIN_ZOOM, MAX_ZOOM),
          });
        },
      });
    },
    [cameraMv, stopCameraAnim],
  );

  useEffect(() => {
    return () => {
      stopCameraAnim();
      flightControlsRef.current?.stop();
      if (touchdownTimerRef.current !== null) {
        window.clearTimeout(touchdownTimerRef.current);
      }
    };
  }, [stopCameraAnim]);

  // Smooth scroll-wheel zoom (desktop / trackpad) attached non-passively on the globe area only
  useEffect(() => {
    const el = globeContainerRef.current;
    if (!el || phase === 'arrived') return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      stopCameraAnim();
      const factor = Math.exp(-e.deltaY * 0.0018);
      setView((prev) => ({
        ...prev,
        zoom: clamp(prev.zoom * factor, MIN_ZOOM, MAX_ZOOM),
      }));
    };

    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, [phase, stopCameraAnim]);

  const handlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    // Allow interactive buttons inside the globe to handle clicks cleanly, while still supporting drag/pinch
    const targetEl = e.target as HTMLElement | null;
    if (targetEl?.closest('[data-globe-control="reset"]')) return;

    stopCameraAnim();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (activePointersRef.current.size === 1) {
      dragDistanceRef.current = 0;
      pinchDistRef.current = null;
    } else if (activePointersRef.current.size === 2) {
      const pts = Array.from(activePointersRef.current.values());
      pinchDistRef.current = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
    }
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!activePointersRef.current.has(e.pointerId)) return;

    const prevPt = activePointersRef.current.get(e.pointerId)!;
    const nextPt = { x: e.clientX, y: e.clientY };
    const rect = globeContainerRef.current?.getBoundingClientRect();
    const stageWidth = rect && rect.width > 0 ? rect.width : GLOBE_VIEW;

    if (activePointersRef.current.size === 1) {
      const dx = nextPt.x - prevPt.x;
      const dy = nextPt.y - prevPt.y;
      dragDistanceRef.current += Math.hypot(dx, dy);
      activePointersRef.current.set(e.pointerId, nextPt);

      if (dragDistanceRef.current > 2) {
        const degPerPx = (0.46 / viewRef.current.zoom) * (GLOBE_VIEW / stageWidth);
        setView((prev) => ({
          ...prev,
          lng: wrapLng(prev.lng - dx * degPerPx),
          lat: clamp(prev.lat + dy * degPerPx, -68, 68),
        }));
      }
    } else if (activePointersRef.current.size >= 2) {
      const prevPts = Array.from(activePointersRef.current.values());
      const prevMid = {
        x: (prevPts[0].x + prevPts[1].x) / 2,
        y: (prevPts[0].y + prevPts[1].y) / 2,
      };

      activePointersRef.current.set(e.pointerId, nextPt);
      const currPts = Array.from(activePointersRef.current.values());
      const currDist = Math.hypot(currPts[1].x - currPts[0].x, currPts[1].y - currPts[0].y);
      const currMid = {
        x: (currPts[0].x + currPts[1].x) / 2,
        y: (currPts[0].y + currPts[1].y) / 2,
      };

      const prevDist = pinchDistRef.current ?? currDist;
      pinchDistRef.current = currDist;
      const ratio = prevDist > 4 ? currDist / prevDist : 1;
      const midDx = currMid.x - prevMid.x;
      const midDy = currMid.y - prevMid.y;
      dragDistanceRef.current += 10;

      const degPerPx = (0.42 / viewRef.current.zoom) * (GLOBE_VIEW / stageWidth);
      setView((prev) => ({
        lat: clamp(prev.lat + midDy * degPerPx, -68, 68),
        lng: wrapLng(prev.lng - midDx * degPerPx),
        zoom: clamp(prev.zoom * ratio, MIN_ZOOM, MAX_ZOOM),
      }));
    }
  };

  const handlePointerUpOrCancel = (e: ReactPointerEvent<HTMLDivElement>) => {
    activePointersRef.current.delete(e.pointerId);
    if (activePointersRef.current.size < 2) {
      pinchDistRef.current = null;
    }
    if (activePointersRef.current.size === 0) {
      window.setTimeout(() => {
        if (activePointersRef.current.size === 0) {
          dragDistanceRef.current = 0;
        }
      }, 60);
    }
  };

  const handleResetView = () => {
    animateCameraTo(phase === 'flying' ? FLIGHT_FOCUS_VIEW : DEFAULT_VIEW, 0.55);
  };

  const handleStartFlight = useCallback(() => {
    if (phase !== 'ready') return;
    setPhase('flying');
    setFlightProgress(0);
    progressMv.set(0);

    // Smoothly auto-focus & zoom onto the Sri Lanka → Perth flight corridor
    animateCameraTo(FLIGHT_FOCUS_VIEW, 0.65);

    flightControlsRef.current = animate(progressMv, 1, {
      duration: 2.6,
      ease: [0.37, 0, 0.63, 1],
      onUpdate: (t) => {
        setFlightProgress(t);
      },
      onComplete: () => {
        setShowTouchdown(true);
        touchdownTimerRef.current = window.setTimeout(() => {
          setPhase('arrived');
        }, 520);
      },
    });
  }, [animateCameraTo, phase, progressMv]);

  // Project anchors, full 3D curved flight arc, active contrail, and plane through LIVE view
  const projected = useMemo(() => {
    const start = projectGeo(SRI_LANKA.lat, SRI_LANKA.lng, view);
    const end = projectGeo(PERTH.lat, PERTH.lng, view);

    // Full preview path (only front-hemisphere segments)
    const buildPathD = (maxT: number) => {
      let d = '';
      let penDown = false;
      for (const sample of ROUTE_GEO_POINTS) {
        if (sample.t > maxT + 1e-4) break;
        const p = projectGeo(sample.lat, sample.lng, view, sample.altitude);
        if (p.cosC >= -0.08) {
          d += `${penDown ? ' L ' : 'M '}${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
          penDown = true;
        } else {
          penDown = false;
        }
      }
      // Append exact current tip for smooth contrail extension
      if (maxT > 0 && maxT < 1) {
        const tipGeo = slerpGeo(SRI_LANKA, PERTH, maxT);
        const tipAlt = 1 + 0.13 * Math.sin(Math.PI * maxT);
        const tip = projectGeo(tipGeo.lat, tipGeo.lng, view, tipAlt);
        if (tip.cosC >= -0.08) {
          d += `${penDown ? ' L ' : 'M '}${tip.x.toFixed(1)} ${tip.y.toFixed(1)}`;
        }
      }
      return d;
    };

    const previewPathD = buildPathD(1);
    const activeContrailD = flightProgress > 0.005 ? buildPathD(flightProgress) : '';

    const t = clamp(flightProgress, 0, 1);
    const tNext = Math.min(1, t + 0.015);
    const tPrev = Math.max(0, t - 0.015);
    const planeGeo = slerpGeo(SRI_LANKA, PERTH, t);
    const planeAlt = 1 + 0.13 * Math.sin(Math.PI * t);
    const planePt = projectGeo(planeGeo.lat, planeGeo.lng, view, planeAlt);

    const pA = projectGeo(
      slerpGeo(SRI_LANKA, PERTH, tPrev).lat,
      slerpGeo(SRI_LANKA, PERTH, tPrev).lng,
      view,
      1 + 0.13 * Math.sin(Math.PI * tPrev),
    );
    const pB = projectGeo(
      slerpGeo(SRI_LANKA, PERTH, tNext).lat,
      slerpGeo(SRI_LANKA, PERTH, tNext).lng,
      view,
      1 + 0.13 * Math.sin(Math.PI * tNext),
    );
    const planeAngle = Math.atan2(pB.y - pA.y, pB.x - pA.x) * (180 / Math.PI);

    return { start, end, previewPathD, activeContrailD, planePt, planeAngle };
  }, [view, flightProgress]);

  const isViewMoved =
    Math.abs(view.lat - DEFAULT_VIEW.lat) > 1.2 ||
    Math.abs(shortestLngDelta(view.lng, DEFAULT_VIEW.lng)) > 1.2 ||
    Math.abs(view.zoom - DEFAULT_VIEW.zoom) > 0.04;

  const spriteScale = clamp(Math.pow(view.zoom, 0.7), 0.85, 1.55);
  const kmFlown = Math.round(flightProgress * TOTAL_DISTANCE_KM);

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
      <header className="relative z-10 flex items-center justify-between border-b border-white/10 pb-2">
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
      <div className="relative z-10 flex min-h-0 flex-1 flex-col items-center justify-center py-1 sm:py-2">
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
              {/* Title + Subtle Interaction Hint */}
              <div className="mb-1.5 text-center sm:mb-2.5">
                <h2 className="font-editorial text-[24px] leading-tight font-semibold text-white sm:text-[28px]">
                  Across the Indian Ocean
                </h2>
                <p className="mt-0.5 text-[11px] text-[#E7D4A3]/80 sm:text-xs">
                  Drag to spin • Pinch or scroll to zoom
                </p>
              </div>

              {/* Interactive 3D Globe Viewport (touch-action: none on globe area only) */}
              <div
                ref={globeContainerRef}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUpOrCancel}
                onPointerCancel={handlePointerUpOrCancel}
                className="relative aspect-square w-[min(90vw,360px,50dvh)] cursor-grab overflow-hidden rounded-[28px] active:cursor-grabbing"
                style={{ touchAction: 'none' }}
              >
                <EarthGlobeCanvas view={view} />

                {/* SVG Flight Path, Contrail & Ground Dots (projected live with globe view) */}
                <svg
                  viewBox={`0 0 ${GLOBE_VIEW} ${GLOBE_VIEW}`}
                  className="pointer-events-none absolute inset-0 h-full w-full"
                >
                  <defs>
                    <linearGradient id="contrailGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="#E10600" stopOpacity="0.95" />
                      <stop offset="55%" stopColor="#FACC15" stopOpacity="0.98" />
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
                  {projected.previewPathD && (
                    <path
                      d={projected.previewPathD}
                      fill="none"
                      stroke="rgba(231, 212, 163, 0.42)"
                      strokeWidth="1.6"
                      strokeDasharray="4 5"
                    />
                  )}

                  {/* Animated glowing F1 slipstream contrail */}
                  {phase === 'flying' && projected.activeContrailD && (
                    <path
                      d={projected.activeContrailD}
                      fill="none"
                      stroke="url(#contrailGrad)"
                      strokeWidth="3.2"
                      strokeLinecap="round"
                      filter="url(#glowLine)"
                    />
                  )}

                  {/* Sri Lanka ground beacon dot */}
                  {projected.start.opacity > 0 && (
                    <g opacity={projected.start.opacity}>
                      <ellipse
                        cx={projected.start.x}
                        cy={projected.start.y + 1}
                        rx={11 * spriteScale}
                        ry={4 * spriteScale}
                        fill="rgba(5, 8, 20, 0.55)"
                      />
                      <circle
                        cx={projected.start.x}
                        cy={projected.start.y}
                        r={3.5 * Math.min(1.25, spriteScale)}
                        fill="#FACC15"
                        stroke="#090D1A"
                        strokeWidth="1.4"
                      />
                    </g>
                  )}

                  {/* Perth ground beacon dot */}
                  {projected.end.opacity > 0 && (
                    <g opacity={projected.end.opacity}>
                      <ellipse
                        cx={projected.end.x}
                        cy={projected.end.y + 1}
                        rx={10 * spriteScale}
                        ry={3.8 * spriteScale}
                        fill="rgba(5, 8, 20, 0.55)"
                      />
                      <circle
                        cx={projected.end.x}
                        cy={projected.end.y}
                        r={4 * Math.min(1.25, spriteScale)}
                        fill="#E10600"
                        stroke="#FACC15"
                        strokeWidth="1.4"
                      />
                    </g>
                  )}

                  {/* Touchdown ripple in Perth */}
                  {showTouchdown && projected.end.opacity > 0 && (
                    <motion.circle
                      cx={projected.end.x}
                      cy={projected.end.y}
                      r="6"
                      fill="none"
                      stroke="#FACC15"
                      strokeWidth="2.5"
                      initial={{ r: 6, opacity: 1 }}
                      animate={{ r: 36, opacity: 0 }}
                      transition={{ duration: 0.52, ease: 'easeOut' }}
                    />
                  )}
                </svg>

                {/* Sri Lanka — Full-Body Munchkin Cutout Standing on the Globe (hidden while flying) */}
                {phase === 'ready' && projected.start.opacity > 0.01 && (
                  <div
                    className="absolute z-20"
                    style={{
                      left: `${(projected.start.x / GLOBE_VIEW) * 100}%`,
                      top: `${(projected.start.y / GLOBE_VIEW) * 100}%`,
                      opacity: projected.start.opacity,
                      pointerEvents: projected.start.cosC > 0.08 ? 'auto' : 'none',
                      transform: `translate(-50%, -92%) scale(${spriteScale})`,
                      transformOrigin: '50% 92%',
                    }}
                  >
                    <motion.button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (dragDistanceRef.current > 8) return;
                        handleStartFlight();
                      }}
                      whileTap={{ scale: 0.94 }}
                      aria-label="Tap Munchkin in Sri Lanka to fly to Cookie in Perth"
                      className="group relative flex flex-col items-center touch-manipulation focus:outline-none"
                    >
                      {/* Pulsing "Tap Munchkin" prompt above/around her */}
                      <motion.span
                        animate={{ y: [0, -3, 0], opacity: [0.88, 1, 0.88] }}
                        transition={{ duration: 1.5, repeat: Infinity, ease: 'easeInOut' }}
                        className="mb-0.5 rounded-full border border-[#FACC15]/70 bg-[#090D1A]/90 px-2 py-0.5 font-telemetry text-[8.5px] font-semibold tracking-wider text-[#FACC15] shadow-[0_4px_14px_rgba(250,204,21,0.38)] uppercase whitespace-nowrap"
                      >
                        Tap Munchkin
                      </motion.span>

                      {/* Gentle waving/hopping bounce & breathing sway */}
                      <motion.div
                        animate={{
                          y: [0, -5, 0, -2.5, 0],
                          rotate: [-2.2, 3.2, -1.8, 2.6, -2.2],
                          scale: [1, 1.03, 0.99, 1.02, 1],
                        }}
                        transition={{
                          duration: 2.2,
                          repeat: Infinity,
                          ease: 'easeInOut',
                        }}
                        style={{ transformOrigin: '50% 95%' }}
                        className="relative"
                      >
                        {/* Subtle golden aura behind feet/body */}
                        <motion.span
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-x-1 bottom-0 h-5 rounded-full bg-[#FACC15]/30 blur-[8px]"
                          animate={{ opacity: [0.35, 0.75, 0.35], scale: [0.9, 1.15, 0.9] }}
                          transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
                        />
                        <img
                          src={ASSETS.munchkinFull}
                          alt="Munchkin waving in Sri Lanka"
                          draggable={false}
                          className="relative h-[80px] w-auto max-w-none select-none drop-shadow-[0_6px_10px_rgba(0,0,0,0.72)] sm:h-[88px]"
                        />
                      </motion.div>

                      <span className="-mt-0.5 rounded-full border border-[#FACC15]/45 bg-[#090D1A]/88 px-2 py-0.5 font-telemetry text-[8px] font-semibold tracking-wider text-[#E7D4A3] uppercase whitespace-nowrap">
                        Sri Lanka
                      </span>
                    </motion.button>
                  </div>
                )}

                {/* Perth — Full-Body Cookie Cutout Standing on the Globe */}
                {projected.end.opacity > 0.01 && (
                  <div
                    className="pointer-events-none absolute z-10"
                    style={{
                      left: `${(projected.end.x / GLOBE_VIEW) * 100}%`,
                      top: `${(projected.end.y / GLOBE_VIEW) * 100}%`,
                      opacity: projected.end.opacity,
                      transform: `translate(-50%, -92%) scale(${spriteScale})`,
                      transformOrigin: '50% 92%',
                    }}
                  >
                    <div className="relative flex flex-col items-center">
                      {/* Excited bounce & breathing sway */}
                      <motion.div
                        animate={{
                          y: [0, -4.5, 0, -2.5, 0],
                          rotate: [1.5, -2.2, 1.4, -1.8, 1.5],
                          scale: [1, 1.025, 0.99, 1.02, 1],
                        }}
                        transition={{
                          duration: 2.0,
                          repeat: Infinity,
                          ease: 'easeInOut',
                        }}
                        style={{ transformOrigin: '50% 95%' }}
                        className="relative"
                      >
                        <img
                          src={ASSETS.cookieFull}
                          alt="Cookie waiting in Perth"
                          draggable={false}
                          className="relative h-[78px] w-auto max-w-none select-none drop-shadow-[0_6px_10px_rgba(0,0,0,0.72)] sm:h-[86px]"
                        />
                      </motion.div>
                      <span className="-mt-0.5 rounded-full border border-white/25 bg-[#090D1A]/88 px-2 py-0.5 font-telemetry text-[8px] tracking-wider text-slate-200 uppercase whitespace-nowrap">
                        Perth
                      </span>
                    </div>
                  </div>
                )}

                {/* Flying F1-Themed Mini Plane + Munchkin On Board (projected live on 3D arc) */}
                {phase === 'flying' && projected.planePt.opacity > 0.01 && (
                  <div
                    className="pointer-events-none absolute z-30"
                    style={{
                      left: `${(projected.planePt.x / GLOBE_VIEW) * 100}%`,
                      top: `${(projected.planePt.y / GLOBE_VIEW) * 100}%`,
                      opacity: projected.planePt.opacity,
                      transform: `translate(-50%, -50%) scale(${clamp(spriteScale, 0.9, 1.35)})`,
                    }}
                  >
                    <div className="relative flex items-center justify-center">
                      {/* Sleek F1 Navy / Red / Yellow Mini Plane SVG rotated along live projected tangent */}
                      <div
                        style={{
                          transform: `rotate(${projected.planeAngle}deg)`,
                        }}
                      >
                        <svg
                          width="60"
                          height="46"
                          viewBox="0 0 64 48"
                          className="drop-shadow-[0_6px_12px_rgba(0,0,0,0.78)]"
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

                      {/* Full-body mini Munchkin riding on top of her F1 jet */}
                      <img
                        src={ASSETS.munchkinFull}
                        alt="Munchkin flying to Perth"
                        draggable={false}
                        className="absolute -top-8 left-1/2 h-11 w-auto max-w-none -translate-x-1/2 select-none drop-shadow-[0_4px_10px_rgba(0,0,0,0.85)]"
                      />
                    </div>
                  </div>
                )}

                {/* Compact Reset / Recenter Globe Control */}
                <button
                  type="button"
                  data-globe-control="reset"
                  onClick={handleResetView}
                  aria-label="Reset globe view to Sri Lanka and Perth"
                  className={`absolute top-2 right-2 z-30 inline-flex min-h-[36px] touch-manipulation items-center gap-1.5 rounded-full border px-2.5 py-1 font-telemetry text-[9.5px] tracking-wider uppercase backdrop-blur-md transition-colors ${
                    isViewMoved
                      ? 'border-[#FACC15]/60 bg-[#090D1A]/85 text-[#FACC15] shadow-[0_4px_16px_rgba(250,204,21,0.2)]'
                      : 'border-white/15 bg-[#090D1A]/65 text-slate-300 hover:border-white/30 hover:text-white'
                  }`}
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>Reset</span>
                </button>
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
                className="shrink-0 min-h-[40px] rounded-xl border border-[#FACC15]/45 bg-[#FACC15]/15 px-3 py-2 font-telemetry text-[10px] font-semibold tracking-wider text-[#FACC15] uppercase touch-manipulation hover:bg-[#FACC15]/25"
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
                  style={{ width: `${Math.round(flightProgress * 100)}%` }}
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
