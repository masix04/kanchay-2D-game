import { describe, expect, it } from 'vitest';
import { respotArea, TARGET_MARBLE } from '../../src/config/gameConfig';
import { LAYOUT_ORDER, LAYOUTS } from '../../src/config/layouts';
import { findFreeSpot, type RespotArea } from '../../src/core/respot';
import { distance } from '../../src/core/vec2';

const AREA: RespotArea = {
  inside: { center: { x: 0, z: 0 }, radius: 28 },
  keepOut: { center: { x: 0, z: 0 }, radius: 4 },
  gap: 0.3,
};
const R = 1.2;

describe('findFreeSpot', () => {
  it('uses the preferred spot when it is free', () => {
    expect(findFreeSpot({ x: 10, z: 0 }, R, [], AREA)).toEqual({ x: 10, z: 0 });
  });

  it('moves to the nearest free spot when the preferred one is taken', () => {
    const occupied = [{ position: { x: 10, z: 0 }, radius: R }];
    const spot = findFreeSpot({ x: 10, z: 0 }, R, occupied, AREA);
    expect(distance(spot, { x: 10, z: 0 })).toBeGreaterThanOrEqual(2 * R + AREA.gap);
    expect(distance(spot, { x: 10, z: 0 })).toBeLessThan(2 * R + AREA.gap + 0.6);
  });

  it('never places a marble on the gaddha rim or outside the circle', () => {
    const nearHole = findFreeSpot({ x: 1, z: 0 }, R, [], AREA);
    expect(distance(nearHole, AREA.keepOut.center)).toBeGreaterThanOrEqual(AREA.keepOut.radius);
    const outside = findFreeSpot({ x: 40, z: 0 }, R, [], AREA);
    expect(distance(outside, AREA.inside.center) + R).toBeLessThanOrEqual(AREA.inside.radius);
  });

  it('is deterministic', () => {
    const occupied = [{ position: { x: 5, z: 5 }, radius: R }];
    expect(findFreeSpot({ x: 5, z: 5 }, R, occupied, AREA)).toEqual(findFreeSpot({ x: 5, z: 5 }, R, occupied, AREA));
  });

  it.each(LAYOUT_ORDER)('every "%s" starting spot is a valid respot spot', (id) => {
    for (const p of LAYOUTS[id].positions) {
      expect(findFreeSpot(p, TARGET_MARBLE.radius, [], respotArea())).toEqual(p);
    }
  });
});
