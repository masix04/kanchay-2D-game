/**
 * Deterministic randomness for procedural art. The same seed always paints
 * the same courtyard, so the game looks identical on every load and device.
 * No Phaser or DOM here, so it can be unit tested in Node.
 */

export type Random = () => number;

/** Small, fast seeded PRNG (mulberry32). Returns values in [0, 1). */
export function mulberry32(seed: number): Random {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const randRange = (rand: Random, min: number, max: number): number => min + rand() * (max - min);

/**
 * Smooth 2D value noise in [0, 1]: random values on an integer lattice,
 * blended with a smoothstep. Used for mottled earth and chalk grain.
 */
export function valueNoise2D(seed: number): (x: number, y: number) => number {
  const hash = (ix: number, iy: number) => {
    let h = Math.imul(ix, 374761393) ^ Math.imul(iy, 668265263) ^ Math.imul(seed, 1442695041);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  const smooth = (t: number) => t * t * (3 - 2 * t);
  return (x, y) => {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = smooth(x - ix);
    const fy = smooth(y - iy);
    const a = hash(ix, iy);
    const b = hash(ix + 1, iy);
    const c = hash(ix, iy + 1);
    const d = hash(ix + 1, iy + 1);
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  };
}

/** Several octaves of value noise summed, normalised back to [0, 1]. */
export function fractalNoise2D(seed: number, octaves = 4): (x: number, y: number) => number {
  const layers = Array.from({ length: octaves }, (_, i) => valueNoise2D(seed + i * 101));
  const norm = layers.reduce((sum, _, i) => sum + 0.5 ** i, 0);
  return (x, y) => layers.reduce((sum, noise, i) => sum + noise(x * 2 ** i, y * 2 ** i) * 0.5 ** i, 0) / norm;
}

export interface Point {
  readonly x: number;
  readonly y: number;
}

export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface ScatterOptions {
  readonly count: number;
  readonly area: Rect;
  /** No point may fall inside any of these circles (e.g. the play circle). */
  readonly avoid?: readonly { readonly center: Point; readonly radius: number }[];
  /** Minimum distance between any two points. */
  readonly minGap?: number;
  /** Give up after this many tries per point. */
  readonly attempts?: number;
}

/**
 * Places up to `count` points in an area, keeping clear of `avoid` circles and
 * of each other. Deterministic for a given PRNG. May return fewer points if
 * the area is too crowded.
 */
export function scatter(rand: Random, options: ScatterOptions): Point[] {
  const { count, area, avoid = [], minGap = 0, attempts = 30 } = options;
  const points: Point[] = [];
  for (let i = 0; i < count; i++) {
    for (let tries = 0; tries < attempts; tries++) {
      const p = { x: area.x + rand() * area.width, y: area.y + rand() * area.height };
      const clearOfZones = avoid.every((z) => Math.hypot(p.x - z.center.x, p.y - z.center.y) >= z.radius);
      const clearOfOthers = points.every((q) => Math.hypot(p.x - q.x, p.y - q.y) >= minGap);
      if (clearOfZones && clearOfOthers) {
        points.push(p);
        break;
      }
    }
  }
  return points;
}
