import { describe, expect, it } from 'vitest';
import { distance } from '../../src/core/vec2';
import { bowlSlot } from '../../src/presentation/bowl';

describe('bowlSlot', () => {
  const center = { x: 0, z: 0 };
  const spacing = 1.2 * 2 * 0.78 * 0.94; // as in GameScene

  it('keeps a full rack of seven marbles inside the bowl without overlapping', () => {
    const slots = Array.from({ length: 7 }, (_, i) => bowlSlot(center, i, spacing));
    const visibleRadius = 1.2 * 0.78;
    for (const s of slots) expect(distance(center, s) + visibleRadius).toBeLessThan(2.9);
    for (let i = 0; i < slots.length; i++) {
      for (let j = i + 1; j < slots.length; j++) {
        expect(distance(slots[i], slots[j])).toBeGreaterThanOrEqual(spacing - 1e-9);
      }
    }
  });

  it('piles any extra marbles on top, still inside the bowl', () => {
    for (let i = 7; i < 13; i++) expect(distance(center, bowlSlot(center, i, spacing))).toBeLessThan(2);
  });
});
