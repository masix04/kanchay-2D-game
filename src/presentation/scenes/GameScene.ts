import Phaser from 'phaser';
import { ShotPlanner, type PlannedShot } from '../../ai/ShotPlanner';
import { spotsBesideMarbles } from '../../ai/strikerSpots';
import { COMPUTER_NAME, COMPUTER_SKILLS, type ComputerLevel } from '../../config/computer';
import {
  AIM,
  gaddhaHole,
  handSpanPlacement,
  nearPlacement,
  PHYSICS,
  PLACEMENT,
  PLAYERS,
  respotArea,
  SHOT,
  strikerArea,
  TABLE,
  TARGET_MARBLE,
  VIEW,
} from '../../config/gameConfig';
import { GROUNDS } from '../../config/grounds';
import { LAYOUTS } from '../../config/layouts';
import { STRIKERS, type StrikerType } from '../../config/strikers';
import { Match, type MatchResult, type ShotReport } from '../../core/Match';
import { DEFAULT_RULES } from '../../core/MatchRules';
import type { Obstacle } from '../../core/obstacles';
import { findFreeSpot } from '../../core/respot';
import { judgeShot } from '../../core/ShotJudge';
import { launchVelocity, type ShotTuning } from '../../core/shot';
import {
  aroundMarble,
  besideNextMarble,
  placeNearMarble,
  pointOnLine,
  type NearPlacement,
} from '../../core/strikerStart';
import type { PlayerId, PlayerProfile, ShotCommand } from '../../core/types';
import { add, distance, scale, sub, type Vec2 } from '../../core/vec2';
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
import { createViewport, strikerTexture, TEX } from '../textures';
import type { Viewport } from '../Viewport';
import { AimGuideView } from '../views/AimGuideView';
import { popText } from '../views/effects';
import { EnvironmentView } from '../views/EnvironmentView';
import { FxView } from '../views/FxView';
import { rollingLevel } from '../../audio/mixing';
import { SILENT, type SoundPort } from '../../audio/SoundPort';
import { CoachView } from '../views/CoachView';
import { BOWL_MARBLE_SCALE, MarbleView } from '../views/MarbleView';
import { ObstacleView } from '../views/ObstacleView';
import { roundNearest, StrikerGuideView } from '../views/StrikerGuideView';

const STRIKER_ID = 'striker';
/** Pause after everything stops before the shot is judged, so the result is readable. */
const SETTLE_MS = 350;
/** Time to show score popups before the next turn begins. */
const RESOLVE_MS = 950;
/** A re-rack waits for the score popups, then the marbles pop back in one by one. */
const RERACK_DELAY_MS = 700;
const RERACK_EXTRA_MS = 900;
/** Mid-match, a second R within this time (ms) restarts the match. */
const RESTART_CONFIRM_MS = 2200;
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

/** How the computer takes its turn. */
const COMPUTER = {
  /** Time spent working out a shot per frame (ms), so the screen stays smooth. */
  frameBudgetMs: 10,
  /** It never shoots sooner than this after its turn starts, so people can follow. */
  minThinkMs: 700,
  /** How long it takes to draw back, and how long it holds before letting go. */
  drawMs: 650,
  holdMs: 250,
  /** Places along the throwing line it considers. */
  lineSpots: [-20, -10, 0, 10, 20],
} as const;

/** The part of the ground the automatic view always shows: the marbles' start and the throwing line (cm). */
const PLAY_AREA = { halfWidth: 33, farZ: -24, nearZ: TABLE.throwingLine.z + 1, margin: 3 } as const;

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

/**
 * - ready:     the active player may slide the striker and aim (or the computer is thinking)
 * - rolling:   marbles are moving
 * - settling:  everything stopped; short pause before judging
 * - resolving: scores shown; next turn starts when the timer ends
 * - over:      the match has finished; the UI shows the result
 */
type ScenePhase = 'ready' | 'rolling' | 'settling' | 'resolving' | 'over';

/** The computer's turn: first it thinks, then it draws the striker back and lets go. */
interface ComputerTurn {
  readonly planner: ShotPlanner;
  shot: PlannedShot | null;
  thinkMs: number;
  aimMs: number;
}

/**
 * A full match on one device, against a friend or the computer. The rules live in core/Match, the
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
  /** Per-marble effect bookkeeping: distance rolled since the last trail puff. */
  private readonly trailDistance = new Map<string, number>();
  private obstacleView!: ObstacleView;
  private computer: ComputerTurn | null = null;

  private setup: MatchSetup = {
    names: [PLAYERS[0].name, PLAYERS[1].name],
    layoutId: 'classic',
    groundId: 'stones',
    opponent: 'friend',
    strikers: ['allround', 'allround'],
    designs: ['classic', 'classic'],
  };
  private players: readonly PlayerProfile[] = PLAYERS;
  private match!: Match;
  private table!: TableKeeper;
  /** Index into `players` of who breaks (shoots first) in the next match. */
  private firstShooter = 0;
  private phase: ScenePhase = 'ready';
  /** Mid-match, R restarts only when pressed twice: the first press arms it until this time (ms). */
  private restartArmedUntil = 0;
  private phaseTimerMs = 0;
  /** Marbles that fell into the gaddha during the current shot. */
  private gaddhaDrops: string[] = [];
  /**
   * Players who have shot since the match started (or the marbles were
   * re-racked): they put their striker down beside a marble; the others
   * shoot from the throwing line.
   */
  private readonly hasShot = new Set<PlayerId>();
  /** Where each player's striker last stopped: their next turn starts beside the marble nearest to it. */
  private readonly lastRest = new Map<PlayerId, Vec2>();
  /** Where the current shot was fired from. */
  private shotOrigin: Vec2 = TABLE.gaddhaCenter;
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
      {
        line: TABLE.throwingLine,
        pickRadius: PLACEMENT.pickRadius,
        keyStep: PLACEMENT.keyStep,
        clear: (point) => this.clearSpot(point, this.activePlayer.id),
        near: {
          snap: (point) => placeNearMarble(point, this.nearRule()),
          grabs: (point, striker) => this.pressesMarble(point, striker),
          step: (from, how, steps) =>
            how === 'around'
              ? aroundMarble(from, steps, PLACEMENT.keyStep, this.nearRule())
              : besideNextMarble(from, steps, this.nearRule()),
        },
      },
      PLACEMENT.startX,
    );

    this.cameras.main.setBackgroundColor(OUTER_GROUND);
    new EnvironmentView(this);
    this.obstacleView = new ObstacleView(this, this.viewport);
    this.fx = new FxView(this);
    this.strikerGuide = new StrikerGuideView(this, this.viewport, TABLE.throwingLine);
    this.aimView = new AimGuideView(this, this.viewport);
    this.coach = new CoachView(this, this.viewport);
    this.pointerInput = new PointerInput(this, this.viewport, {
      down: (p) => this.onPointerDown(p),
      move: (p) => this.onPointerMove(p),
      up: () => this.onPointerUp(),
      hover: (p) => this.onHover(p),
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
    if (this.phase === 'ready') this.runComputer(deltaMs);
    const moving = this.phase === 'rolling' || this.phase === 'settling';
    this.sfx.setRolling(moving ? rollingLevel(this.world.getMarbles().map((m) => m.speed)) : 0);
    this.updateCamera(deltaMs, false);

    const radius = this.strikerType(this.activePlayer.id).radius;
    this.control.setPickRadius(this.pickRadius(radius));
    this.aimView.render(this.control.aim, radius);
    const showCoach =
      this.coachEnabled && this.phase === 'ready' && this.control.mode === 'idle' && !this.isComputerTurn;
    this.coach.render(
      showCoach
        ? {
            striker: this.control.strikerPosition,
            target: TABLE.gaddhaCenter,
            pickRadius: this.control.pickRadius,
            slide: this.slideDirection(),
          }
        : null,
      time,
    );
    const placement = this.control.placementKind;
    this.strikerGuide.render(
      {
        visible: this.phase === 'ready' && this.control.mode !== 'aiming',
        position: this.control.strikerPosition,
        radius,
        placement,
        color: this.activePlayer.color,
        sliding: this.control.mode === 'placing',
        marbles: placement === 'near' ? this.targetMarbles().map((m) => m.position) : [],
        ...this.placementZone(radius),
      },
      time,
    );
  }

  // --- GameControls: commands from the UI -----------------------------------

  startMatch(setup: MatchSetup): void {
    this.setup = setup;
    const computer = setup.opponent !== 'friend';
    this.players = PLAYERS.map((p, i) => ({ ...p, name: computer && i === 1 ? COMPUTER_NAME : setup.names[i] }));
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
    const corner = vp.px(PLAY_AREA.margin);
    const base = unionRect(
      rectAround(vp.toScreen({ x: -PLAY_AREA.halfWidth, z: PLAY_AREA.farZ }), corner),
      rectAround(vp.toScreen({ x: PLAY_AREA.halfWidth, z: PLAY_AREA.nearZ }), corner),
    );
    const fit = (playArea: typeof base) =>
      computeFraming({ screen, design, playArea, insets, marbleDiameter, minMarbleCss: MIN_MARBLE_CSS_PX });

    if (this.cameraMode === 'close') {
      this.cameraFocus = this.closeFocus() ?? this.cameraFocus ?? vp.toScreen(TABLE.gaddhaCenter);
      return closeFraming({
        screen,
        design,
        insets,
        baseZoom: fit(base).zoom,
        factor: CAMERA.closeFactor,
        maxZoom: CAMERA.maxMarbleCss / marbleDiameter,
        focus: this.cameraFocus,
      });
    }

    // Auto: the play area, grown to take in every marble and the striker wherever
    // they lie, so nothing important leaves the screen.
    let area = base;
    const margin = vp.px(TARGET_MARBLE.radius + CAMERA.marbleMargin);
    for (const m of this.world.getMarbles()) area = unionRect(area, rectAround(vp.toScreen(m.position), margin));
    if (this.phase === 'ready') {
      area = unionRect(area, rectAround(vp.toScreen(this.control.strikerPosition), margin));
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
    this.computer = null;
    this.world.clear();
    for (const view of this.views.values()) view.destroy();
    this.views.clear();
    for (const view of this.bowlViews.values()) view.destroy();
    this.bowlViews.clear();
    this.bowlSlots = [];
    this.trailDistance.clear();
    this.hasShot.clear();
    this.lastRest.clear();
    this.gaddhaDrops = [];

    const obstacles = this.obstacles;
    this.world.setObstacles(obstacles);
    this.obstacleView.show(obstacles);

    const homes = new Map(
      LAYOUTS[this.setup.layoutId].positions.map(
        (offset, i) => [`target-${i}`, add(TABLE.gaddhaCenter, offset)] as const,
      ),
    );
    this.table = new TableKeeper(this.world, {
      strikerId: STRIKER_ID,
      target: TARGET_MARBLE,
      striker: { radius: Math.max(...this.players.map((p) => this.strikerType(p.id).radius)) },
      homes,
      respotArea: respotArea(obstacles),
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
    const type = this.strikerType(player.id);
    // The last striker leaves the floor; each player's has its own size and weight.
    this.world.removeMarble(STRIKER_ID);
    this.views.get(STRIKER_ID)?.destroy();
    this.leaveBowl(STRIKER_ID);

    // Each player's first shot, and the tie-break shots, are from the line. After that the
    // player picks the striker up and puts it down beside a marble, starting by the
    // marble nearest to where it stopped.
    if (this.hasShot.has(player.id) && !this.match.isSuddenDeath) {
      this.control.setStart({ kind: 'near', position: this.lastRest.get(player.id) ?? this.shotOrigin });
    } else {
      this.control.setStart({ kind: 'line', x: PLACEMENT.startX });
    }
    const position = this.control.strikerPosition;

    this.world.addMarble({ id: STRIKER_ID, position, radius: type.radius, mass: type.mass });
    const design = this.setup.designs[PLAYERS.findIndex((p) => p.id === player.id)] ?? 'classic';
    const striker = new MarbleView(this, this.viewport, strikerTexture(this, player, design), type.radius);
    striker.setPosition(position);
    this.views.set(STRIKER_ID, striker);

    this.phase = 'ready';
    this.computer = this.isComputerTurn ? this.startThinking() : null;
    // Hot-seat play: make the hand-over obvious so the right person picks up the device.
    let banner = `${player.name}'s turn`;
    if (this.match.isBonusShot) banner = `${player.name} shoots again`;
    else if (this.match.isReplyShot) banner = `${player.name}'s reply shot`;
    else if (this.match.isSuddenDeath) banner = `Last shot · ${player.name}`;
    this.ui.showBanner(banner, player.color, this.match.isReplyShot ? 900 : 450);
    this.ui.setActive(player.id);
    this.sfx.play('turn', { delay: 0.05 });
    this.ui.setStatus(this.statusText());
    this.ui.setHint(this.turnHint(player));
  }

  /** What the player can do this turn, as icon + short text pairs. */
  private turnHint(player: PlayerProfile): HintItem[] {
    if (this.isComputerTurn) return [{ icon: 'star', text: `${player.name} is thinking…` }];
    const items: HintItem[] = [];
    if (this.match.isBonusShot) {
      items.push({ icon: 'star', text: 'You scored — shoot again, from a hand-span away!' });
    }
    if (this.match.isSuddenDeath) items.push({ icon: 'star', text: 'Sink one, or stop closest to the gaddha!' });
    if (this.match.isReplyShot) {
      const leader = this.opponentOf(player.id).name;
      items.push({ icon: 'star', text: `${leader} reached ${this.match.rules.winningScore} — one shot to catch up!` });
    }
    const touch = isCoarsePointer();
    if (this.control.placementKind === 'line') {
      items.push({ icon: 'slide', text: 'Move: drag the striker along the line', keys: ['←', '→'] });
    } else {
      const text = this.match.isBonusShot
        ? 'Move: drag the striker round the marbles'
        : `Move: drag the striker, or ${touch ? 'tap' : 'click'} a marble`;
      items.push({ icon: 'spot', text, keys: ['←', '→', '↑', '↓'] });
    }
    items.push({ icon: 'pull', text: `Shoot: press off the striker, drag back, ${touch ? 'let go' : 'release'}` });
    return items;
  }

  /** The target marbles lying on the floor. */
  private targetMarbles(): { position: Vec2; radius: number }[] {
    return this.world
      .getMarbles()
      .filter((m) => m.id !== STRIKER_ID)
      .map((m) => ({ position: m.position, radius: TARGET_MARBLE.radius }));
  }

  /** The nearest place on the line to `point` where this player's striker can be put down. */
  private clearSpot(point: Vec2, playerId: PlayerId): Vec2 {
    return findFreeSpot(point, this.strikerType(playerId).radius, this.targetMarbles(), strikerArea(this.obstacles));
  }

  /** The band round each marble (cm from its centre) the guide marks for putting the striker down. */
  private placementZone(strikerRadius: number): { zoneInner: number; zoneRadius: number } {
    const touching = TARGET_MARBLE.radius + strikerRadius;
    if (!this.match.isBonusShot) return { zoneInner: 0, zoneRadius: touching + PLACEMENT.nearReach };
    return {
      zoneInner: touching + PLACEMENT.handSpan,
      zoneRadius: touching + PLACEMENT.handSpan + PLACEMENT.handBand,
    };
  }

  /** Where the active player may put their striker down: beside a marble, or a hand-span away on a bonus shot. */
  private nearRule(): NearPlacement {
    const rule = this.match.isBonusShot ? handSpanPlacement : nearPlacement;
    return rule(this.strikerType(this.activePlayer.id).radius, this.targetMarbles(), this.obstacles);
  }

  /** True when a press is on or right beside a marble, and nearer to it than to the striker. */
  private pressesMarble(point: Vec2, striker: Vec2): boolean {
    const toStriker = distance(point, striker);
    return this.targetMarbles().some((m) => {
      const d = distance(point, m.position);
      return d <= m.radius + PLACEMENT.marbleGrab && d < toStriker;
    });
  }

  private startThinking(): ComputerTurn {
    const player = this.activePlayer;
    const type = this.strikerType(player.id);
    const obstacles = this.obstacles;
    let origins: Vec2[] = [this.control.strikerPosition];
    if (this.control.placementKind === 'near') {
      const spots = spotsBesideMarbles(this.nearRule(), TABLE.gaddhaCenter);
      if (spots.length > 0) origins = spots;
    } else {
      const free = COMPUTER.lineSpots
        .map((x) => pointOnLine(TABLE.throwingLine, x))
        .filter((point) => this.clearSpot(point, player.id) === point);
      if (free.length > 0) origins = free;
    }
    const planner = new ShotPlanner({
      targets: this.world
        .getMarbles()
        .filter((m) => m.id !== STRIKER_ID)
        .map((m) => ({ id: m.id, position: m.position, ...TARGET_MARBLE })),
      striker: { id: STRIKER_ID, radius: type.radius, mass: type.mass },
      origins,
      gaddha: TABLE.gaddhaCenter,
      tuning: this.shotTuning(player.id),
      skill: COMPUTER_SKILLS[this.setup.opponent as ComputerLevel],
      goal: this.match.isSuddenDeath ? 'closest-striker' : 'score',
      createWorld: () =>
        new MatterPhysicsWorld({ bounds: TABLE.courtyard, tuning: PHYSICS, holes: [gaddhaHole()], obstacles }),
    });
    return { planner, shot: null, thinkMs: 0, aimMs: 0 };
  }

  /** Moves the computer's turn along: think a little each frame, then draw back and shoot. */
  private runComputer(deltaMs: number): void {
    const turn = this.computer;
    if (!turn) return;
    turn.thinkMs += deltaMs;
    turn.shot ??= turn.planner.step(COMPUTER.frameBudgetMs);
    const shot = turn.shot;
    if (!shot || turn.thinkMs < COMPUTER.minThinkMs) return;

    if (turn.aimMs === 0) {
      this.control.placeAt(shot.origin);
      this.placeStriker();
    }
    turn.aimMs += deltaMs;
    // Drawn through the same controls a person uses, so its pull is on show.
    const anchor = this.control.strikerPosition;
    if (this.control.mode === 'idle') this.control.aimFrom(anchor);
    const t = Math.min(1, turn.aimMs / COMPUTER.drawMs);
    const pull = t * t * (3 - 2 * t) * shot.power * AIM.maxPullDistance;
    this.control.move(sub(anchor, scale(shot.direction, pull)));
    if (turn.aimMs >= COMPUTER.drawMs + COMPUTER.holdMs) {
      this.control.release();
      this.computer = null;
      this.fireShot(shot);
    }
  }

  private fireShot(aim: AimResult): void {
    const shot: ShotCommand = {
      marbleId: STRIKER_ID,
      origin: this.control.strikerPosition,
      direction: aim.direction,
      power: aim.power,
    };
    this.shotOrigin = shot.origin;
    this.match.startShot();
    this.gaddhaDrops = [];
    this.world.launchMarble(shot.marbleId, launchVelocity(shot, this.shotTuning(this.activePlayer.id)));
    this.fx.launch(this.viewport.toScreen(shot.origin));
    this.sfx.play('launch', { strength: aim.power });
    this.phase = 'rolling';
    this.ui.setHint([]);
    if (this.coachEnabled && !this.isComputerTurn) {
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
    const rest = this.world.getMarble(STRIKER_ID)?.position ?? null;
    const outcome = judgeShot(
      {
        strikerId: STRIKER_ID,
        gaddhaDrops: this.gaddhaDrops,
        strikerToGaddha: rest ? distance(rest, TABLE.gaddhaCenter) : null,
      },
      this.match.targetsInPlay,
    );
    const report = this.match.endShot(outcome);
    this.rememberStrikerStart(report, rest);
    const changes = this.table.applyReport(report);
    this.showShotResult(report, changes);

    this.ui.setScores(report.scores, true);
    this.ui.setStatus(this.statusText());
    this.phase = 'resolving';
    const eventful = report.events.length > 0 || report.foul || report.reracked;
    this.phaseTimerMs = eventful ? RESOLVE_MS : RESOLVE_MS / 3;
    if (report.reracked) this.phaseTimerMs += RERACK_EXTRA_MS;
  }

  /**
   * After their first shot a player puts the striker down beside a marble each
   * turn. A re-rack or the start of the tie-break sends both players back to the
   * throwing line, so neither has a head start.
   */
  private rememberStrikerStart(report: ShotReport, strikerRest: Vec2 | null): void {
    if (report.reracked || report.suddenDeathStarted) {
      this.hasShot.clear();
      this.lastRest.clear();
      return;
    }
    this.hasShot.add(report.playerId);
    if (strikerRest) this.lastRest.set(report.playerId, strikerRest);
  }

  private showShotResult(report: ShotReport, changes: TableChanges): void {
    const shooter = this.profile(report.playerId);
    const gaddha = this.viewport.toScreen(TABLE.gaddhaCenter);
    report.events.forEach((event, i) => {
      const view = this.views.get(event.marbleId);
      const returnedTo = changes.returned.get(event.marbleId);
      if (returnedTo) {
        // Foul: the marble comes out of the bowl and goes back to its starting spot.
        this.leaveBowl(event.marbleId);
        view?.reappear(returnedTo, 550 + i * 120);
      } else if (view) {
        // It stays on show in the bowl until the marbles are re-racked.
        this.views.delete(event.marbleId);
        this.bowlViews.set(event.marbleId, view);
      }
      popText(this, gaddha, event.voided ? '✗' : `+${event.points}`, event.voided ? '#bdb3a6' : '#ffd166', i * 120);
    });
    if (report.events.length > 0) {
      const many = report.events.length > 1 ? 'bigScore' : 'score';
      this.sfx.play(report.foul ? 'void' : many, { delay: 0.05 });
    }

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
      this.ui.showBanner('Level! One last shot each', 0xfacc15, 1100);
    } else if (report.points > 0) {
      this.ui.showBanner(`Gaddha! +${report.points}`, shooter.color);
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
        return result.winnerId ? `Most points after ${sharedShots} turns` : `Level after ${sharedShots} turns`;
      case 'sudden-death':
        return 'Won on the last shot';
      case 'closest-striker':
        return 'Level on marbles — striker closest to the gaddha wins';
    }
  }

  private statusText(): StatusText {
    const m = this.match;
    const left = m.targetsInPlay.length;
    const detail = `${left} ${left === 1 ? 'marble' : 'marbles'} left · ${LAYOUTS[this.setup.layoutId].name}`;
    if (m.phase === 'finished') return { main: 'Match over', detail };
    if (m.isSuddenDeath) return { main: 'Last shot each', detail };
    if (m.isReplyShot) return { main: 'Reply shot', detail };
    if (m.isBonusShot) return { main: 'Bonus shot', detail };
    const turn = m.rules.sharedShots - m.shotsRemaining + 1;
    return { main: `Turn ${turn} of ${m.rules.sharedShots}`, detail };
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

  /** Glass clacking on glass, or a marble bumping the ridge, a stone or a brick. */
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

  /** Dust behind fast marbles. */
  private rollingEffects(m: MarbleSnapshot, dtSec: number): void {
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
    if (this.phase !== 'ready' || this.isComputerTurn) return;
    if (this.control.press(point) === 'placing') this.placeStriker();
  }

  private onPointerMove(point: Vec2): void {
    if (this.phase !== 'ready' || this.isComputerTurn) return;
    this.control.move(point);
    if (this.control.mode === 'placing') this.placeStriker();
  }

  private onPointerUp(): void {
    if (this.phase === 'ready' && this.isComputerTurn) return; // its aim is not ours to release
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
    keyboard.on('keydown-R', () => this.restartKey());
    keyboard.on('keydown-ESC', () => {
      if (this.control.mode !== 'idle' && !this.isComputerTurn) this.control.cancel();
      else if (this.phase !== 'over') this.ui.openMenu();
    });
    keyboard.on('keydown-F', () => this.scale.toggleFullscreen());
    keyboard.on('keydown-C', () => this.ui.cycleCameraView());
    keyboard.on('keydown-H', () => this.ui.openHelp());
    keyboard.on('keydown-M', () => this.ui.toggleSound());
    // Left/right slide the striker along the line, or round the marble it is beside;
    // up/down move it on to the next marble.
    const move = (how: 'nudge' | 'next', steps: number) => {
      if (this.phase !== 'ready' || this.control.mode !== 'idle' || this.isComputerTurn) return;
      if (how === 'nudge') this.control.nudge(steps);
      else this.control.nextMarble(steps);
      this.placeStriker();
    };
    keyboard.on('keydown-LEFT', () => move('nudge', -1));
    keyboard.on('keydown-RIGHT', () => move('nudge', 1));
    keyboard.on('keydown-A', () => move('nudge', -1));
    keyboard.on('keydown-D', () => move('nudge', 1));
    keyboard.on('keydown-UP', () => move('next', 1));
    keyboard.on('keydown-DOWN', () => move('next', -1));
    keyboard.on('keydown-W', () => move('next', 1));
    keyboard.on('keydown-S', () => move('next', -1));
  }

  /**
   * R plays again once a match is over. Mid-match it must be pressed twice, so a
   * stray key press can never wipe out a game.
   */
  private restartKey(): void {
    if (this.phase === 'over') {
      this.playAgain();
      return;
    }
    const now = this.time.now;
    if (now < this.restartArmedUntil) {
      this.restartArmedUntil = 0;
      this.restartMatch();
      return;
    }
    this.restartArmedUntil = now + RESTART_CONFIRM_MS;
    this.ui.showBanner('Press R again to restart the match', 0xfacc15, RESTART_CONFIRM_MS);
  }

  /** Mouse over the striker: a grab cursor shows it can be picked up and moved. */
  private onHover(point: Vec2): void {
    const canMove = this.phase === 'ready' && !this.isComputerTurn && this.control.isOnStriker(point);
    this.input.setDefaultCursor(canMove ? 'grab' : 'default');
  }

  /**
   * How close to the striker a press picks it up (cm): a little more than the
   * striker, at least a fingertip on screen, never so much that aiming from just
   * behind it becomes hard.
   */
  private pickRadius(strikerRadius: number): number {
    const cssPerCm = this.viewport.px(1) * (this.cameraNow?.zoom ?? 1);
    const fingertip = PLACEMENT.pickMinCssPx / cssPerCm;
    const most = strikerRadius + PLACEMENT.pickMaxExtra;
    return Math.min(most, Math.max(PLACEMENT.pickRadius, strikerRadius + 0.5, fingertip));
  }

  /** The way the striker can be dragged from where it lies: along the line, or round the marble it is beside. */
  private slideDirection(): Vec2 {
    if (this.control.placementKind === 'line') return { x: 1, z: 0 };
    return roundNearest(
      this.control.strikerPosition,
      this.targetMarbles().map((m) => m.position),
    );
  }

  // --- Helpers --------------------------------------------------------------

  private placeStriker(): void {
    this.world.placeMarble(STRIKER_ID, this.control.strikerPosition);
  }

  private get obstacles(): readonly Obstacle[] {
    return GROUNDS[this.setup.groundId].obstacles;
  }

  private get isComputerTurn(): boolean {
    return this.setup.opponent !== 'friend' && this.match.activePlayerId === this.players[1].id;
  }

  private strikerType(id: PlayerId): StrikerType {
    return STRIKERS[this.setup.strikers[PLAYERS.findIndex((p) => p.id === id)]];
  }

  private shotTuning(id: PlayerId): ShotTuning {
    return { ...SHOT, maxSpeed: SHOT.maxSpeed * this.strikerType(id).speed };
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
