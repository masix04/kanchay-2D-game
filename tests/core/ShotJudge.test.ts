import { describe, expect, it } from 'vitest';
import { angleAround, isInsideCircle, pointOnCircle, type Circle } from '../../src/core/geometry';
import { judgeShot } from '../../src/core/ShotJudge';

const CIRCLE: Circle = { center: { x: 0, z: 0 }, radius: 30 };
const IN_PLAY = ['a', 'b', 'c'];

describe('judgeShot', () => {
  it('knocks out targets resting with their centre outside the circle', () => {
    const outcome = judgeShot(
      {
        strikerId: 's',
        gaddhaDrops: [],
        resting: [
          { id: 'a', position: { x: 30.01, z: 0 } }, // just outside
          { id: 'b', position: { x: 0, z: 30 } }, // exactly on the line: still in
          { id: 'c', position: { x: 5, z: 5 } },
          { id: 's', position: { x: 50, z: 0 } }, // the striker never scores
        ],
      },
      CIRCLE,
      IN_PLAY,
    );
    expect(outcome).toEqual({ knockedOut: ['a'], inGaddha: [], strikerInGaddha: false });
  });

  it('reports gaddha drops, the striker falling in, and ignores marbles not in play', () => {
    const outcome = judgeShot(
      { strikerId: 's', gaddhaDrops: ['b', 's', 'z', 'b'], resting: [{ id: 'z', position: { x: 99, z: 0 } }] },
      CIRCLE,
      IN_PLAY,
    );
    expect(outcome).toEqual({ knockedOut: [], inGaddha: ['b'], strikerInGaddha: true });
  });

  it('never counts one marble as both a knockout and a gaddha drop', () => {
    const outcome = judgeShot(
      { strikerId: 's', gaddhaDrops: ['a'], resting: [{ id: 'a', position: { x: 40, z: 0 } }] },
      CIRCLE,
      IN_PLAY,
    );
    expect(outcome.knockedOut).toEqual([]);
    expect(outcome.inGaddha).toEqual(['a']);
  });
});

describe('geometry', () => {
  it('pointOnCircle and angleAround are inverses; π/2 is the near side (+Z)', () => {
    const ring: Circle = { center: { x: 3, z: -2 }, radius: 35 };
    const near = pointOnCircle(ring, Math.PI / 2);
    expect(near.x).toBeCloseTo(3);
    expect(near.z).toBeCloseTo(33);
    for (const a of [-3, -1, 0, 0.5, 2.9]) {
      expect(angleAround(ring.center, pointOnCircle(ring, a))).toBeCloseTo(a);
    }
    expect(isInsideCircle(CIRCLE, { x: 0, z: 29.9 })).toBe(true);
    expect(isInsideCircle(CIRCLE, { x: 0, z: 30.1 })).toBe(false);
  });
});
