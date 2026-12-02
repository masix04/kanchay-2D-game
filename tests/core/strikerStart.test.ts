import { describe, expect, it } from 'vitest';
import type { Circle } from '../../src/core/geometry';
import { strikerStartAfterRest } from '../../src/core/strikerStart';

const RING: Circle = { center: { x: 0, z: 0 }, radius: 35 };

describe('strikerStartAfterRest (play the striker from where it stops)', () => {
  it('a striker that stops outside the shooting ring stays exactly there', () => {
    expect(strikerStartAfterRest({ x: -70, z: 40 }, RING)).toEqual({ kind: 'spot', position: { x: -70, z: 40 } });
    expect(strikerStartAfterRest({ x: 35, z: 0 }, RING)).toEqual({ kind: 'spot', position: { x: 35, z: 0 } });
  });

  it('one that stops inside the ring is moved straight back out onto it', () => {
    const start = strikerStartAfterRest({ x: 0, z: -10 }, RING); // among the marbles
    expect(start.kind).toBe('spot');
    if (start.kind !== 'spot') return;
    expect(start.position.x).toBeCloseTo(0);
    expect(start.position.z).toBeCloseTo(-35);

    const between = strikerStartAfterRest({ x: 22, z: 22 }, RING); // between the chalk and the ring
    if (between.kind !== 'spot') throw new Error('expected a spot');
    expect(Math.hypot(between.position.x, between.position.z)).toBeCloseTo(35);
    expect(between.position.x).toBeCloseTo(between.position.z);
  });

  it('a striker resting dead centre goes to the near side', () => {
    const start = strikerStartAfterRest({ x: 0, z: 0 }, RING);
    if (start.kind !== 'spot') throw new Error('expected a spot');
    expect(start.position.x).toBeCloseTo(0);
    expect(start.position.z).toBeCloseTo(35);
  });
});
