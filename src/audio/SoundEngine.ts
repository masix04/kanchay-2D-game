import { clampStrength, CueLimiter, hapticFor, volumeGain } from './mixing';
import { birdCall, noiseBuffer, RECIPES } from './recipes';
import type { CueOptions, SoundCue, SoundPort } from './SoundPort';

export interface SoundSettings {
  readonly soundOn: boolean;
  /** 0..1 */
  readonly volume: number;
  /** Vibrate on hits and scores where the phone supports it. */
  readonly vibration: boolean;
}

/** Shortest gap between two vibrations (ms), so a break does not buzz continuously. */
const HAPTIC_GAP_MS = 90;

/**
 * Plays the game's sounds with the Web Audio API and buzzes the phone.
 *
 * Browsers only allow audio after the player touches or clicks the page, so the
 * audio context is created by `unlock()`, which the UI calls on the first
 * gesture. Until then every call is a silent no-op, and the game never waits on sound.
 *
 * Signal chain: cues → sfx bus ┐
 *               rolling noise ─┼→ master (volume) → compressor → speakers
 *               ambience ──────┘
 */
export class SoundEngine implements SoundPort {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private sfx: GainNode | null = null;
  private rollGain: GainNode | null = null;
  private rollFilter: BiquadFilterNode | null = null;
  private ambience: GainNode | null = null;
  private birdTimer = 0;
  private readonly limiter = new CueLimiter();
  private lastHaptic = -Infinity;
  private paused = false;

  constructor(private settings: SoundSettings) {
    document.addEventListener('visibilitychange', () => this.syncRunning());
  }

  /** True when this browser can vibrate (Android Chrome; not iPhone Safari). */
  static get canVibrate(): boolean {
    return typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
  }

  /** Call from a user gesture (tap, click, key). Safe to call many times. */
  unlock(): void {
    if (!this.ctx) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return; // no Web Audio: the game simply stays silent
      try {
        this.ctx = new Ctor({ latencyHint: 'interactive' });
      } catch {
        return;
      }
      this.build(this.ctx);
    }
    this.syncRunning();
  }

  apply(settings: SoundSettings): void {
    this.settings = settings;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(volumeGain(settings.volume), this.ctx.currentTime, 0.03);
    }
    this.syncRunning();
  }

  play(cue: SoundCue, options: CueOptions = {}): void {
    const strength = clampStrength(options.strength);
    const delay = Math.max(0, options.delay ?? 0);
    this.vibrate(cue, strength, delay);

    const ctx = this.ctx;
    if (!ctx || !this.sfx || !this.settings.soundOn || ctx.state !== 'running') return;
    if (!this.limiter.allow(cue, performance.now() + delay * 1000)) return;
    RECIPES[cue](ctx, this.sfx, ctx.currentTime + 0.005 + delay, { strength, variety: Math.random() });
  }

  setRolling(level: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.rollGain || !this.rollFilter) return;
    const l = this.paused ? 0 : Math.min(1, Math.max(0, level));
    // Faster, harder rolling sounds louder and brighter.
    this.rollGain.gain.setTargetAtTime(0.16 * l, ctx.currentTime, 0.06);
    this.rollFilter.frequency.setTargetAtTime(380 + 520 * l, ctx.currentTime, 0.08);
  }

  /** The game is paused (a menu is open): silence rolling, quieten the ambience. */
  setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) this.setRolling(0);
    if (this.ambience && this.ctx) {
      this.ambience.gain.setTargetAtTime(paused ? 0.4 : 1, this.ctx.currentTime, 0.2);
    }
  }

  private build(ctx: AudioContext): void {
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -14;
    compressor.knee.value = 12;
    compressor.ratio.value = 4;
    compressor.connect(ctx.destination);

    this.master = ctx.createGain();
    this.master.gain.value = volumeGain(this.settings.volume);
    this.master.connect(compressor);

    this.sfx = ctx.createGain();
    this.sfx.connect(this.master);

    // Rolling on packed earth: looped noise through a band filter, loudness follows the marbles.
    const roll = ctx.createBufferSource();
    roll.buffer = noiseBuffer(ctx);
    roll.loop = true;
    this.rollFilter = ctx.createBiquadFilter();
    this.rollFilter.type = 'bandpass';
    this.rollFilter.frequency.value = 500;
    this.rollFilter.Q.value = 0.7;
    this.rollGain = ctx.createGain();
    this.rollGain.gain.value = 0;
    roll.connect(this.rollFilter).connect(this.rollGain).connect(this.master);
    roll.start();

    // The courtyard: a faint breeze and the odd bird in the neem tree.
    this.ambience = ctx.createGain();
    this.ambience.connect(this.master);
    const breeze = ctx.createBufferSource();
    breeze.buffer = noiseBuffer(ctx);
    breeze.loop = true;
    const breezeFilter = ctx.createBiquadFilter();
    breezeFilter.type = 'lowpass';
    breezeFilter.frequency.value = 320;
    const breezeGain = ctx.createGain();
    breezeGain.gain.value = 0.02;
    breeze.connect(breezeFilter).connect(breezeGain).connect(this.ambience);
    breeze.start();
    this.scheduleBird();
  }

  private scheduleBird(): void {
    window.clearTimeout(this.birdTimer);
    this.birdTimer = window.setTimeout(() => {
      const ctx = this.ctx;
      if (ctx && this.ambience && ctx.state === 'running' && this.settings.soundOn) {
        birdCall(ctx, this.ambience, ctx.currentTime + 0.05, Math.random());
      }
      this.scheduleBird();
    }, 7000 + Math.random() * 11000);
  }

  /** Runs the audio only while sound is on and the page is visible, so a hidden tab costs nothing. */
  private syncRunning(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const shouldRun = this.settings.soundOn && document.visibilityState === 'visible';
    if (shouldRun && ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
    else if (!shouldRun && ctx.state === 'running') void ctx.suspend().catch(() => undefined);
  }

  private vibrate(cue: SoundCue, strength: number, delay: number): void {
    if (!this.settings.vibration || !SoundEngine.canVibrate) return;
    const pattern = hapticFor(cue, strength);
    if (pattern === null) return;
    const now = performance.now();
    if (now - this.lastHaptic < HAPTIC_GAP_MS) return;
    this.lastHaptic = now;
    const buzz = () => {
      try {
        navigator.vibrate(pattern);
      } catch {
        // Some browsers throw outside a user gesture; vibration is only a bonus.
      }
    };
    if (delay > 0) window.setTimeout(buzz, delay * 1000);
    else buzz();
  }
}
