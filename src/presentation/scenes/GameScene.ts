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
  VIEW,
} from '../../config/gameConfig';
import { LAYOUTS } from '../../config/layouts';
import { angleAround, type Circle } from '../../core/geometry';
import { Match, type MatchResult, type ShotReport } from '../../core/Match';
import { DEFAULT_RULES } from '../../core/MatchRules';
import { judgeShot } from '../../core/ShotJudge';
import { launchVelocity } from '../../core/shot';
import { strikerStartAfterRest, type StrikerStart } from '../../core/strikerStart';
import type { PlayerId, PlayerProfile, ShotCommand } from '../../core/types';
import { add, distance, type Vec2 } from '../../core/vec2';
import type { AimResult } from '../../input/AimModel';
import { PointerInput } from '../../input/PointerInput';
import { StrikerControl } from '../../input/StrikerControl';
import { MatterPhysicsWorld } from '../../simulation/MatterPhysicsWorld';
import type { CaptureEvent, CollisionEvent, MarbleSnapshot, PhysicsWorld } from '../../simulation/PhysicsWorld';
import { TableKeeper, type TableChanges } from '../../simulation/TableKeeper';
import { OUTER_GROUND } from '../art/courtyardPainter';
import { bowlSlot } from '../bowl';
import { isCoarsePointer } from '../display';
import {
  closeFraming,
  computeFraming,
  rectAround,
  unionRect,
  wholeFraming,
  type CameraMode,
  type Framing,
} from '../framing';
import { prefersReducedMotion } from '../motion';
import type { GameControls, GameUiPort, HintItem, MatchSetup, StatusText } from '../GameUiPort';
import { createViewport, TEX } from '../textures';
import type { Viewport } from '../Viewport';
import { AimGuideView } from '../views/AimGuideView';
import { popText } from '../views/effects';
import { EnvironmentView } from '../views/EnvironmentView';
import { FxView } from '../views/FxView';
import { rollingLevel } from '../../audio/mixing';
import { SILENT, type SoundCue, type SoundPort } from '../../audio/SoundPort';
import { CoachView } from '../views/CoachView';
import { BOWL_MARBLE_SCALE, MarbleView } from '../views/MarbleView';
import { StrikerGuideView } from '../views/StrikerGuideView';

const STRIKER_ID = 'striker';
/** Pause after everything stops before the shot is judged, so the result is readable. */
const SETTLE_MS = 350;
/** Time to show score popups before the next turn begins. */
const RESOLVE_MS = 950;
/** A re-rack waits for the score popups, then the marbles pop back in one by one. */
const RERACK_DELAY_MS = 700;
const RERACK_EXTRA_MS = 900;
/** Delay between marbles popping into place when a match starts. */
const RACK_STAGGER_MS = 70;
/** On screens where a marble would be smaller than this (CSS px), the camera zooms in on the play area. */
const MIN_MARBLE_CSS_PX = 15;

/** Camera views (see framing.ts). */
const CAMERA = {
  /** The close-up is this much closer than the automatic view... */
  closeFactor: 1.8,
  /** ...but never so close that a marble is bigger than this on screen (CSS px). */
  maxMarbleCss: 64,
  /** While aiming, the close-up looks from the striker this far towards the gaddha. */
  aimLookAhead: 0.4,
  /** How quickly the camera glides to a new framing (per second). */
  glideRate: 4.5,
  /** Room kept around marbles the automatic view follows (cm). */
  marbleMargin: 4,
} as const;

/** Marbles in the gaddha bowl lie this far apart (cm), see bowlSlot(). */
const BOWL_SPACING = TARGET_MARBLE.radius * 2 * BOWL_MARBLE_SCALE * 0.94;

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
 * - over:      the match has finished; the UI shows the result
 */
type ScenePhase = 'ready' | 'rolling' | 'settling' | 'resolving' | 'over';

/**
 * A full two-player match on one device. The rules live in core/Match, the
 * HUD and menus behind GameUiPort; this scene connects input, physics, the
 * rules and the views, and frames the camera for the player's screen.
 */
export class GameScene extends Phaser.Scene implements GameControls {
  private viewport!: Viewport;
  private world!: PhysicsWorld;
  private control!: StrikerControl;
  private aimView!: AimGuideView;
  private strikerGuide!: StrikerGuideView;
  private fx!: FxView;
  private pointerInput!: PointerInput;
  private readonly views = new Map<string, MarbleView>();
  /** Per-marble effect bookkeeping: distance rolled since the last trail puff, and inside/outside the chalk. */
  private readonly trailDistance = new Map<string, number>();
  private readonly insideChalk = new Map<string, boolean>();

  private setup: MatchSetup = { names: [PLAYERS[0].name, PLAYERS[1].name], layoutId: 'classic' };
  private players: readonly PlayerProfile[] = PLAYERS;
  private match!: Match;
  private table!: TableKeeper;
  /** Index into `players` of who breaks (shoots first) in the next match. */
  private firstShooter = 0;
  private phase: ScenePhase = 'ready';
  private phaseTimerMs = 0;
  /** Marbles that fell into the gaddha during the current shot. */
  private gaddhaDrops: string[] = [];
  /** Where each player shoots from next: free on the ring, or where their striker stopped. */
  private readonly strikerStarts = new Map<PlayerId, StrikerStart>();
  /** Where the current shot was fired from. */
  private shotOrigin: Vec2 = TABLE.gaddhaCenter;
  /** The waiting player's striker, shown faded where they will shoot from. */
  private parkedStriker!: MarbleView;
  /** Marbles lying in the gaddha bowl, by slot (null = free slot). */
  private bowlSlots: (string | null)[] = [];
  /** Views of target marbles that ended in the bowl and stay there until a re-rack. */
  private readonly bowlViews = new Map<string, MarbleView>();

  /** Ghost-finger demo of how to shoot, shown to new players until their first shot. */
  private coach!: CoachView;
  private coachEnabled = false;

  private cameraMode: CameraMode = 'auto';
  /** The framing the camera shows now; it glides towards the wanted one. */
  private cameraNow: Framing | null = null;
  /** Last point the close-up camera looked at. */
  private cameraFocus: { x: number; y: number } | null = null;
  private readonly reducedMotion = prefersReducedMotion();

  constructor(
    private readonly ui: GameUiPort,
    private readonly sfx: SoundPort = SILENT,
  ) {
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

    this.cameras.main.setBackgroundColor(OUTER_GROUND);
    new EnvironmentView(this);
    this.fx = new FxView(this);
    this.strikerGuide = new StrikerGuideView(this, this.viewport, SHOOTING_RING, STRIKER_MARBLE.radius);
    this.aimView = new AimGuideView(this, this.viewport, STRIKER_MARBLE.radius);
    this.parkedStriker = new MarbleView(this, this.viewport, TEX.striker(PLAYERS[0].id), STRIKER_MARBLE.radius);
    this.parkedStriker.hide();
    this.coach = new CoachView(this, this.viewport);
    this.pointerInput = new PointerInput(this, this.viewport, {
      down: (p) => this.onPointerDown(p),
      move: (p) => this.onPointerMove(p),
      up: () => this.onPointerUp(),
    });
    const stopCaptures = this.world.onCapture((e) => this.onCapture(e));
    const stopCollisions = this.world.onCollision((e) => this.onCollision(e));
    const onResize = () => this.refreshFraming();
    this.scale.on(Phaser.Scale.Events.RESIZE, onResize);

    this.bindKeys();
    this.newMatch();
    this.refreshFraming();

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      stopCaptures();
      stopCollisions();
      this.scale.off(Phaser.Scale.Events.RESIZE, onResize);
      this.pointerInput.destroy();
      this.world.destroy();
    });
    // Hand control to the UI after the first frame, once the scene is fully running.
    this.events.once(Phaser.Scenes.Events.POST_UPDATE, () => this.ui.sceneReady(this));
  }

  override update(time: number, deltaMs: number): void {
    this.world.advance(deltaMs);
    const dtSec = deltaMs / 1000;
    for (const snapshot of this.world.getMarbles()) {
      this.views.get(snapshot.id)?.sync(snapshot, dtSec);
      this.rollingEffects(snapshot, dtSec);
    }
    this.advancePhase(deltaMs);
    const moving = this.phase === 'rolling' || this.phase === 'settling';
    this.sfx.setRolling(moving ? rollingLevel(this.world.getMarbles().map((m) => m.speed)) : 0);
    this.updateCamera(deltaMs, false);

    this.aimView.render(this.control.aim);
    const showCoach = this.coachEnabled && this.phase === 'ready' && this.control.mode === 'idle';
    this.coach.render(
      showCoach ? { striker: this.control.strikerPosition, target: TABLE.gaddhaCenter } : null,
      time,
    );
    this.strikerGuide.render(
      {
        visible: this.phase === 'ready' && this.control.mode !== 'aiming',
        position: this.control.strikerPosition,
        canSlide: this.control.canPlace,
        angle: this.control.angle,
        color: this.activePlayer.color,
        sliding: this.control.mode === 'placing',
      },
      time,
    );
  }

  // --- GameControls: commands from the UI -----------------------------------

  startMatch(setup: MatchSetup): void {
    this.setup = setup;
    this.players = PLAYERS.map((p, i) => ({ ...p, name: setup.names[i] }));
    this.firstShooter = 0;
    this.newMatch();
  }

  restartMatch(): void {
    this.newMatch();
  }

  playAgain(): void {
    this.newMatch(); // the break already alternated when the last match ended
  }

  setPaused(paused: boolean): void {
    if (paused) {
      this.control.cancel();
      if (this.scene.isActive()) this.scene.pause();
    } else if (this.scene.isPaused()) {
      this.scene.resume();
    }
  }

  /** Re-fits the camera at once, e.g. after the screen or the HUD changed size. */
  refreshFraming(): void {
    this.updateCamera(0, true);
  }

  setCoach(enabled: boolean): void {
    this.coachEnabled = enabled;
  }

  setCameraMode(mode: CameraMode): void {
    this.cameraMode = mode;
    this.cameraFocus = null;
  }

  // --- Camera ---------------------------------------------------------------

  /**
   * Works out the framing the current view wants and glides the camera towards
   * it. The camera holds still while the player is dragging, so the pull they
   * are making never shifts under their finger.
   */
  private updateCamera(deltaMs: number, snap: boolean): void {
    if (!snap && this.control.mode !== 'idle') return;
    const renderScale = 1 / this.scale.zoom;
    const screen = { width: this.scale.width / renderScale, height: this.scale.height / renderScale };
    const want = this.wantedFraming(screen);

    const now = this.cameraNow;
    if (snap || !now || this.reducedMotion) {
      this.cameraNow = want;
    } else {
      const k = 1 - Math.exp((-CAMERA.glideRate * deltaMs) / 1000);
      this.cameraNow = {
        mode: want.mode,
        zoom: Math.exp(Math.log(now.zoom) + (Math.log(want.zoom) - Math.log(now.zoom)) * k),
        center: {
          x: now.center.x + (want.center.x - now.center.x) * k,
          y: now.center.y + (want.center.y - now.center.y) * k,
        },
      };
    }
    const camera = this.cameras.main;
    camera.setSize(this.scale.width, this.scale.height);
    camera.setZoom(this.cameraNow.zoom * renderScale);
    camera.centerOn(this.cameraNow.center.x, this.cameraNow.center.y);
  }

  private wantedFraming(screen: { width: number; height: number }): Framing {
    const design = { width: VIEW.designWidth, height: VIEW.designHeight };
    if (this.cameraMode === 'whole') return wholeFraming(screen, design);

    const vp = this.viewport;
    const insets = this.ui.reservedInsets();
    const marbleDiameter = vp.px(TARGET_MARBLE.radius * 2);
    const ring = rectAround(vp.toScreen(TABLE.gaddhaCenter), vp.px(TABLE.shootingRingRadius + STRIKER_MARBLE.radius + 2.5));
    const fit = (playArea: typeof ring) =>
      computeFraming({ screen, design, playArea, insets, marbleDiameter, minMarbleCss: MIN_MARBLE_CSS_PX });

    if (this.cameraMode === 'close') {
      this.cameraFocus = this.closeFocus() ?? this.cameraFocus ?? vp.toScreen(TABLE.gaddhaCenter);
      return closeFraming({
        screen,
        design,
        insets,
        baseZoom: fit(ring).zoom,
        factor: CAMERA.closeFactor,
        maxZoom: CAMERA.maxMarbleCss / marbleDiameter,
        focus: this.cameraFocus,
      });
    }

    // Auto: the play area, grown to take in the striker wherever it lies and any
    // marble rolling out of it, so nothing important leaves the screen.
    let area = ring;
    const margin = vp.px(STRIKER_MARBLE.radius + CAMERA.marbleMargin);
    if (this.phase === 'ready') {
      area = unionRect(area, rectAround(vp.toScreen(this.control.strikerPosition), margin));
    } else if (this.phase === 'rolling' || this.phase === 'settling') {
      for (const m of this.world.getMarbles()) area = unionRect(area, rectAround(vp.toScreen(m.position), margin));
    }
    return fit(area);
  }

  /** What the close-up looks at: ahead of the striker while aiming, the moving marbles during a shot. */
  private closeFocus(): { x: number; y: number } | null {
    const vp = this.viewport;
    if (this.phase === 'ready') {
      const s = this.control.strikerPosition;
      const g = TABLE.gaddhaCenter;
      const t = CAMERA.aimLookAhead;
      return vp.toScreen({ x: s.x + (g.x - s.x) * t, z: s.z + (g.z - s.z) * t });
    }
    if (this.phase !== 'rolling') return null;
    let weight = 0;
    let x = 0;
    let z = 0;
    for (const m of this.world.getMarbles()) {
      if (m.speed <= 0) continue;
      weight += m.speed;
      x += m.position.x * m.speed;
      z += m.position.z * m.speed;
    }
    return weight > 0 ? vp.toScreen({ x: x / weight, z: z / weight }) : null;
  }

  // --- Match flow -----------------------------------------------------------

  private newMatch(): void {
    this.control.cancel();
    this.world.clear();
    for (const view of this.views.values()) view.destroy();
    this.views.clear();
    for (const view of this.bowlViews.values()) view.destroy();
    this.bowlViews.clear();
    this.bowlSlots = [];
    this.parkedStriker.hide();
    this.trailDistance.clear();
    this.insideChalk.clear();
    this.strikerStarts.clear();
    this.gaddhaDrops = [];

    const homes = new Map(
      LAYOUTS[this.setup.layoutId].positions.map(
        (offset, i) => [`target-${i}`, add(TABLE.gaddhaCenter, offset)] as const,
      ),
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
    const order = [this.players[this.firstShooter], this.players[1 - this.firstShooter]].map((p) => p.id);
    this.match = new Match(order, [...homes.keys()], DEFAULT_RULES);
    let n = 0;
    for (const [id, position] of this.table.rack()) this.spawnTargetView(id, position, 150 + n++ * RACK_STAGGER_MS);

    this.ui.hideGameOver();
    this.ui.setPlayers(this.players);
    this.ui.setScores(this.match.scores, false);
    this.beginTurn();
  }

  /** Puts the active player's striker where they shoot from and hands them control. */
  private beginTurn(): void {
    const player = this.activePlayer;
    this.control.setStart(this.strikerStarts.get(player.id) ?? { kind: 'ring', angle: PLACEMENT.startAngle });
    const position = this.control.strikerPosition;
    this.leaveBowl(STRIKER_ID);

    // The other player's striker waits, faded, where they will shoot from next.
    const waiting = this.opponentOf(player.id);
    const waitingStart = this.strikerStarts.get(waiting.id);
    if (waitingStart?.kind === 'spot') this.parkedStriker.showParked(waitingStart.position, TEX.striker(waiting.id));
    else this.parkedStriker.hide();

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
    this.ui.showBanner(banner, player.color, this.match.isReplyShot ? 900 : 450);
    this.ui.setActive(player.id);
    this.sfx.play('turn', { delay: 0.05 });
    this.ui.setStatus(this.statusText());
    this.ui.setHint(this.turnHint(player));
  }

  /** What the player can do this turn, as icon + short text pairs. */
  private turnHint(player: PlayerProfile): HintItem[] {
    const items: HintItem[] = [];
    if (this.match.isReplyShot) {
      const leader = this.opponentOf(player.id).name;
      items.push({ icon: 'star', text: `${leader} reached ${this.match.rules.winningScore} — one shot to catch up!` });
    }
    items.push({ icon: 'pull', text: isCoarsePointer() ? 'Drag back, let go' : 'Drag back, release' });
    if (this.control.canPlace) {
      items.push({ icon: 'slide', text: 'Slide on the ring to move', keys: ['←', '→'] });
    } else {
      items.push({ icon: 'spot', text: 'Shoot from where it stopped' });
    }
    return items;
  }

  private fireShot(aim: AimResult): void {
    const shot: ShotCommand = {
      marbleId: STRIKER_ID,
      origin: this.control.strikerPosition,
      direction: aim.direction,
      power: aim.power,
    };
    this.shotOrigin = shot.origin;
    this.parkedStriker.hide();
    this.match.startShot();
    this.gaddhaDrops = [];
    this.world.launchMarble(shot.marbleId, launchVelocity(shot, SHOT));
    this.fx.launch(this.viewport.toScreen(shot.origin));
    this.sfx.play('launch', { strength: aim.power });
    this.phase = 'rolling';
    this.ui.setHint([]);
    if (this.coachEnabled) {
      this.coachEnabled = false;
      this.ui.coachDone();
    }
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
    const strikerRest = resting.find((m) => m.id === STRIKER_ID)?.position ?? null;
    this.rememberStrikerStart(report, strikerRest);
    const changes = this.table.applyReport(report);
    this.showShotResult(report, changes, new Map(resting.map((m) => [m.id, m.position])));

    this.ui.setScores(report.scores, true);
    this.ui.setStatus(this.statusText());
    this.phase = 'resolving';
    const eventful = report.events.length > 0 || report.foul || report.reracked;
    this.phaseTimerMs = eventful ? RESOLVE_MS : RESOLVE_MS / 3;
    if (report.reracked) this.phaseTimerMs += RERACK_EXTRA_MS;
  }

  /**
   * The shooter plays their next shot from where their striker stopped (see
   * strikerStartAfterRest). After a foul it goes back on the ring, free to
   * place, at the angle it was shot from; a re-rack puts both strikers back on
   * the ring.
   */
  private rememberStrikerStart(report: ShotReport, strikerRest: Vec2 | null): void {
    if (report.reracked) {
      this.strikerStarts.clear();
      return;
    }
    const start: StrikerStart =
      strikerRest && !report.foul
        ? strikerStartAfterRest(strikerRest, SHOOTING_RING)
        : { kind: 'ring', angle: angleAround(SHOOTING_RING.center, this.shotOrigin) };
    this.strikerStarts.set(report.playerId, start);
  }

  private showShotResult(report: ShotReport, changes: TableChanges, restingAt: ReadonlyMap<string, Vec2>): void {
    const shooter = this.profile(report.playerId);
    report.events.forEach((event, i) => {
      const at = event.kind === 'gaddha' ? TABLE.gaddhaCenter : (restingAt.get(event.marbleId) ?? TABLE.gaddhaCenter);
      const view = this.views.get(event.marbleId);
      const returnedTo = changes.returned.get(event.marbleId);
      if (returnedTo) {
        // Foul: the marble goes back into the circle (out of the bowl, if it fell in).
        this.leaveBowl(event.marbleId);
        view?.reappear(returnedTo, 550 + i * 120);
      } else if (event.kind === 'gaddha') {
        // It stays on show in the bowl until the marbles are re-racked.
        this.views.delete(event.marbleId);
        if (view) this.bowlViews.set(event.marbleId, view);
      } else {
        this.views.delete(event.marbleId);
        view?.collect();
        this.time.delayedCall(700, () => view?.destroy());
      }

      const label = event.voided ? '✗' : `+${event.points}`;
      let color = event.kind === 'gaddha' ? '#ffd166' : '#fff8ec';
      if (event.voided) color = '#bdb3a6';
      popText(this, this.viewport.toScreen(at), label, color, i * 120);
      let cue: SoundCue = event.kind === 'gaddha' ? 'bigScore' : 'score';
      if (event.voided) cue = 'void';
      this.sfx.play(cue, { delay: 0.05 + i * 0.12 });
    });

    if (changes.strikerLifted) this.views.get(STRIKER_ID)?.collect();
    if (changes.racked.size > 0) this.emptyBowl();
    let n = 0;
    for (const [id, position] of changes.racked) {
      this.spawnTargetView(id, position, RERACK_DELAY_MS + n++ * 90);
    }

    if (changes.racked.size > 0) this.sfx.play('rerack', { delay: RERACK_DELAY_MS / 1000 });
    if (report.foul) {
      this.sfx.play('foul');
      const text = changes.returned.size > 0 ? 'Foul! The marbles go back' : 'Foul! Striker in the gaddha';
      this.ui.showBanner(text, 0xef4444, 900);
    } else if (report.result) {
      // The game-over screen follows; no banner needed.
    } else if (report.reracked) {
      this.ui.showBanner('Level with no marbles left — re-rack!', 0xfacc15, 1100);
    } else if (report.suddenDeathStarted) {
      this.ui.showBanner('Level! Sudden death', 0xfacc15, 900);
    } else if (report.events.some((e) => e.kind === 'gaddha')) {
      this.ui.showBanner(`Gaddha! +${report.points}`, shooter.color);
    } else if (report.points > 0) {
      this.ui.announce(`${shooter.name} scores ${report.points}.`);
    }
    // The next player's banner appears in beginTurn(), after the popups have been read.
  }

  private showGameOver(result: MatchResult): void {
    this.phase = 'over';
    this.firstShooter = 1 - this.firstShooter; // the other player breaks next match
    this.control.cancel();
    this.ui.setActive(null);
    this.ui.setHint([]);
    this.ui.setStatus(this.statusText());

    const [a, b] = this.players;
    const winner = result.winnerId ? this.profile(result.winnerId) : null;
    this.sfx.play(winner ? 'win' : 'draw', { delay: 0.1 });
    this.ui.showGameOver({
      title: winner ? `${winner.name} wins!` : "It's a draw!",
      color: winner?.color ?? 0xf3d9a4,
      scoreLine: `${a.name} ${result.scores[a.id]} – ${result.scores[b.id]} ${b.name}`,
      reason: this.describeResult(result),
      nextBreaker: this.players[this.firstShooter].name,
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

  private statusText(): StatusText {
    const m = this.match;
    const left = m.targetsInPlay.length;
    const detail = `${left} ${left === 1 ? 'marble' : 'marbles'} left · ${LAYOUTS[this.setup.layoutId].name}`;
    if (m.phase === 'finished') return { main: 'Match over', detail };
    if (m.isSuddenDeath) return { main: 'Sudden death', detail };
    if (m.isReplyShot) return { main: 'Reply shot', detail };
    const shotNumber = m.rules.sharedShots - m.shotsRemaining + 1;
    return { main: `Shot ${shotNumber} of ${m.rules.sharedShots}`, detail };
  }

  // --- Physics events -------------------------------------------------------

  private onCapture(event: CaptureEvent): void {
    this.gaddhaDrops.push(event.marbleId);
    let slot = this.bowlSlots.indexOf(null);
    if (slot < 0) slot = this.bowlSlots.push(null) - 1;
    this.bowlSlots[slot] = event.marbleId;
    this.views.get(event.marbleId)?.dropIntoBowl(bowlSlot(TABLE.gaddhaCenter, slot, BOWL_SPACING), slot);
    this.fx.gaddhaPuff(this.viewport.toScreen(TABLE.gaddhaCenter));
    this.sfx.play('gaddha');
  }

  /** Frees a marble's place in the bowl (it was returned, or it is the striker coming out). */
  private leaveBowl(id: string): void {
    const slot = this.bowlSlots.indexOf(id);
    if (slot >= 0) this.bowlSlots[slot] = null;
  }

  /** Lifts every marble out of the bowl, for a re-rack. */
  private emptyBowl(): void {
    for (const view of this.bowlViews.values()) {
      view.collect();
      this.time.delayedCall(700, () => view.destroy());
    }
    this.bowlViews.clear();
    this.bowlSlots = this.bowlSlots.map((id) => (id === STRIKER_ID ? id : null));
  }

  /** Glass clacking on glass, or a marble bumping the soil ridge. */
  private onCollision(event: CollisionEvent): void {
    if (event.impactSpeed < FX.minImpactSpeed) return;
    const strength = event.impactSpeed / FX.fullImpactSpeed;
    const a = this.world.getMarble(event.marbleA);
    if (!a) return;
    if (event.marbleB === null) {
      this.fx.ridgeBump(this.viewport.toScreen(a.position), strength);
      this.sfx.play('bump', { strength });
      return;
    }
    const b = this.world.getMarble(event.marbleB);
    if (!b) return;
    const contact = { x: (a.position.x + b.position.x) / 2, z: (a.position.z + b.position.z) / 2 };
    this.fx.impact(this.viewport.toScreen(contact), strength);
    this.sfx.play('clack', { strength });
  }

  /** Dust behind fast marbles, and chalk dust where a marble crosses the chalk line. */
  private rollingEffects(m: MarbleSnapshot, dtSec: number): void {
    const inside = distance(m.position, CHALK_CIRCLE.center) <= CHALK_CIRCLE.radius;
    const wasInside = this.insideChalk.get(m.id);
    this.insideChalk.set(m.id, inside);
    if (wasInside !== undefined && wasInside !== inside && m.speed > 0) {
      this.fx.chalkPuff(this.viewport.toScreen(m.position));
      this.sfx.play('chalk', { strength: m.speed / FX.fullImpactSpeed });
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

  /**
   * Keyboard shortcuts. They only fire while this scene runs; whenever a menu
   * is open the scene is paused, so typing a name can never trigger them.
   */
  private bindKeys(): void {
    const keyboard = this.input.keyboard;
    if (!keyboard) return;
    keyboard.on('keydown-R', () => (this.phase === 'over' ? this.playAgain() : this.restartMatch()));
    keyboard.on('keydown-ESC', () => {
      if (this.control.mode !== 'idle') this.control.cancel();
      else if (this.phase !== 'over') this.ui.openMenu();
    });
    keyboard.on('keydown-F', () => this.scale.toggleFullscreen());
    keyboard.on('keydown-C', () => this.ui.cycleCameraView());
    keyboard.on('keydown-H', () => this.ui.openHelp());
    keyboard.on('keydown-M', () => this.ui.toggleSound());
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
    this.strikerStarts.set(this.match.activePlayerId, { kind: 'ring', angle: this.control.angle });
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
    const player = this.players.find((p) => p.id === id);
    if (!player) throw new Error(`Unknown player "${id}"`);
    return player;
  }
}
