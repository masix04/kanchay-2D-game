import type { Circle } from './geometry';
import { distance, type Vec2 } from './vec2';

export interface PlacedMarble {
  readonly position: Vec2;
  readonly radius: number;
}

export interface RespotArea {
  /** The marble must lie fully inside this circle (the chalk circle). */
  readonly inside: Circle;
  /** The marble's centre must stay outside this circle (the gaddha and its rim). */
  readonly keepOut: Circle;
  /** Minimum gap (cm) left between the marble and its neighbours. */
  readonly gap: number;
}

const SEARCH_STEP_CM = 0.5;

/**
 * Finds where to put a marble back into play: its preferred spot if that is
 * free, otherwise the nearest free spot, searched in growing rings around it.
 * Deterministic, so every device and engine puts marbles in the same place.
 */
export function findFreeSpot(
  preferred: Vec2,
  radius: number,
  occupied: readonly PlacedMarble[],
  area: RespotArea,
): Vec2 {
  const isFree = (p: Vec2) =>
    distance(area.inside.center, p) + radius <= area.inside.radius &&
    distance(area.keepOut.center, p) >= area.keepOut.radius &&
    occupied.every((o) => distance(o.position, p) >= o.radius + radius + area.gap);

  if (isFree(preferred)) return preferred;
  const maxSearch = area.inside.radius * 2;
  for (let r = SEARCH_STEP_CM; r <= maxSearch; r += SEARCH_STEP_CM) {
    const steps = Math.max(8, Math.ceil((2 * Math.PI * r) / SEARCH_STEP_CM));
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const p = { x: preferred.x + Math.cos(a) * r, z: preferred.z + Math.sin(a) * r };
      if (isFree(p)) return p;
    }
  }
  throw new Error('No free spot left inside the circle');
}
