import Phaser from 'phaser';
import type { Circle } from '../../core/geometry';
import type { Viewport } from '../Viewport';

export interface StrikerGuideState {
  readonly visible: boolean;
  /** Striker angle on the ring (radians). */
  readonly angle: number;
  readonly color: number;
  /** True while the player is dragging the striker along the ring. */
  readonly sliding: boolean;
}

/**
 * Shows that the striker can be moved before a shot: the shooting ring lights
 * up in the player's colour and two chevrons beside the striker point along it.
 */
export class StrikerGuideView {
  private readonly g: Phaser.GameObjects.Graphics;

  constructor(
    scene: Phaser.Scene,
    private readonly viewport: Viewport,
    private readonly ring: Circle,
    private readonly strikerRadiusCm: number,
  ) {
    this.g = scene.add.graphics().setDepth(1.5);
  }

  render(state: StrikerGuideState, timeMs: number): void {
    const g = this.g;
    g.clear();
    if (!state.visible) return;

    const vp = this.viewport;
    const c = vp.toScreen(this.ring.center);
    const r = vp.px(this.ring.radius);
    const pulse = 0.5 + 0.5 * Math.sin(timeMs / 260);

    g.lineStyle(vp.px(0.35), state.color, state.sliding ? 0.75 : 0.22 + 0.12 * pulse);
    g.strokeCircle(c.x, c.y, r);

    // Chevrons either side of the striker, pointing along the ring.
    const gapAngle = (this.strikerRadiusCm + 1.6) / this.ring.radius;
    const size = vp.px(0.9);
    g.fillStyle(0xfff8ec, state.sliding ? 0.95 : 0.45 + 0.4 * pulse);
    for (const side of [-1, 1]) {
      const a = state.angle + side * gapAngle;
      const x = c.x + Math.cos(a) * r;
      const y = c.y + Math.sin(a) * r;
      // Tangent direction (increasing angle), flipped for the other side.
      const tx = -Math.sin(a) * side;
      const ty = Math.cos(a) * side;
      g.fillTriangle(
        x + tx * size,
        y + ty * size,
        x - tx * size * 0.6 - ty * size * 0.8,
        y - ty * size * 0.6 + tx * size * 0.8,
        x - tx * size * 0.6 + ty * size * 0.8,
        y - ty * size * 0.6 - tx * size * 0.8,
      );
    }
  }

  destroy(): void {
    this.g.destroy();
  }
}
