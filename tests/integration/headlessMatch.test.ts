import { describe, expect, it } from 'vitest';
import {
  gaddhaHole,
  PHYSICS,
  respotArea,
  SHOT,
  STRIKER_MARBLE,
  TABLE,
  TARGET_MARBLE,
} from '../../src/config/gameConfig';
import { LAYOUT_ORDER, LAYOUTS } from '../../src/config/layouts';
import { angleAround, pointOnCircle, type Circle } from '../../src/core/geometry';
import { Match, type ShotReport } from '../../src/core/Match';
import { DEFAULT_RULES } from '../../src/core/MatchRules';
import { judgeShot } from '../../src/core/ShotJudge';
import { launchVelocity } from '../../src/core/shot';
import { add, normalize, sub } from '../../src/core/vec2';
import { MatterPhysicsWorld } from '../../src/simulation/MatterPhysicsWorld';
import { runUntilRest } from '../../src/simulation/runUntilRest';
import { TableKeeper } from '../../src/simulation/TableKeeper';

const CHALK: Circle = { center: TABLE.gaddhaCenter, radius: TABLE.circleRadius };
const RING: Circle = { center: TABLE.gaddhaCenter, radius: TABLE.shootingRingRadius };

/**
 * Plays complete matches with the real physics, judge and rules, wired the
 * same way GameScene wires them, using a simple "aim at a marble" player.
 */
function playMatch(layoutId: (typeof LAYOUT_ORDER)[number], power: number, seed: number) {
  const world = new MatterPhysicsWorld({ bounds: TABLE.courtyard, tuning: PHYSICS, holes: [gaddhaHole()] });
  const drops: string[] = [];
  world.onCapture((e) => drops.push(e.marbleId));

  const homes = new Map(
    LAYOUTS[layoutId].positions.map((offset, i) => [`target-${i}`, add(TABLE.gaddhaCenter, offset)] as const),
  );
  const table = new TableKeeper(world, {
    strikerId: 'striker',
    target: TARGET_MARBLE,
    striker: STRIKER_MARBLE,
    homes,
    respotArea: respotArea(),
  });
  table.rack();
  const match = new Match(['shan', 'asfand'], [...homes.keys()], DEFAULT_RULES);
  const reports: ShotReport[] = [];

  while (match.phase !== 'finished' && reports.length < 60) {
    // Shoot from the ring point behind a target, through it, towards the centre.
    const inPlay = match.targetsInPlay;
    const targetId = inPlay[(reports.length + seed) % inPlay.length];
    const target = world.getMarble(targetId)!.position;
    const from = pointOnCircle(RING, angleAround(RING.center, target) + 0.05 * ((seed % 3) - 1));
    if (world.hasMarble('striker')) world.placeMarble('striker', from);
    else world.addMarble({ id: 'striker', position: from, ...STRIKER_MARBLE });

    match.startShot();
    drops.length = 0;
    const direction = normalize(sub(target, from));
    world.launchMarble('striker', launchVelocity({ marbleId: 'striker', origin: from, direction, power }, SHOT));
    expect(runUntilRest(world)).toBeGreaterThan(0);

    const resting = world.getMarbles().map(({ id, position }) => ({ id, position }));
    const outcome = judgeShot({ strikerId: 'striker', gaddhaDrops: [...drops], resting }, CHALK, match.targetsInPlay);
    const report = match.endShot(outcome);
    table.applyReport(report);
    reports.push(report);
    // The floor always matches the match: exactly the targets in play are on it.
    const onFloor = world.getMarbles().map((m) => m.id).filter((id) => id !== 'striker').sort();
    expect(onFloor).toEqual([...match.targetsInPlay].sort());
  }
  world.destroy();
  return { match, reports };
}

describe.each(LAYOUT_ORDER)('headless match on "%s"', (layoutId) => {
  it.each([
    [0.75, 0],
    [1, 1],
    [0.55, 2],
  ])('runs to a valid finish (power %d, seed %d)', (power, seed) => {
    const { match, reports } = playMatch(layoutId, power, seed);

    expect(match.phase).toBe('finished');
    const result = match.result!;
    expect(result).not.toBeNull();

    // Scores equal the sum of the points each player's shots earned.
    for (const player of match.players) {
      const earned = reports.filter((r) => r.playerId === player).reduce((s, r) => s + r.points, 0);
      expect(result.scores[player]).toBe(earned);
    }
    // No marble earned points twice (a foul's voided marbles may be scored later).
    const scored = reports.flatMap((r) => r.events.filter((e) => !e.voided).map((e) => e.marbleId));
    expect(new Set(scored).size).toBe(scored.length);
    // Equal turns: a win on points never leaves the opponent a shot short, unless no marbles were left.
    if (result.reason === 'winning-score' && match.targetsInPlay.length > 0) {
      expect(match.shotsTakenBy(match.players[0])).toBe(match.shotsTakenBy(match.players[1]));
    }
    // Turns alternated during the regular shots.
    reports.slice(0, DEFAULT_RULES.sharedShots).forEach((r, i) => expect(r.playerId).toBe(match.players[i % 2]));
    // The winner, if any, has the higher score.
    if (result.winnerId) {
      const loser = match.players.find((p) => p !== result.winnerId)!;
      expect(result.scores[result.winnerId]).toBeGreaterThan(result.scores[loser]);
    } else {
      expect(result.scores[match.players[0]]).toBe(result.scores[match.players[1]]);
    }
  });
});
