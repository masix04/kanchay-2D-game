import { length, normalize, sub, ZERO, type Vec2 } from '../core/vec2';

export interface AimTuning {
  /** A press this close (cm) to the striker always aims, even on the shooting ring. Generous for fingers. */
  readonly grabRadius: number;
  /** Pull distance (cm) that gives full power. */
  readonly maxPullDistance: number;
  /** Releases below this power are treated as a cancel, not a shot. */
  readonly minPower: number;
}

export interface AimState {
  readonly active: boolean;
  /** Striker position the shot is fired from. */
  readonly anchor: Vec2;
  /**
   * The pull drawn back from the striker: anchor minus the pull. The finger
   * itself may be anywhere on screen, since the pull is measured from where it
   * first pressed.
   */
  readonly pointer: Vec2;
  /** Where the gesture started and where the finger is now (for drawing the drag). */
  readonly grab: Vec2;
  readonly touch: Vec2;
  /** Shot direction (opposite to the pull). ZERO while there is no pull. */
  readonly direction: Vec2;
  /** 0..1 */
  readonly power: number;
  /** True when releasing now would fire a shot. */
  readonly willShoot: boolean;
}

export interface AimResult {
  readonly direction: Vec2;
  readonly power: number;
}

const IDLE: AimState = {
  active: false,
  anchor: ZERO,
  pointer: ZERO,
  grab: ZERO,
  touch: ZERO,
  direction: ZERO,
  power: 0,
  willShoot: false,
};

/**
 * Pure pull-and-release ("slingshot") gesture logic, independent of mouse,
 * touch or rendering. Input adapters feed it ground-plane positions.
 *
 * The pull is measured from where the press started, not from the striker, so
 * a player can start the drag anywhere: a striker at the very edge of a phone
 * screen can still be pulled back to full power.
 */
export class AimModel {
  private current: AimState = IDLE;

  constructor(private readonly tuning: AimTuning) {}

  get state(): AimState {
    return this.current;
  }

  /** Starts aiming the striker at `anchor`, with the finger pressed at `grab`. */
  begin(anchor: Vec2, grab: Vec2): void {
    this.current = { ...IDLE, active: true, anchor, pointer: anchor, grab, touch: grab };
  }

  update(touch: Vec2): void {
    if (!this.current.active) return;
    const pull = sub(this.current.grab, touch);
    const power = Math.min(1, length(pull) / this.tuning.maxPullDistance);
    this.current = {
      ...this.current,
      touch,
      pointer: sub(this.current.anchor, pull),
      direction: normalize(pull),
      power,
      willShoot: power >= this.tuning.minPower,
    };
  }

  /** Ends the gesture. Returns the shot, or null if it was too weak (a cancel). */
  release(): AimResult | null {
    const { active, willShoot, direction, power } = this.current;
    this.current = IDLE;
    return active && willShoot ? { direction, power } : null;
  }

  cancel(): void {
    this.current = IDLE;
  }
}

