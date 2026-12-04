import hugCharactersImg from './hug-characters.jpeg';
import globeCoupleImg from './globe-couple.jpeg';
import cakeWalkImg from './cake-walk.jpeg';
import f1CarImg from './f1-car.jpeg';
import munchkinPinImg from './munchkin-pin.jpg';
import cookiePinImg from './cookie-pin.jpg';
import munchkinFullImg from './munchkin-full.png';
import cookieFullImg from './cookie-full.png';

export const ASSETS = {
  hugCharacters: hugCharactersImg,
  globeCouple: globeCoupleImg,
  cakeWalk: cakeWalkImg,
  f1Car: f1CarImg,
  munchkinPin: munchkinPinImg,
  cookiePin: cookiePinImg,
  munchkinFull: munchkinFullImg,
  cookieFull: cookieFullImg,
} as const;

/** Scene 1 assets decoded immediately on initial paint */
export const PRIORITY_ASSET_URLS: readonly string[] = [
  ASSETS.hugCharacters,
  ASSETS.f1Car,
];

/** Scenes 2–4 assets preloaded smoothly in background after Scene 1 paints */
export const DEFERRED_ASSET_URLS: readonly string[] = [
  ASSETS.munchkinFull,
  ASSETS.cookieFull,
  ASSETS.munchkinPin,
  ASSETS.cookiePin,
  ASSETS.globeCouple,
  ASSETS.cakeWalk,
];

export const PRELOAD_ASSET_URLS: readonly string[] = [
  ...PRIORITY_ASSET_URLS,
  ...DEFERRED_ASSET_URLS,
];
