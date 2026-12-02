import type { SoundCue } from './SoundPort';

/**
 * Every sound in the game, synthesised with the Web Audio API: no audio files
 * to download or license, tiny, and the same on every device. Each recipe
 * schedules short-lived nodes on `out` starting at time `t`, so any
 * BaseAudioContext works, including an OfflineAudioContext for checks.
 */

export interface RecipeInput {
  /** 0..1 */
  readonly strength: number;
  /** 0..1, a little natural variety in pitch so repeats never sound identical. */
  readonly variety: number;
}

type Recipe = (ctx: BaseAudioContext, out: AudioNode, t: number, p: RecipeInput) => void;

// --- Building blocks -----------------------------------------------------------

const noiseBuffers = new WeakMap<BaseAudioContext, AudioBuffer>();

/** One second of white noise per context, shared by every noisy sound. */
export function noiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  let buffer = noiseBuffers.get(ctx);
  if (!buffer) {
    buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let seed = 0x2f6fd6;
    for (let i = 0; i < data.length; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0; // fixed seed: same noise everywhere
      data[i] = seed / 0x80000000 - 1;
    }
    noiseBuffers.set(ctx, buffer);
  }
  return buffer;
}

/** A gain that rises over `attack` to `peak`, then dies away exponentially over `decay`. */
function envelope(ctx: BaseAudioContext, out: AudioNode, t: number, peak: number, attack: number, decay: number): GainNode {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(Math.max(0.0002, peak), t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  g.connect(out);
  return g;
}

interface ToneSpec {
  readonly type?: OscillatorType;
  readonly freq: number;
  /** Pitch glides to this by the end, e.g. a falling "tok". */
  readonly freqEnd?: number;
  readonly gain: number;
  readonly attack?: number;
  readonly decay: number;
}

function tone(ctx: BaseAudioContext, out: AudioNode, t: number, s: ToneSpec): void {
  const osc = ctx.createOscillator();
  osc.type = s.type ?? 'sine';
  const attack = s.attack ?? 0.002;
  osc.frequency.setValueAtTime(s.freq, t);
  if (s.freqEnd) osc.frequency.exponentialRampToValueAtTime(s.freqEnd, t + attack + s.decay);
  osc.connect(envelope(ctx, out, t, s.gain, attack, s.decay));
  osc.start(t);
  osc.stop(t + attack + s.decay + 0.02);
}

interface NoiseSpec {
  readonly filter: BiquadFilterType;
  readonly freq: number;
  readonly q?: number;
  readonly gain: number;
  readonly attack?: number;
  readonly decay: number;
}

function noise(ctx: BaseAudioContext, out: AudioNode, t: number, s: NoiseSpec): void {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(ctx);
  // Start somewhere different in the buffer each time so bursts differ.
  const offset = (t * 7.31) % 0.9;
  const filter = ctx.createBiquadFilter();
  filter.type = s.filter;
  filter.frequency.value = s.freq;
  filter.Q.value = s.q ?? 0.8;
  const attack = s.attack ?? 0.001;
  src.connect(filter).connect(envelope(ctx, out, t, s.gain, attack, s.decay));
  src.start(t, offset);
  src.stop(t + attack + s.decay + 0.02);
}

/** Notes, in Hz. */
const NOTE = { C5: 523.25, D5: 587.33, E5: 659.25, G5: 783.99, A5: 880, B5: 987.77, C6: 1046.5, E6: 1318.5 } as const;

// --- The sounds ------------------------------------------------------------------

/** Glass on glass: a bright click with a short, slightly inharmonic ring. */
const clack: Recipe = (ctx, out, t, { strength, variety }) => {
  const f = 2600 + 1100 * variety;
  const loud = 0.05 + 0.3 * Math.pow(strength, 0.8);
  noise(ctx, out, t, { filter: 'bandpass', freq: 5200, q: 1.2, gain: loud * 0.9, decay: 0.012 });
  tone(ctx, out, t, { freq: f, gain: loud * 0.55, decay: 0.035 + 0.04 * strength });
  tone(ctx, out, t, { freq: f * 2.76, gain: loud * 0.25, decay: 0.025 });
  tone(ctx, out, t, { freq: f * 5.4, gain: loud * 0.12, decay: 0.015 });
};

/** A soft thud into packed soil. */
const bump: Recipe = (ctx, out, t, { strength }) => {
  const loud = 0.08 + 0.3 * strength;
  noise(ctx, out, t, { filter: 'lowpass', freq: 420, gain: loud, decay: 0.08 });
  tone(ctx, out, t, { freq: 120, freqEnd: 70, gain: loud * 0.8, decay: 0.11 });
};

/** The flick of a thumb: a dry snap, fuller for a harder shot. */
const launch: Recipe = (ctx, out, t, { strength }) => {
  const loud = 0.08 + 0.2 * strength;
  noise(ctx, out, t, { filter: 'bandpass', freq: 1700 + 900 * strength, q: 1.1, gain: loud, decay: 0.045 });
  tone(ctx, out, t, { freq: 1500, freqEnd: 900, gain: loud * 0.5, decay: 0.03 });
};

/** Into the bowl: a hollow earthy "tok", then the marble settling against the others. */
const gaddha: Recipe = (ctx, out, t, { variety }) => {
  tone(ctx, out, t, { freq: 270, freqEnd: 150, gain: 0.32, decay: 0.17 });
  noise(ctx, out, t, { filter: 'lowpass', freq: 650, gain: 0.14, decay: 0.12 });
  clack(ctx, out, t + 0.09, { strength: 0.35, variety: (variety + 0.3) % 1 });
  clack(ctx, out, t + 0.16, { strength: 0.18, variety: (variety + 0.6) % 1 });
};

/** A whisper of chalk dust. */
const chalk: Recipe = (ctx, out, t, { strength }) => {
  noise(ctx, out, t, { filter: 'highpass', freq: 3200, gain: 0.03 + 0.03 * strength, attack: 0.01, decay: 0.07 });
};

/** +1: two plucked notes going up. */
const score: Recipe = (ctx, out, t) => {
  tone(ctx, out, t, { type: 'triangle', freq: NOTE.E5, gain: 0.15, decay: 0.2 });
  tone(ctx, out, t + 0.07, { type: 'triangle', freq: NOTE.B5, gain: 0.15, decay: 0.28 });
};

/** +3: a bright rising arpeggio with a shimmer on top. */
const bigScore: Recipe = (ctx, out, t) => {
  [NOTE.C5, NOTE.E5, NOTE.G5, NOTE.C6].forEach((f, i) =>
    tone(ctx, out, t + i * 0.06, { type: 'triangle', freq: f, gain: 0.14, decay: 0.32 }),
  );
  tone(ctx, out, t + 0.18, { freq: NOTE.C6 * 2, gain: 0.04, attack: 0.02, decay: 0.5 });
};

/** Points that do not count: one muted low note. */
const voided: Recipe = (ctx, out, t) => {
  tone(ctx, out, t, { type: 'triangle', freq: 330, freqEnd: 300, gain: 0.08, decay: 0.14 });
};

/** Foul: two falling, buzzy notes. */
const foul: Recipe = (ctx, out, t) => {
  for (const [delay, from] of [
    [0, 233],
    [0.2, 196],
  ] as const) {
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 900;
    lp.connect(out);
    tone(ctx, lp, t + delay, { type: 'sawtooth', freq: from, freqEnd: from * 0.6, gain: 0.13, attack: 0.01, decay: 0.28 });
  }
};

/** Next turn: a gentle two-note wooden tick. */
const turn: Recipe = (ctx, out, t) => {
  tone(ctx, out, t, { freq: NOTE.A5, gain: 0.06, decay: 0.07 });
  tone(ctx, out, t + 0.07, { freq: NOTE.E6, gain: 0.045, decay: 0.1 });
};

/** Marbles poured back: a scatter of light clacks. */
const rerack: Recipe = (ctx, out, t, { variety }) => {
  for (let i = 0; i < 7; i++) {
    const v = (variety + i * 0.37) % 1;
    clack(ctx, out, t + i * 0.07 + v * 0.03, { strength: 0.25 + 0.3 * v, variety: v });
  }
};

/** Win: a short fanfare that ends on a held chord. */
const win: Recipe = (ctx, out, t) => {
  [NOTE.C5, NOTE.E5, NOTE.G5].forEach((f, i) =>
    tone(ctx, out, t + i * 0.11, { type: 'triangle', freq: f, gain: 0.13, decay: 0.2 }),
  );
  for (const f of [NOTE.C5, NOTE.G5, NOTE.C6, NOTE.E6]) {
    tone(ctx, out, t + 0.36, { type: 'triangle', freq: f, gain: 0.08, attack: 0.02, decay: 0.9 });
  }
};

/** Draw: a calm, unresolved pair. */
const draw: Recipe = (ctx, out, t) => {
  tone(ctx, out, t, { type: 'triangle', freq: NOTE.E5, gain: 0.12, decay: 0.3 });
  tone(ctx, out, t + 0.15, { type: 'triangle', freq: NOTE.D5, gain: 0.12, decay: 0.5 });
};

/** A menu button: a tiny soft tick. */
const ui: Recipe = (ctx, out, t) => {
  tone(ctx, out, t, { freq: 1400, gain: 0.05, decay: 0.03 });
};

export const RECIPES: Readonly<Record<SoundCue, Recipe>> = {
  clack,
  bump,
  launch,
  gaddha,
  chalk,
  score,
  bigScore,
  void: voided,
  foul,
  turn,
  rerack,
  win,
  draw,
  ui,
};

/** A single bird call: three quick rising chirps, for the courtyard ambience. */
export function birdCall(ctx: BaseAudioContext, out: AudioNode, t: number, variety: number): void {
  const base = 2400 + 900 * variety;
  for (let i = 0; i < 3; i++) {
    tone(ctx, out, t + i * 0.11, { freq: base, freqEnd: base * 1.45, gain: 0.03, attack: 0.01, decay: 0.07 });
  }
}

/** Renders one cue offline and returns its samples, to check a recipe without speakers. */
export async function renderCue(cue: SoundCue, input: RecipeInput, seconds = 1.5): Promise<Float32Array> {
  const ctx = new OfflineAudioContext(1, Math.ceil(44100 * seconds), 44100);
  RECIPES[cue](ctx, ctx.destination, 0.01, input);
  const buffer = await ctx.startRendering();
  return buffer.getChannelData(0);
}
