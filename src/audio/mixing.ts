import type { SoundCue } from './SoundPort';

/**
 * Pure decisions behind the sound: how often a cue may repeat, how loud
 * rolling is, how hard the phone buzzes. No Web Audio here, so it is unit tested.
 */

/** Shortest gap (ms) between two plays of the same cue; a break can fire dozens of clacks at once. */
export const MIN_GAP_MS: Readonly<Partial<Record<SoundCue, number>>> = {
  clack: 18,
  bump: 40,
  chalk: 60,
  ui: 40,
};

/** Lets a cue through only if it has not played too recently. */
export class CueLimiter {
  private readonly last = new Map<SoundCue, number>();

  constructor(private readonly gaps: Readonly<Partial<Record<SoundCue, number>>> = MIN_GAP_MS) {}

  allow(cue: SoundCue, nowMs: number): boolean {
    const gap = this.gaps[cue] ?? 0;
    const previous = this.last.get(cue);
    if (previous !== undefined && nowMs - previous < gap) return false;
    this.last.set(cue, nowMs);
    return true;
  }
}

/** Total marble speed (cm/s) that counts as the loudest rolling, about a hard break. */
export const FULL_ROLL_SPEED = 260;

/** Rolling loudness 0..1 from every marble's speed (cm/s). Eased, so slow rolls stay audible. */
export function rollingLevel(speeds: Iterable<number>): number {
  let total = 0;
  for (const s of speeds) if (s > 0) total += s;
  return Math.pow(Math.min(1, total / FULL_ROLL_SPEED), 0.6);
}

/** Clamps a 0..1 strength; missing or broken values count as full strength. */
export function clampStrength(strength: number | undefined): number {
  if (strength === undefined || Number.isNaN(strength)) return 1;
  return Math.min(1, Math.max(0, strength));
}

/**
 * Vibration (ms, or an on/off pattern) for a cue on phones that support it.
 * Only moments worth feeling: a hard hit, a sink, a foul, a win.
 */
export function hapticFor(cue: SoundCue, strength: number): number | number[] | null {
  switch (cue) {
    case 'clack':
      return strength >= 0.55 ? Math.round(8 + 14 * strength) : null;
    case 'launch':
      return strength >= 0.3 ? 10 : null;
    case 'gaddha':
      return 28;
    case 'foul':
      return [45, 50, 45];
    case 'win':
      return [30, 60, 30, 60, 60];
    default:
      return null;
  }
}

/** Master gain for a 0..1 volume slider: perceived loudness is roughly logarithmic. */
export function volumeGain(volume: number): number {
  const v = Math.min(1, Math.max(0, volume));
  return v * v;
}
