import { ShotPlanner } from '../../src/ai/ShotPlanner';
import { spotsBesideMarbles } from '../../src/ai/strikerSpots';
import { COMPUTER_SKILLS, type ComputerLevel } from '../../src/config/computer';
import {
  gaddhaHole,
  handSpanPlacement,
  nearPlacement,
  PHYSICS,
  respotArea,
  SHOT,
  strikerArea,
  TABLE,
  TARGET_MARBLE,
} from '../../src/config/gameConfig';
import { GROUNDS, type GroundId } from '../../src/config/grounds';
import { LAYOUTS, type LayoutId } from '../../src/config/layouts';
import { STRIKERS } from '../../src/config/strikers';
import { Match } from '../../src/core/Match';
import { DEFAULT_RULES } from '../../src/core/MatchRules';
import { findFreeSpot } from '../../src/core/respot';
import { judgeShot } from '../../src/core/ShotJudge';
import { launchVelocity } from '../../src/core/shot';
import { pointOnLine } from '../../src/core/strikerStart';
import { add, distance, type Vec2 } from '../../src/core/vec2';
import { mulberry32 } from '../../src/presentation/art/random';
import { MatterPhysicsWorld } from '../../src/simulation/MatterPhysicsWorld';
import { runUntilRest } from '../../src/simulation/runUntilRest';
import { TableKeeper } from '../../src/simulation/TableKeeper';

/** Plays a whole match, computer against computer, wired the way GameScene wires it. */
export function playComputerMatch(level: ComputerLevel, layoutId: LayoutId, groundId: GroundId, seed: number) {
  const random = mulberry32(seed);
  const obstacles = GROUNDS[groundId].obstacles;
  const createWorld = () =>
    new MatterPhysicsWorld({ bounds: TABLE.courtyard, tuning: PHYSICS, holes: [gaddhaHole()], obstacles });
  const world = createWorld();
  const drops: string[] = [];
  world.onCapture((e) => drops.push(e.marbleId));
  const homes = new Map(LAYOUTS[layoutId].positions.map((o, i) => [`t${i}`, add(TABLE.gaddhaCenter, o)] as const));
  const striker = STRIKERS.allround;
  const table = new TableKeeper(world, {
    strikerId: 'striker',
    target: TARGET_MARBLE,
    striker,
    homes,
    respotArea: respotArea(obstacles),
  });
  table.rack();
  const match = new Match(['a', 'b'], [...homes.keys()], DEFAULT_RULES);
  const hasShot = new Set<string>();
  let fouls = 0;

  while (match.phase !== 'finished' && match.shotsTaken < 120) {
    const player = match.activePlayerId;
    world.removeMarble('striker');
    const occupied = world.getMarbles().map((m) => ({ position: m.position, radius: TARGET_MARBLE.radius }));
    const clear = (p: Vec2) => findFreeSpot(p, striker.radius, occupied, strikerArea(obstacles));
    const near =
      hasShot.has(player) && !match.isSuddenDeath
        ? spotsBesideMarbles(
            (match.isBonusShot ? handSpanPlacement : nearPlacement)(striker.radius, occupied, obstacles),
            TABLE.gaddhaCenter,
          )
        : [];
    const origins = near.length > 0 ? near : [-20, -10, 0, 10, 20].map((x) => clear(pointOnLine(TABLE.throwingLine, x)));
    const planner = new ShotPlanner({
      targets: world.getMarbles().map((m) => ({ id: m.id, position: m.position, ...TARGET_MARBLE })),
      striker: { id: 'striker', radius: striker.radius, mass: striker.mass },
      origins,
      gaddha: TABLE.gaddhaCenter,
      tuning: SHOT,
      skill: COMPUTER_SKILLS[level],
      goal: match.isSuddenDeath ? 'closest-striker' : 'score',
      createWorld,
      random,
    });
    const shot = planner.step(Number.POSITIVE_INFINITY)!;
    world.addMarble({ id: 'striker', position: shot.origin, radius: striker.radius, mass: striker.mass });
    match.startShot();
    drops.length = 0;
    world.launchMarble('striker', launchVelocity({ marbleId: 'striker', ...shot }, SHOT));
    runUntilRest(world);
    const rest = world.getMarble('striker')?.position;
    const strikerToGaddha = rest ? distance(rest, TABLE.gaddhaCenter) : null;
    const report = match.endShot(
      judgeShot({ strikerId: 'striker', gaddhaDrops: drops, strikerToGaddha }, match.targetsInPlay),
    );
    if (report.foul) fouls++;
    if (report.reracked || report.suddenDeathStarted) hasShot.clear();
    else hasShot.add(player);
    table.applyReport(report);
  }
  world.destroy();
  return { match, fouls };
}
