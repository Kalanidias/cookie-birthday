import type { CandleAnchor } from '../types/scenes';

/**
 * Exact natural dimensions of cake-walk1.jpeg .. cake-walk4.jpeg: 1254 x 1254 (1:1).
 * cake-blown-out.jpeg: 1024 x 1024 (1:1) — same aspect, same object-cover box.
 * Wick tips measured from flame/wick positions in each source image.
 */
export const CAKE_IMAGE_ASPECT_RATIO = 1;

/** Default object-position (0..1) keeping Munchkin & the "24" cake framed above the prompt card */
export const CAKE_COVER_OBJECT_POSITION = {
  x: 0.5,
  y: 0.68,
} as const;

/** Last walk frame index (cake-walk4) before blown-out swap */
export const CELEBRATION_FRAME_INDEX = 3;

/**
 * Per-frame wick-tip anchors (percent of image box) for cake-walk1..4.
 * Overlay flames use translate(-50%, -100%) so these mark the wick tip / flame base.
 */
export const CAKE_FRAME_CANDLE_ANCHORS: readonly (readonly CandleAnchor[])[] = [
  // Frame 0: cake-walk1.jpeg
  [
    { id: '2', xPercent: 48.85, yPercent: 45.85 },
    { id: '4', xPercent: 52.15, yPercent: 46.15 },
  ],
  // Frame 1: cake-walk2.jpeg
  [
    { id: '2', xPercent: 47.35, yPercent: 49.35 },
    { id: '4', xPercent: 52.85, yPercent: 49.45 },
  ],
  // Frame 2: cake-walk3.jpeg
  [
    { id: '2', xPercent: 47.55, yPercent: 43.85 },
    { id: '4', xPercent: 54.55, yPercent: 44.05 },
  ],
  // Frame 3: cake-walk4.jpeg
  [
    { id: '2', xPercent: 45.95, yPercent: 53.15 },
    { id: '4', xPercent: 56.05, yPercent: 53.25 },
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
 * Not used after blow-out — cake-blown-out.jpeg has clean wicks.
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
      xPercent: 48.85,
      yPercent: 44.55,
      widthPercent: 2.2,
      heightPercent: 2.6,
      gradient:
        'radial-gradient(ellipse at 50% 70%, rgba(42,34,38,0.85) 0%, rgba(28,24,30,0.35) 55%, rgba(16,14,18,0) 82%)',
    },
    {
      id: '4-flame',
      xPercent: 52.15,
      yPercent: 44.85,
      widthPercent: 2.2,
      heightPercent: 2.6,
      gradient:
        'radial-gradient(ellipse at 50% 70%, rgba(42,34,38,0.85) 0%, rgba(28,24,30,0.35) 55%, rgba(16,14,18,0) 82%)',
    },
  ],
  [
    {
      id: '2-flame',
      xPercent: 47.35,
      yPercent: 48.05,
      widthPercent: 2.2,
      heightPercent: 2.6,
      gradient:
        'radial-gradient(ellipse at 50% 70%, rgba(36,44,58,0.85) 0%, rgba(24,32,44,0.35) 55%, rgba(14,20,30,0) 82%)',
    },
    {
      id: '4-flame',
      xPercent: 52.85,
      yPercent: 48.15,
      widthPercent: 2.2,
      heightPercent: 2.6,
      gradient:
        'radial-gradient(ellipse at 50% 70%, rgba(36,44,58,0.85) 0%, rgba(24,32,44,0.35) 55%, rgba(14,20,30,0) 82%)',
    },
  ],
  [
    {
      id: '2-flame',
      xPercent: 47.55,
      yPercent: 42.55,
      widthPercent: 2.2,
      heightPercent: 2.6,
      gradient:
        'radial-gradient(ellipse at 50% 70%, rgba(40,36,46,0.85) 0%, rgba(28,26,34,0.35) 55%, rgba(14,14,20,0) 82%)',
    },
    {
      id: '4-flame',
      xPercent: 54.55,
      yPercent: 42.75,
      widthPercent: 2.2,
      heightPercent: 2.6,
      gradient:
        'radial-gradient(ellipse at 50% 70%, rgba(40,36,46,0.85) 0%, rgba(28,26,34,0.35) 55%, rgba(14,14,20,0) 82%)',
    },
  ],
  [
    {
      id: '2-flame',
      xPercent: 45.95,
      yPercent: 51.95,
      widthPercent: 2.2,
      heightPercent: 2.6,
      gradient:
        'radial-gradient(ellipse at 50% 70%, rgba(30,44,60,0.85) 0%, rgba(30,44,60,0.35) 50%, rgba(20,30,42,0) 82%)',
    },
    {
      id: '4-flame',
      xPercent: 56.05,
      yPercent: 52.05,
      widthPercent: 2.2,
      heightPercent: 2.6,
      gradient:
        'radial-gradient(ellipse at 50% 70%, rgba(30,44,60,0.85) 0%, rgba(30,44,60,0.35) 50%, rgba(20,30,42,0) 82%)',
    },
  ],
];

export const CANDLE_ANCHORS: readonly CandleAnchor[] = CAKE_BLOWN_OUT_ANCHORS;
