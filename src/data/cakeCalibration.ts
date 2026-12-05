import type { CandleAnchor } from '../types/scenes';

/**
 * Exact natural dimensions of cake-walk1.jpeg .. cake-walk4.jpeg: 1254 x 1254 (1:1).
 * cake-blown-out.jpeg: 1024 x 1024 (1:1) — same aspect, same object-cover box.
 *
 * Wick tips measured via seeded connected-component flame-core analysis
 * (scripts/measure-wicks.mjs). Frames are translate-registered so mid-wick
 * lands on frame-4 mid-wick; no non-uniform scale/crop/distort (span change
 * across frames is depth-of-approach, left intact).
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
 * Per-frame translate so each frame's mid-wick maps to frame-4 mid-wick
 * (~50.97%, 53.23% of the 1254² image). Pixel analysis → scripts/wick-registration.json.
 */
export const CAKE_FRAME_REGISTRATION: readonly FrameRegistration[] = [
  { translatePct: { x: -0.0266, y: 7.0175 }, scale: 1 }, // walk1
  { translatePct: { x: 0.8905, y: 3.7081 }, scale: 1 }, // walk2
  { translatePct: { x: -0.3028, y: 9.1308 }, scale: 1 }, // walk3
  { translatePct: { x: 0, y: 0 }, scale: 1 }, // walk4 (reference)
];

/**
 * Wick-tip anchors in SCREEN/box % AFTER per-frame registration translate.
 * Y is near-constant (~53.1%); X eases with cake depth (candle span).
 * Overlay flames use translate(-50%, -100%) so these mark the wick tip / flame base.
 */
export const CAKE_FRAME_CANDLE_ANCHORS: readonly (readonly CandleAnchor[])[] = [
  // Frame 0: cake-walk1.jpeg (registered)
  [
    { id: '2', xPercent: 49.6544, yPercent: 53.0303 },
    { id: '4', xPercent: 52.286, yPercent: 53.429 },
  ],
  // Frame 1: cake-walk2.jpeg (registered)
  [
    { id: '2', xPercent: 46.983, yPercent: 53.0702 },
    { id: '4', xPercent: 54.9575, yPercent: 53.3892 },
  ],
  // Frame 2: cake-walk3.jpeg (registered)
  [
    { id: '2', xPercent: 48.9339, yPercent: 53.0702 },
    { id: '4', xPercent: 53.0066, yPercent: 53.3892 },
  ],
  // Frame 3: cake-walk4.jpeg (reference)
  [
    { id: '2', xPercent: 45.9596, yPercent: 53.1898 },
    { id: '4', xPercent: 55.9809, yPercent: 53.2695 },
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
 * Positioned at registered wick tips (slightly above) — not used after blow-out.
 */
export interface FlameCoverPatch {
  id: string;
  xPercent: number;
  yPercent: number;
  widthPercent: number;
  heightPercent: number;
  gradient: string;
}

export const CAKE_FRAME_FLAME_COVERS: readonly (readonly FlameCoverPatch[])[] = [
  [
    {
      id: '2-flame',
      xPercent: 49.6544,
      yPercent: 51.83,
      widthPercent: 2.2,
      heightPercent: 2.6,
      gradient:
        'radial-gradient(ellipse at 50% 70%, rgba(42,34,38,0.85) 0%, rgba(28,24,30,0.35) 55%, rgba(16,14,18,0) 82%)',
    },
    {
      id: '4-flame',
      xPercent: 52.286,
      yPercent: 52.23,
      widthPercent: 2.2,
      heightPercent: 2.6,
      gradient:
        'radial-gradient(ellipse at 50% 70%, rgba(42,34,38,0.85) 0%, rgba(28,24,30,0.35) 55%, rgba(16,14,18,0) 82%)',
    },
  ],
  [
    {
      id: '2-flame',
      xPercent: 46.983,
      yPercent: 51.87,
      widthPercent: 2.4,
      heightPercent: 2.8,
      gradient:
        'radial-gradient(ellipse at 50% 70%, rgba(36,44,58,0.85) 0%, rgba(24,32,44,0.35) 55%, rgba(14,20,30,0) 82%)',
    },
    {
      id: '4-flame',
      xPercent: 54.9575,
      yPercent: 52.19,
      widthPercent: 2.4,
      heightPercent: 2.8,
      gradient:
        'radial-gradient(ellipse at 50% 70%, rgba(36,44,58,0.85) 0%, rgba(24,32,44,0.35) 55%, rgba(14,20,30,0) 82%)',
    },
  ],
  [
    {
      id: '2-flame',
      xPercent: 48.9339,
      yPercent: 51.87,
      widthPercent: 2.3,
      heightPercent: 2.7,
      gradient:
        'radial-gradient(ellipse at 50% 70%, rgba(40,36,46,0.85) 0%, rgba(28,26,34,0.35) 55%, rgba(14,14,20,0) 82%)',
    },
    {
      id: '4-flame',
      xPercent: 53.0066,
      yPercent: 52.19,
      widthPercent: 2.3,
      heightPercent: 2.7,
      gradient:
        'radial-gradient(ellipse at 50% 70%, rgba(40,36,46,0.85) 0%, rgba(28,26,34,0.35) 55%, rgba(14,14,20,0) 82%)',
    },
  ],
  [
    {
      id: '2-flame',
      xPercent: 45.9596,
      yPercent: 51.99,
      widthPercent: 2.6,
      heightPercent: 3.0,
      gradient:
        'radial-gradient(ellipse at 50% 70%, rgba(30,44,60,0.85) 0%, rgba(30,44,60,0.35) 50%, rgba(20,30,42,0) 82%)',
    },
    {
      id: '4-flame',
      xPercent: 55.9809,
      yPercent: 52.07,
      widthPercent: 2.6,
      heightPercent: 3.0,
      gradient:
        'radial-gradient(ellipse at 50% 70%, rgba(30,44,60,0.85) 0%, rgba(30,44,60,0.35) 50%, rgba(20,30,42,0) 82%)',
    },
  ],
];

export const CANDLE_ANCHORS: readonly CandleAnchor[] = CAKE_BLOWN_OUT_ANCHORS;
