import { describe, expect, it } from 'vitest';
import { easeProgress } from '../../src/ui/splash';

describe('splash loading bar', () => {
  it('creeps towards its target but never reaches it while waiting', () => {
    let shown = 0;
    for (let frame = 0; frame < 600; frame++) shown = easeProgress(shown, 0.7, 1 / 60, 0.5);
    expect(shown).toBeGreaterThan(0.6);
    expect(shown).toBeLessThan(0.7);
  });

  it('does not depend on the frame rate', () => {
    let at60 = 0.1;
    let at30 = 0.1;
    for (let i = 0; i < 120; i++) at60 = easeProgress(at60, 0.9, 1 / 60, 0.5);
    for (let i = 0; i < 60; i++) at30 = easeProgress(at30, 0.9, 1 / 30, 0.5);
    expect(at30).toBeCloseTo(at60, 10);
  });

  it('never moves backwards', () => {
    expect(easeProgress(0.8, 0.5, 1, 0.5)).toBe(0.8);
    expect(easeProgress(0.5, 0.5, 1, 0.5)).toBe(0.5);
  });
});
