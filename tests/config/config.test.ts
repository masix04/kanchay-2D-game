import { describe, expect, it } from 'vitest';
import { gaddhaBowlRadius, TABLE, TARGET_MARBLE, VIEW } from '../../src/config/gameConfig';
import { GROUND_ORDER, GROUNDS } from '../../src/config/grounds';
import { LAYOUT_ORDER, LAYOUTS } from '../../src/config/layouts';
import { STRIKER_ORDER, STRIKERS } from '../../src/config/strikers';
import { DEFAULT_RULES, validateRules } from '../../src/core/MatchRules';
import { distanceToObstacle } from '../../src/core/obstacles';
import { launchSpeed } from '../../src/core/shot';
import { pointOnLine } from '../../src/core/strikerStart';
import { distance, length } from '../../src/core/vec2';

const MAX_STRIKER = Math.max(...STRIKER_ORDER.map((id) => STRIKERS[id].radius));

describe('match rules', () => {
  it('defaults match the agreed rules', () => {
    expect(DEFAULT_RULES).toMatchObject({
      targetMarbleCount: 7,
      sharedShots: 24,
      gaddhaPoints: 1,
      winningScore: 4,
      equalTurns: false,
      extraShotOnScore: true,
      tieBreak: 'closest-striker',
      strikerInGaddhaIsFoul: true,
      foulReturnsMarbles: true,
    });
    expect(validateRules(DEFAULT_RULES)).toEqual([]);
  });

  it('rejects unusable settings', () => {
    expect(validateRules({ ...DEFAULT_RULES, sharedShots: 0 })).not.toEqual([]);
    expect(validateRules({ ...DEFAULT_RULES, sharedShots: 11 })).not.toEqual([]);
    expect(validateRules({ ...DEFAULT_RULES, winningScore: 2.5 })).not.toEqual([]);
    expect(validateRules({ ...DEFAULT_RULES, gaddhaPoints: -1 })).not.toEqual([]);
    expect(validateRules({ ...DEFAULT_RULES, gaddhaPoints: 0 })).not.toEqual([]);
    expect(validateRules({ ...DEFAULT_RULES, equalTurns: true })).not.toEqual([]);
  });
});

describe.each(LAYOUT_ORDER)('layout "%s"', (id) => {
  const { positions } = LAYOUTS[id];
  const minGap = TARGET_MARBLE.radius * 2;

  it('places exactly the configured number of target marbles', () => {
    expect(positions).toHaveLength(DEFAULT_RULES.targetMarbleCount);
  });

  it('starts every marble near the gaddha', () => {
    for (const p of positions) {
      expect(length(p) + TARGET_MARBLE.radius).toBeLessThan(TABLE.rackRadius);
    }
  });

  it('has no overlapping marbles', () => {
    for (let i = 0; i < positions.length; i++) {
      for (let j = i + 1; j < positions.length; j++) {
        expect(distance(positions[i], positions[j])).toBeGreaterThan(minGap);
      }
    }
  });

  it('keeps marbles clear of the gaddha', () => {
    for (const p of positions) {
      expect(length(p)).toBeGreaterThan(gaddhaBowlRadius() + TARGET_MARBLE.radius);
    }
  });
});

describe('table geometry', () => {
  it('puts the throwing line well beyond the marbles and inside the courtyard', () => {
    expect(TABLE.throwingLine.z - MAX_STRIKER).toBeGreaterThan(TABLE.rackRadius);
    expect(TABLE.throwingLine.z + MAX_STRIKER).toBeLessThan(TABLE.courtyard.maxZ);
    expect(TABLE.throwingLine.minX).toBeGreaterThan(TABLE.courtyard.minX);
    expect(TABLE.throwingLine.maxX).toBeLessThan(TABLE.courtyard.maxX);
  });
});

describe.each(GROUND_ORDER)('ground "%s"', (id) => {
  const { obstacles } = GROUNDS[id];

  it('keeps obstacles off the marbles, the gaddha and the throwing line', () => {
    for (const obstacle of obstacles) {
      for (const layout of LAYOUT_ORDER) {
        for (const p of LAYOUTS[layout].positions) {
          expect(distanceToObstacle(p, obstacle)).toBeGreaterThan(TARGET_MARBLE.radius + 1);
        }
      }
      expect(distanceToObstacle(TABLE.gaddhaCenter, obstacle)).toBeGreaterThan(gaddhaBowlRadius() + 4);
      for (let x = TABLE.throwingLine.minX; x <= TABLE.throwingLine.maxX; x++) {
        expect(distanceToObstacle(pointOnLine(TABLE.throwingLine, x), obstacle)).toBeGreaterThan(MAX_STRIKER + 1);
      }
    }
  });

  it('gives every obstacle its own id', () => {
    expect(new Set(obstacles.map((o) => o.id)).size).toBe(obstacles.length);
  });
});

describe('shot power curve', () => {
  const tuning = { maxSpeed: 200, powerCurve: 1.25 };
  it('maps 0 → 0 and 1 → max speed, monotonically', () => {
    expect(launchSpeed(0, tuning)).toBe(0);
    expect(launchSpeed(1, tuning)).toBe(200);
    expect(launchSpeed(0.5, tuning)).toBeLessThan(100); // softer shots get finer control
    expect(launchSpeed(2, tuning)).toBe(200); // clamped
  });
});

describe('view framing', () => {
  it('shows the whole courtyard with room left around it for the soil ridge', () => {
    const { courtyard } = TABLE;
    const marginX = (VIEW.widthCm - (courtyard.maxX - courtyard.minX)) / 2;
    const marginZ = (VIEW.heightCm - (courtyard.maxZ - courtyard.minZ)) / 2;
    expect(marginX).toBeGreaterThanOrEqual(3);
    expect(marginZ).toBeGreaterThanOrEqual(3);
  });

  it('matches the design resolution aspect ratio, so centimetres map to square pixels', () => {
    expect(VIEW.widthCm / VIEW.heightCm).toBeCloseTo(VIEW.designWidth / VIEW.designHeight, 3);
  });
});
