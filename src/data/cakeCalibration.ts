import type { CandleAnchor } from '../types/scenes';

/**
 * Exact natural dimensions of cake-walk1.jpeg .. cake-walk4.jpeg: 1254 x 1254 (1:1).
 * cake-blown-out.jpeg: 1024 x 1024 (1:1) — same aspect, same object-cover box.
 *
 * Wick tips of the "2" and "4" number candles verified on zoomed source crops
 * (cyan/green marks on the black wick tip under the painted flame).
 * Frames are translate-registered so mid-wick lands on frame-4 mid-wick;
 * no non-uniform scale/crop/distort.
 */
export const CAKE_IMAGE_ASPECT_RATIO = 1;

/** Default object-position (0..1) keeping Munchkin & the "24" cake framed above the prompt card */
export const CAKE_COVER_OBJECT_POSITION = {
  x: 0.5,
  y: 0.68,
} as const;

/** Last walk frame index (cake-walk4) before blown-out swap */
export const CELEBRATION_FRAME_INDEX = 3;

export interface FrameRegistration {
  /** CSS translate % after scale (origin = raw mid-wick) */
  translatePct: { readonly x: number; readonly y: number };
  /**
   * Uniform cover scale about raw mid-wick so translate never exposes the
   * stage behind the frame. Smallest s≥1 that still fills the image box.
   */
  readonly scale: number;
  /** Transform origin = raw mid-wick % (scale does not move this point) */
  readonly originPct: { readonly x: number; readonly y: number };
}

/** Smallest uniform scale about (ox,oy) so translate(tx,ty) still covers 0..100. */
function coverScaleForTranslate(
  ox: number,
  oy: number,
  tx: number,
  ty: number,
  pad = 0.012,
): number {
  if (tx === 0 && ty === 0) return 1;
  const need = (origin: number, t: number): number => {
    const a = origin > 0.001 ? (origin + t) / origin : 1;
    const b = origin < 99.999 ? (100 - origin - t) / (100 - origin) : 1;
    return Math.max(1, a, b);
  };
  return Math.max(need(ox, tx), need(oy, ty)) * (1 + pad);
}

/**
 * Per-frame translate so each frame's mid-wick maps to frame-4 mid-wick.
 * Raw wick tips (image % of 1254²) — tip of black wick under painted flame:
 *   walk1: (48.85,44.80)/(52.20,44.75)
 *   walk2: (47.40,46.50)/(52.90,46.45)
 *   walk3: (47.55,40.30)/(54.60,40.25)
 *   walk4: (45.95,53.15)/(56.05,53.25)
 *
 * Scale is about each frame's raw mid-wick so tips stay registered while the
 * layer oversizes just enough to hide translate gaps (esp. walk3 top).
 */
const RAW_TIPS = [
  { left: { x: 48.85, y: 44.8 }, right: { x: 52.2, y: 44.75 }, tx: 0.475, ty: 8.425 },
  { left: { x: 47.4, y: 46.5 }, right: { x: 52.9, y: 46.45 }, tx: 0.85, ty: 6.725 },
  { left: { x: 47.55, y: 40.3 }, right: { x: 54.6, y: 40.25 }, tx: -0.075, ty: 12.925 },
  { left: { x: 45.95, y: 53.15 }, right: { x: 56.05, y: 53.25 }, tx: 0, ty: 0 },
] as const;

function buildRegistration(
  left: { x: number; y: number },
  right: { x: number; y: number },
  tx: number,
  ty: number,
): FrameRegistration {
  const ox = (left.x + right.x) / 2;
  const oy = (left.y + right.y) / 2;
  return {
    translatePct: { x: tx, y: ty },
    scale: coverScaleForTranslate(ox, oy, tx, ty),
    originPct: { x: ox, y: oy },
  };
}

export const CAKE_FRAME_REGISTRATION: readonly FrameRegistration[] = RAW_TIPS.map((t) =>
  buildRegistration(t.left, t.right, t.tx, t.ty),
);

/**
 * Overlay mount uses -translate-y-full so these mark the wick tip / flame base.
 * Distant frames use a slightly larger Y nudge: same flame graphic looks more
 * detached on tiny far candles unless the base sits a touch lower into the wick.
 */
const OVERLAY_NUDGE_Y: readonly number[] = [4.0, 3.0, 2.0, 1.2];

/** Map raw image % → box % after scale-about-origin + translate. */
function mapRegistered(
  p: number,
  origin: number,
  scale: number,
  translate: number,
): number {
  return p * scale + origin * (1 - scale) + translate;
}

function registeredAnchors(
  left: { x: number; y: number },
  right: { x: number; y: number },
  reg: FrameRegistration,
  nudgeY: number,
): readonly CandleAnchor[] {
  const { originPct: o, scale: s, translatePct: t } = reg;
  return [
    {
      id: '2',
      xPercent: mapRegistered(left.x, o.x, s, t.x),
      yPercent: mapRegistered(left.y, o.y, s, t.y) + nudgeY,
    },
    {
      id: '4',
      xPercent: mapRegistered(right.x, o.x, s, t.x),
      yPercent: mapRegistered(right.y, o.y, s, t.y) + nudgeY,
    },
  ];
}

export const CAKE_FRAME_CANDLE_ANCHORS: readonly (readonly CandleAnchor[])[] =
  RAW_TIPS.map((t, i) =>
    registeredAnchors(t.left, t.right, CAKE_FRAME_REGISTRATION[i], OVERLAY_NUDGE_Y[i]),
  );

/**
 * Wick tips on cake-blown-out.jpeg (no painted flames; clean black wicks).
 * Measured from the 1024² artwork — percent of image box.
 */
export const CAKE_BLOWN_OUT_ANCHORS: readonly CandleAnchor[] = [
  { id: '2', xPercent: 43.6, yPercent: 54.4 },
  { id: '4', xPercent: 56.5, yPercent: 54.5 },
];

/**
 * Lit-only tip covers for walk frames (hide painted teardrops under animated flames).
 * Positioned just above registered wick tips — not used after blow-out.
 */
export interface FlameCoverPatch {
  id: string;
  xPercent: number;
  yPercent: number;
  widthPercent: number;
  heightPercent: number;
  gradient: string;
}

function coversFor(
  left: CandleAnchor,
  right: CandleAnchor,
  w: number,
  h: number,
  gradient: string,
): FlameCoverPatch[] {
  return [
    {
      id: '2-flame',
      xPercent: left.xPercent,
      yPercent: left.yPercent - 1.2,
      widthPercent: w,
      heightPercent: h,
      gradient,
    },
    {
      id: '4-flame',
      xPercent: right.xPercent,
      yPercent: right.yPercent - 1.2,
      widthPercent: w,
      heightPercent: h,
      gradient,
    },
  ];
}

export const CAKE_FRAME_FLAME_COVERS: readonly (readonly FlameCoverPatch[])[] = [
  coversFor(
    CAKE_FRAME_CANDLE_ANCHORS[0][0],
    CAKE_FRAME_CANDLE_ANCHORS[0][1],
    2.2,
    2.6,
    'radial-gradient(ellipse at 50% 70%, rgba(42,34,38,0.85) 0%, rgba(28,24,30,0.35) 55%, rgba(16,14,18,0) 82%)',
  ),
  coversFor(
    CAKE_FRAME_CANDLE_ANCHORS[1][0],
    CAKE_FRAME_CANDLE_ANCHORS[1][1],
    2.4,
    2.8,
    'radial-gradient(ellipse at 50% 70%, rgba(36,44,58,0.85) 0%, rgba(24,32,44,0.35) 55%, rgba(14,20,30,0) 82%)',
  ),
  coversFor(
    CAKE_FRAME_CANDLE_ANCHORS[2][0],
    CAKE_FRAME_CANDLE_ANCHORS[2][1],
    2.3,
    2.7,
    'radial-gradient(ellipse at 50% 70%, rgba(40,36,46,0.85) 0%, rgba(28,26,34,0.35) 55%, rgba(14,14,20,0) 82%)',
  ),
  coversFor(
    CAKE_FRAME_CANDLE_ANCHORS[3][0],
    CAKE_FRAME_CANDLE_ANCHORS[3][1],
    2.6,
    3.0,
    'radial-gradient(ellipse at 50% 70%, rgba(30,44,60,0.85) 0%, rgba(30,44,60,0.35) 50%, rgba(20,30,42,0) 82%)',
  ),
];

export const CANDLE_ANCHORS: readonly CandleAnchor[] = CAKE_BLOWN_OUT_ANCHORS;
