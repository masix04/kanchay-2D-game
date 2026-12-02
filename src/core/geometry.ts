import { distance, type Vec2 } from './vec2';

/** A circle on the ground plane (cm). Used for the chalk circle and the shooting ring. */
export interface Circle {
  readonly center: Vec2;
  readonly radius: number;
}

/**
 * Point on a circle at `angle` radians. Angles are measured from +X towards +Z,
 * so π/2 is the near side of the table (bottom of the 2D screen).
 */
export const pointOnCircle = (circle: Circle, angle: number): Vec2 => ({
  x: circle.center.x + Math.cos(angle) * circle.radius,
  z: circle.center.z + Math.sin(angle) * circle.radius,
});

/** Angle of `point` around `center`, in the same convention as pointOnCircle. */
export const angleAround = (center: Vec2, point: Vec2): number =>
  Math.atan2(point.z - center.z, point.x - center.x);

/** True when the point lies inside the circle or exactly on its edge. */
export const isInsideCircle = (circle: Circle, point: Vec2): boolean =>
  distance(circle.center, point) <= circle.radius;
