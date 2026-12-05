import { useCallback, useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Music2, Volume2, VolumeX, X } from 'lucide-react';
import { audioEngine, type AudioMood } from '../audio';

/**
 * Persistent mute / volume / mood control.
 * Safe-area aware, top-right of the phone frame, never blocks scene taps when collapsed.
 */
export function AudioControls() {
  const [open, setOpen] = useState(false);
  const [muted, setMuted] = useState(() => audioEngine.getState().muted);
  const [volume, setVolume] = useState(() => audioEngine.getState().volume);
  const [mood, setMood] = useState<AudioMood>(() => audioEngine.getState().mood);

  useEffect(() => {
    return audioEngine.subscribe(() => {
      const s = audioEngine.getState();
      setMuted(s.muted);
      setVolume(s.volume);
      setMood(s.mood);
    });
  }, []);

  const handleMuteToggle = useCallback(() => {
    void audioEngine.unlockFromGesture();
    audioEngine.toggleMute();
  }, []);

  const handleVolume = useCallback((v: number) => {
    void audioEngine.unlockFromGesture();
    audioEngine.setVolume(v);
  }, []);

  const handleMood = useCallback((next: AudioMood) => {
    void audioEngine.unlockFromGesture();
    audioEngine.setMood(next);
  }, []);

  return (
    <div
      className="pointer-events-none absolute top-[max(0.5rem,env(safe-area-inset-top,0px))] right-[max(0.5rem,env(safe-area-inset-right,0px))] z-[60]"
    >
      <div className="pointer-events-auto flex flex-col items-end gap-1.5">
        <button
          type="button"
          aria-label={muted ? 'Unmute audio' : 'Mute audio'}
          aria-expanded={open}
          onClick={() => {
            void audioEngine.unlockFromGesture();
            setOpen((v) => !v);
          }}
          className="flex h-9 w-9 touch-manipulation items-center justify-center rounded-full border border-[#E7D4A3]/35 bg-[#090D1A]/82 text-[#E7D4A3] shadow-[0_6px_18px_rgba(0,0,0,0.45)] backdrop-blur-md transition-colors hover:border-[#FACC15]/55 hover:text-[#FEF08A]"
        >
          {muted || volume < 0.01 ? (
            <VolumeX className="h-4 w-4" />
          ) : (
            <Volume2 className="h-4 w-4" />
          )}
        </button>

        <AnimatePresence>
          {open && (
            <motion.div
              initial={{ opacity: 0, y: -6, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -4, scale: 0.97 }}
              transition={{ duration: 0.2 }}
              className="w-[178px] rounded-2xl border border-[#E7D4A3]/30 bg-[#0A1020]/94 p-3 shadow-[0_14px_36px_rgba(0,0,0,0.55)] backdrop-blur-xl"
            >
              <div className="mb-2 flex items-center justify-between">
                <span className="flex items-center gap-1 font-telemetry text-[9px] tracking-[0.16em] text-[#E7D4A3] uppercase">
                  <Music2 className="h-3 w-3" />
                  Audio
                </span>
                <button
                  type="button"
                  aria-label="Close audio panel"
                  onClick={() => setOpen(false)}
                  className="flex h-6 w-6 items-center justify-center rounded-full text-slate-400 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              <button
                type="button"
                onClick={handleMuteToggle}
                className="mb-2.5 flex min-h-[34px] w-full touch-manipulation items-center justify-center gap-1.5 rounded-xl border border-white/12 bg-white/5 px-2 text-[11px] font-medium text-slate-100 hover:border-[#E7D4A3]/40"
              >
                {muted ? 'Unmute' : 'Mute'}
              </button>

              <label className="mb-1 block font-telemetry text-[9px] tracking-wider text-slate-400 uppercase">
                Volume
              </label>
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={muted ? 0 : volume}
                onChange={(e) => handleVolume(Number(e.target.value))}
                className="mb-3 h-1.5 w-full cursor-pointer accent-[#FACC15]"
                aria-label="Volume"
              />

              <label className="mb-1.5 block font-telemetry text-[9px] tracking-wider text-slate-400 uppercase">
                Mood
              </label>
              <div className="grid grid-cols-1 gap-1.5">
                <button
                  type="button"
                  onClick={() => handleMood('lofi')}
                  className={`min-h-[32px] rounded-xl border px-2 text-left text-[11px] font-medium transition-colors ${
                    mood === 'lofi'
                      ? 'border-[#FACC15]/55 bg-[#FACC15]/15 text-[#FEF08A]'
                      : 'border-white/10 bg-white/5 text-slate-200 hover:border-[#E7D4A3]/35'
                  }`}
                >
                  Cozy Lo-Fi
                </button>
                <button
                  type="button"
                  onClick={() => handleMood('acoustic')}
                  className={`min-h-[32px] rounded-xl border px-2 text-left text-[11px] font-medium transition-colors ${
                    mood === 'acoustic'
                      ? 'border-[#FACC15]/55 bg-[#FACC15]/15 text-[#FEF08A]'
                      : 'border-white/10 bg-white/5 text-slate-200 hover:border-[#E7D4A3]/35'
                  }`}
                >
                  Warm Acoustic
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
