import { describe, expect, it } from 'vitest';
import { gaddhaHole, PHYSICS, respotArea, STRIKER_MARBLE, TABLE, TARGET_MARBLE } from '../../src/config/gameConfig';
import { LAYOUTS } from '../../src/config/layouts';
import { Match } from '../../src/core/Match';
import { DEFAULT_RULES } from '../../src/core/MatchRules';
import type { ShotOutcome } from '../../src/core/ShotJudge';
import { add, distance } from '../../src/core/vec2';
import { MatterPhysicsWorld } from '../../src/simulation/MatterPhysicsWorld';
import { runUntilRest } from '../../src/simulation/runUntilRest';
import { TableKeeper } from '../../src/simulation/TableKeeper';

const setup = (rules = DEFAULT_RULES) => {
  const world = new MatterPhysicsWorld({ bounds: TABLE.courtyard, tuning: PHYSICS, holes: [gaddhaHole()] });
  const homes = new Map(LAYOUTS.classic.positions.map((o, i) => [`t${i}`, add(TABLE.gaddhaCenter, o)] as const));
  const table = new TableKeeper(world, {
    strikerId: 'striker',
    target: TARGET_MARBLE,
    striker: STRIKER_MARBLE,
    homes,
    respotArea: respotArea(),
  });
  const match = new Match(['shan', 'asfand'], [...homes.keys()], rules);
  return { world, homes, table, match };
};

const shoot = (match: Match, outcome: ShotOutcome) => {
  match.startShot();
  return match.endShot(outcome);
};

describe('TableKeeper', () => {
  it('racks every marble on its starting spot', () => {
    const { world, homes, table } = setup();
    const placed = table.rack();
    expect([...placed]).toEqual([...homes]);
    expect(world.getMarbles()).toHaveLength(7);
    runUntilRest(world, 500);
    for (const [id, home] of homes) expect(world.getMarble(id)!.position).toEqual(home); // nothing nudged
  });

  it('takes scored knockouts off the floor', () => {
    const { world, table, match } = setup();
    table.rack();
    world.placeMarble('t0', { x: 45, z: 0 }); // knocked out of the circle
    const changes = table.applyReport(shoot(match, { knockedOut: ['t0'], inGaddha: [], strikerInGaddha: false }));
    expect(changes.removed).toEqual(['t0']);
    expect(world.hasMarble('t0')).toBe(false);
  });

  it('puts foul marbles back: a knocked-out one is moved, a sunk one is re-added', () => {
    const { world, homes, table, match } = setup();
    table.rack();
    world.placeMarble('t0', { x: 45, z: 0 }); // knocked out
    world.removeMarble('t1'); // fell into the gaddha
    const changes = table.applyReport(shoot(match, { knockedOut: ['t0'], inGaddha: ['t1'], strikerInGaddha: true }));
    expect(changes.removed).toEqual([]);
    expect(changes.returned.get('t0')).toEqual(homes.get('t0'));
    expect(changes.returned.get('t1')).toEqual(homes.get('t1'));
    expect(world.getMarble('t0')!.position).toEqual(homes.get('t0'));
    expect(world.hasMarble('t1')).toBe(true);
  });

  it('a returned marble avoids a marble now sitting on its starting spot', () => {
    const { world, homes, table, match } = setup();
    table.rack();
    world.placeMarble('t1', homes.get('t0')!); // t1 was pushed onto t0's spot...
    world.placeMarble('t0', { x: 45, z: 0 }); // ...and t0 knocked out on a foul
    const changes = table.applyReport(shoot(match, { knockedOut: ['t0'], inGaddha: [], strikerInGaddha: true }));
    const spot = changes.returned.get('t0')!;
    expect(distance(spot, homes.get('t0')!)).toBeGreaterThanOrEqual(TARGET_MARBLE.radius * 2);
  });

  it('a re-rack lifts the striker and puts all seven marbles back', () => {
    const { world, homes, table, match } = setup({ ...DEFAULT_RULES, foulReturnsMarbles: false, winningScore: 99 });
    table.rack();
    world.addMarble({ id: 'striker', position: homes.get('t3')!, ...STRIKER_MARBLE }); // pretend: no overlap yet
    world.removeMarble('t3');
    const outcomes: ShotOutcome[] = [
      { knockedOut: ['t0'], inGaddha: [], strikerInGaddha: true },
      { knockedOut: ['t1', 't2'], inGaddha: [], strikerInGaddha: false },
      { knockedOut: ['t3', 't4'], inGaddha: [], strikerInGaddha: false },
      { knockedOut: ['t5'], inGaddha: [], strikerInGaddha: false },
      { knockedOut: ['t6'], inGaddha: [], strikerInGaddha: false },
    ];
    let changes = table.applyReport(shoot(match, outcomes[0]));
    for (const outcome of outcomes.slice(1)) changes = table.applyReport(shoot(match, outcome));
    expect(changes.strikerLifted).toBe(true);
    expect([...changes.racked.keys()]).toEqual([...homes.keys()]);
    expect(world.hasMarble('striker')).toBe(false);
    expect(world.getMarbles()).toHaveLength(7);
  });
});
