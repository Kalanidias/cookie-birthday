import type { CandleAnchor } from '../types/scenes';

/**
 * Exact natural dimensions of cake-walk.jpeg: 1024 x 1024 (1:1).
 * Both Scene 3 (CakeWalkScene) and Scene 4 (CelebrationScene) share <CakeStage>
 * locked to this exact aspect ratio so flames, candle tap hitbox, and smoke wisps
 * align pixel-accurately on every phone and desktop viewport.
 *
 * Add ?calibrate=1 to the URL in dev to click the wicks and log exact percentages.
 */
export const CAKE_IMAGE_ASPECT_RATIO = '1 / 1';

export const CANDLE_ANCHORS: readonly CandleAnchor[] = [
  { id: '2', xPercent: 47.4, yPercent: 53.6 },
  { id: '4', xPercent: 53.2, yPercent: 53.6 },
];
