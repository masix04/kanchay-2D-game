import { describe, expect, it } from 'vitest';
import { clampStrength, CueLimiter, FULL_ROLL_SPEED, hapticFor, rollingLevel, volumeGain } from '../../src/audio/mixing';

describe('sound mixing', () => {
  it('limits how often a cue repeats, so a break is not a wall of clacks', () => {
    const limiter = new CueLimiter({ clack: 20 });
    expect(limiter.allow('clack', 0)).toBe(true);
    expect(limiter.allow('clack', 10)).toBe(false);
    expect(limiter.allow('clack', 25)).toBe(true);
    expect(limiter.allow('score', 25)).toBe(true); // other cues are not limited
    expect(limiter.allow('score', 26)).toBe(true);
  });

  it('rolling is silent at rest, full on a hard break, and audible for slow rolls', () => {
    expect(rollingLevel([])).toBe(0);
    expect(rollingLevel([0, 0])).toBe(0);
    expect(rollingLevel([FULL_ROLL_SPEED * 3])).toBe(1);
    expect(rollingLevel([FULL_ROLL_SPEED * 0.1])).toBeGreaterThan(0.2);
  });

  it('clamps strength and treats a missing one as full', () => {
    expect(clampStrength(undefined)).toBe(1);
    expect(clampStrength(Number.NaN)).toBe(1);
    expect(clampStrength(3)).toBe(1);
    expect(clampStrength(-1)).toBe(0);
  });

  it('only vibrates for moments worth feeling', () => {
    expect(hapticFor('clack', 0.2)).toBeNull();
    expect(hapticFor('clack', 1)).toBeGreaterThan(0);
    expect(hapticFor('gaddha', 1)).toBeGreaterThan(0);
    expect(Array.isArray(hapticFor('foul', 1))).toBe(true);
    expect(hapticFor('ui', 1)).toBeNull();
    expect(hapticFor('chalk', 1)).toBeNull();
  });

  it('volume follows a perceptual curve', () => {
    expect(volumeGain(0)).toBe(0);
    expect(volumeGain(1)).toBe(1);
    expect(volumeGain(0.5)).toBeCloseTo(0.25);
    expect(volumeGain(2)).toBe(1);
  });
});
