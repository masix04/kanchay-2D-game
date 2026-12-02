import { ZERO, type Vec2 } from '../core/vec2';

export interface ScreenPoint {
  readonly x: number;
  readonly y: number;
}

/**
 * Maps ground-plane centimetres to screen pixels for the top-down 2D view.
 * Gameplay code never sees pixels; only presentation and input adapters do.
 */
export class Viewport {
  /** Pixels per centimetre. */
  readonly pxPerCm: number;
  private readonly originX: number;
  private readonly originY: number;

  constructor(
    screenWidth: number,
    screenHeight: number,
    viewWidthCm: number,
    viewHeightCm: number,
    center: Vec2 = ZERO,
  ) {
    this.pxPerCm = Math.min(screenWidth / viewWidthCm, screenHeight / viewHeightCm);
    this.originX = screenWidth / 2 - center.x * this.pxPerCm;
    this.originY = screenHeight / 2 - center.z * this.pxPerCm;
  }

  toScreen(p: Vec2): ScreenPoint {
    return { x: this.originX + p.x * this.pxPerCm, y: this.originY + p.z * this.pxPerCm };
  }

  toWorld(x: number, y: number): Vec2 {
    return { x: (x - this.originX) / this.pxPerCm, z: (y - this.originY) / this.pxPerCm };
  }

  /** Converts a length in cm to pixels. */
  px(cm: number): number {
    return cm * this.pxPerCm;
  }
}
