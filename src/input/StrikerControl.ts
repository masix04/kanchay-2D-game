import { angleAround, pointOnCircle, type Circle } from '../core/geometry';
import { distance, type Vec2 } from '../core/vec2';
import { AimModel, type AimResult, type AimState, type AimTuning } from './AimModel';

export type StrikerControlMode = 'idle' | 'aiming' | 'placing';

export interface PlacementTuning {
  /** The shooting ring the striker slides along. */
  readonly ring: Circle;
  /** How far (cm) inside or outside the ring a press may start to move the striker. */
  readonly bandWidth: number;
  /** Angle (radians) the keyboard moves the striker per press. */
  readonly keyStep: number;
}

/**
 * Everything the active player does before a shot, as pure gesture logic:
 *
 * - press on the striker, pull back and release → aim and shoot
 * - press anywhere along the shooting ring and drag → slide the striker there
 *
 * Input adapters (mouse, touch, keyboard) feed it ground-plane points; the
 * scene reads `strikerPosition` and `aim` back.
 */
export class StrikerControl {
  private readonly aimModel: AimModel;
  private currentMode: StrikerControlMode = 'idle';
  private strikerAngle: number;

  constructor(
    aimTuning: AimTuning,
    private readonly placement: PlacementTuning,
    startAngle = Math.PI / 2,
  ) {
    this.aimModel = new AimModel(aimTuning);
    this.strikerAngle = normalizeAngle(startAngle);
  }

  get mode(): StrikerControlMode {
    return this.currentMode;
  }

  get aim(): AimState {
    return this.aimModel.state;
  }

  /** Striker angle on the ring, in [-π, π]. */
  get angle(): number {
    return this.strikerAngle;
  }

  get strikerPosition(): Vec2 {
    return pointOnCircle(this.placement.ring, this.strikerAngle);
  }

  /** Moves the striker to an angle on the ring, e.g. at the start of a turn. */
  setAngle(angle: number): void {
    this.cancel();
    this.strikerAngle = normalizeAngle(angle);
  }

  /** Keyboard nudge: +1 or -1 steps around the ring. Ignored mid-gesture. */
  nudge(steps: number): void {
    if (this.currentMode !== 'idle') return;
    this.strikerAngle = normalizeAngle(this.strikerAngle + steps * this.placement.keyStep);
  }

  /** Starts a gesture. Returns what the press turned into. */
  press(point: Vec2): StrikerControlMode {
    if (this.currentMode !== 'idle') return this.currentMode;
    if (this.aimModel.begin(this.strikerPosition, point)) {
      this.currentMode = 'aiming';
    } else if (this.isOnRingBand(point)) {
      this.currentMode = 'placing';
      this.slideTo(point);
    }
    return this.currentMode;
  }

  move(point: Vec2): void {
    if (this.currentMode === 'aiming') this.aimModel.update(point);
    else if (this.currentMode === 'placing') this.slideTo(point);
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

  private isOnRingBand(point: Vec2): boolean {
    const { ring, bandWidth } = this.placement;
    return Math.abs(distance(ring.center, point) - ring.radius) <= bandWidth;
  }

  private slideTo(point: Vec2): void {
    if (distance(this.placement.ring.center, point) === 0) return;
    this.strikerAngle = angleAround(this.placement.ring.center, point);
  }
}

/** Wraps an angle into [-π, π]. */
function normalizeAngle(a: number): number {
  return Math.atan2(Math.sin(a), Math.cos(a));
}
