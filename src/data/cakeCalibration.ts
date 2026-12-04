import type { CandleAnchor } from '../types/scenes';

/**
 * Exact natural dimensions of cake-walk.jpeg: 1024 x 1024 (1:1).
 * Both Scene 3 (CakeWalkScene) and Scene 4 (CelebrationScene) share <CakeStage>,
 * which computes the exact 1:1 object-cover transform from the live viewport
 * dimensions so candle flames, glow, and smoke wisps stay glued to the "2" and "4"
 * wicks at every phone size and throughout the walk animation.
 *
 * Add ?calibrate=1 to the URL in dev to click the wicks and log exact percentages.
 */
export const CAKE_IMAGE_ASPECT_RATIO = 1;

/** Default object-position (0..1) keeping Munchkin & the "24" cake framed above the prompt card */
export const CAKE_COVER_OBJECT_POSITION = {
  x: 0.5,
  y: 0.68,
} as const;

export const CANDLE_ANCHORS: readonly CandleAnchor[] = [
  { id: '2', xPercent: 47.0, yPercent: 54.4 },
  { id: '4', xPercent: 52.6, yPercent: 54.4 },
];
