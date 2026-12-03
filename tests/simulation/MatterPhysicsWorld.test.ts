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

  it('gives a full-power shot a sensible roll: a long way, but within the courtyard', () => {
    const world = makeWorld();
    addStriker(world, TABLE.courtyard.minX + 5, 0);
    world.launchMarble('striker', { x: launchSpeed(1, SHOT), z: 0 });
    const ms = runUntilRest(world);
    const travelled = world.getMarble('striker')!.position.x - (TABLE.courtyard.minX + 5);
    expect(travelled).toBeGreaterThan(TABLE.rackRadius * 2);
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

  it('bounces marbles off stones and bricks, which never move', () => {
    const world = makeWorld();
    world.setObstacles([
      { id: 'stone', kind: 'stone', center: { x: 15, z: 0 }, radius: 3 },
      { id: 'brick', kind: 'brick', center: { x: -15, z: 20 }, width: 4, depth: 10, angle: 0 },
    ]);
    addStriker(world, 0, 0);
    world.addMarble({ id: 'other', position: { x: 0, z: 20 }, ...TARGET_MARBLE });
    world.launchMarble('striker', { x: 90, z: 0 });
    world.launchMarble('other', { x: -90, z: 0 });
    const hits: CollisionEvent[] = [];
    world.onCollision((e) => hits.push(e));
    runUntilRest(world);
    expect(world.getMarble('striker')!.position.x).toBeLessThan(12);
    expect(world.getMarble('other')!.position.x).toBeGreaterThan(-13);
    expect(hits.length).toBeGreaterThanOrEqual(2);
    expect(hits.every((e) => e.marbleB === null)).toBe(true);

    world.setObstacles([]); // lifted off the ground again
    world.placeMarble('striker', { x: 0, z: 0 });
    world.launchMarble('striker', { x: 90, z: 0 });
    runUntilRest(world);
    expect(world.getMarble('striker')!.position.x).toBeGreaterThan(30);
  });

  it('a bump bends a marble rolling past its side, and a slow one cannot climb it', () => {
    const roll = (from: { x: number; z: number }, velocity: { x: number; z: number }) => {
      const world = makeWorld();
      world.setObstacles([{ id: 'bump', kind: 'bump', center: { x: 15, z: 0 }, radius: 4.5 }]);
      const hits: CollisionEvent[] = [];
      world.onCollision((e) => hits.push(e));
      addTarget(world, 'm', from.x, from.z);
      world.launchMarble('m', velocity);
      expect(runUntilRest(world, 20_000)).toBeGreaterThan(0);
      expect(hits).toHaveLength(0); // marbles roll over bumps; they never bounce off them
      return world.getMarble('m')!.position;
    };
    // Rolling past the bump's upper side pushes it off its straight path.
    expect(roll({ x: 0, z: 2 }, { x: 90, z: 0 }).z).toBeGreaterThan(3);
    // Rolling gently straight at the top, it cannot climb over and turns back.
    expect(roll({ x: 15, z: 10 }, { x: 0, z: -50 }).z).toBeGreaterThan(4.5 * 0.85 - 0.01);
  });

  it('a marble left on a bump rolls off its side, but rests on its flat top or at its foot', () => {
    const world = makeWorld();
    world.setObstacles([{ id: 'bump', kind: 'bump', center: { x: 0, z: 0 }, radius: 4.5 }]);
    addTarget(world, 'side', 0, -2.5);
    addTarget(world, 'top', -15, -15);
    world.placeMarble('top', { x: 0, z: 0.3 });
    expect(world.isAtRest()).toBe(true);
    runUntilRest(world, 20_000);
    for (let i = 0; i < 240; i++) world.advance(1000 / 240); // and stays still afterwards
    expect(world.isAtRest()).toBe(true);
    expect(Math.hypot(world.getMarble('side')!.position.x, world.getMarble('side')!.position.z)).toBeGreaterThan(4.5 * 0.85 - 0.01);
    expect(world.getMarble('top')!.position).toEqual({ x: 0, z: expect.closeTo(0.3, 6) });
  });

  it('rejects duplicate ids and unknown marbles', () => {
    const world = makeWorld();
    addTarget(world, 'x', 0, 0);
    expect(() => addTarget(world, 'x', 5, 0)).toThrow();
    expect(() => world.launchMarble('nope', { x: 1, z: 0 })).toThrow();
  });
});
