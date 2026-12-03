import { describe, expect, it } from 'vitest';
import { spotsBesideMarbles } from '../../src/ai/strikerSpots';
import {
  handSpanPlacement,
  nearPlacement,
  PLACEMENT,
  STRIKER_MARBLE,
  TABLE,
  TARGET_MARBLE,
} from '../../src/config/gameConfig';
import type { Obstacle } from '../../src/core/obstacles';
import { isSpotFree } from '../../src/core/respot';
import {
  aroundMarble,
  besideNextMarble,
  placeNearMarble,
  pointOnLine,
  type NearPlacement,
} from '../../src/core/strikerStart';
import { distance, type Vec2 } from '../../src/core/vec2';

const LINE = { z: 34, minX: -34, maxX: 34 };

describe('throwing line', () => {
  it('gives the point on the line, held within its ends', () => {
    expect(pointOnLine(LINE, 12)).toEqual({ x: 12, z: 34 });
    expect(pointOnLine(LINE, 90)).toEqual({ x: 34, z: 34 });
    expect(pointOnLine(LINE, -90)).toEqual({ x: -34, z: 34 });
  });
});

describe('putting the striker down beside a marble', () => {
  const marble = (x: number, z: number) => ({ position: { x, z }, radius: TARGET_MARBLE.radius });
  const r = STRIKER_MARBLE.radius;
  const touching = TARGET_MARBLE.radius + r;
  const rule = (marbles: ReturnType<typeof marble>[], obstacles: Obstacle[] = []): NearPlacement =>
    nearPlacement(r, marbles, obstacles);
  /** The gap between the striker at `p` and the nearest marble's edge. */
  const gapTo = (p: Vec2, placement: NearPlacement) =>
    Math.min(...placement.marbles.map((m) => distance(p, m.position) - m.radius - r));

  it('stays where it is put when that is already close enough', () => {
    const placement = rule([marble(20, 0)]);
    const wanted = { x: 20 + touching + 2, z: 0 };
    expect(placeNearMarble(wanted, placement)).toEqual(wanted);
  });

  it('is brought in close when put down too far away', () => {
    const placement = rule([marble(20, 0)]);
    const spot = placeNearMarble({ x: 50, z: 0 }, placement)!;
    expect(spot.z).toBeCloseTo(0);
    expect(gapTo(spot, placement)).toBeCloseTo(placement.reach);
  });

  it('never touches a marble, and a press on the marble puts it on the near side', () => {
    const placement = rule([marble(20, 0)]);
    const spot = placeNearMarble({ x: 20, z: 0 }, placement)!;
    expect(spot.z).toBeGreaterThan(0);
    expect(gapTo(spot, placement)).toBeGreaterThanOrEqual(placement.area.gap);
  });

  it('on a bonus shot, goes down a hand-span from the marbles, never closer to any', () => {
    const placement = handSpanPlacement(r, [marble(0, 0), marble(12, 0)]);
    expect(placement.minGap).toBe(PLACEMENT.handSpan);
    // Asked for right beside the first marble: pushed out to a hand-span from both.
    for (const wanted of [{ x: 0, z: 4 }, { x: -3, z: 0 }, { x: 6, z: -2 }, { x: 0, z: 0 }]) {
      const spot = placeNearMarble(wanted, placement)!;
      expect(spot).not.toBeNull();
      expect(gapTo(spot, placement)).toBeGreaterThanOrEqual(PLACEMENT.handSpan - 1e-6);
      expect(gapTo(spot, placement)).toBeLessThanOrEqual(PLACEMENT.handSpan + PLACEMENT.handBand + 1e-6);
    }
    // The computer's places obey the same rule.
    const spots = spotsBesideMarbles(placement, TABLE.gaddhaCenter);
    expect(spots.length).toBeGreaterThan(0);
    for (const s of spots) expect(gapTo(s, placement)).toBeGreaterThanOrEqual(PLACEMENT.handSpan - 1e-6);
  });

  it('goes beside the marble nearest to where it is asked for', () => {
    const placement = rule([marble(20, 0), marble(-20, 0)]);
    const spot = placeNearMarble({ x: -40, z: 3 }, placement)!;
    expect(spot.x).toBeLessThan(-20);
  });

  it('keeps off the gaddha, other marbles and obstacles, finding room round the marble', () => {
    // A marble at the gaddha's edge, with the spot the player wants right on the bowl.
    const edge = TABLE.gaddhaRadius + 3;
    const placement = rule(
      [marble(edge, 0), marble(edge + touching + 1, 0)],
      [{ id: 'b', kind: 'bump', center: { x: edge, z: 7 }, radius: 3 }],
    );
    for (const wanted of [{ x: 0, z: 0 }, { x: edge + 3, z: 0 }, { x: edge, z: 6 }]) {
      const spot = placeNearMarble(wanted, placement)!;
      expect(isSpotFree(spot, r, placement.marbles, placement.area)).toBe(true);
      expect(gapTo(spot, placement)).toBeLessThanOrEqual(placement.reach + 1e-9);
    }
  });

  it('has no spot to give with no marbles left', () => {
    expect(placeNearMarble({ x: 0, z: 20 }, rule([]))).toBeNull();
  });

  it('the keyboard moves it round its marble, and on to the next marble', () => {
    const placement = rule([marble(20, 0), marble(-20, 0)]);
    const start = placeNearMarble({ x: 20, z: 10 }, placement)!;
    const moved = aroundMarble(start, 1, 1.5, placement)!;
    expect(distance(moved, start)).toBeGreaterThan(1);
    expect(distance(moved, { x: 20, z: 0 })).toBeCloseTo(distance(start, { x: 20, z: 0 }));
    const next = besideNextMarble(start, 1, placement)!;
    expect(next.x).toBeLessThan(-20); // the far side of the other marble, away from the gaddha
  });

  it('the computer only considers allowed spots, behind marbles as seen from the gaddha', () => {
    const placement = rule([marble(12, 0), marble(0, -12), marble(-9, 9)]);
    const spots = spotsBesideMarbles(placement, TABLE.gaddhaCenter);
    expect(spots.length).toBeGreaterThanOrEqual(placement.marbles.length);
    for (const spot of spots) {
      expect(isSpotFree(spot, r, placement.marbles, placement.area)).toBe(true);
      expect(gapTo(spot, placement)).toBeLessThanOrEqual(placement.reach + 1e-9);
    }
    expect(spots.some((s) => s.x > 12 && Math.abs(s.z) < 0.01)).toBe(true);
  });
});
