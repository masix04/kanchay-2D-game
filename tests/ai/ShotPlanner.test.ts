import { describe, expect, it } from 'vitest';
import { ShotPlanner, type PlannerInput } from '../../src/ai/ShotPlanner';
import { COMPUTER_SKILLS } from '../../src/config/computer';
import { gaddhaHole, PHYSICS, SHOT, STRIKER_MARBLE, TABLE, TARGET_MARBLE } from '../../src/config/gameConfig';
import { launchVelocity } from '../../src/core/shot';
import { mulberry32 } from '../../src/presentation/art/random';
import { MatterPhysicsWorld } from '../../src/simulation/MatterPhysicsWorld';
import { runUntilRest } from '../../src/simulation/runUntilRest';
import { playComputerMatch } from './playComputerMatch';

const createWorld = () =>
  new MatterPhysicsWorld({ bounds: TABLE.courtyard, tuning: PHYSICS, holes: [gaddhaHole()] });

/** One marble beside the gaddha and the striker lined up on the throwing line. */
const input = (skill = { ...COMPUTER_SKILLS.hard, aimErrorDeg: 0, powerError: 0 }): PlannerInput => ({
  targets: [{ id: 't', position: { x: 0, z: 9 }, ...TARGET_MARBLE }],
  striker: { id: 's', ...STRIKER_MARBLE },
  origins: [{ x: -12, z: 34 }, { x: 0, z: 34 }, { x: 12, z: 34 }],
  gaddha: TABLE.gaddhaCenter,
  tuning: SHOT,
  skill,
  createWorld,
  random: mulberry32(7),
});

describe('computer player', () => {
  it('finds a shot that sinks an easy marble without fouling', () => {
    const planner = new ShotPlanner(input());
    const shot = planner.step(Number.POSITIVE_INFINITY)!;
    const world = createWorld();
    const drops: string[] = [];
    world.onCapture((e) => drops.push(e.marbleId));
    world.addMarble(input().targets[0]);
    world.addMarble({ id: 's', position: shot.origin, ...STRIKER_MARBLE });
    world.launchMarble('s', launchVelocity({ marbleId: 's', ...shot }, SHOT));
    runUntilRest(world);
    expect(drops).toEqual(['t']);
  });

  it('thinks a little at a time, so the screen can keep drawing', () => {
    const planner = new ShotPlanner(input());
    let clock = 0;
    expect(planner.step(1, () => clock++)).toBeNull();
    let shot = null;
    for (let i = 0; i < 200_000 && !shot; i++) shot = planner.step(1, () => clock++);
    expect(shot).not.toBeNull();
  });

  it('never runs a whole try-out in one go when short of time, and still picks the same shot', () => {
    // A long try-out is split over several calls; the chosen shot must not depend on how.
    const whole = new ShotPlanner(input()).step(Number.POSITIVE_INFINITY);
    const sliced = new ShotPlanner(input());
    let clock = 0;
    let calls = 0;
    let shot = null;
    while (!shot) {
      shot = sliced.step(1, () => clock++);
      calls++;
    }
    expect(calls).toBeGreaterThan(COMPUTER_SKILLS.hard.candidates); // more calls than try-outs
    expect(shot).toEqual(whole);
  });

  it('on a last shot with nothing to sink, stops its striker near the gaddha without fouling', () => {
    const last = { ...input(), targets: [], goal: 'closest-striker' as const };
    const shot = new ShotPlanner(last).step(Number.POSITIVE_INFINITY)!;
    const world = createWorld();
    world.addMarble({ id: 's', position: shot.origin, ...STRIKER_MARBLE });
    world.launchMarble('s', launchVelocity({ marbleId: 's', ...shot }, SHOT));
    runUntilRest(world);
    const rest = world.getMarble('s')!.position;
    expect(Math.hypot(rest.x, rest.z)).toBeLessThan(14);
  });

  it('makes bigger mistakes on easier levels', () => {
    const aim = (aimErrorDeg: number) => {
      const shot = new ShotPlanner(input({ candidates: 10, aimErrorDeg, powerError: 0 })).step(Infinity)!;
      return Math.atan2(shot.direction.z, shot.direction.x);
    };
    expect(Math.abs(aim(20) - aim(0))).toBeGreaterThan(0.01);
  });

  it('plays a whole match against itself to a result', () => {
    const { match } = playComputerMatch('hard', 'classic', 'stones', 3);
    expect(match.phase).toBe('finished');
    expect(match.scores.a + match.scores.b).toBeGreaterThan(0);
  }, 120_000);
});
