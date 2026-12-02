import { describe, expect, it } from 'vitest';
import {
  GADDHA_PHYSICS,
  gaddhaHole,
  PHYSICS,
  SHOT,
  STRIKER_MARBLE,
  TABLE,
  TARGET_MARBLE,
} from '../../src/config/gameConfig';
import { launchSpeed } from '../../src/core/shot';
import { length, type Vec2 } from '../../src/core/vec2';
import { holePull, isCapturedBy } from '../../src/simulation/holes';
import { MatterPhysicsWorld } from '../../src/simulation/MatterPhysicsWorld';
import type { CaptureEvent } from '../../src/simulation/PhysicsWorld';
import { runUntilRest } from '../../src/simulation/runUntilRest';

const HOLE = gaddhaHole();

describe('hole maths', () => {
  it('pulls towards the centre on the rim and over the hole, nowhere else', () => {
    const onRim = holePull(HOLE, { x: HOLE.radius + HOLE.rimWidth / 2, z: 0 });
    expect(onRim.x).toBeLessThan(0);
    expect(length(onRim)).toBeCloseTo(GADDHA_PHYSICS.slopeAcceleration);
    expect(holePull(HOLE, { x: HOLE.radius + HOLE.rimWidth + 0.01, z: 0 })).toEqual({ x: 0, z: 0 });
    expect(holePull(HOLE, HOLE.center)).toEqual({ x: 0, z: 0 });
  });

  it('captures only slow marbles whose centre is over the opening', () => {
    expect(isCapturedBy(HOLE, { x: 1, z: 0 }, 10)).toBe(true);
    expect(isCapturedBy(HOLE, { x: 1, z: 0 }, HOLE.captureSpeed + 1)).toBe(false);
    expect(isCapturedBy(HOLE, { x: HOLE.radius + 0.1, z: 0 }, 0)).toBe(false);
  });

  it('the rim pull beats rolling resistance, so marbles cannot stop on the edge', () => {
    expect(GADDHA_PHYSICS.slopeAcceleration).toBeGreaterThan(PHYSICS.rollingDeceleration);
  });
});

describe('gaddha physics (headless)', () => {
  const makeWorld = () => {
    const world = new MatterPhysicsWorld({ bounds: TABLE.courtyard, tuning: PHYSICS, holes: [HOLE] });
    const captures: CaptureEvent[] = [];
    world.onCapture((e) => captures.push(e));
    return { world, captures };
  };

  const rollTarget = (from: Vec2, velocity: Vec2) => {
    const { world, captures } = makeWorld();
    world.addMarble({ id: 'm', position: from, ...TARGET_MARBLE });
    world.launchMarble('m', velocity);
    expect(runUntilRest(world)).toBeGreaterThan(0);
    return { world, captures };
  };

  it('a gentle roll drops into the gaddha and leaves the world', () => {
    const { world, captures } = rollTarget({ x: -12, z: 0 }, { x: 50, z: 0 });
    expect(captures).toHaveLength(1);
    expect(captures[0]).toMatchObject({ marbleId: 'm', holeId: 'gaddha' });
    expect(captures[0].speed).toBeLessThan(GADDHA_PHYSICS.captureSpeed);
    expect(world.hasMarble('m')).toBe(false);
  });

  it('a fast roll skips across the gaddha', () => {
    const { world, captures } = rollTarget({ x: -12, z: 0 }, { x: 130, z: 0 });
    expect(captures).toHaveLength(0);
    expect(world.getMarble('m')!.position.x).toBeGreaterThan(20);
  });

  it('a marble that stops on the rim tips in', () => {
    const { world, captures } = makeWorld();
    world.addMarble({ id: 'm', position: { x: HOLE.radius + 0.5, z: 0 }, ...TARGET_MARBLE });
    world.advance(1000 / 60);
    expect(world.isAtRest()).toBe(false); // the slope has started pulling it
    runUntilRest(world);
    expect(captures.map((c) => c.marbleId)).toEqual(['m']);
  });

  it('marbles that are clear of the rim are unaffected', () => {
    const { world, captures } = makeWorld();
    world.addMarble({ id: 'm', position: { x: HOLE.radius + HOLE.rimWidth + TARGET_MARBLE.radius, z: 0 }, ...TARGET_MARBLE });
    expect(world.isAtRest()).toBe(true);
    runUntilRest(world);
    expect(captures).toHaveLength(0);
  });

  it('a medium striker shot from the ring straight at an empty gaddha falls in (a foul risk)', () => {
    const { world, captures } = makeWorld();
    world.addMarble({ id: 'striker', position: { x: 0, z: TABLE.shootingRingRadius }, ...STRIKER_MARBLE });
    world.launchMarble('striker', { x: 0, z: -launchSpeed(0.65, SHOT) });
    runUntilRest(world);
    expect(captures.map((c) => c.marbleId)).toEqual(['striker']);
  });

  it('is frame-rate independent', () => {
    const captured = (fps: number) => {
      const { world, captures } = makeWorld();
      world.addMarble({ id: 'm', position: { x: -12, z: 1.5 }, ...TARGET_MARBLE });
      world.launchMarble('m', { x: 62, z: 0 });
      runUntilRest(world, 15_000, 1000 / fps);
      return captures.length;
    };
    expect(captured(30)).toBe(captured(60));
    expect(captured(144)).toBe(captured(60));
  });
});
