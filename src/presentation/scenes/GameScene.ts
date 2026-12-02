import Phaser from 'phaser';
import {
  AIM,
  gaddhaHole,
  PHYSICS,
  PLACEMENT,
  PLAYERS,
  respotArea,
  SHOT,
  STRIKER_MARBLE,
  TABLE,
  TARGET_MARBLE,
} from '../../config/gameConfig';
import { LAYOUT_ORDER, LAYOUTS, type LayoutId } from '../../config/layouts';
import type { Circle } from '../../core/geometry';
import { Match, type MatchResult, type ShotReport } from '../../core/Match';
import { DEFAULT_RULES } from '../../core/MatchRules';
import { judgeShot } from '../../core/ShotJudge';
import { launchVelocity } from '../../core/shot';
import type { PlayerId, PlayerProfile, ShotCommand } from '../../core/types';
import { add, distance, type Vec2 } from '../../core/vec2';
import type { AimResult } from '../../input/AimModel';
import { PointerInput } from '../../input/PointerInput';
import { StrikerControl } from '../../input/StrikerControl';
import { MatterPhysicsWorld } from '../../simulation/MatterPhysicsWorld';
import type { CaptureEvent, CollisionEvent, MarbleSnapshot, PhysicsWorld } from '../../simulation/PhysicsWorld';
import { TableKeeper, type TableChanges } from '../../simulation/TableKeeper';
import { createViewport, TEX } from '../textures';
import type { Viewport } from '../Viewport';
import { AimGuideView } from '../views/AimGuideView';
import { popText } from '../views/effects';
import { EnvironmentView } from '../views/EnvironmentView';
import { FxView } from '../views/FxView';
import { HudView } from '../views/HudView';
import { MarbleView } from '../views/MarbleView';
import { StrikerGuideView } from '../views/StrikerGuideView';

const STRIKER_ID = 'striker';
/** Pause after everything stops before the shot is judged, so the result is readable. */
const SETTLE_MS = 350;
/** Time to show score popups before the next turn begins. */
const RESOLVE_MS = 950;
/** Ignore taps this long after the game-over panel appears, so a stray tap cannot skip it. */
const GAME_OVER_TAP_DELAY_MS = 700;
/** A re-rack waits for the score popups, then the marbles pop back in one by one. */
const RERACK_DELAY_MS = 700;
const RERACK_EXTRA_MS = 900;
/** Delay between marbles popping into place when a match starts. */
const RACK_STAGGER_MS = 70;

/** Effects tuning (cm/s and cm). */
const FX = {
  /** Impacts softer than this make no flash. */
  minImpactSpeed: 12,
  /** Impact speed that counts as a full-strength hit. */
  fullImpactSpeed: 140,
  /** Marbles faster than this leave a dust trail... */
  trailSpeed: 65,
  /** ...one puff every this many centimetres. */
  trailSpacing: 1.6,
} as const;

const CHALK_CIRCLE: Circle = { center: TABLE.gaddhaCenter, radius: TABLE.circleRadius };
const SHOOTING_RING: Circle = { center: TABLE.gaddhaCenter, radius: TABLE.shootingRingRadius };

/**
 * - ready:     the active player may slide the striker and aim
 * - rolling:   marbles are moving
 * - settling:  everything stopped; short pause before judging
 * - resolving: scores shown; next turn starts when the timer ends
 * - over:      game-over panel; tap to play again
 */
type ScenePhase = 'ready' | 'rolling' | 'settling' | 'resolving' | 'over';

/**
 * A full two-player match on one device. The rules live in
 * core/Match; this scene only connects input, physics, the rules and the views.
 */
export class GameScene extends Phaser.Scene {
  private viewport!: Viewport;
  private world!: PhysicsWorld;
  private control!: StrikerControl;
  private aimView!: AimGuideView;
  private strikerGuide!: StrikerGuideView;
  private hud!: HudView;
  private fx!: FxView;
  private pointerInput!: PointerInput;
  private readonly views = new Map<string, MarbleView>();
  /** Per-marble effect bookkeeping: distance rolled since the last trail puff, and inside/outside the chalk. */
  private readonly trailDistance = new Map<string, number>();
  private readonly insideChalk = new Map<string, boolean>();

  private match!: Match;
  private table!: TableKeeper;
  private layoutId: LayoutId = 'classic';
  /** Index into PLAYERS of who breaks (shoots first) in the next match. */
  private firstShooter = 0;
  private phase: ScenePhase = 'ready';
  private phaseTimerMs = 0;
  private overSinceMs = 0;
  /** Marbles that fell into the gaddha during the current shot. */
  private gaddhaDrops: string[] = [];
  /** Each player's striker spot is remembered between their turns. */
  private readonly strikerAngles = new Map<PlayerId, number>();

  constructor() {
    super('Game');
  }

  create(): void {
    this.viewport = createViewport();
    this.world = new MatterPhysicsWorld({ bounds: TABLE.courtyard, tuning: PHYSICS, holes: [gaddhaHole()] });
    this.control = new StrikerControl(
      AIM,
      { ring: SHOOTING_RING, bandWidth: PLACEMENT.bandWidth, keyStep: PLACEMENT.keyStep },
      PLACEMENT.startAngle,
    );

    new EnvironmentView(this);
    this.fx = new FxView(this);
    this.strikerGuide = new StrikerGuideView(this, this.viewport, SHOOTING_RING, STRIKER_MARBLE.radius);
    this.aimView = new AimGuideView(this, this.viewport, STRIKER_MARBLE.radius);
    this.hud = new HudView(this, PLAYERS);
    this.pointerInput = new PointerInput(this, this.viewport, {
      down: (p) => this.onPointerDown(p),
      move: (p) => this.onPointerMove(p),
      up: () => this.onPointerUp(),
    });
    const stopCaptures = this.world.onCapture((e) => this.onCapture(e));
    const stopCollisions = this.world.onCollision((e) => this.onCollision(e));

    this.bindKeys();
    this.newMatch(this.layoutId);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      stopCaptures();
      stopCollisions();
      this.pointerInput.destroy();
      this.world.destroy();
    });
  }

  override update(time: number, deltaMs: number): void {
    this.world.advance(deltaMs);
    const dtSec = deltaMs / 1000;
    for (const snapshot of this.world.getMarbles()) {
      this.views.get(snapshot.id)?.sync(snapshot, dtSec);
      this.rollingEffects(snapshot, dtSec);
    }
    this.advancePhase(deltaMs);

    this.aimView.render(this.control.aim);
    this.strikerGuide.render(
      {
        visible: this.phase === 'ready' && this.control.mode !== 'aiming',
        angle: this.control.angle,
        color: this.activePlayer.color,
        sliding: this.control.mode === 'placing',
      },
      time,
    );
  }

  // --- Match flow -----------------------------------------------------------

  private newMatch(layoutId: LayoutId): void {
    this.layoutId = layoutId;
    this.control.cancel();
    this.world.clear();
    for (const view of this.views.values()) view.destroy();
    this.views.clear();
    this.trailDistance.clear();
    this.insideChalk.clear();
    this.strikerAngles.clear();
    this.gaddhaDrops = [];

    const homes = new Map(
      LAYOUTS[layoutId].positions.map((offset, i) => [`target-${i}`, add(TABLE.gaddhaCenter, offset)] as const),
    );
    this.table = new TableKeeper(this.world, {
      strikerId: STRIKER_ID,
      target: TARGET_MARBLE,
      striker: STRIKER_MARBLE,
      homes,
      respotArea: respotArea(),
    });
    // Alternate break: the first shooter swaps every finished match, which evens out
    // the small edge of always facing the fuller table first.
    const order = [PLAYERS[this.firstShooter], PLAYERS[1 - this.firstShooter]].map((p) => p.id);
    this.match = new Match(order, [...homes.keys()], DEFAULT_RULES);
    let n = 0;
    for (const [id, position] of this.table.rack()) this.spawnTargetView(id, position, 150 + n++ * RACK_STAGGER_MS);

    this.hud.hideGameOver();
    this.hud.setScores(this.match.scores, false);
    this.beginTurn();
  }

  /** Puts the active player's striker on the ring and hands them control. */
  private beginTurn(): void {
    const player = this.activePlayer;
    this.control.setAngle(this.strikerAngles.get(player.id) ?? PLACEMENT.startAngle);
    const position = this.control.strikerPosition;

    if (this.world.hasMarble(STRIKER_ID)) {
      this.world.placeMarble(STRIKER_ID, position);
    } else {
      this.world.addMarble({ id: STRIKER_ID, position, ...STRIKER_MARBLE });
    }
    let striker = this.views.get(STRIKER_ID);
    if (!striker) {
      striker = new MarbleView(this, this.viewport, TEX.striker(player.id), STRIKER_MARBLE.radius);
      this.views.set(STRIKER_ID, striker);
    }
    striker.reset();
    striker.setTexture(TEX.striker(player.id));
    striker.setPosition(position);

    this.phase = 'ready';
    // Hot-seat play: make the hand-over obvious so the right person picks up the device.
    let banner = `${player.name}'s turn`;
    if (this.match.isReplyShot) banner = `${player.name}'s reply shot`;
    else if (this.match.isSuddenDeath) banner = `Sudden death · ${player.name}`;
    this.hud.showBanner(banner, player.color, this.match.isReplyShot ? 900 : 450);
    this.hud.setActive(player.id);
    this.hud.setStatus(this.statusLine());
    this.hud.setHint(
      this.match.isReplyShot
        ? `${this.opponentOf(player.id).name} reached ${this.match.rules.winningScore} — one shot to catch up!`
        : 'Pull back from your striker and release to shoot  ·  Drag along the ring to move it',
    );
  }

  private fireShot(aim: AimResult): void {
    const shot: ShotCommand = {
      marbleId: STRIKER_ID,
      origin: this.control.strikerPosition,
      direction: aim.direction,
      power: aim.power,
    };
    this.match.startShot();
    this.gaddhaDrops = [];
    this.world.launchMarble(shot.marbleId, launchVelocity(shot, SHOT));
    this.fx.launch(this.viewport.toScreen(shot.origin));
    this.phase = 'rolling';
    this.hud.setHint('');
  }

  private advancePhase(deltaMs: number): void {
    switch (this.phase) {
      case 'rolling':
        if (this.world.isAtRest()) {
          this.phase = 'settling';
          this.phaseTimerMs = SETTLE_MS;
        }
        break;
      case 'settling':
        if (!this.world.isAtRest()) {
          this.phase = 'rolling'; // something tipped into the gaddha after stopping
        } else if ((this.phaseTimerMs -= deltaMs) <= 0) {
          this.resolveShot();
        }
        break;
      case 'resolving':
        if ((this.phaseTimerMs -= deltaMs) <= 0) {
          if (this.match.result) this.showGameOver(this.match.result);
          else this.beginTurn();
        }
        break;
      case 'ready':
      case 'over':
        break;
    }
  }

  private resolveShot(): void {
    const resting = this.world.getMarbles().map(({ id, position }) => ({ id, position }));
    const outcome = judgeShot(
      { strikerId: STRIKER_ID, gaddhaDrops: this.gaddhaDrops, resting },
      CHALK_CIRCLE,
      this.match.targetsInPlay,
    );
    const report = this.match.endShot(outcome);
    const changes = this.table.applyReport(report);
    this.showShotResult(report, changes, new Map(resting.map((m) => [m.id, m.position])));

    this.hud.setScores(report.scores, true);
    this.hud.setStatus(this.statusLine());
    this.phase = 'resolving';
    const eventful = report.events.length > 0 || report.foul || report.reracked;
    this.phaseTimerMs = eventful ? RESOLVE_MS : RESOLVE_MS / 3;
    if (report.reracked) this.phaseTimerMs += RERACK_EXTRA_MS;
  }

  private showShotResult(report: ShotReport, changes: TableChanges, restingAt: ReadonlyMap<string, Vec2>): void {
    const shooter = this.profile(report.playerId);
    report.events.forEach((event, i) => {
      const at = event.kind === 'gaddha' ? TABLE.gaddhaCenter : (restingAt.get(event.marbleId) ?? TABLE.gaddhaCenter);
      const view = this.views.get(event.marbleId);
      const returnedTo = changes.returned.get(event.marbleId);
      if (returnedTo) {
        // Foul: the marble goes back into the circle.
        view?.reappear(returnedTo, 550 + i * 120);
      } else {
        this.views.delete(event.marbleId);
        if (event.kind === 'knockout') view?.collect();
        // Gaddha marbles already sank when they dropped; just clean the view up later.
        this.time.delayedCall(700, () => view?.destroy());
      }

      const label = event.voided ? '✗' : `+${event.points}`;
      let color = event.kind === 'gaddha' ? '#ffd166' : '#fff8ec';
      if (event.voided) color = '#bdb3a6';
      popText(this, this.viewport.toScreen(at), label, color, i * 120);
    });

    if (changes.strikerLifted) this.views.get(STRIKER_ID)?.collect();
    let n = 0;
    for (const [id, position] of changes.racked) {
      this.spawnTargetView(id, position, RERACK_DELAY_MS + n++ * 90);
    }

    if (report.foul) {
      const text = changes.returned.size > 0 ? 'Foul! The marbles go back' : 'Foul! Striker in the gaddha';
      this.hud.showBanner(text, 0xef4444, 900);
    } else if (report.result) {
      // The game-over panel follows; no banner needed.
    } else if (report.reracked) {
      this.hud.showBanner('Level with no marbles left — re-rack!', 0xfacc15, 1100);
    } else if (report.suddenDeathStarted) {
      this.hud.showBanner('Level! Sudden death', 0xfacc15, 900);
    } else if (report.events.some((e) => e.kind === 'gaddha')) {
      this.hud.showBanner(`Gaddha! +${report.points}`, shooter.color);
    }
    // The next player's banner appears in beginTurn(), after the popups have been read.
  }

  private showGameOver(result: MatchResult): void {
    this.phase = 'over';
    this.firstShooter = 1 - this.firstShooter; // the other player breaks next match
    this.overSinceMs = this.time.now;
    this.control.cancel();
    this.hud.setActive(null);
    this.hud.setHint('');
    this.hud.setStatus(this.statusLine());

    const [a, b] = PLAYERS;
    const winner = result.winnerId ? this.profile(result.winnerId) : null;
    this.hud.showGameOver({
      title: winner ? `${winner.name} wins!` : "It's a draw!",
      color: winner?.color ?? 0xf3d9a4,
      scoreLine: `${a.name}  ${result.scores[a.id]} – ${result.scores[b.id]}  ${b.name}`,
      reason: this.describeResult(result),
      prompt: `Tap or press R to play again  ·  ${PLAYERS[this.firstShooter].name} breaks`,
    });
  }

  private describeResult(result: MatchResult): string {
    const { winningScore, sharedShots } = this.match.rules;
    switch (result.reason) {
      case 'winning-score':
        return `Reached ${winningScore} points`;
      case 'targets-cleared':
        return result.winnerId ? 'All marbles cleared — highest score wins' : 'All marbles cleared with the scores level';
      case 'shots-exhausted':
        return result.winnerId ? `Most points after ${sharedShots} shots` : `Level after ${sharedShots} shots`;
      case 'sudden-death':
        return 'Won in sudden death';
    }
  }

  private statusLine(): string {
    const m = this.match;
    const left = m.targetsInPlay.length;
    const marbles = `${left} ${left === 1 ? 'marble' : 'marbles'} left`;
    if (m.phase === 'finished') return `Match over  ·  ${marbles}`;
    if (m.isSuddenDeath) return `Sudden death  ·  ${marbles}`;
    if (m.isReplyShot) return `Reply shot  ·  ${marbles}`;
    const shotNumber = m.rules.sharedShots - m.shotsRemaining + 1;
    return `Shot ${shotNumber} of ${m.rules.sharedShots}  ·  ${marbles}  ·  ${LAYOUTS[this.layoutId].name}`;
  }

  // --- Physics events -------------------------------------------------------

  private onCapture(event: CaptureEvent): void {
    this.gaddhaDrops.push(event.marbleId);
    this.views.get(event.marbleId)?.sinkInto(TABLE.gaddhaCenter);
    this.fx.gaddhaPuff(this.viewport.toScreen(TABLE.gaddhaCenter));
  }

  /** Glass clacking on glass, or a marble bumping the soil ridge. */
  private onCollision(event: CollisionEvent): void {
    if (event.impactSpeed < FX.minImpactSpeed) return;
    const strength = event.impactSpeed / FX.fullImpactSpeed;
    const a = this.world.getMarble(event.marbleA);
    if (!a) return;
    if (event.marbleB === null) {
      this.fx.ridgeBump(this.viewport.toScreen(a.position), strength);
      return;
    }
    const b = this.world.getMarble(event.marbleB);
    if (!b) return;
    const contact = { x: (a.position.x + b.position.x) / 2, z: (a.position.z + b.position.z) / 2 };
    this.fx.impact(this.viewport.toScreen(contact), strength);
  }

  /** Dust behind fast marbles, and chalk dust where a marble crosses the chalk line. */
  private rollingEffects(m: MarbleSnapshot, dtSec: number): void {
    const inside = distance(m.position, CHALK_CIRCLE.center) <= CHALK_CIRCLE.radius;
    const wasInside = this.insideChalk.get(m.id);
    this.insideChalk.set(m.id, inside);
    if (wasInside !== undefined && wasInside !== inside && m.speed > 0) {
      this.fx.chalkPuff(this.viewport.toScreen(m.position));
    }

    if (m.speed < FX.trailSpeed) {
      this.trailDistance.delete(m.id);
      return;
    }
    const rolled = (this.trailDistance.get(m.id) ?? 0) + m.speed * dtSec;
    if (rolled >= FX.trailSpacing) {
      this.fx.trailAt(this.viewport.toScreen(m.position));
      this.trailDistance.set(m.id, 0);
    } else {
      this.trailDistance.set(m.id, rolled);
    }
  }

  // --- Input ----------------------------------------------------------------

  private onPointerDown(point: Vec2): void {
    if (this.phase === 'over') {
      if (this.time.now - this.overSinceMs > GAME_OVER_TAP_DELAY_MS) this.newMatch(this.layoutId);
      return;
    }
    if (this.phase !== 'ready') return;
    if (this.control.press(point) === 'placing') this.placeStriker();
  }

  private onPointerMove(point: Vec2): void {
    if (this.phase !== 'ready') return;
    this.control.move(point);
    if (this.control.mode === 'placing') this.placeStriker();
  }

  private onPointerUp(): void {
    if (this.phase !== 'ready') {
      this.control.cancel();
      return;
    }
    const aim = this.control.release();
    if (aim) this.fireShot(aim);
  }

  private bindKeys(): void {
    const keyboard = this.input.keyboard;
    if (!keyboard) return;
    keyboard.on('keydown-R', () => this.newMatch(this.layoutId));
    LAYOUT_ORDER.forEach((id, i) => {
      keyboard.on(`keydown-${['ONE', 'TWO', 'THREE'][i]}`, () => this.newMatch(id));
    });
    keyboard.on('keydown-ESC', () => this.control.cancel());
    keyboard.on('keydown-F', () => this.scale.toggleFullscreen());
    // Left/right slide the striker around the ring (left is clockwise on screen,
    // which moves it left while it sits on the near side).
    const nudge = (steps: number) => {
      if (this.phase !== 'ready' || this.control.mode !== 'idle') return;
      this.control.nudge(steps);
      this.placeStriker();
    };
    keyboard.on('keydown-LEFT', () => nudge(1));
    keyboard.on('keydown-RIGHT', () => nudge(-1));
    keyboard.on('keydown-A', () => nudge(1));
    keyboard.on('keydown-D', () => nudge(-1));
  }

  // --- Helpers --------------------------------------------------------------

  private placeStriker(): void {
    this.world.placeMarble(STRIKER_ID, this.control.strikerPosition);
    this.strikerAngles.set(this.match.activePlayerId, this.control.angle);
  }

  /** Creates the view for a target marble the TableKeeper has placed (optionally popping in later). */
  private spawnTargetView(id: string, position: Vec2, appearAfterMs?: number): void {
    const index = this.match.allTargets.indexOf(id);
    const view = new MarbleView(this, this.viewport, TEX.target(index), TARGET_MARBLE.radius);
    if (appearAfterMs === undefined) view.setPosition(position);
    else view.reappear(position, appearAfterMs);
    this.views.set(id, view);
  }

  private get activePlayer(): PlayerProfile {
    return this.profile(this.match.activePlayerId);
  }

  private opponentOf(id: PlayerId): PlayerProfile {
    return this.profile(this.match.players.find((p) => p !== id) ?? id);
  }

  private profile(id: PlayerId): PlayerProfile {
    const player = PLAYERS.find((p) => p.id === id);
    if (!player) throw new Error(`Unknown player "${id}"`);
    return player;
  }
}
