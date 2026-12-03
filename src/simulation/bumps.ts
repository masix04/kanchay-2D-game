import { distance, ZERO, type Vec2 } from '../core/vec2';

/** A low, round mound of earth on the floor (cm). */
export interface BumpSpec {
  readonly center: Vec2;
  readonly radius: number;
}

/** The bump's flat top and its foot each take this share of its radius. */
const FLAT = 0.15;

/**
 * Acceleration (cm/s²) a marble at `position` feels from a bump's slope: away
 * from the top, `slope` along the sides, easing off to zero on the flat top and
 * at the foot. Plain maths, so any physics engine can reproduce it.
 */
export function bumpPush(bump: BumpSpec, position: Vec2, slope: number): Vec2 {
  const d = distance(bump.center, position);
  if (d === 0 || d >= bump.radius) return ZERO;
  const t = d / bump.radius;
  const strength = slope * Math.min(1, t / FLAT, (1 - t) / FLAT);
  return { x: ((position.x - bump.center.x) / d) * strength, z: ((position.z - bump.center.z) / d) * strength };
}
