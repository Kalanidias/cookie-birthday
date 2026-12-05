import hugCharactersImg from './hug-characters.jpeg';
import globeCoupleImg from './globe-couple.jpeg';
import f1CarImg from './f1-car.jpeg';
import munchkinFullImg from './munchkin-full.png';
import cookieFullImg from './cookie-full.png';
import cakeWalk1Img from './cake-walk1.jpeg';
import cakeWalk2Img from './cake-walk2.jpeg';
import cakeWalk3Img from './cake-walk3.jpeg';
import cakeWalk4Img from './cake-walk4.jpeg';
import cakeBlownOutImg from './cake-blown-out.jpeg';

export const CAKE_WALK_FRAMES = [
  cakeWalk1Img,
  cakeWalk2Img,
  cakeWalk3Img,
  cakeWalk4Img,
] as const;

export const ASSETS = {
  hugCharacters: hugCharactersImg,
  globeCouple: globeCoupleImg,
  f1Car: f1CarImg,
  munchkinFull: munchkinFullImg,
  cookieFull: cookieFullImg,
  cakeWalkFrames: CAKE_WALK_FRAMES,
  cakeWalkStatic: cakeWalk4Img,
  cakeBlownOut: cakeBlownOutImg,
} as const;

/** Scene 1 assets decoded immediately on initial paint */
export const PRIORITY_ASSET_URLS: readonly string[] = [
  ASSETS.hugCharacters,
  ASSETS.f1Car,
];

/** Scenes 2–4 assets preloaded smoothly in background after Scene 1 paints (including all 4 walk frames) */
export const DEFERRED_ASSET_URLS: readonly string[] = [
  ASSETS.munchkinFull,
  ASSETS.cookieFull,
  ASSETS.globeCouple,
  ...CAKE_WALK_FRAMES,
  ASSETS.cakeBlownOut,
];

export const PRELOAD_ASSET_URLS: readonly string[] = [
  ...PRIORITY_ASSET_URLS,
  ...DEFERRED_ASSET_URLS,
];
