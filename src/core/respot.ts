import type { Bounds, Circle } from './geometry';
import { distanceToObstacle, type Obstacle } from './obstacles';
import { distance, type Vec2 } from './vec2';

export interface PlacedMarble {
  readonly position: Vec2;
  readonly radius: number;
}

export interface RespotArea {
  /** The marble must lie fully on this floor. */
  readonly bounds: Bounds;
  /** The marble's centre must stay outside this circle (the gaddha and its rim). */
  readonly keepOut: Circle;
  readonly obstacles: readonly Obstacle[];
  /**
   * Minimum gap (cm) left between the marble and whatever is around it. Slightly
   * negative allows a marble that came to rest touching something to stay put.
   */
  readonly gap: number;
}

const SEARCH_STEP_CM = 0.5;

/** True when a marble of this radius can be put down at `point`. */
export function isSpotFree(
  point: Vec2,
  radius: number,
  occupied: readonly PlacedMarble[],
  area: RespotArea,
): boolean {
  const { bounds, keepOut, obstacles, gap } = area;
  const slack = Math.min(0, gap);
  return (
    point.x - radius >= bounds.minX + slack &&
    point.x + radius <= bounds.maxX - slack &&
    point.z - radius >= bounds.minZ + slack &&
    point.z + radius <= bounds.maxZ - slack &&
    distance(keepOut.center, point) >= keepOut.radius &&
    obstacles.every((o) => distanceToObstacle(point, o) >= radius + gap) &&
    occupied.every((o) => distance(o.position, point) >= o.radius + radius + gap)
  );
}

/**
 * Finds where to put a marble down: its preferred spot if that is free,
 * otherwise the nearest free spot, searched in growing rings around it.
 * Deterministic, so every device and engine puts marbles in the same place.
 */
export function findFreeSpot(
  preferred: Vec2,
  radius: number,
  occupied: readonly PlacedMarble[],
  area: RespotArea,
): Vec2 {
  if (isSpotFree(preferred, radius, occupied, area)) return preferred;
  const { minX, maxX, minZ, maxZ } = area.bounds;
  const maxSearch = Math.hypot(maxX - minX, maxZ - minZ);
  for (let r = SEARCH_STEP_CM; r <= maxSearch; r += SEARCH_STEP_CM) {
    const steps = Math.max(8, Math.ceil((2 * Math.PI * r) / SEARCH_STEP_CM));
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const p = { x: preferred.x + Math.cos(a) * r, z: preferred.z + Math.sin(a) * r };
      if (isSpotFree(p, radius, occupied, area)) return p;
    }
  }
  throw new Error('No free spot left on the ground');
}
