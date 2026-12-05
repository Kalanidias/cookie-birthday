/**
 * Shared Web Audio engine — one AudioContext, compressor-limited master,
 * scene-themed procedural music, and mute-gated SFX.
 * No external audio files.
 */

export type SceneMusicTheme = 'vault' | 'globe' | 'championship' | 'letters';

const STORAGE_KEY = 'cookie-birthday-audio-v3';
const DEFAULT_VOLUME = 0.82;
/** Maps user volume (0..1) → master gain; compressor keeps peaks clean */
const MASTER_SCALE = 0.4;

interface PersistedAudio {
  muted: boolean;
  volume: number;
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
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedAudio>;
      let volume = typeof parsed.volume === 'number' ? parsed.volume : DEFAULT_VOLUME;
      // Reset stale quiet volumes from older sessions
      if (volume > 0 && volume < 0.65) volume = DEFAULT_VOLUME;
      return {
        muted: Boolean(parsed.muted),
        volume: clamp(volume, 0, 1),
      };
    }
    // Migrate older keys → louder default
    for (const legacy of ['cookie-birthday-audio-v2', 'cookie-birthday-audio-v1']) {
      const legacyRaw = localStorage.getItem(legacy);
      if (legacyRaw) {
        const parsed = JSON.parse(legacyRaw) as Partial<PersistedAudio>;
        return {
          muted: Boolean(parsed.muted),
          volume: DEFAULT_VOLUME,
        };
      }
    }
  } catch {
    // ignore
  }
  return { muted: false, volume: DEFAULT_VOLUME };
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
  private compressor: DynamicsCompressorNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private duckGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;

  private muted = false;
  private volume = DEFAULT_VOLUME;
  private theme: SceneMusicTheme = 'vault';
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
    savePersisted({ muted: this.muted, volume: this.volume });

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
      theme: this.theme,
      unlocked: this.unlocked,
      musicRunning: this.musicRunning,
      ctxState: this.ctx?.state ?? 'none',
    };
  }

  canPlay(): boolean {
    return this.unlocked && !this.muted && !this.hidden && this.volume > 0.001;
  }

  private ensureGraph(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (
      this.ctx &&
      this.masterGain &&
      this.musicGain &&
      this.sfxGain &&
      this.duckGain &&
      this.compressor &&
      this.analyser
    ) {
      return this.ctx;
    }

    const Ctor = window.AudioContext || (window as WebkitWindow).webkitAudioContext;
    if (!Ctor) return null;

    const ctx = new Ctor();
    const master = ctx.createGain();
    const duck = ctx.createGain();
    const music = ctx.createGain();
    const sfx = ctx.createGain();
    const compressor = ctx.createDynamicsCompressor();
    const analyser = ctx.createAnalyser();

    master.gain.value = 0;
    duck.gain.value = 1;
    music.gain.value = 1.0;
    sfx.gain.value = 1.05;

    compressor.threshold.value = -16;
    compressor.knee.value = 10;
    compressor.ratio.value = 3.6;
    compressor.attack.value = 0.004;
    compressor.release.value = 0.16;

    analyser.fftSize = 2048;
    analyser.smoothingTimeConstant = 0.65;

    // music → duck → master → compressor → analyser → destination
    // sfx → master
    music.connect(duck);
    duck.connect(master);
    sfx.connect(master);
    master.connect(compressor);
    compressor.connect(analyser);
    analyser.connect(ctx.destination);

    this.ctx = ctx;
    this.masterGain = master;
    this.duckGain = duck;
    this.musicGain = music;
    this.sfxGain = sfx;
    this.compressor = compressor;
    this.analyser = analyser;
    return ctx;
  }

  private masterTarget(): number {
    if (this.muted || this.hidden || !this.unlocked) return 0;
    return clamp(this.volume, 0, 1) * MASTER_SCALE;
  }

  private applyMasterTarget(now: number, fadeSec = 0.08): void {
    if (!this.ctx || !this.masterGain) return;
    const target = this.masterTarget();
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(Math.max(0.0001, this.masterGain.gain.value), now);
    this.masterGain.gain.linearRampToValueAtTime(Math.max(0.0001, target), now + fadeSec);
  }

  /**
   * Must be invoked directly from a user gesture.
   * Calls resume() immediately so iOS/Android unlock the context.
   */
  unlockFromGesture(): boolean {
    const ctx = this.ensureGraph();
    if (!ctx) return false;

    // Resume synchronously in the gesture stack (critical for iOS Safari)
    if (ctx.state !== 'running') {
      void ctx.resume();
    }

    if (!this.unlocked) {
      this.unlocked = true;
      const now = ctx.currentTime;
      if (this.masterGain) {
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.setValueAtTime(0.0001, now);
        const target = this.masterTarget();
        this.masterGain.gain.linearRampToValueAtTime(Math.max(0.0001, target), now + 1.2);
      }
      if (!this.muted) this.startMusic();
      this.notify();
    } else {
      this.applyMasterTarget(ctx.currentTime, 0.25);
      if (!this.muted && !this.musicRunning) this.startMusic();
    }

    // Retry resume if still not running (some browsers flip after microtask)
    const stillSuspended = this.ctx?.state !== 'running';
    if (stillSuspended && this.ctx) {
      void this.ctx.resume().then(() => {
        if (!this.ctx) return;
        this.applyMasterTarget(this.ctx.currentTime, 0.2);
        if (!this.muted && !this.musicRunning) this.startMusic();
        this.notify();
      });
    }

    return this.ctx?.state === 'running';
  }

  setMuted(muted: boolean): void {
    this.unlockFromGesture();
    this.muted = muted;
    savePersisted({ muted: this.muted, volume: this.volume });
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
    this.unlockFromGesture();
    this.volume = clamp(volume, 0, 1);
    if (this.volume <= 0.001) {
      this.muted = true;
    } else if (this.muted && this.volume > 0.001) {
      this.muted = false;
    }
    savePersisted({ muted: this.muted, volume: this.volume });
    const ctx = this.ensureGraph();
    if (ctx) this.applyMasterTarget(ctx.currentTime, 0.12);
    if (!this.muted && this.unlocked && !this.musicRunning) this.startMusic();
    this.notify();
  }

  /** Smooth crossfade into a scene music theme */
  setSceneTheme(theme: SceneMusicTheme): void {
    if (this.theme === theme) return;
    this.theme = theme;
    const ctx = this.ctx;
    if (ctx && this.musicGain && this.musicRunning) {
      const now = ctx.currentTime;
      this.musicGain.gain.cancelScheduledValues(now);
      this.musicGain.gain.setValueAtTime(this.musicGain.gain.value, now);
      this.musicGain.gain.linearRampToValueAtTime(0.05, now + 0.4);
      window.setTimeout(() => {
        this.step = 0;
        if (this.musicGain && this.ctx) {
          const t = this.ctx.currentTime;
          this.musicGain.gain.cancelScheduledValues(t);
          this.musicGain.gain.setValueAtTime(0.05, t);
          this.musicGain.gain.linearRampToValueAtTime(0.95, t + 0.65);
        }
      }, 420);
    }
    this.notify();
  }

  setMicDuck(active: boolean): void {
    const ctx = this.ctx;
    if (!ctx || !this.duckGain) return;
    const now = ctx.currentTime;
    this.duckGain.gain.cancelScheduledValues(now);
    this.duckGain.gain.setValueAtTime(this.duckGain.gain.value, now);
    this.duckGain.gain.linearRampToValueAtTime(active ? 0.05 : 1, now + (active ? 0.18 : 0.5));
  }

  private onVisibility = (): void => {
    this.hidden = document.visibilityState === 'hidden';
    const ctx = this.ctx;
    if (!ctx) return;
    if (this.hidden) {
      this.applyMasterTarget(ctx.currentTime, 0.15);
      if (ctx.state === 'running') void ctx.suspend().catch(() => {});
    } else if (this.unlocked) {
      void ctx.resume().catch(() => {});
      this.applyMasterTarget(ctx.currentTime, 0.4);
      if (!this.muted && !this.musicRunning) this.startMusic();
    }
  };

  // ─── Music scheduler ───────────────────────────────────────────────

  private startMusic(): void {
    const ctx = this.ensureGraph();
    if (!ctx || this.musicRunning || this.muted || !this.unlocked) return;
    if (this.musicTimer !== null) {
      window.clearTimeout(this.musicTimer);
      this.musicTimer = null;
    }
    this.musicRunning = true;
    this.nextNoteTime = ctx.currentTime + 0.05;
    this.step = 0;
    this.scheduleLoop();
  }

  private scheduleLoop = (): void => {
    if (!this.musicRunning || !this.ctx || !this.musicGain) return;
    const ctx = this.ctx;
    const lookAhead = 0.2;
    const scheduleAhead = 0.9;
    // ~118 BPM championship / globe pulse; letters & vault slightly slower
    const beatSec =
      this.theme === 'championship'
        ? 0.254 // eighths @ ~118 BPM
        : this.theme === 'globe'
          ? 0.28
          : this.theme === 'vault'
            ? 0.32
            : 0.36;

    while (this.nextNoteTime < ctx.currentTime + scheduleAhead) {
      this.scheduleStep(this.nextNoteTime, this.step);
      this.nextNoteTime += beatSec;
      this.step += 1;
    }

    this.musicTimer = window.setTimeout(this.scheduleLoop, lookAhead * 1000);
  };

  private scheduleStep(time: number, step: number): void {
    if (!this.canPlay() || !this.ctx || !this.musicGain) return;
    switch (this.theme) {
      case 'vault':
        this.playVaultPad(time, step);
        break;
      case 'globe':
        this.playGlobeDream(time, step);
        break;
      case 'championship':
        this.playChampionshipJoy(time, step);
        break;
      case 'letters':
      default:
        this.playLettersLofi(time, step);
        break;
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
    // Keep freqs in phone-friendly mid range
    const f = clamp(freq, 180, 1400);
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    osc.type = type;
    osc.frequency.setValueAtTime(f, time);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(filterFreq, time);
    filter.Q.value = 0.65;
    const p = Math.max(0.001, peak);
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.exponentialRampToValueAtTime(p, time + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    osc.start(time);
    osc.stop(time + dur + 0.03);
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
    filter.type = 'bandpass';
    filter.frequency.value = 1200;
    filter.Q.value = 0.8;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(Math.max(0.001, peak), time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    src.start(time);
    src.stop(time + dur + 0.01);
  }

  /** Soft synth kick / hat / snare-style percussion (phone-friendly mids) */
  private playSoftKick(time: number, peak = 0.22): void {
    if (!this.musicGain) return;
    this.playTone(this.musicGain, 180, time, 0.14, 'sine', peak, 500);
    this.playTone(this.musicGain, 260, time, 0.08, 'triangle', peak * 0.55, 700);
  }

  private playSoftHat(time: number, peak = 0.08): void {
    if (!this.musicGain) return;
    this.playNoiseBurst(this.musicGain, time, 0.035, peak);
    this.playTone(this.musicGain, 880, time, 0.04, 'triangle', peak * 0.7, 4200);
  }

  private playSoftSnare(time: number, peak = 0.14): void {
    if (!this.musicGain) return;
    this.playNoiseBurst(this.musicGain, time, 0.07, peak);
    this.playTone(this.musicGain, 320, time, 0.08, 'triangle', peak * 0.6, 1600);
  }

  /** Vault: gentle intro pad + light F1 pulse */
  private playVaultPad(time: number, step: number): void {
    if (!this.musicGain) return;
    const chords = [
      [220, 277.18, 329.63],
      [246.94, 311.13, 369.99],
      [196, 246.94, 293.66],
      [233.08, 293.66, 349.23],
    ];
    const chord = chords[Math.floor(step / 8) % chords.length];
    const beat = step % 8;
    if (beat === 0) {
      for (const f of chord) {
        this.playTone(this.musicGain, f, time, 2.0, 'sine', 0.26, 1400);
      }
      this.playSoftKick(time, 0.16);
    }
    if (beat === 4) {
      this.playTone(this.musicGain, chord[1] * 2, time, 0.85, 'triangle', 0.2, 2200);
      this.playSoftHat(time, 0.07);
    }
    if (beat === 2 || beat === 6) {
      this.playTone(this.musicGain, 220, time, 0.18, 'triangle', 0.14, 900);
    }
  }

  /** Globe: dreamy arpeggios + soft pads + light race-day pulse */
  private playGlobeDream(time: number, step: number): void {
    if (!this.musicGain) return;
    const arps = [
      [220, 261.63, 329.63, 392, 523.25],
      [196, 246.94, 293.66, 392, 493.88],
      [174.61, 220, 261.63, 349.23, 440],
      [233.08, 293.66, 349.23, 466.16, 587.33],
    ];
    const arp = arps[Math.floor(step / 8) % arps.length];
    const beat = step % 8;
    this.playTone(this.musicGain, arp[beat % arp.length], time, 0.7, 'triangle', 0.26, 2600);
    if (beat === 0) {
      this.playTone(this.musicGain, arp[0], time, 1.8, 'sine', 0.22, 1100);
      this.playTone(this.musicGain, arp[2], time, 1.8, 'sine', 0.16, 1300);
      this.playSoftKick(time, 0.14);
    }
    if (beat === 4) this.playSoftHat(time, 0.07);
    if (beat === 2 || beat === 6) {
      this.playTone(this.musicGain, 280, time, 0.16, 'triangle', 0.14, 1000);
    }
  }

  /**
   * Championship Joy — lively F1 victory-lap groove (~118 BPM):
   * soft kick/hat/snare, mid bass-pluck, bright chime melody, rising fills.
   */
  private playChampionshipJoy(time: number, step: number): void {
    if (!this.musicGain) return;
    const chords = [
      [261.63, 329.63, 392.0],
      [293.66, 369.99, 440.0],
      [329.63, 415.3, 493.88],
      [349.23, 440.0, 523.25],
      [392.0, 493.88, 587.33],
      [329.63, 415.3, 493.88],
      [261.63, 329.63, 392.0],
      [293.66, 369.99, 440.0],
    ];
    const bassLine = [196, 220, 246.94, 261.63, 220, 196, 174.61, 196];
    const melody = [523.25, 587.33, 659.25, 784, 659.25, 587.33, 698.46, 784];
    const chord = chords[Math.floor(step / 2) % chords.length];
    const beat = step % 8;

    // Kick on 1 & 5, snare on 3 & 7, hats on offbeats
    if (beat === 0 || beat === 4) this.playSoftKick(time, 0.24);
    if (beat === 2 || beat === 6) this.playSoftSnare(time, 0.15);
    if (beat % 2 === 1) this.playSoftHat(time, 0.09);

    // Driving mid-range bass pluck (~150–400Hz)
    this.playTone(
      this.musicGain,
      bassLine[beat],
      time,
      0.22,
      'triangle',
      0.24,
      900,
    );

    // Warm major chords on downbeats
    if (beat % 2 === 0) {
      for (const f of chord) {
        this.playTone(this.musicGain, f, time, 0.55, 'triangle', 0.2, 2400);
      }
    }

    // Bright synth/chime melody
    this.playTone(
      this.musicGain,
      melody[beat],
      time,
      0.28,
      'sine',
      0.2,
      4200,
    );

    // Occasional rising fill / riser every 2 bars
    if (step % 16 === 14) {
      this.playTone(this.musicGain, 392, time, 0.45, 'sawtooth', 0.12, 1800);
      this.playTone(this.musicGain, 523.25, time + 0.12, 0.4, 'triangle', 0.14, 2600);
      this.playTone(this.musicGain, 659.25, time + 0.24, 0.35, 'sine', 0.16, 3600);
    }
  }

  /** Letters: Cozy Lo-Fi Rhodes-style (louder, still calm) */
  private playLettersLofi(time: number, step: number): void {
    if (!this.musicGain) return;
    const chords = [
      [220.0, 277.18, 329.63, 415.3],
      [196.0, 246.94, 293.66, 369.99],
      [174.61, 220.0, 261.63, 349.23],
      [246.94, 311.13, 369.99, 466.16],
    ];
    const chord = chords[Math.floor(step / 8) % chords.length];
    const beat = step % 8;
    if (beat === 0) {
      for (const f of chord) {
        this.playTone(this.musicGain, f, time, 1.9, 'triangle', 0.26, 1600);
        this.playTone(this.musicGain, f * 2, time + 0.01, 1.2, 'sine', 0.12, 2200);
      }
    }
    if (beat === 3 || beat === 6) {
      this.playTone(this.musicGain, chord[2], time, 0.55, 'triangle', 0.2, 2000);
    }
  }

  // ─── SFX (all gated by mute/volume via canPlay + master) ────────────

  private sfxDest(): GainNode | null {
    if (!this.canPlay()) return null;
    this.ensureGraph();
    return this.sfxGain;
  }

  playSoftClick(peak = 0.24): void {
    const dest = this.sfxDest();
    if (!dest || !this.ctx) return;
    const t = this.ctx.currentTime;
    this.playTone(dest, 880, t, 0.07, 'triangle', peak, 3200);
    this.playTone(dest, 1174, t + 0.015, 0.05, 'sine', peak * 0.55, 4000);
  }

  playLightTone(index: number): void {
    const dest = this.sfxDest();
    if (!dest || !this.ctx) return;
    const t = this.ctx.currentTime;
    const base = 440 + index * 80;
    this.playTone(dest, base, t, 0.28, 'sine', 0.3, 2000);
  }

  playLightsGo(): void {
    const dest = this.sfxDest();
    if (!dest || !this.ctx) return;
    const t = this.ctx.currentTime;
    this.playTone(dest, 523.25, t, 0.4, 'triangle', 0.34, 2400);
    this.playTone(dest, 659.25, t + 0.06, 0.45, 'sine', 0.3, 2600);
    this.playTone(dest, 783.99, t + 0.12, 0.5, 'sine', 0.26, 2800);
  }

  playUnlockLatch(): void {
    const dest = this.sfxDest();
    if (!dest || !this.ctx) return;
    const t = this.ctx.currentTime;
    this.playTone(dest, 320, t, 0.1, 'triangle', 0.2, 1400);
    this.playTone(dest, 480, t + 0.07, 0.14, 'triangle', 0.22, 1800);
    this.playTone(dest, 640, t + 0.16, 0.32, 'sine', 0.24, 2200);
  }

  playTravelChime(): void {
    const dest = this.sfxDest();
    if (!dest || !this.ctx) return;
    const t = this.ctx.currentTime;
    this.playTone(dest, 660, t, 0.22, 'sine', 0.2, 2600);
    this.playTone(dest, 880, t + 0.07, 0.26, 'triangle', 0.16, 3000);
  }

  /** Rising engine / whoosh takeoff for the F1 plane */
  playTakeoffWhoosh(): void {
    const dest = this.sfxDest();
    if (!dest || !this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    // Rising whoosh noise
    const len = Math.floor(ctx.sampleRate * 1.1);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(i / len, 0.45);
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 0.9;
    filter.frequency.setValueAtTime(400, t);
    filter.frequency.exponentialRampToValueAtTime(1800, t + 0.9);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.exponentialRampToValueAtTime(0.28, t + 0.15);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 1.05);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    src.start(t);
    src.stop(t + 1.1);
    // Rising engine tone
    this.playTone(dest, 220, t, 0.95, 'sawtooth', 0.12, 900);
    this.playTone(dest, 330, t + 0.2, 0.85, 'triangle', 0.14, 1200);
    this.playTone(dest, 440, t + 0.45, 0.6, 'sine', 0.12, 1600);
  }

  playSparkle(): void {
    const dest = this.sfxDest();
    if (!dest || !this.ctx) return;
    const t = this.ctx.currentTime;
    this.playTone(dest, 880, t, 0.14, 'sine', 0.16, 4200);
    this.playTone(dest, 1174, t + 0.05, 0.12, 'triangle', 0.12, 4800);
  }

  playBirthdayWarmth(): void {
    const dest = this.sfxDest();
    if (!dest || !this.ctx) return;
    const t = this.ctx.currentTime;
    const notes = [523.25, 587.33, 659.25, 523.25, 784];
    notes.forEach((f, i) => {
      this.playTone(dest, f, t + i * 0.2, 0.42, 'triangle', 0.22, 2400);
    });
  }

  playCandlePuff(): void {
    const dest = this.sfxDest();
    if (!dest || !this.ctx) return;
    const t = this.ctx.currentTime;
    this.playNoiseBurst(dest, t, 0.22, 0.22);
    this.playTone(dest, 240, t, 0.28, 'sine', 0.16, 700);
  }

  playPaperOpen(): void {
    const dest = this.sfxDest();
    if (!dest || !this.ctx) return;
    const t = this.ctx.currentTime;
    this.playNoiseBurst(dest, t, 0.14, 0.16);
    this.playTone(dest, 360, t + 0.02, 0.22, 'triangle', 0.18, 1600);
  }

  playPaperClose(): void {
    const dest = this.sfxDest();
    if (!dest || !this.ctx) return;
    const t = this.ctx.currentTime;
    this.playTone(dest, 300, t, 0.12, 'triangle', 0.16, 1400);
  }

  playCardSwitch(): void {
    this.playSoftClick(0.16);
  }

  playTicketClaim(): void {
    const dest = this.sfxDest();
    if (!dest || !this.ctx) return;
    const t = this.ctx.currentTime;
    this.playTone(dest, 660, t, 0.08, 'square', 0.16, 2200);
    this.playTone(dest, 990, t + 0.05, 0.14, 'triangle', 0.2, 2800);
    this.playTone(dest, 1320, t + 0.1, 0.1, 'sine', 0.12, 3600);
  }

  /** Programmatic audibility probe for QA (RMS from analyser) */
  measureAudibility(): {
    ctxState: string;
    unlocked: boolean;
    muted: boolean;
    volume: number;
    theme: SceneMusicTheme;
    musicRunning: boolean;
    masterGain: number;
    rms: number;
    audible: boolean;
  } {
    const ctxState = this.ctx?.state ?? 'none';
    let rms = 0;
    if (this.analyser) {
      const buf = new Uint8Array(this.analyser.fftSize);
      this.analyser.getByteTimeDomainData(buf);
      let sum = 0;
      for (let i = 0; i < buf.length; i++) {
        const v = (buf[i] - 128) / 128;
        sum += v * v;
      }
      rms = Math.sqrt(sum / buf.length);
    }
    const audible =
      ctxState === 'running' &&
      this.unlocked &&
      !this.muted &&
      this.volume > 0.2 &&
      this.musicRunning &&
      rms > 0.008;
    return {
      ctxState,
      unlocked: this.unlocked,
      muted: this.muted,
      volume: this.volume,
      theme: this.theme,
      musicRunning: this.musicRunning,
      masterGain: this.masterGain?.gain.value ?? 0,
      rms,
      audible,
    };
  }
}

export const audioEngine = new AudioEngine();

/** Expose for headless QA scripts */
if (typeof window !== 'undefined') {
  (window as unknown as { __cookieAudio?: typeof audioEngine }).__cookieAudio = audioEngine;
}
