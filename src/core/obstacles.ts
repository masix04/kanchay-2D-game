import { distance, type Vec2 } from './vec2';

/**
 * Things lying on the ground. They never move.
 *
 * - A stone is round; a brick or a stick is a rectangle turned by `angle`
 *   radians (measured from +X towards +Z). Marbles bounce off them.
 * - A bump is a low, round mound of earth. Marbles roll over it, but its
 *   slopes push them outwards, so it bends their path.
 */
export type Obstacle =
  | { readonly id: string; readonly kind: 'stone'; readonly center: Vec2; readonly radius: number }
  | { readonly id: string; readonly kind: 'bump'; readonly center: Vec2; readonly radius: number }
  | {
      readonly id: string;
      readonly kind: 'brick' | 'stick';
      readonly center: Vec2;
      readonly width: number;
      readonly depth: number;
      readonly angle: number;
    };

/** The things marbles bounce off: everything but bumps, which they roll over. */
export type SolidObstacle = Exclude<Obstacle, { readonly kind: 'bump' }>;

/** True for the things marbles bounce off (not bumps, which they roll over). */
export const isSolid = (obstacle: Obstacle): obstacle is SolidObstacle => obstacle.kind !== 'bump';

/** Distance (cm) from a point to the obstacle's edge; 0 when the point is on or inside it. */
export function distanceToObstacle(point: Vec2, obstacle: Obstacle): number {
  if (obstacle.kind === 'stone' || obstacle.kind === 'bump') {
    return Math.max(0, distance(point, obstacle.center) - obstacle.radius);
  }
  const dx = point.x - obstacle.center.x;
  const dz = point.z - obstacle.center.z;
  const cos = Math.cos(obstacle.angle);
  const sin = Math.sin(obstacle.angle);
  // The point in the rectangle's own, unturned frame.
  const along = dx * cos + dz * sin;
  const across = -dx * sin + dz * cos;
  return Math.hypot(
    Math.max(0, Math.abs(along) - obstacle.width / 2),
    Math.max(0, Math.abs(across) - obstacle.depth / 2),
  );
}
