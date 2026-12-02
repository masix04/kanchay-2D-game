/**
 * A point or direction on the ground plane, in centimetres.
 *
 * The game is modelled on a flat courtyard floor using the X/Z plane (the same
 * convention as Unity and most 3D engines, where Y is "up"). The 2D renderer
 * maps X → screen x and Z → screen y; a 3D renderer can use the values as-is.
 */
export interface Vec2 {
  readonly x: number;
  readonly z: number;
}

export const vec2 = (x: number, z: number): Vec2 => ({ x, z });

export const ZERO: Vec2 = Object.freeze({ x: 0, z: 0 });

export const add = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x + b.x, z: a.z + b.z });

export const sub = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x - b.x, z: a.z - b.z });

export const scale = (v: Vec2, s: number): Vec2 => ({ x: v.x * s, z: v.z * s });

export const dot = (a: Vec2, b: Vec2): number => a.x * b.x + a.z * b.z;

export const length = (v: Vec2): number => Math.hypot(v.x, v.z);

export const distance = (a: Vec2, b: Vec2): number => Math.hypot(a.x - b.x, a.z - b.z);

/** Unit vector in the same direction, or ZERO for a zero-length input. */
export const normalize = (v: Vec2): Vec2 => {
  const len = length(v);
  return len === 0 ? ZERO : { x: v.x / len, z: v.z / len };
};
