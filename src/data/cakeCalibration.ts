import type { CandleAnchor } from '../types/scenes';

/**
 * Exact natural dimensions of cake-walk1.jpeg .. cake-walk4.jpeg: 1254 x 1254 (1:1).
 * cake-blown-out.jpeg: 1024 x 1024 (1:1) — same aspect, same object-cover box.
 *
 * Wick tips of the "2" and "4" number candles verified on zoomed crops
 * (green/cyan marks on wick tips). Frames are translate-registered so mid-wick
 * lands on frame-4 mid-wick; no non-uniform scale/crop/distort.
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
  /** CSS translate % of the image box (transform-origin top-left / 0 0) */
  translatePct: { readonly x: number; readonly y: number };
  /** Uniform scale — kept at 1 (depth span is intentional) */
  readonly scale: number;
}

/**
 * Per-frame translate so each frame's mid-wick maps to frame-4 mid-wick.
 * Raw wick tips (image % of 1254²):
 *   walk1: (48.85,43.90)/(52.20,43.85)
 *   walk2: (47.40,46.15)/(52.90,46.10)  (Y nudged onto wick tips)
 *   walk3: (47.55,40.95)/(54.60,40.85)
 *   walk4: (45.95,53.15)/(56.05,53.25)
 */
export const CAKE_FRAME_REGISTRATION: readonly FrameRegistration[] = [
  { translatePct: { x: 0.475, y: 9.325 }, scale: 1 }, // walk1
  { translatePct: { x: 0.85, y: 7.075 }, scale: 1 }, // walk2
  { translatePct: { x: -0.075, y: 12.3 }, scale: 1 }, // walk3
  { translatePct: { x: 0, y: 0 }, scale: 1 }, // walk4 (reference)
];

/**
 * Wick-tip anchors in SCREEN/box % AFTER per-frame registration translate.
 * Overlay flames use translate(-50%, -100%) so these mark the wick tip / flame base.
 * Y is near-constant (~53.2%); X eases with cake depth (candle span).
 */
/**
 * Overlay mount uses -translate-y-full with a small wick stub below the flame,
 * so anchors sit a touch below the visual wick tip (~0.45%) for a flush sit.
 */
const OVERLAY_NUDGE_Y = 1.0;

export const CAKE_FRAME_CANDLE_ANCHORS: readonly (readonly CandleAnchor[])[] = [
  // Frame 0: cake-walk1.jpeg (registered)
  [
    { id: '2', xPercent: 49.325, yPercent: 53.225 + OVERLAY_NUDGE_Y },
    { id: '4', xPercent: 52.675, yPercent: 53.175 + OVERLAY_NUDGE_Y },
  ],
  // Frame 1: cake-walk2.jpeg (registered)
  [
    { id: '2', xPercent: 48.25, yPercent: 53.225 + OVERLAY_NUDGE_Y },
    { id: '4', xPercent: 53.75, yPercent: 53.175 + OVERLAY_NUDGE_Y },
  ],
  // Frame 2: cake-walk3.jpeg (registered)
  [
    { id: '2', xPercent: 47.475, yPercent: 53.25 + OVERLAY_NUDGE_Y },
    { id: '4', xPercent: 54.525, yPercent: 53.15 + OVERLAY_NUDGE_Y },
  ],
  // Frame 3: cake-walk4.jpeg (reference)
  [
    { id: '2', xPercent: 45.95, yPercent: 53.15 + OVERLAY_NUDGE_Y },
    { id: '4', xPercent: 56.05, yPercent: 53.25 + OVERLAY_NUDGE_Y },
  ],
];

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
