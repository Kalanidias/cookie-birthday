import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import { DEFERRED_ASSET_URLS, PRIORITY_ASSET_URLS } from './assets';
import { audioEngine } from './audio';
import { usePreloadAssets } from './hooks/usePreloadAssets';
import type { SceneId } from './types/scenes';
import { AudioControls } from './components/AudioControls';
import { VaultScene } from './components/VaultScene';
import { GlobeFlightScene } from './components/GlobeFlightScene';
import { CakeWalkScene } from './components/CakeWalkScene';
import { CelebrationScene } from './components/CelebrationScene';
import { LettersCouponsScene } from './components/LettersCouponsScene';

const sceneVariants = {
  initial: { opacity: 0 },
  animate: {
    opacity: 1,
    transition: { duration: 0.55, ease: [0.22, 1, 0.36, 1] as const },
  },
  exit: {
    opacity: 0,
    transition: { duration: 0.4, ease: [0.4, 0, 1, 1] as const },
  },
};

export default function App() {
  const [scene, setScene] = useState<SceneId>('vault');
  const [sessionKey, setSessionKey] = useState(0);
  const [redeemedCoupons, setRedeemedCoupons] = useState<Record<string, boolean>>({});

  // Prioritize Scene 1 artwork immediately; preload Scenes 2–4 smoothly in background
  usePreloadAssets(PRIORITY_ASSET_URLS, DEFERRED_ASSET_URLS);

  // Automatic scene-based music themes with smooth crossfades
  useEffect(() => {
    switch (scene) {
      case 'vault':
        audioEngine.setSceneTheme('vault');
        break;
      case 'map':
        audioEngine.setSceneTheme('globe');
        break;
      case 'cake':
      case 'celebration':
        audioEngine.setSceneTheme('championship');
        break;
      case 'letters':
        audioEngine.setSceneTheme('letters');
        break;
    }
  }, [scene]);

  const handleToggleCoupon = useCallback((couponId: string) => {
    setRedeemedCoupons((prev) => ({
      ...prev,
      [couponId]: !prev[couponId],
    }));
  }, []);

  const handleReplay = useCallback(() => {
    setRedeemedCoupons({});
    setSessionKey((k) => k + 1);
    setScene('vault');
  }, []);

  return (
    <MotionConfig reducedMotion="user">
      <div
        className="flex h-dvh min-h-dvh w-full items-center justify-center overflow-x-hidden bg-[#060913] sm:p-4"
        style={{
          backgroundImage:
            'radial-gradient(circle at 50% 20%, rgba(231, 212, 163, 0.08), transparent 55%), radial-gradient(circle at 50% 85%, rgba(225, 6, 0, 0.06), transparent 50%)',
        }}
      >
        {/* Mobile-first full-bleed viewport (scenes handle safe-area padding internally); centered phone frame on desktop */}
        <main className="relative h-dvh min-h-dvh w-full max-w-[430px] mx-auto overflow-hidden bg-[#090D1A] sm:h-[min(860px,94dvh)] sm:min-h-0 sm:rounded-[36px] sm:border sm:border-white/12 sm:ring-1 sm:ring-[#E7D4A3]/18 sm:shadow-[0_28px_90px_rgba(0,0,0,0.78)]">
          <AudioControls />
          <AnimatePresence mode="wait">
            {scene === 'vault' && (
              <motion.section
                key={`vault-${sessionKey}`}
                variants={sceneVariants}
                initial="initial"
                animate="animate"
                exit="exit"
                className="absolute inset-0 h-full w-full"
              >
                <VaultScene onUnlock={() => setScene('map')} />
              </motion.section>
            )}

            {scene === 'map' && (
              <motion.section
                key={`map-${sessionKey}`}
                variants={sceneVariants}
                initial="initial"
                animate="animate"
                exit="exit"
                className="absolute inset-0 h-full w-full"
              >
                <GlobeFlightScene onContinue={() => setScene('cake')} />
              </motion.section>
            )}

            {scene === 'cake' && (
              <motion.section
                key={`cake-${sessionKey}`}
                variants={sceneVariants}
                initial="initial"
                animate="animate"
                exit="exit"
                className="absolute inset-0 h-full w-full"
              >
                <CakeWalkScene onCandlesBlown={() => setScene('celebration')} />
              </motion.section>
            )}

            {scene === 'celebration' && (
              <motion.section
                key={`celebration-${sessionKey}`}
                variants={sceneVariants}
                initial="initial"
                animate="animate"
                exit="exit"
                className="absolute inset-0 h-full w-full"
              >
                <CelebrationScene onOpenLetters={() => setScene('letters')} />
              </motion.section>
            )}

            {scene === 'letters' && (
              <motion.section
                key={`letters-${sessionKey}`}
                variants={sceneVariants}
                initial="initial"
                animate="animate"
                exit="exit"
                className="absolute inset-0 h-full w-full"
              >
                <LettersCouponsScene
                  redeemedCoupons={redeemedCoupons}
                  onToggleCoupon={handleToggleCoupon}
                  onReplay={handleReplay}
                />
              </motion.section>
            )}
          </AnimatePresence>
        </main>
      </div>
    </MotionConfig>
  );
}
