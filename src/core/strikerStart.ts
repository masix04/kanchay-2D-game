import { isSpotFree, type PlacedMarble, type RespotArea } from './respot';
import { distance, normalize, sub, type Vec2 } from './vec2';

/** The straight chalk line near the players, used for each player's first shot (cm). */
export interface ThrowingLine {
  readonly z: number;
  readonly minX: number;
  readonly maxX: number;
}

/**
 * Where a player shoots from on their turn.
 *
 * - `line`: anywhere along the throwing line; the player slides the striker to
 *   the place they like (each player's first shot, after a re-rack, and the
 *   tie-break shots).
 * - `near`: the player picks the striker up and puts it down close beside any
 *   marble (every other shot; on a bonus shot, a hand-span from the marbles
 *   instead). `position` is where it starts before they move it.
 */
export type StrikerStart =
  | { readonly kind: 'line'; readonly x: number }
  | { readonly kind: 'near'; readonly position: Vec2 };

/** The point on the throwing line nearest to `x`. */
export const pointOnLine = (line: ThrowingLine, x: number): Vec2 => ({
  x: Math.min(line.maxX, Math.max(line.minX, x)),
  z: line.z,
});

/** Where a striker may be put down beside a marble. */
export interface NearPlacement {
  readonly strikerRadius: number;
  /** The marbles in play. */
  readonly marbles: readonly PlacedMarble[];
  /** The floor, the gaddha to keep out of, obstacles, and the smallest gap to anything. */
  readonly area: RespotArea;
  /** The largest gap (cm) between the striker and the marble it is put beside. */
  readonly reach: number;
  /**
   * The smallest gap (cm) between the striker and every marble, when it must
   * be put down further off (a bonus shot: a hand-span away). Left out, it
   * only must not touch.
   */
  readonly minGap?: number;
}

const SAMPLE_ANGLES = 72;
const SAMPLE_STEP_CM = 0.5;

/**
 * The allowed spot nearest to `point`: close beside some marble (a gap of at
 * most `reach`), touching nothing, on the floor, and off the gaddha and the
 * obstacles. Returns null only when no marble has any room around it.
 * Deterministic, so every device and engine agrees.
 */
export function placeNearMarble(point: Vec2, placement: NearPlacement): Vec2 | null {
  const { strikerRadius: r, marbles, area, minGap } = placement;
  const farEnough = (p: Vec2) =>
    minGap === undefined || marbles.every((m) => distance(p, m.position) >= m.radius + r + minGap - 1e-9);
  const free = (p: Vec2) => isSpotFree(p, r, marbles, area) && farEnough(p);
  let best: Vec2 | null = null;
  let bestDistance = Infinity;
  const consider = (p: Vec2) => {
    const d = distance(p, point);
    if (d < bestDistance && free(p)) {
      best = p;
      bestDistance = d;
    }
  };

  for (const marble of marbles) {
    const { inner, outer } = ring(marble, placement);
    const offset = sub(point, marble.position);
    const away = distance(point, marble.position);
    // A press right on the marble puts the striker on the near side, towards the player.
    const dir = away > 1e-6 ? normalize(offset) : { x: 0, z: 1 };
    const radius = Math.min(outer, Math.max(inner, away));
    const direct = { x: marble.position.x + dir.x * radius, z: marble.position.z + dir.z * radius };
    if (free(direct)) {
      consider(direct);
      continue;
    }
    // Something is in the way there: look all round this marble.
    for (let around = inner; around <= outer + 1e-9; around += SAMPLE_STEP_CM) {
      for (let i = 0; i < SAMPLE_ANGLES; i++) {
        const a = (i / SAMPLE_ANGLES) * Math.PI * 2;
        consider({ x: marble.position.x + Math.cos(a) * around, z: marble.position.z + Math.sin(a) * around });
      }
    }
  }
  return best;
}

/**
 * Keyboard: moves the striker round the marble it is beside by `stepCm` per
 * step, keeping its distance. On the marble's near side, +1 moves it right.
 */
export function aroundMarble(from: Vec2, steps: number, stepCm: number, placement: NearPlacement): Vec2 | null {
  const marble = nearestMarble(from, placement.marbles);
  if (!marble) return null;
  const { inner, outer } = ring(marble, placement);
  const radius = Math.min(outer, Math.max(inner, distance(from, marble.position)));
  const angle = Math.atan2(from.z - marble.position.z, from.x - marble.position.x) - (steps * stepCm) / radius;
  const target = { x: marble.position.x + Math.cos(angle) * radius, z: marble.position.z + Math.sin(angle) * radius };
  return placeNearMarble(target, placement);
}

/**
 * Keyboard: puts the striker beside the next (`steps` = +1) or previous (-1)
 * marble, on its far side from the gaddha, ready to knock it in.
 */
export function besideNextMarble(from: Vec2, steps: number, placement: NearPlacement): Vec2 | null {
  const { marbles, area } = placement;
  const current = nearestMarble(from, marbles);
  if (!current) return null;
  const n = marbles.length;
  const next = marbles[(((marbles.indexOf(current) + steps) % n) + n) % n];
  const { inner } = ring(next, placement);
  const out = normalize(sub(next.position, area.keepOut.center));
  const dir = out.x === 0 && out.z === 0 ? { x: 0, z: 1 } : out;
  return placeNearMarble(
    { x: next.position.x + dir.x * (inner + 1), z: next.position.z + dir.z * (inner + 1) },
    placement,
  );
}

/** How far from a marble's centre the striker's centre may be. */
export function ring(marble: PlacedMarble, placement: NearPlacement): { inner: number; outer: number } {
  const touching = marble.radius + placement.strikerRadius;
  const gap = Math.max(0, placement.area.gap, placement.minGap ?? 0);
  // A hair more than the minimum gap, so rounding never makes a valid spot look touching.
  return { inner: touching + gap + 1e-6, outer: touching + placement.reach };
}

function nearestMarble(point: Vec2, marbles: readonly PlacedMarble[]): PlacedMarble | null {
  let best: PlacedMarble | null = null;
  for (const m of marbles) {
    if (!best || distance(m.position, point) < distance(best.position, point)) best = m;
  }
  return best;
}
