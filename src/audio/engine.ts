/**
 * Shared Web Audio engine — starlight.mp4 bed music through master/compressor,
 * clear SFX (at/above music with brief music duck on key hits), procedural fallback.
 */

import starlightUrl from './starlight.mp4';

export type SceneMusicTheme = 'vault' | 'globe' | 'championship' | 'letters';
export type BedMode = 'none' | 'starlight' | 'procedural';

const STORAGE_KEY = 'cookie-birthday-audio-v5';
/** Default slider ~82% → calm ambient ~25% effective with MASTER_SCALE */
const DEFAULT_VOLUME = 0.82;
/** Maps user volume (0..1) → master gain; ~25% effective at default */
const MASTER_SCALE = 0.305;
/** Music bus level (starlight / procedural fallback) — calm ambient bed */
const MUSIC_BUS = 0.85;
/** SFX bus at/slightly above quieter music so effects stay clearly audible */
const SFX_BUS = 1.05;
/** Brief music duck depth under key SFX (1 = full, 0.72 ≈ −28%) */
const SFX_MUSIC_DUCK = 0.72;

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
      if (volume > 0 && volume < 0.55) volume = DEFAULT_VOLUME;
      return {
        muted: Boolean(parsed.muted),
        volume: clamp(volume, 0, 1),
      };
    }
    for (const legacy of [
      'cookie-birthday-audio-v4',
      'cookie-birthday-audio-v3',
      'cookie-birthday-audio-v2',
      'cookie-birthday-audio-v1',
    ]) {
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

  private bedEl: HTMLMediaElement | null = null;
  private bedSource: MediaElementAudioSourceNode | null = null;
  private bedMode: BedMode = 'none';
  private bedFailed = false;
  private usingVideoFallback = false;

  private muted = false;
  private volume = DEFAULT_VOLUME;
  private theme: SceneMusicTheme = 'vault';
  private unlocked = false;
  private musicRunning = false;
  private hidden = false;
  private micDuck = false;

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
      bedMode: this.bedMode,
      micDuck: this.micDuck,
      ctxState: this.ctx?.state ?? 'none',
      musicBus: this.musicGain?.gain.value ?? 0,
      sfxBus: this.sfxGain?.gain.value ?? 0,
      masterGain: this.masterGain?.gain.value ?? 0,
      starlightUrl,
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
    music.gain.value = 0.0001;
    sfx.gain.value = SFX_BUS;

    compressor.threshold.value = -18;
    compressor.knee.value = 12;
    compressor.ratio.value = 3.2;
    compressor.attack.value = 0.005;
    compressor.release.value = 0.18;

    analyser.fftSize = 2048;
    analyser.smoothingTimeConstant = 0.7;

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

  private createBedElement(preferVideo: boolean): HTMLMediaElement {
    const el = document.createElement(preferVideo ? 'video' : 'audio');
    el.src = starlightUrl;
    el.loop = true;
    el.preload = 'auto';
    el.setAttribute('playsinline', '');
    el.setAttribute('webkit-playsinline', '');
    ;(el as HTMLVideoElement).playsInline = true;
    el.controls = false;
    el.volume = 1;
    if (preferVideo) {
      const vid = el as HTMLVideoElement;
      vid.muted = false;
      vid.setAttribute('muted', 'false');
      Object.assign(vid.style, {
        position: 'fixed',
        width: '1px',
        height: '1px',
        opacity: '0',
        pointerEvents: 'none',
        left: '-9999px',
        top: '0',
      });
      document.body.appendChild(vid);
    }
    return el;
  }

  private ensureBedConnected(): HTMLMediaElement | null {
    const ctx = this.ensureGraph();
    if (!ctx || !this.musicGain || this.bedFailed) return null;

    if (!this.bedEl) {
      this.bedEl = this.createBedElement(false);
      this.usingVideoFallback = false;
    }

    if (!this.bedSource) {
      try {
        this.bedSource = ctx.createMediaElementSource(this.bedEl);
        this.bedSource.connect(this.musicGain);
      } catch {
        // Already connected in a prior graph rebuild — rare
      }
    }
    return this.bedEl;
  }

  private fadeMusicBus(target: number, fadeSec: number): void {
    if (!this.ctx || !this.musicGain) return;
    const now = this.ctx.currentTime;
    this.musicGain.gain.cancelScheduledValues(now);
    this.musicGain.gain.setValueAtTime(Math.max(0.0001, this.musicGain.gain.value), now);
    this.musicGain.gain.linearRampToValueAtTime(Math.max(0.0001, target), now + fadeSec);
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

  private pauseBedElement(): void {
    if (!this.bedEl) return;
    try {
      this.bedEl.pause();
    } catch {
      // ignore
    }
  }

  private async playBedElement(): Promise<boolean> {
    const el = this.ensureBedConnected();
    if (!el) return false;
    try {
      await el.play();
      this.bedMode = 'starlight';
      this.musicRunning = true;
      this.stopProceduralScheduler();
      return true;
    } catch {
      // Try hidden video element once if <audio> fails
      if (!this.usingVideoFallback) {
        this.usingVideoFallback = true;
        try {
          if (this.bedSource) {
            try {
              this.bedSource.disconnect();
            } catch {
              // ignore
            }
            this.bedSource = null;
          }
          if (this.bedEl && this.bedEl.parentElement) {
            this.bedEl.parentElement.removeChild(this.bedEl);
          }
          this.bedEl = this.createBedElement(true);
          const ctx = this.ensureGraph();
          if (ctx && this.musicGain) {
            this.bedSource = ctx.createMediaElementSource(this.bedEl);
            this.bedSource.connect(this.musicGain);
          }
          await this.bedEl.play();
          this.bedMode = 'starlight';
          this.musicRunning = true;
          this.stopProceduralScheduler();
          return true;
        } catch {
          this.bedFailed = true;
          return false;
        }
      }
      this.bedFailed = true;
      return false;
    }
  }

  /**
   * Must be invoked directly from a user gesture (vault unlock / keypad / unmute).
   */
  unlockFromGesture(): boolean {
    const ctx = this.ensureGraph();
    if (!ctx) return false;

    const firstUnlock = !this.unlocked;
    this.unlocked = true;

    if (ctx.state !== 'running') {
      void ctx.resume();
    }

    // Kick media play inside the gesture stack (unlocked already set)
    if (!this.muted) {
      void this.startMusic(true);
    }

    if (firstUnlock) {
      const now = ctx.currentTime;
      if (this.masterGain) {
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.setValueAtTime(0.0001, now);
        const target = this.masterTarget();
        this.masterGain.gain.linearRampToValueAtTime(Math.max(0.0001, target), now + 2.0);
      }
      this.notify();
    } else {
      this.applyMasterTarget(ctx.currentTime, 0.25);
      if (!this.muted && !this.musicRunning) void this.startMusic(false);
    }

    if (this.ctx?.state !== 'running') {
      void this.ctx?.resume().then(() => {
        if (!this.ctx) return;
        this.applyMasterTarget(this.ctx.currentTime, 0.25);
        if (!this.muted && !this.musicRunning) void this.startMusic(false);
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
    if (ctx) this.applyMasterTarget(ctx.currentTime, 0.08);
    if (muted) {
      this.pauseBedElement();
    } else if (this.unlocked && !this.hidden) {
      void this.startMusic(false);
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
      this.pauseBedElement();
    } else if (this.muted && this.volume > 0.001) {
      this.muted = false;
    }
    savePersisted({ muted: this.muted, volume: this.volume });
    const ctx = this.ensureGraph();
    if (ctx) this.applyMasterTarget(ctx.currentTime, 0.1);
    if (!this.muted && this.unlocked && !this.musicRunning) void this.startMusic(false);
    this.notify();
  }

  /** Theme kept for scene wiring; starlight bed ignores procedural themes */
  setSceneTheme(theme: SceneMusicTheme): void {
    if (this.theme === theme) return;
    this.theme = theme;
    this.notify();
  }

  setMicDuck(active: boolean): void {
    this.micDuck = active;
    const ctx = this.ctx;
    if (!ctx || !this.duckGain) return;
    const now = ctx.currentTime;
    this.duckGain.gain.cancelScheduledValues(now);
    this.duckGain.gain.setValueAtTime(this.duckGain.gain.value, now);
    // Deep duck during mic listen so blow detector isn't confused
    this.duckGain.gain.linearRampToValueAtTime(active ? 0.04 : 1, now + (active ? 0.18 : 0.5));
  }

  /** Soft sidechain: pull music ~20–30% under a key SFX so it cuts through */
  private punchDuckMusic(holdSec = 0.32, releaseSec = 0.55): void {
    if (!this.ctx || !this.duckGain || this.micDuck) return;
    const now = this.ctx.currentTime;
    const g = this.duckGain.gain;
    const cur = Math.max(0.04, g.value);
    g.cancelScheduledValues(now);
    g.setValueAtTime(cur, now);
    g.linearRampToValueAtTime(SFX_MUSIC_DUCK, now + 0.04);
    g.setValueAtTime(SFX_MUSIC_DUCK, now + holdSec);
    g.linearRampToValueAtTime(1, now + holdSec + releaseSec);
  }

  private onVisibility = (): void => {
    this.hidden = document.visibilityState === 'hidden';
    const ctx = this.ctx;
    if (!ctx) return;
    if (this.hidden) {
      this.applyMasterTarget(ctx.currentTime, 0.12);
      this.pauseBedElement();
      if (ctx.state === 'running') void ctx.suspend().catch(() => {});
    } else if (this.unlocked) {
      void ctx.resume().catch(() => {});
      this.applyMasterTarget(ctx.currentTime, 0.4);
      if (!this.muted) void this.startMusic(false);
    }
  };

  // ─── Music: starlight first, procedural fallback ───────────────────

  private async startMusic(fromGesture: boolean): Promise<void> {
    const ctx = this.ensureGraph();
    if (!ctx || this.muted || !this.unlocked || this.hidden) return;

    if (this.bedMode === 'starlight' && this.bedEl && !this.bedEl.paused) {
      this.musicRunning = true;
      this.fadeMusicBus(MUSIC_BUS, fromGesture ? 2.0 : 0.45);
      return;
    }

    if (!this.bedFailed) {
      this.fadeMusicBus(0.0001, 0.01);
      const ok = await this.playBedElement();
      if (ok) {
        this.fadeMusicBus(MUSIC_BUS, fromGesture ? 2.0 : 0.8);
        this.notify();
        return;
      }
    }

    // Fallback: procedural bed so the site is never silent
    this.startProceduralFallback();
  }

  private stopProceduralScheduler(): void {
    if (this.musicTimer !== null) {
      window.clearTimeout(this.musicTimer);
      this.musicTimer = null;
    }
  }

  private startProceduralFallback(): void {
    const ctx = this.ensureGraph();
    if (!ctx || this.muted || !this.unlocked) return;
    this.stopProceduralScheduler();
    this.bedMode = 'procedural';
    this.musicRunning = true;
    this.fadeMusicBus(MUSIC_BUS * 0.85, 1.2);
    this.nextNoteTime = ctx.currentTime + 0.05;
    this.step = 0;
    this.scheduleLoop();
    this.notify();
  }

  private scheduleLoop = (): void => {
    if (!this.musicRunning || this.bedMode !== 'procedural' || !this.ctx || !this.musicGain) {
      return;
    }
    const ctx = this.ctx;
    const lookAhead = 0.2;
    const scheduleAhead = 0.9;
    const beatSec =
      this.theme === 'championship'
        ? 0.254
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
    if (this.bedMode !== 'procedural') return;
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

  private playSoftKick(time: number, peak = 0.1): void {
    if (!this.musicGain) return;
    this.playTone(this.musicGain, 180, time, 0.14, 'sine', peak, 500);
  }

  private playSoftHat(time: number, peak = 0.04): void {
    if (!this.musicGain) return;
    this.playNoiseBurst(this.musicGain, time, 0.03, peak);
  }

  private playSoftSnare(time: number, peak = 0.07): void {
    if (!this.musicGain) return;
    this.playNoiseBurst(this.musicGain, time, 0.06, peak);
  }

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
        this.playTone(this.musicGain, f, time, 2.0, 'sine', 0.14, 1400);
      }
    }
    if (beat === 4) {
      this.playTone(this.musicGain, chord[1] * 2, time, 0.85, 'triangle', 0.1, 2200);
    }
  }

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
    this.playTone(this.musicGain, arp[beat % arp.length], time, 0.7, 'triangle', 0.12, 2600);
    if (beat === 0) {
      this.playTone(this.musicGain, arp[0], time, 1.8, 'sine', 0.1, 1100);
    }
  }

  private playChampionshipJoy(time: number, step: number): void {
    if (!this.musicGain) return;
    const chords = [
      [261.63, 329.63, 392.0],
      [293.66, 369.99, 440.0],
      [329.63, 415.3, 493.88],
      [349.23, 440.0, 523.25],
    ];
    const chord = chords[Math.floor(step / 2) % chords.length];
    const beat = step % 8;
    if (beat === 0 || beat === 4) this.playSoftKick(time, 0.1);
    if (beat === 2 || beat === 6) this.playSoftSnare(time, 0.06);
    if (beat % 2 === 1) this.playSoftHat(time, 0.035);
    if (beat % 2 === 0) {
      for (const f of chord) {
        this.playTone(this.musicGain, f, time, 0.55, 'triangle', 0.1, 2400);
      }
    }
  }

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
        this.playTone(this.musicGain, f, time, 1.9, 'triangle', 0.12, 1600);
      }
    }
  }

  // ─── SFX (subtle; bus below music) ─────────────────────────────────

  private sfxDest(): GainNode | null {
    if (!this.canPlay()) return null;
    this.ensureGraph();
    return this.sfxGain;
  }

  playSoftClick(peak = 0.22): void {
    const dest = this.sfxDest();
    if (!dest || !this.ctx) return;
    const t = this.ctx.currentTime;
    this.playTone(dest, 880, t, 0.06, 'triangle', peak, 3200);
    this.playTone(dest, 1174, t + 0.015, 0.04, 'sine', peak * 0.55, 4000);
  }

  playLightTone(index: number): void {
    const dest = this.sfxDest();
    if (!dest || !this.ctx) return;
    const t = this.ctx.currentTime;
    const base = 440 + index * 80;
    this.playTone(dest, base, t, 0.24, 'sine', 0.28, 2200);
  }

  playLightsGo(): void {
    const dest = this.sfxDest();
    if (!dest || !this.ctx) return;
    this.punchDuckMusic(0.4, 0.5);
    const t = this.ctx.currentTime;
    this.playTone(dest, 523.25, t, 0.34, 'triangle', 0.32, 2400);
    this.playTone(dest, 659.25, t + 0.06, 0.38, 'sine', 0.28, 2600);
    this.playTone(dest, 783.99, t + 0.12, 0.42, 'sine', 0.24, 2800);
  }

  playUnlockLatch(): void {
    const dest = this.sfxDest();
    if (!dest || !this.ctx) return;
    this.punchDuckMusic(0.45, 0.55);
    const t = this.ctx.currentTime;
    this.playTone(dest, 320, t, 0.09, 'triangle', 0.26, 1400);
    this.playTone(dest, 480, t + 0.06, 0.14, 'triangle', 0.28, 1800);
    this.playTone(dest, 640, t + 0.14, 0.3, 'sine', 0.3, 2200);
  }

  playTravelChime(): void {
    const dest = this.sfxDest();
    if (!dest || !this.ctx) return;
    const t = this.ctx.currentTime;
    this.playTone(dest, 660, t, 0.2, 'sine', 0.24, 2600);
    this.playTone(dest, 880, t + 0.06, 0.22, 'triangle', 0.2, 3000);
  }

  playTakeoffWhoosh(): void {
    const dest = this.sfxDest();
    if (!dest || !this.ctx) return;
    this.punchDuckMusic(0.55, 0.65);
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * 1.0);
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
    filter.frequency.exponentialRampToValueAtTime(1600, t + 0.85);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.exponentialRampToValueAtTime(0.34, t + 0.14);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.95);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    src.start(t);
    src.stop(t + 1.0);
    this.playTone(dest, 280, t + 0.15, 0.7, 'triangle', 0.18, 1100);
  }

  playSparkle(): void {
    const dest = this.sfxDest();
    if (!dest || !this.ctx) return;
    const t = this.ctx.currentTime;
    this.playTone(dest, 880, t, 0.14, 'sine', 0.22, 4200);
    this.playTone(dest, 1174, t + 0.04, 0.12, 'triangle', 0.18, 4800);
  }

  playBirthdayWarmth(): void {
    const dest = this.sfxDest();
    if (!dest || !this.ctx) return;
    const t = this.ctx.currentTime;
    const notes = [523.25, 587.33, 659.25, 523.25];
    notes.forEach((f, i) => {
      this.playTone(dest, f, t + i * 0.18, 0.38, 'triangle', 0.26, 2400);
    });
  }

  playCandlePuff(): void {
    const dest = this.sfxDest();
    if (!dest || !this.ctx) return;
    this.punchDuckMusic(0.35, 0.5);
    const t = this.ctx.currentTime;
    this.playNoiseBurst(dest, t, 0.2, 0.28);
    this.playTone(dest, 240, t, 0.24, 'sine', 0.2, 700);
  }

  playPaperOpen(): void {
    const dest = this.sfxDest();
    if (!dest || !this.ctx) return;
    const t = this.ctx.currentTime;
    this.playNoiseBurst(dest, t, 0.14, 0.2);
    this.playTone(dest, 360, t + 0.02, 0.2, 'triangle', 0.22, 1600);
  }

  playPaperClose(): void {
    const dest = this.sfxDest();
    if (!dest || !this.ctx) return;
    const t = this.ctx.currentTime;
    this.playTone(dest, 300, t, 0.12, 'triangle', 0.2, 1400);
  }

  playCardSwitch(): void {
    this.playSoftClick(0.2);
  }

  playTicketClaim(): void {
    const dest = this.sfxDest();
    if (!dest || !this.ctx) return;
    const t = this.ctx.currentTime;
    this.playTone(dest, 660, t, 0.08, 'square', 0.22, 2200);
    this.playTone(dest, 990, t + 0.05, 0.12, 'triangle', 0.26, 2800);
  }

  measureAudibility(): {
    ctxState: string;
    unlocked: boolean;
    muted: boolean;
    volume: number;
    theme: SceneMusicTheme;
    bedMode: BedMode;
    musicRunning: boolean;
    masterGain: number;
    musicBus: number;
    sfxBus: number;
    effectiveMaster: number;
    rms: number;
    audible: boolean;
    bedPaused: boolean | null;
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
    const masterGain = this.masterGain?.gain.value ?? 0;
    const musicBus = this.musicGain?.gain.value ?? 0;
    const sfxBus = this.sfxGain?.gain.value ?? 0;
    const effectiveMaster = this.volume * MASTER_SCALE;
    const audible =
      ctxState === 'running' &&
      this.unlocked &&
      !this.muted &&
      this.volume > 0.2 &&
      this.musicRunning &&
      rms > 0.004;
    return {
      ctxState,
      unlocked: this.unlocked,
      muted: this.muted,
      volume: this.volume,
      theme: this.theme,
      bedMode: this.bedMode,
      musicRunning: this.musicRunning,
      masterGain,
      musicBus,
      sfxBus,
      effectiveMaster,
      rms,
      audible,
      bedPaused: this.bedEl ? this.bedEl.paused : null,
    };
  }
}

export const audioEngine = new AudioEngine();

if (typeof window !== 'undefined') {
  (window as unknown as { __cookieAudio?: typeof audioEngine }).__cookieAudio = audioEngine;
}
