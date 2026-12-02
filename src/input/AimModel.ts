import { distance, length, normalize, sub, ZERO, type Vec2 } from '../core/vec2';

export interface AimTuning {
  /** How close (cm) the press must be to the striker to start aiming. Generous for fingers. */
  readonly grabRadius: number;
  /** Pull distance (cm) that gives full power. */
  readonly maxPullDistance: number;
  /** Releases below this power are treated as a cancel, not a shot. */
  readonly minPower: number;
}

export interface AimState {
  readonly active: boolean;
  /** Striker position the pull is measured from. */
  readonly anchor: Vec2;
  readonly pointer: Vec2;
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
  direction: ZERO,
  power: 0,
  willShoot: false,
};

/**
 * Pure pull-and-release ("slingshot") gesture logic, independent of mouse,
 * touch or rendering. Input adapters feed it ground-plane positions.
 */
export class AimModel {
  private current: AimState = IDLE;

  constructor(private readonly tuning: AimTuning) {}

  get state(): AimState {
    return this.current;
  }

  /** Starts aiming if the press is on (or near) the striker. Returns true if it started. */
  begin(anchor: Vec2, pointer: Vec2): boolean {
    if (distance(anchor, pointer) > this.tuning.grabRadius) return false;
    this.current = { ...IDLE, active: true, anchor, pointer };
    this.update(pointer);
    return true;
  }

  update(pointer: Vec2): void {
    if (!this.current.active) return;
    const pull = sub(this.current.anchor, pointer);
    const power = Math.min(1, length(pull) / this.tuning.maxPullDistance);
    this.current = {
      ...this.current,
      pointer,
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
