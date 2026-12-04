export type SceneId = 'vault' | 'map' | 'cake' | 'celebration' | 'letters';

export interface CandleAnchor {
  id: '2' | '4';
  /** Horizontal center percentage from left edge of cake-walk.jpeg (0-100) */
  xPercent: number;
  /** Vertical wick-tip percentage from top edge of cake-walk.jpeg (0-100) */
  yPercent: number;
}
