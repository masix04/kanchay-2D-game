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
import { Match, type ShotReport } from '../../src/core/Match';
import { DEFAULT_RULES } from '../../src/core/MatchRules';
import { judgeShot } from '../../src/core/ShotJudge';
import { launchVelocity } from '../../src/core/shot';
import { pointOnLine } from '../../src/core/strikerStart';
import { add, distance, normalize, sub } from '../../src/core/vec2';
import { MatterPhysicsWorld } from '../../src/simulation/MatterPhysicsWorld';
import { runUntilRest } from '../../src/simulation/runUntilRest';
import { TableKeeper } from '../../src/simulation/TableKeeper';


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

  while (match.phase !== 'finished' && reports.length < 200) {
    // Shoot from the line, through a target.
    const inPlay = match.targetsInPlay;
    const targetId = inPlay[(reports.length + seed) % inPlay.length];
    const target = world.getMarble(targetId)!.position;
    const from = pointOnLine(TABLE.throwingLine, target.x * 1.5 + 2 * ((seed % 3) - 1));
    if (world.hasMarble('striker')) world.placeMarble('striker', from);
    else world.addMarble({ id: 'striker', position: from, ...STRIKER_MARBLE });

    match.startShot();
    drops.length = 0;
    const direction = normalize(sub(target, from));
    world.launchMarble('striker', launchVelocity({ marbleId: 'striker', origin: from, direction, power }, SHOT));
    expect(runUntilRest(world)).toBeGreaterThan(0);

    const rest = world.getMarble('striker')?.position;
    const strikerToGaddha = rest ? distance(rest, TABLE.gaddhaCenter) : null;
    const outcome = judgeShot({ strikerId: 'striker', gaddhaDrops: drops, strikerToGaddha }, match.targetsInPlay);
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
    // The turn passed after every shot except the ones that earned a bonus.
    for (let i = 1; i < reports.length; i++) {
      if (reports[i - 1].suddenDeathStarted) continue; // the first player opens sudden death
      const same = reports[i].playerId === reports[i - 1].playerId;
      expect(same).toBe(reports[i - 1].bonusShotNext);
    }
    // The winner, if any, has the higher score.
    if (result.reason === 'closest-striker') {
      expect(result.scores[match.players[0]]).toBe(result.scores[match.players[1]]);
    } else if (result.winnerId) {
      const loser = match.players.find((p) => p !== result.winnerId)!;
      expect(result.scores[result.winnerId]).toBeGreaterThan(result.scores[loser]);
    } else {
      expect(result.scores[match.players[0]]).toBe(result.scores[match.players[1]]);
    }
  });
});
