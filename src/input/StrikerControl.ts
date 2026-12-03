import { pointOnLine, type StrikerStart, type ThrowingLine } from '../core/strikerStart';
import { add, distance, sub, ZERO, type Vec2 } from '../core/vec2';
import { AimModel, type AimResult, type AimState, type AimTuning } from './AimModel';

export type StrikerControlMode = 'idle' | 'aiming' | 'placing';

/** How the striker is put down this turn: slid along the throwing line, or beside a marble. */
export type PlacementKind = StrikerStart['kind'];

/**
 * Putting the striker down beside a marble. The scene answers from the
 * marbles as they lie, using the rules in core/strikerStart.ts.
 */
export interface NearMarbles {
  /** The allowed spot nearest to `point`, or null when there is none. */
  snap(point: Vec2): Vec2 | null;
  /** True when a press here is on (or right beside) a marble, rather than on the striker. */
  grabs(point: Vec2, striker: Vec2): boolean;
  /** Keyboard: round the marble it is beside (`around`), or on to the next marble (`next`). */
  step(from: Vec2, how: 'around' | 'next', steps: number): Vec2 | null;
}

export interface PlacementTuning {
  /** The throwing line the striker slides along. */
  readonly line: ThrowingLine;
  /**
   * A press this close (cm) to the striker's centre picks it up to move it.
   * The scene can change it with setPickRadius(), e.g. to keep it finger-sized at any zoom.
   */
  readonly pickRadius: number;
  /** Distance (cm) the keyboard moves the striker per press. */
  readonly keyStep: number;
  /** Moves a place on the line aside if something is lying there. */
  readonly clear?: (point: Vec2) => Vec2;
  /** Needed for turns where the striker is put down beside a marble. */
  readonly near?: NearMarbles;
}

/**
 * Everything the active player does before a shot, as pure gesture logic:
 *
 * - press the striker and drag → move it: along the throwing line, or round
 *   the marbles (it is put down at the allowed place nearest the finger)
 * - beside a marble: a press on another marble puts the striker beside that one
 * - press anywhere else, pull back and release → aim and shoot (the pull is
 *   measured from where the press started, so it works at any screen edge)
 *
 * Input adapters (mouse, touch, keyboard) and the computer player feed it
 * ground-plane points; the scene reads `strikerPosition` and `aim` back.
 */
export class StrikerControl {
  private readonly aimModel: AimModel;
  private currentMode: StrikerControlMode = 'idle';
  private kind: PlacementKind = 'line';
  private lineX: number;
  /** Where the striker lies beside a marble (on `near` turns). */
  private nearSpot: Vec2 = { x: 0, z: 0 };
  private pick: number;
  /** While moving: striker centre minus the finger, so the striker does not jump under the finger. */
  private grabOffset: Vec2 = ZERO;

  constructor(
    aimTuning: AimTuning,
    private readonly placement: PlacementTuning,
    startX = 0,
  ) {
    this.aimModel = new AimModel(aimTuning);
    this.lineX = pointOnLine(placement.line, startX).x;
    this.pick = placement.pickRadius;
  }

  get mode(): StrikerControlMode {
    return this.currentMode;
  }

  get aim(): AimState {
    return this.aimModel.state;
  }

  /** How the striker is put down this turn. */
  get placementKind(): PlacementKind {
    return this.kind;
  }

  /** Where along the line the player put the striker (meaningful on `line` turns). */
  get x(): number {
    return this.lineX;
  }

  get strikerPosition(): Vec2 {
    if (this.kind === 'near') return this.nearSpot;
    const point = pointOnLine(this.placement.line, this.lineX);
    return this.placement.clear?.(point) ?? point;
  }

  /** How close (cm) to the striker a press picks it up. */
  get pickRadius(): number {
    return this.pick;
  }

  setPickRadius(cm: number): void {
    this.pick = cm;
  }

  /** True when a press here would pick the striker up (rather than aim). */
  isOnStriker(point: Vec2): boolean {
    return distance(this.strikerPosition, point) <= this.pick;
  }

  /** Puts the striker on the line, free to slide. */
  setLineX(x: number): void {
    this.cancel();
    this.kind = 'line';
    this.lineX = pointOnLine(this.placement.line, x).x;
  }

  /**
   * Sets how the striker is put down this turn. A `near` start is moved to the
   * allowed spot nearest to it; with no room beside any marble, the striker
   * goes on the line instead.
   */
  setStart(start: StrikerStart): void {
    if (start.kind === 'line') {
      this.setLineX(start.x);
      return;
    }
    this.cancel();
    const spot = this.placement.near?.snap(start.position) ?? null;
    if (spot) {
      this.kind = 'near';
      this.nearSpot = spot;
    } else {
      this.setLineX(start.position.x);
    }
  }

  /** Puts the striker at `point` (or the allowed place nearest to it), e.g. for the computer. */
  placeAt(point: Vec2): void {
    this.cancel();
    this.grabOffset = ZERO;
    this.moveTo(point);
  }

  /**
   * Keyboard nudge, ignored mid-gesture: along the line (+1 steps right), or
   * round the marble the striker is beside.
   */
  nudge(steps: number): void {
    if (this.currentMode !== 'idle') return;
    if (this.kind === 'line') {
      this.lineX = pointOnLine(this.placement.line, this.lineX + steps * this.placement.keyStep).x;
    } else {
      this.nearSpot = this.placement.near?.step(this.nearSpot, 'around', steps) ?? this.nearSpot;
    }
  }

  /** Keyboard: moves the striker beside the next (+1) or previous (-1) marble. Only on `near` turns. */
  nextMarble(steps: number): void {
    if (this.currentMode !== 'idle' || this.kind !== 'near') return;
    this.nearSpot = this.placement.near?.step(this.nearSpot, 'next', steps) ?? this.nearSpot;
  }

  /** Starts a gesture. Returns what the press turned into. */
  press(point: Vec2): StrikerControlMode {
    if (this.currentMode !== 'idle') return this.currentMode;
    if (this.isOnStriker(point)) {
      // Picked up where it was touched: it follows the finger without jumping.
      this.currentMode = 'placing';
      this.grabOffset = sub(this.strikerPosition, point);
    } else if (this.kind === 'near' && this.placement.near?.grabs(point, this.nearSpot)) {
      // A press on another marble puts the striker down beside it, on the finger's side.
      this.currentMode = 'placing';
      this.grabOffset = ZERO;
      this.moveTo(point);
    } else {
      this.aimFrom(point);
    }
    return this.currentMode;
  }

  /** Starts aiming with the finger at `point`, wherever it is (the computer uses this too). */
  aimFrom(point: Vec2): void {
    if (this.currentMode !== 'idle') return;
    this.currentMode = 'aiming';
    this.aimModel.begin(this.strikerPosition, point);
  }

  move(point: Vec2): void {
    if (this.currentMode === 'aiming') this.aimModel.update(point);
    else if (this.currentMode === 'placing') this.moveTo(add(point, this.grabOffset));
  }

  /** Ends the gesture. Returns a shot only when an aim was released with enough pull. */
  release(): AimResult | null {
    const wasAiming = this.currentMode === 'aiming';
    this.currentMode = 'idle';
    return wasAiming ? this.aimModel.release() : null;
  }

  cancel(): void {
    this.aimModel.cancel();
    this.currentMode = 'idle';
  }

  private moveTo(point: Vec2): void {
    if (this.kind === 'line') this.lineX = pointOnLine(this.placement.line, point.x).x;
    else this.nearSpot = this.placement.near?.snap(point) ?? this.nearSpot;
  }
}
