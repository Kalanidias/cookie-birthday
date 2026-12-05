/**
 * Shared Web Audio engine — one AudioContext, one master gain gate.
 * Every sound routes through checkMute/masterGain; muted = silence forever.
 */

export type AudioMood = 'lofi' | 'acoustic';

const STORAGE_KEY = 'cookie-birthday-audio-v1';

interface PersistedAudio {
  muted: boolean;
  volume: number;
  mood: AudioMood;
}

type WebkitWindow = Window & {
  webkitAudioContext?: typeof AudioContext;
};

type Listener = () => void;

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

function loadPersisted(): PersistedAudio {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { muted: false, volume: 0.55, mood: 'lofi' };
    const parsed = JSON.parse(raw) as Partial<PersistedAudio>;
    return {
      muted: Boolean(parsed.muted),
      volume: clamp(typeof parsed.volume === 'number' ? parsed.volume : 0.55, 0, 1),
      mood: parsed.mood === 'acoustic' ? 'acoustic' : 'lofi',
    };
  } catch {
    return { muted: false, volume: 0.55, mood: 'lofi' };
  }
}

function savePersisted(state: PersistedAudio): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota / private mode failures
  }
}

class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private duckGain: GainNode | null = null;

  private muted = false;
  private volume = 0.55;
  private mood: AudioMood = 'lofi';
  private unlocked = false;
  private musicRunning = false;
  private hidden = false;

  private listeners = new Set<Listener>();
  private musicTimer: number | null = null;
  private nextNoteTime = 0;
  private step = 0;
  private activeOsc: OscillatorNode[] = [];

  constructor() {
    const saved = loadPersisted();
    this.muted = saved.muted;
    this.volume = saved.volume;
    this.mood = saved.mood;

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.onVisibility);
    }
  }

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private notify(): void {
    this.listeners.forEach((fn) => fn());
  }

  getState() {
    return {
      muted: this.muted,
      volume: this.volume,
      mood: this.mood,
      unlocked: this.unlocked,
      musicRunning: this.musicRunning,
    };
  }

  /** True when audio may produce audible output */
  canPlay(): boolean {
    return this.unlocked && !this.muted && !this.hidden && this.volume > 0.001;
  }

  private ensureGraph(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (this.ctx && this.masterGain && this.musicGain && this.sfxGain && this.duckGain) {
      return this.ctx;
    }

    const Ctor = window.AudioContext || (window as WebkitWindow).webkitAudioContext;
    if (!Ctor) return null;

    const ctx = new Ctor();
    const master = ctx.createGain();
    const duck = ctx.createGain();
    const music = ctx.createGain();
    const sfx = ctx.createGain();

    master.gain.value = 0;
    duck.gain.value = 1;
    music.gain.value = 0.42;
    sfx.gain.value = 0.72;

    music.connect(duck);
    duck.connect(master);
    sfx.connect(master);
    master.connect(ctx.destination);

    this.ctx = ctx;
    this.masterGain = master;
    this.duckGain = duck;
    this.musicGain = music;
    this.sfxGain = sfx;
    return ctx;
  }

  private applyMasterTarget(now: number, fadeSec = 0.08): void {
    if (!this.ctx || !this.masterGain) return;
    const target =
      this.muted || this.hidden || !this.unlocked ? 0 : clamp(this.volume, 0, 1) * 0.85;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now);
    this.masterGain.gain.linearRampToValueAtTime(target, now + fadeSec);
  }

  /**
   * Call from a user gesture (keypad tap). Resumes context and gently fades music in.
   */
  async unlockFromGesture(): Promise<void> {
    const ctx = this.ensureGraph();
    if (!ctx) return;

    try {
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
    } catch {
      // iOS may reject until a second gesture
    }

    if (!this.unlocked) {
      this.unlocked = true;
      const now = ctx.currentTime;
      if (this.masterGain) {
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.setValueAtTime(0, now);
        const target = this.muted || this.hidden ? 0 : clamp(this.volume, 0, 1) * 0.85;
        this.masterGain.gain.linearRampToValueAtTime(target, now + 1.75);
      }
      this.startMusic();
      this.notify();
    } else if (ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch {
        // ignore
      }
      this.applyMasterTarget(ctx.currentTime, 0.35);
      if (!this.musicRunning) this.startMusic();
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    savePersisted({ muted: this.muted, volume: this.volume, mood: this.mood });
    const ctx = this.ensureGraph();
    if (ctx) this.applyMasterTarget(ctx.currentTime, 0.12);
    if (!muted && this.unlocked && !this.musicRunning) {
      this.startMusic();
    }
    this.notify();
  }

  toggleMute(): void {
    this.setMuted(!this.muted);
  }

  setVolume(volume: number): void {
    this.volume = clamp(volume, 0, 1);
    if (this.volume <= 0.001) {
      this.muted = true;
    } else if (this.muted && this.volume > 0.001) {
      // Unmute when user turns volume up from silence
      this.muted = false;
    }
    savePersisted({ muted: this.muted, volume: this.volume, mood: this.mood });
    const ctx = this.ensureGraph();
    if (ctx) this.applyMasterTarget(ctx.currentTime, 0.12);
    this.notify();
  }

  setMood(mood: AudioMood): void {
    if (this.mood === mood) return;
    this.mood = mood;
    savePersisted({ muted: this.muted, volume: this.volume, mood: this.mood });
    // Smooth crossfade: dip music, swap schedule, rise
    const ctx = this.ctx;
    if (ctx && this.musicGain) {
      const now = ctx.currentTime;
      this.musicGain.gain.cancelScheduledValues(now);
      this.musicGain.gain.setValueAtTime(this.musicGain.gain.value, now);
      this.musicGain.gain.linearRampToValueAtTime(0.02, now + 0.35);
      window.setTimeout(() => {
        this.step = 0;
        if (this.musicGain && this.ctx) {
          const t = this.ctx.currentTime;
          this.musicGain.gain.cancelScheduledValues(t);
          this.musicGain.gain.setValueAtTime(0.02, t);
          this.musicGain.gain.linearRampToValueAtTime(0.42, t + 0.55);
        }
      }, 360);
    }
    this.notify();
  }

  /** Duck / pause music while mic listening so blow detector isn't confused */
  setMicDuck(active: boolean): void {
    const ctx = this.ctx;
    if (!ctx || !this.duckGain) return;
    const now = ctx.currentTime;
    this.duckGain.gain.cancelScheduledValues(now);
    this.duckGain.gain.setValueAtTime(this.duckGain.gain.value, now);
    this.duckGain.gain.linearRampToValueAtTime(active ? 0.04 : 1, now + (active ? 0.18 : 0.45));
  }

  private onVisibility = (): void => {
    this.hidden = document.visibilityState === 'hidden';
    const ctx = this.ctx;
    if (!ctx) return;
    if (this.hidden) {
      this.applyMasterTarget(ctx.currentTime, 0.15);
      if (ctx.state === 'running') {
        void ctx.suspend().catch(() => {});
      }
    } else if (this.unlocked) {
      void ctx.resume().catch(() => {});
      this.applyMasterTarget(ctx.currentTime, 0.4);
      if (!this.musicRunning) this.startMusic();
    }
  };

  // ─── Music scheduler ───────────────────────────────────────────────

  private startMusic(): void {
    const ctx = this.ensureGraph();
    if (!ctx || this.musicRunning || this.muted) return;
    if (this.musicTimer !== null) {
      window.clearTimeout(this.musicTimer);
      this.musicTimer = null;
    }
    this.musicRunning = true;
    this.nextNoteTime = ctx.currentTime + 0.08;
    this.step = 0;
    this.scheduleLoop();
  }

  private scheduleLoop = (): void => {
    if (!this.musicRunning || !this.ctx || !this.musicGain) return;
    const ctx = this.ctx;
    const lookAhead = 0.22;
    const scheduleAhead = 0.85;

    while (this.nextNoteTime < ctx.currentTime + scheduleAhead) {
      this.scheduleStep(this.nextNoteTime, this.step);
      const beat = this.mood === 'lofi' ? 0.48 : 0.56;
      this.nextNoteTime += beat;
      this.step += 1;
    }

    this.musicTimer = window.setTimeout(this.scheduleLoop, lookAhead * 1000);
  };

  private scheduleStep(time: number, step: number): void {
    if (!this.canPlay() || !this.ctx || !this.musicGain) return;
    if (this.mood === 'lofi') {
      this.playLofiStep(time, step);
    } else {
      this.playAcousticStep(time, step);
    }
  }

  private playTone(
    dest: AudioNode,
    freq: number,
    time: number,
    dur: number,
    type: OscillatorType,
    peak: number,
    filterFreq = 2400,
  ): void {
    if (!this.ctx || !this.canPlay()) return;
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, time);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(filterFreq, time);
    filter.Q.value = 0.7;
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), time + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    osc.start(time);
    osc.stop(time + dur + 0.02);
    this.activeOsc.push(osc);
    osc.onended = () => {
      this.activeOsc = this.activeOsc.filter((o) => o !== osc);
    };
  }

  private playNoiseBurst(dest: AudioNode, time: number, dur: number, peak: number): void {
    if (!this.ctx || !this.canPlay()) return;
    const ctx = this.ctx;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 1800;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(peak, time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    src.start(time);
    src.stop(time + dur + 0.01);
  }

  private playLofiStep(time: number, step: number): void {
    if (!this.musicGain) return;
    // Soft chill progression: Am7 – Fmaj7 – C – G (root frequencies)
    const chords = [
      [220.0, 261.63, 329.63, 392.0], // Am7-ish
      [174.61, 220.0, 261.63, 349.23], // Fmaj7-ish
      [130.81, 164.81, 196.0, 261.63], // C
      [196.0, 246.94, 293.66, 392.0], // G
    ];
    const chord = chords[Math.floor(step / 8) % chords.length];
    const beat = step % 8;

    // Soft pad swell on downbeat
    if (beat === 0) {
      for (const f of chord) {
        this.playTone(this.musicGain, f, time, 1.6, 'sine', 0.045, 1200);
      }
    }
    // Gentle pluck on offbeats
    if (beat === 2 || beat === 6) {
      this.playTone(this.musicGain, chord[2] * 2, time, 0.45, 'triangle', 0.035, 2200);
    }
    if (beat === 4) {
      this.playTone(this.musicGain, chord[1] * 2, time, 0.55, 'triangle', 0.03, 2000);
    }
    // Soft kick-ish pulse + vinyl hiss every 2 beats
    if (beat % 2 === 0) {
      this.playTone(this.musicGain, 55, time, 0.18, 'sine', 0.05, 180);
    }
    if (beat === 0 || beat === 4) {
      this.playNoiseBurst(this.musicGain, time, 0.05, 0.012);
    }
  }

  private playAcousticStep(time: number, step: number): void {
    if (!this.musicGain) return;
    // Warm plucked guitar-like arpeggios: C – Am – F – G
    const arps = [
      [130.81, 164.81, 196.0, 261.63, 329.63],
      [110.0, 164.81, 220.0, 261.63, 329.63],
      [87.31, 130.81, 174.61, 220.0, 261.63],
      [98.0, 146.83, 196.0, 246.94, 293.66],
    ];
    const arp = arps[Math.floor(step / 8) % arps.length];
    const beat = step % 8;
    const note = arp[beat % arp.length];
    this.playTone(this.musicGain, note, time, 0.85, 'triangle', 0.055, 2800);
    if (beat === 0) {
      this.playTone(this.musicGain, arp[0], time, 1.4, 'sine', 0.04, 900);
    }
  }

  // ─── SFX helpers (all gated) ────────────────────────────────────────

  private sfxDest(): GainNode | null {
    if (!this.canPlay()) return null;
    this.ensureGraph();
    return this.sfxGain;
  }

  playSoftClick(peak = 0.08): void {
    const dest = this.sfxDest();
    if (!dest || !this.ctx) return;
    const t = this.ctx.currentTime;
    this.playTone(dest, 880, t, 0.06, 'triangle', peak, 3200);
    this.playTone(dest, 1320, t + 0.01, 0.04, 'sine', peak * 0.5, 4000);
  }

  playLightTone(index: number): void {
    const dest = this.sfxDest();
    if (!dest || !this.ctx) return;
    const t = this.ctx.currentTime;
    const base = 420 + index * 70;
    this.playTone(dest, base, t, 0.22, 'sine', 0.09, 1800);
  }

  playLightsGo(): void {
    const dest = this.sfxDest();
    if (!dest || !this.ctx) return;
    const t = this.ctx.currentTime;
    this.playTone(dest, 523.25, t, 0.35, 'triangle', 0.12, 2400);
    this.playTone(dest, 659.25, t + 0.05, 0.4, 'sine', 0.1, 2600);
    this.playTone(dest, 783.99, t + 0.1, 0.45, 'sine', 0.08, 2800);
  }

  playUnlockLatch(): void {
    const dest = this.sfxDest();
    if (!dest || !this.ctx) return;
    const t = this.ctx.currentTime;
    this.playTone(dest, 180, t, 0.08, 'square', 0.05, 900);
    this.playTone(dest, 320, t + 0.06, 0.12, 'triangle', 0.07, 1400);
    this.playTone(dest, 540, t + 0.14, 0.28, 'sine', 0.09, 2000);
  }

  playTravelChime(): void {
    const dest = this.sfxDest();
    if (!dest || !this.ctx) return;
    const t = this.ctx.currentTime;
    this.playTone(dest, 740, t, 0.18, 'sine', 0.055, 2600);
    this.playTone(dest, 988, t + 0.06, 0.22, 'triangle', 0.04, 3000);
  }

  playSparkle(): void {
    const dest = this.sfxDest();
    if (!dest || !this.ctx) return;
    const t = this.ctx.currentTime;
    this.playTone(dest, 1200, t, 0.12, 'sine', 0.035, 5000);
    this.playTone(dest, 1600, t + 0.04, 0.1, 'triangle', 0.025, 5500);
  }

  playBirthdayWarmth(): void {
    const dest = this.sfxDest();
    if (!dest || !this.ctx) return;
    const t = this.ctx.currentTime;
    // Soft happy motif outline (C–D–E–C)
    const notes = [523.25, 587.33, 659.25, 523.25];
    notes.forEach((f, i) => {
      this.playTone(dest, f, t + i * 0.22, 0.4, 'triangle', 0.07, 2200);
    });
  }

  playCandlePuff(): void {
    const dest = this.sfxDest();
    if (!dest || !this.ctx) return;
    const t = this.ctx.currentTime;
    this.playNoiseBurst(dest, t, 0.18, 0.09);
    this.playTone(dest, 140, t, 0.25, 'sine', 0.06, 400);
  }

  playPaperOpen(): void {
    const dest = this.sfxDest();
    if (!dest || !this.ctx) return;
    const t = this.ctx.currentTime;
    this.playNoiseBurst(dest, t, 0.12, 0.045);
    this.playTone(dest, 360, t + 0.02, 0.2, 'triangle', 0.05, 1600);
  }

  playPaperClose(): void {
    const dest = this.sfxDest();
    if (!dest || !this.ctx) return;
    const t = this.ctx.currentTime;
    this.playTone(dest, 280, t, 0.1, 'triangle', 0.04, 1400);
  }

  playCardSwitch(): void {
    this.playSoftClick(0.06);
  }

  playTicketClaim(): void {
    const dest = this.sfxDest();
    if (!dest || !this.ctx) return;
    const t = this.ctx.currentTime;
    this.playTone(dest, 660, t, 0.07, 'square', 0.05, 2200);
    this.playTone(dest, 990, t + 0.05, 0.1, 'triangle', 0.06, 2800);
  }
}

export const audioEngine = new AudioEngine();
