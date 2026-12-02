import { describe, expect, it } from 'vitest';
import {
  gaddhaHole,
  PHYSICS,
  PLACEMENT,
  respotArea,
  SHOT,
  STRIKER_MARBLE,
  TABLE,
  TARGET_MARBLE,
} from '../../src/config/gameConfig';
import { LAYOUT_ORDER, LAYOUTS, type LayoutId } from '../../src/config/layouts';
import { angleAround, pointOnCircle, type Circle } from '../../src/core/geometry';
import { Match } from '../../src/core/Match';
import { DEFAULT_RULES } from '../../src/core/MatchRules';
import { judgeShot } from '../../src/core/ShotJudge';
import { launchVelocity } from '../../src/core/shot';
import { strikerStartAfterRest, type StrikerStart } from '../../src/core/strikerStart';
import { add, distance, type Vec2 } from '../../src/core/vec2';
import { mulberry32 } from '../../src/presentation/art/random';
import { MatterPhysicsWorld } from '../../src/simulation/MatterPhysicsWorld';
import { runUntilRest } from '../../src/simulation/runUntilRest';
import { TableKeeper } from '../../src/simulation/TableKeeper';

const CHALK: Circle = { center: TABLE.gaddhaCenter, radius: TABLE.circleRadius };
const RING: Circle = { center: TABLE.gaddhaCenter, radius: TABLE.shootingRingRadius };
/** Regular shots plus a generous allowance for reply shots and sudden death. */
const MAX_SHOTS = DEFAULT_RULES.sharedShots + 60;

/**
 * Plays a whole match the way GameScene does, including the "shoot from where
 * the striker stopped" rule, but with a careless random player: any direction,
 * any power, wild shots into the walls, fouls in the gaddha. Returns a
 * fingerprint of everything that happened, so runs can be compared.
 */
function playRandomMatch(layoutId: LayoutId, seed: number) {
  const random = mulberry32(seed);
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
  const match = new Match(['p1', 'p2'], [...homes.keys()], DEFAULT_RULES);
  const starts = new Map<string, StrikerStart>();
  const fingerprint: string[] = [];
  let shots = 0;

  while (match.phase !== 'finished' && shots < MAX_SHOTS) {
    const player = match.activePlayerId;
    const start = starts.get(player) ?? { kind: 'ring', angle: PLACEMENT.startAngle + (random() - 0.5) * 2 };
    const from: Vec2 = start.kind === 'ring' ? pointOnCircle(RING, start.angle) : start.position;
    expect(distance(RING.center, from)).toBeGreaterThanOrEqual(RING.radius - 1e-9); // never among the marbles
    if (world.hasMarble('striker')) world.placeMarble('striker', from);
    else world.addMarble({ id: 'striker', position: from, ...STRIKER_MARBLE });

    // Mostly towards the circle, sometimes anywhere at all.
    const towardCentre = angleAround(from, TABLE.gaddhaCenter);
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
    }
    const outcome = judgeShot({ strikerId: 'striker', gaddhaDrops: [...drops], resting }, CHALK, match.targetsInPlay);
    const report = match.endShot(outcome);
    const strikerRest = resting.find((m) => m.id === 'striker')?.position ?? null;
    if (report.reracked) starts.clear();
    else if (report.foul || !strikerRest) starts.set(player, { kind: 'ring', angle: angleAround(RING.center, from) });
    else starts.set(player, strikerStartAfterRest(strikerRest, RING));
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
      if (result.winnerId) {
        const loser = match.players.find((p) => p !== result.winnerId)!;
        expect(result.scores[result.winnerId]).toBeGreaterThan(result.scores[loser]);
      } else {
        expect(result.scores.p1).toBe(result.scores.p2);
      }
    }
  });

  it('is deterministic: the same shots give exactly the same match, every time', () => {
    // This is what lets a server replay a match record and confirm the score (Kanchay 3D handoff, portal).
    for (const layoutId of LAYOUT_ORDER) {
      const a = playRandomMatch(layoutId, 4242);
      const b = playRandomMatch(layoutId, 4242);
      expect(b.fingerprint).toEqual(a.fingerprint);
      expect(b.match.result).toEqual(a.match.result);
    }
  });
});
