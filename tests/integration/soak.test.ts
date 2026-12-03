import { describe, expect, it } from 'vitest';
import {
  gaddhaHole,
  handSpanPlacement,
  nearPlacement,
  PHYSICS,
  PLACEMENT,
  respotArea,
  SHOT,
  strikerArea,
  STRIKER_MARBLE,
  TABLE,
  TARGET_MARBLE,
} from '../../src/config/gameConfig';
import { GROUND_ORDER, GROUNDS } from '../../src/config/grounds';
import { LAYOUT_ORDER, LAYOUTS, type LayoutId } from '../../src/config/layouts';
import { distanceToObstacle, isSolid } from '../../src/core/obstacles';
import { findFreeSpot, isSpotFree } from '../../src/core/respot';
import { Match } from '../../src/core/Match';
import { DEFAULT_RULES } from '../../src/core/MatchRules';
import { judgeShot } from '../../src/core/ShotJudge';
import { launchVelocity } from '../../src/core/shot';
import { placeNearMarble, pointOnLine } from '../../src/core/strikerStart';
import { add, distance, type Vec2 } from '../../src/core/vec2';
import { mulberry32 } from '../../src/presentation/art/random';
import { MatterPhysicsWorld } from '../../src/simulation/MatterPhysicsWorld';
import { runUntilRest } from '../../src/simulation/runUntilRest';
import { TableKeeper } from '../../src/simulation/TableKeeper';

/** Regular turns plus a generous allowance for bonus shots and the tie-break. */
const MAX_SHOTS = DEFAULT_RULES.sharedShots + 30;

/**
 * Plays a whole match the way GameScene does, including putting the striker
 * down beside a marble after the first shot, but with a careless random player: any direction,
 * any power, wild shots into the walls, fouls in the gaddha. Returns a
 * fingerprint of everything that happened, so runs can be compared.
 */
function playRandomMatch(layoutId: LayoutId, seed: number) {
  const random = mulberry32(seed);
  const obstacles = GROUNDS[GROUND_ORDER[seed % GROUND_ORDER.length]].obstacles;
  const world = new MatterPhysicsWorld({ bounds: TABLE.courtyard, tuning: PHYSICS, holes: [gaddhaHole()], obstacles });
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
    respotArea: respotArea(obstacles),
  });
  table.rack();
  const match = new Match(['p1', 'p2'], [...homes.keys()], DEFAULT_RULES);
  const hasShot = new Set<string>();
  const fingerprint: string[] = [];
  let shots = 0;

  while (match.phase !== 'finished' && shots < MAX_SHOTS) {
    const player = match.activePlayerId;
    world.removeMarble('striker');
    const occupied = world.getMarbles().map((m) => ({ position: m.position, radius: TARGET_MARBLE.radius }));
    // After their first shot a player puts the striker down beside a marble, on any side
    // (a hand-span away on a bonus shot).
    let from: Vec2 | null = null;
    if (hasShot.has(player) && !match.isSuddenDeath && occupied.length > 0) {
      const rule = (match.isBonusShot ? handSpanPlacement : nearPlacement)(STRIKER_MARBLE.radius, occupied, obstacles);
      const marble = occupied[Math.floor(random() * occupied.length)];
      const a = random() * Math.PI * 2;
      const gap = TARGET_MARBLE.radius + STRIKER_MARBLE.radius + random() * rule.reach;
      const wanted = { x: marble.position.x + Math.cos(a) * gap, z: marble.position.z + Math.sin(a) * gap };
      from = placeNearMarble(wanted, rule);
      if (from) {
        expect(isSpotFree(from, STRIKER_MARBLE.radius, occupied, rule.area)).toBe(true);
        const nearest = Math.min(...occupied.map((m) => distance(from!, m.position) - m.radius - STRIKER_MARBLE.radius));
        expect(nearest).toBeGreaterThanOrEqual((rule.minGap ?? 0) - 1e-6);
        expect(nearest).toBeLessThanOrEqual(rule.reach + 1e-6);
      }
    }
    from ??= findFreeSpot(
      pointOnLine(TABLE.throwingLine, PLACEMENT.startX + (random() - 0.5) * 50),
      STRIKER_MARBLE.radius,
      occupied,
      strikerArea(obstacles),
    );
    world.addMarble({ id: 'striker', position: from, ...STRIKER_MARBLE });

    // Mostly towards the gaddha, sometimes anywhere at all.
    const towardCentre = Math.atan2(TABLE.gaddhaCenter.z - from.z, TABLE.gaddhaCenter.x - from.x);
    const angle = random() < 0.8 ? towardCentre + (random() - 0.5) * 0.6 : random() * Math.PI * 2;
    const direction = { x: Math.cos(angle), z: Math.sin(angle) };
    const power = 0.15 + random() * 0.85;

    match.startShot();
    drops.length = 0;
    world.launchMarble('striker', launchVelocity({ marbleId: 'striker', origin: from, direction, power }, SHOT));
    expect(runUntilRest(world)).toBeGreaterThan(0); // every shot comes to rest

    const resting = world.getMarbles().map(({ id, position }) => ({ id, position }));
    for (const m of resting) {
      // Nothing escapes the courtyard or turns into NaN.
      expect(Number.isFinite(m.position.x) && Number.isFinite(m.position.z)).toBe(true);
      expect(m.position.x).toBeGreaterThanOrEqual(TABLE.courtyard.minX);
      expect(m.position.x).toBeLessThanOrEqual(TABLE.courtyard.maxX);
      expect(m.position.z).toBeGreaterThanOrEqual(TABLE.courtyard.minZ);
      expect(m.position.z).toBeLessThanOrEqual(TABLE.courtyard.maxZ);
      // Never inside a stone or brick (marbles may roll over bumps).
      for (const o of obstacles.filter(isSolid)) expect(distanceToObstacle(m.position, o)).toBeGreaterThan(0.5);
    }
    const rest = world.getMarble('striker')?.position;
    const strikerToGaddha = rest ? distance(rest, TABLE.gaddhaCenter) : null;
    const outcome = judgeShot({ strikerId: 'striker', gaddhaDrops: drops, strikerToGaddha }, match.targetsInPlay);
    const report = match.endShot(outcome);
    if (report.reracked || report.suddenDeathStarted) hasShot.clear();
    else hasShot.add(player);
    table.applyReport(report);
    shots++;

    const onFloor = world.getMarbles().map((m) => m.id).filter((id) => id !== 'striker').sort();
    expect(onFloor).toEqual([...match.targetsInPlay].sort());
    fingerprint.push(
      `${report.playerId}:${report.points}:${report.foul ? 'F' : ''}:` +
        resting.map((m) => `${m.id}@${m.position.x.toFixed(6)},${m.position.z.toFixed(6)}`).join(';'),
    );
  }
  world.destroy();
  return { match, shots, fingerprint };
}

describe('soak: random matches with the real physics', () => {
  const seeds = Array.from({ length: 12 }, (_, i) => 1000 + i * 7919);

  it.each(LAYOUT_ORDER)('every random match on "%s" ends validly', (layoutId) => {
    for (const seed of seeds) {
      const { match, shots } = playRandomMatch(layoutId, seed);
      expect(match.phase).toBe('finished');
      expect(shots).toBeLessThan(MAX_SHOTS);
      const result = match.result!;
      if (result.reason === 'closest-striker') {
        expect(result.scores.p1).toBe(result.scores.p2);
      } else if (result.winnerId) {
        const loser = match.players.find((p) => p !== result.winnerId)!;
        expect(result.scores[result.winnerId]).toBeGreaterThan(result.scores[loser]);
      } else {
        expect(result.scores.p1).toBe(result.scores.p2);
      }
    }
  }, 30_000);

  it('is deterministic: the same shots give exactly the same match, every time', () => {
    // This is what lets a server replay a match record and confirm the score (Kanchay 3D handoff, portal).
    for (const layoutId of LAYOUT_ORDER) {
      const a = playRandomMatch(layoutId, 4242);
      const b = playRandomMatch(layoutId, 4242);
      expect(b.fingerprint).toEqual(a.fingerprint);
      expect(b.match.result).toEqual(a.match.result);
    }
  }, 30_000);
});
