import { describe, expect, it } from 'vitest';
import { STRIKER_MARBLE, TABLE, TARGET_MARBLE, VIEW } from '../../src/config/gameConfig';
import { LAYOUT_ORDER, LAYOUTS } from '../../src/config/layouts';
import { DEFAULT_RULES, validateRules } from '../../src/core/MatchRules';
import { launchSpeed } from '../../src/core/shot';
import { distance, length } from '../../src/core/vec2';

describe('match rules', () => {
  it('defaults match the agreed rules', () => {
    expect(DEFAULT_RULES).toMatchObject({
      targetMarbleCount: 7,
      sharedShots: 12,
      knockoutPoints: 1,
      gaddhaPoints: 3,
      winningScore: 5,
      equalTurns: true,
      extraShotOnScore: false,
      tieBreak: 'sudden-death',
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
    expect(validateRules({ ...DEFAULT_RULES, gaddhaPoints: 0, knockoutPoints: 0 })).not.toEqual([]);
  });
});

describe.each(LAYOUT_ORDER)('layout "%s"', (id) => {
  const { positions } = LAYOUTS[id];
  const minGap = TARGET_MARBLE.radius * 2;

  it('places exactly the configured number of target marbles', () => {
    expect(positions).toHaveLength(DEFAULT_RULES.targetMarbleCount);
  });

  it('keeps every marble fully inside the chalk circle', () => {
    for (const p of positions) {
      expect(length(p) + TARGET_MARBLE.radius).toBeLessThan(TABLE.circleRadius);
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
      expect(length(p)).toBeGreaterThan(TABLE.gaddhaRadius + TARGET_MARBLE.radius);
    }
  });
});

describe('table geometry', () => {
  it('puts the shooting ring outside the circle and inside the courtyard', () => {
    expect(TABLE.shootingRingRadius - STRIKER_MARBLE.radius).toBeGreaterThan(TABLE.circleRadius);
    expect(TABLE.shootingRingRadius + STRIKER_MARBLE.radius).toBeLessThan(TABLE.courtyard.maxZ);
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
