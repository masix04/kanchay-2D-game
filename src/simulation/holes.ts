import { distance, normalize, scale, sub, ZERO, type Vec2 } from '../core/vec2';

/**
 * A hole in the floor (the gaddha). The behaviour is plain maths so any
 * physics engine can reproduce it; a 3D build may instead model the real
 * dish shape and get the same feel from its own collision geometry.
 */
export interface HoleSpec {
  readonly id: string;
  readonly center: Vec2;
  /** Radius of the opening (cm). A marble whose centre is inside it is over the hole. */
  readonly radius: number;
  /** A marble over the hole drops in when slower than this (cm/s); faster ones skip across. */
  readonly captureSpeed: number;
  /** Width of the sloped rim around the opening (cm). */
  readonly rimWidth: number;
  /** Pull towards the centre on the rim and over the hole (cm/s²). */
  readonly slopeAcceleration: number;
}

/**
 * Acceleration (cm/s²) a marble at `position` feels from the hole's slope.
 * Stronger than rolling resistance, so a marble that stops on the rim rolls in.
 */
export function holePull(hole: HoleSpec, position: Vec2): Vec2 {
  const d = distance(hole.center, position);
  if (d === 0 || d >= hole.radius + hole.rimWidth) return ZERO;
  return scale(normalize(sub(hole.center, position)), hole.slopeAcceleration);
}

/** True when a marble at `position` moving at `speed` (cm/s) drops into the hole. */
export function isCapturedBy(hole: HoleSpec, position: Vec2, speed: number): boolean {
  return distance(hole.center, position) < hole.radius && speed < hole.captureSpeed;
}
