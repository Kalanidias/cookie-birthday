import type { CandleAnchor } from '../types/scenes';

/**
 * Exact natural dimensions of cake-walk1.jpeg .. cake-walk4.jpeg: 1254 x 1254 (1:1).
 * Wick tips measured from flame-blob bottoms in each JPEG (pixel analysis),
 * then verified visually so overlay flames mount on the "2"/"4" wicks in every frame.
 */
export const CAKE_IMAGE_ASPECT_RATIO = 1;

/** Default object-position (0..1) keeping Munchkin & the "24" cake framed above the prompt card */
export const CAKE_COVER_OBJECT_POSITION = {
  x: 0.5,
  y: 0.68,
} as const;

/** Static presentation frame used for Scene 4 (CelebrationScene) and reduced-motion fallback */
export const CELEBRATION_FRAME_INDEX = 3;

/**
 * Per-frame wick-tip anchors (percent of image box).
 * Overlay flames use translate(-50%, -100%) so these mark the wick tip / flame base.
 */
export const CAKE_FRAME_CANDLE_ANCHORS: readonly (readonly CandleAnchor[])[] = [
  // Frame 0: cake-walk1.jpeg
  [
    { id: '2', xPercent: 48.8, yPercent: 45.9 },
    { id: '4', xPercent: 52.1, yPercent: 46.2 },
  ],
  // Frame 1: cake-walk2.jpeg
  [
    { id: '2', xPercent: 47.4, yPercent: 49.4 },
    { id: '4', xPercent: 52.8, yPercent: 49.5 },
  ],
  // Frame 2: cake-walk3.jpeg
  [
    { id: '2', xPercent: 47.5, yPercent: 43.9 },
    { id: '4', xPercent: 54.5, yPercent: 44.1 },
  ],
  // Frame 3: cake-walk4.jpeg
  [
    { id: '2', xPercent: 45.9, yPercent: 53.2 },
    { id: '4', xPercent: 56.0, yPercent: 53.3 },
  ],
];

/**
 * Soft patches that hide baked-in painted flames (+ smoke wisp on "4")
 * so animated overlays don't double-up, and extinguish leaves zero static flame/smoke.
 * Coordinates are % of the same image box as candle anchors.
 */
export interface FlameCoverPatch {
  id: string;
  xPercent: number;
  yPercent: number;
  widthPercent: number;
  heightPercent: number;
  /** CSS radial-gradient colors matched to local bg (shirt/hair/dark) */
  gradient: string;
}

/** Per-frame cover patches (flame body sits just above the wick tip) */
export const CAKE_FRAME_FLAME_COVERS: readonly (readonly FlameCoverPatch[])[] = [
  // Frame 0 — soft shirt/hair matched covers (tight, feathered)
  [
    {
      id: '2-flame',
      xPercent: 48.8,
      yPercent: 44.0,
      widthPercent: 4.2,
      heightPercent: 4.6,
      gradient:
        'radial-gradient(ellipse at 50% 70%, rgba(48,36,40,0.92) 0%, rgba(28,22,28,0.55) 48%, rgba(16,14,18,0) 78%)',
    },
    {
      id: '4-flame',
      xPercent: 52.1,
      yPercent: 44.2,
      widthPercent: 4.2,
      heightPercent: 4.6,
      gradient:
        'radial-gradient(ellipse at 50% 70%, rgba(48,36,40,0.92) 0%, rgba(28,22,28,0.55) 48%, rgba(16,14,18,0) 78%)',
    },
    {
      id: '4-smoke',
      xPercent: 54.8,
      yPercent: 41.8,
      widthPercent: 5.8,
      heightPercent: 6.2,
      gradient:
        'radial-gradient(ellipse at 40% 75%, rgba(36,30,36,0.7) 0%, rgba(22,18,24,0.35) 50%, rgba(12,12,16,0) 78%)',
    },
  ],
  // Frame 1
  [
    {
      id: '2-flame',
      xPercent: 47.4,
      yPercent: 47.4,
      widthPercent: 4.4,
      heightPercent: 4.8,
      gradient:
        'radial-gradient(ellipse at 50% 70%, rgba(42,52,68,0.9) 0%, rgba(28,36,50,0.5) 48%, rgba(16,22,32,0) 78%)',
    },
    {
      id: '4-flame',
      xPercent: 52.8,
      yPercent: 47.5,
      widthPercent: 4.4,
      heightPercent: 4.8,
      gradient:
        'radial-gradient(ellipse at 50% 70%, rgba(42,52,68,0.9) 0%, rgba(28,36,50,0.5) 48%, rgba(16,22,32,0) 78%)',
    },
    {
      id: '4-smoke',
      xPercent: 55.6,
      yPercent: 45.0,
      widthPercent: 6.0,
      heightPercent: 6.5,
      gradient:
        'radial-gradient(ellipse at 35% 75%, rgba(34,42,56,0.65) 0%, rgba(20,26,36,0.32) 50%, rgba(12,16,24,0) 78%)',
    },
  ],
  // Frame 2
  [
    {
      id: '2-flame',
      xPercent: 47.5,
      yPercent: 41.9,
      widthPercent: 4.6,
      heightPercent: 5.0,
      gradient:
        'radial-gradient(ellipse at 50% 70%, rgba(46,40,50,0.9) 0%, rgba(30,26,36,0.5) 48%, rgba(16,14,22,0) 78%)',
    },
    {
      id: '4-flame',
      xPercent: 54.5,
      yPercent: 42.1,
      widthPercent: 4.6,
      heightPercent: 5.0,
      gradient:
        'radial-gradient(ellipse at 50% 70%, rgba(46,40,50,0.9) 0%, rgba(30,26,36,0.5) 48%, rgba(16,14,22,0) 78%)',
    },
    {
      id: '4-smoke',
      xPercent: 57.4,
      yPercent: 39.6,
      widthPercent: 6.2,
      heightPercent: 6.8,
      gradient:
        'radial-gradient(ellipse at 35% 75%, rgba(36,32,42,0.65) 0%, rgba(22,20,28,0.32) 50%, rgba(12,12,18,0) 78%)',
    },
  ],
  // Frame 3 (celebration / blow-out) — opaque shirt-matched cores over painted flame+smoke
  [
    {
      id: '2-flame',
      xPercent: 45.9,
      yPercent: 50.4,
      widthPercent: 7.2,
      heightPercent: 7.8,
      gradient:
        'radial-gradient(ellipse at 50% 62%, #1B2A3C 0%, #1B2A3C 52%, rgba(27,42,60,0.55) 72%, rgba(16,24,36,0) 90%)',
    },
    {
      id: '4-flame',
      xPercent: 56.0,
      yPercent: 50.5,
      widthPercent: 7.2,
      heightPercent: 7.8,
      gradient:
        'radial-gradient(ellipse at 50% 62%, #1B2A3C 0%, #1B2A3C 52%, rgba(27,42,60,0.55) 72%, rgba(16,24,36,0) 90%)',
    },
    {
      id: '4-smoke',
      xPercent: 59.8,
      yPercent: 46.2,
      widthPercent: 11.0,
      heightPercent: 12.0,
      gradient:
        'radial-gradient(ellipse at 28% 70%, #182636 0%, #182636 40%, rgba(24,38,54,0.45) 65%, rgba(12,18,28,0) 88%)',
    },
    {
      id: '2-glow',
      xPercent: 45.9,
      yPercent: 49.0,
      widthPercent: 9.5,
      heightPercent: 10.0,
      gradient:
        'radial-gradient(ellipse at 50% 55%, rgba(27,42,60,0.75) 0%, rgba(20,32,46,0.35) 55%, rgba(14,20,30,0) 82%)',
    },
    {
      id: '4-glow',
      xPercent: 56.0,
      yPercent: 49.1,
      widthPercent: 9.5,
      heightPercent: 10.0,
      gradient:
        'radial-gradient(ellipse at 50% 55%, rgba(27,42,60,0.75) 0%, rgba(20,32,46,0.35) 55%, rgba(14,20,30,0) 82%)',
    },
  ],
];

export const CANDLE_ANCHORS: readonly CandleAnchor[] =
  CAKE_FRAME_CANDLE_ANCHORS[CELEBRATION_FRAME_INDEX];
