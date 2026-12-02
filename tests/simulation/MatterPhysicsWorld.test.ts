import { describe, expect, it } from 'vitest';
import { PHYSICS, SHOT, STRIKER_MARBLE, TABLE, TARGET_MARBLE } from '../../src/config/gameConfig';
import { launchSpeed } from '../../src/core/shot';
import { MatterPhysicsWorld } from '../../src/simulation/MatterPhysicsWorld';
import type { CollisionEvent } from '../../src/simulation/PhysicsWorld';
import { runUntilRest } from '../../src/simulation/runUntilRest';

const makeWorld = () => new MatterPhysicsWorld({ bounds: TABLE.courtyard, tuning: PHYSICS });

const addStriker = (world: MatterPhysicsWorld, x: number, z: number) =>
  world.addMarble({ id: 'striker', position: { x, z }, ...STRIKER_MARBLE });

const addTarget = (world: MatterPhysicsWorld, id: string, x: number, z: number) =>
  world.addMarble({ id, position: { x, z }, ...TARGET_MARBLE });

describe('MatterPhysicsWorld (headless)', () => {
  it('reports positions back in centimetres', () => {
    const world = makeWorld();
    addTarget(world, 'a', 12.5, -7.25);
    const m = world.getMarble('a')!;
    expect(m.position.x).toBeCloseTo(12.5, 5);
    expect(m.position.z).toBeCloseTo(-7.25, 5);
    expect(m.speed).toBe(0);
    expect(world.isAtRest()).toBe(true);
  });

  it('launches at the requested speed and rolls to a complete stop', () => {
    const world = makeWorld();
    addStriker(world, 0, 0);
    world.launchMarble('striker', { x: 100, z: 0 });
    expect(world.getMarble('striker')!.speed).toBeCloseTo(100, 3);
    expect(world.isAtRest()).toBe(false);

    const ms = runUntilRest(world);
    expect(ms).toBeGreaterThan(0);
    const end = world.getMarble('striker')!;
    expect(end.speed).toBe(0);
    expect(end.position.x).toBeGreaterThan(20);
    expect(Math.abs(end.position.z)).toBeLessThan(0.01);
  });

  it('gives a full-power shot a sensible roll: past the circle, within the courtyard', () => {
    const world = makeWorld();
    addStriker(world, TABLE.courtyard.minX + 5, 0);
    world.launchMarble('striker', { x: launchSpeed(1, SHOT), z: 0 });
    const ms = runUntilRest(world);
    const travelled = world.getMarble('striker')!.position.x - (TABLE.courtyard.minX + 5);
    expect(travelled).toBeGreaterThan(TABLE.circleRadius * 2);
    expect(travelled).toBeLessThan(TABLE.courtyard.maxX - TABLE.courtyard.minX);
    expect(ms).toBeLessThan(4000);
  });

  it('is frame-rate independent: 30, 60 and 144 fps give the same result', () => {
    const finalX = (fps: number) => {
      const world = makeWorld();
      addStriker(world, 0, 0);
      world.launchMarble('striker', { x: 120, z: 0 });
      runUntilRest(world, 15_000, 1000 / fps);
      return world.getMarble('striker')!.position.x;
    };
    const at60 = finalX(60);
    expect(finalX(30)).toBeCloseTo(at60, 1);
    expect(finalX(144)).toBeCloseTo(at60, 1);
  });

  it('transfers momentum in a head-on hit (striker slows, target flies)', () => {
    const world = makeWorld();
    addStriker(world, -20, 0);
    addTarget(world, 'target', 0, 0);
    world.launchMarble('striker', { x: 150, z: 0 });
    runUntilRest(world);
    const striker = world.getMarble('striker')!;
    const target = world.getMarble('target')!;
    // The lighter target ends up well beyond where it started and ahead of the striker.
    expect(target.position.x).toBeGreaterThan(15);
    expect(target.position.x).toBeGreaterThan(striker.position.x);
    expect(Math.abs(target.position.z)).toBeLessThan(0.5);
  });

  it('does not let a full-power striker tunnel through a marble', () => {
    const world = makeWorld();
    addStriker(world, -10, 0);
    addTarget(world, 'target', 0, 0);
    world.launchMarble('striker', { x: launchSpeed(1, SHOT), z: 0 });
    runUntilRest(world);
    expect(world.getMarble('target')!.position.x).toBeGreaterThan(5);
  });

  it('keeps marbles inside the courtyard', () => {
    const world = makeWorld();
    addStriker(world, 60, 0);
    world.launchMarble('striker', { x: launchSpeed(1, SHOT), z: 0 });
    runUntilRest(world);
    const { position } = world.getMarble('striker')!;
    expect(position.x).toBeLessThanOrEqual(TABLE.courtyard.maxX);
    expect(position.x).toBeGreaterThanOrEqual(TABLE.courtyard.minX);
  });

  it('emits a collision event with the impact speed, and supports unsubscribe', () => {
    const world = makeWorld();
    addStriker(world, -10, 0);
    addTarget(world, 'target', 0, 0);
    const events: CollisionEvent[] = [];
    const unsubscribe = world.onCollision((e) => events.push(e));
    world.launchMarble('striker', { x: 80, z: 0 });
    runUntilRest(world);

    const hit = events.find((e) => e.marbleB !== null);
    expect(hit).toBeDefined();
    expect([hit!.marbleA, hit!.marbleB].sort()).toEqual(['striker', 'target']);
    expect(hit!.impactSpeed).toBeGreaterThan(40);
    expect(hit!.impactSpeed).toBeLessThanOrEqual(80);

    unsubscribe();
    const before = events.length;
    world.launchMarble('target', { x: -80, z: 0 });
    runUntilRest(world);
    expect(events.length).toBe(before);
  });

  it('placeMarble teleports and stops; removeMarble and clear work', () => {
    const world = makeWorld();
    addStriker(world, 0, 0);
    addTarget(world, 't', 10, 0);
    world.launchMarble('striker', { x: 50, z: 50 });
    world.placeMarble('striker', { x: -30, z: 5 });
    expect(world.getMarble('striker')!.position).toEqual({ x: -30, z: 5 });
    expect(world.isAtRest()).toBe(true);

    world.removeMarble('t');
    expect(world.hasMarble('t')).toBe(false);
    world.clear();
    expect(world.getMarbles()).toHaveLength(0);
  });

  it('rejects duplicate ids and unknown marbles', () => {
    const world = makeWorld();
    addTarget(world, 'x', 0, 0);
    expect(() => addTarget(world, 'x', 5, 0)).toThrow();
    expect(() => world.launchMarble('nope', { x: 1, z: 0 })).toThrow();
  });
});
