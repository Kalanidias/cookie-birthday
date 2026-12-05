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

export const CANDLE_ANCHORS: readonly CandleAnchor[] =
  CAKE_FRAME_CANDLE_ANCHORS[CELEBRATION_FRAME_INDEX];
