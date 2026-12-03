import type { Vec2 } from './vec2';

/** A circle on the ground plane (cm). */
export interface Circle {
  readonly center: Vec2;
  readonly radius: number;
}

/** An upright rectangle on the ground plane (cm), e.g. the courtyard floor. */
export interface Bounds {
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
}
