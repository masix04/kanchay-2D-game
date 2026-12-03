import { describe, expect, it } from 'vitest';
import { gaddhaBowlRadius, respotArea, strikerArea, TARGET_MARBLE } from '../../src/config/gameConfig';
import { LAYOUT_ORDER, LAYOUTS } from '../../src/config/layouts';
import { distanceToObstacle, type Obstacle } from '../../src/core/obstacles';
import { findFreeSpot, isSpotFree, type RespotArea } from '../../src/core/respot';
import { distance } from '../../src/core/vec2';

const AREA: RespotArea = {
  bounds: { minX: -50, maxX: 50, minZ: -30, maxZ: 30 },
  keepOut: { center: { x: 0, z: 0 }, radius: 4 },
  obstacles: [],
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

  it('never places a marble on the gaddha rim or off the ground', () => {
    const nearHole = findFreeSpot({ x: 1, z: 0 }, R, [], AREA);
    expect(distance(nearHole, AREA.keepOut.center)).toBeGreaterThanOrEqual(AREA.keepOut.radius);
    expect(findFreeSpot({ x: 80, z: 0 }, R, [], AREA).x + R).toBeLessThanOrEqual(AREA.bounds.maxX);
  });

  it('never places a marble inside a stone or a brick', () => {
    const obstacles: Obstacle[] = [{ id: 's', kind: 'stone', center: { x: 20, z: 0 }, radius: 3 }];
    const spot = findFreeSpot({ x: 20, z: 0 }, R, [], { ...AREA, obstacles });
    expect(distanceToObstacle(spot, obstacles[0])).toBeGreaterThanOrEqual(R);
  });

  it('is deterministic', () => {
    const occupied = [{ position: { x: 5, z: 5 }, radius: R }];
    expect(findFreeSpot({ x: 5, z: 5 }, R, occupied, AREA)).toEqual(findFreeSpot({ x: 5, z: 5 }, R, occupied, AREA));
  });

  it('never puts a striker down touching a marble, or on the gaddha bowl', () => {
    const at = { x: 20, z: 5 };
    const clear = [{ position: { x: 20 + 1.45 + R + 0.5, z: 5 }, radius: R }];
    expect(isSpotFree(at, 1.45, clear, strikerArea())).toBe(true);
    const touching = [{ position: { x: 20 + 1.45 + R, z: 5 }, radius: R }];
    expect(isSpotFree(at, 1.45, touching, strikerArea())).toBe(false);
    expect(isSpotFree({ x: gaddhaBowlRadius(), z: 0 }, 1.45, [], strikerArea())).toBe(false);
  });

  it.each(LAYOUT_ORDER)('every "%s" starting spot is a valid respot spot', (id) => {
    for (const p of LAYOUTS[id].positions) {
      expect(findFreeSpot(p, TARGET_MARBLE.radius, [], respotArea())).toEqual(p);
    }
  });
});

describe('distanceToObstacle', () => {
  it('measures to a turned rectangle in its own frame', () => {
    const stick: Obstacle = { id: 'x', kind: 'stick', center: { x: 0, z: 0 }, width: 10, depth: 2, angle: Math.PI / 2 };
    expect(distanceToObstacle({ x: 0, z: 4 }, stick)).toBeCloseTo(0); // along its length
    expect(distanceToObstacle({ x: 0, z: 7 }, stick)).toBeCloseTo(2);
    expect(distanceToObstacle({ x: 4, z: 0 }, stick)).toBeCloseTo(3); // beside it
  });
});
