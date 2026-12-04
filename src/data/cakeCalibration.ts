import type { CandleAnchor } from '../types/scenes';

/**
 * Exact natural dimensions of cake-walk1.jpeg .. cake-walk4.jpeg: 1254 x 1254 (1:1).
 * Both Scene 3 (CakeWalkScene) and Scene 4 (CelebrationScene) share <CakeStage>,
 * which computes the exact 1:1 object-cover transform from the live viewport
 * dimensions and applies per-frame candle anchors so candle flames, warm glow,
 * and extinguished smoke stay locked to the "2" and "4" wicks across every frame.
 *
 * Add ?calibrate=1 to the URL in dev to click the wicks and log exact percentages.
 */
export const CAKE_IMAGE_ASPECT_RATIO = 1;

/** Default object-position (0..1) keeping Munchkin & the "24" cake framed above the prompt card */
export const CAKE_COVER_OBJECT_POSITION = {
  x: 0.5,
  y: 0.68,
} as const;

/** Static presentation frame used for Scene 4 (CelebrationScene) and reduced-motion fallback */
export const CELEBRATION_FRAME_INDEX = 3;

/** Per-frame wick-tip anchor coordinates measured on cake-walk1..4.jpeg */
export const CAKE_FRAME_CANDLE_ANCHORS: readonly (readonly CandleAnchor[])[] = [
  // Frame 0: cake-walk1.jpeg
  [
    { id: '2', xPercent: 46.8, yPercent: 53.5 },
    { id: '4', xPercent: 52.2, yPercent: 53.6 },
  ],
  // Frame 1: cake-walk2.jpeg
  [
    { id: '2', xPercent: 46.5, yPercent: 52.8 },
    { id: '4', xPercent: 52.3, yPercent: 52.8 },
  ],
  // Frame 2: cake-walk3.jpeg
  [
    { id: '2', xPercent: 46.8, yPercent: 53.4 },
    { id: '4', xPercent: 52.2, yPercent: 53.4 },
  ],
  // Frame 3: cake-walk4.jpeg
  [
    { id: '2', xPercent: 46.6, yPercent: 52.6 },
    { id: '4', xPercent: 52.2, yPercent: 52.6 },
  ],
];

export const CANDLE_ANCHORS: readonly CandleAnchor[] =
  CAKE_FRAME_CANDLE_ANCHORS[CELEBRATION_FRAME_INDEX];
