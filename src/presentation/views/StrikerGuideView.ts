import Phaser from 'phaser';
import type { ThrowingLine } from '../../core/strikerStart';
import type { Vec2 } from '../../core/vec2';
import type { PlacementKind } from '../../input/StrikerControl';
import type { Viewport } from '../Viewport';

export interface StrikerGuideState {
  readonly visible: boolean;
  /** Where the striker is now. */
  readonly position: Vec2;
  /** The striker's radius (cm). */
  readonly radius: number;
  /** How the striker is put down this turn. */
  readonly placement: PlacementKind;
  readonly color: number;
  /** True while the player is moving the striker. */
  readonly sliding: boolean;
  /** On `near` turns: the marbles the striker may be put beside... */
  readonly marbles: readonly Vec2[];
  /** ...and how far from a marble's centre (cm) the striker's centre may be: at most `zoneRadius`... */
  readonly zoneRadius: number;
  /** ...and at least `zoneInner` (a bonus shot, a hand-span away; 0 when it may go right beside one). */
  readonly zoneInner: number;
}

/**
 * Shows the active player where they shoot from. On the throwing line, the
 * line lights up in the player's colour and two chevrons beside the striker
 * point along it. Beside the marbles, a pulsing ring marks the striker and a
 * faint circle round each marble shows where it may be put down (on a bonus
 * shot, two circles: between them, a hand-span away).
 */
export class StrikerGuideView {
  private readonly g: Phaser.GameObjects.Graphics;

  constructor(
    scene: Phaser.Scene,
    private readonly viewport: Viewport,
    private readonly line: ThrowingLine,
  ) {
    this.g = scene.add.graphics().setDepth(1.5);
  }

  render(state: StrikerGuideState, timeMs: number): void {
    const g = this.g;
    g.clear();
    if (!state.visible) return;

    const vp = this.viewport;
    const pulse = 0.5 + 0.5 * Math.sin(timeMs / 260);
    const p = vp.toScreen(state.position);

    if (state.placement === 'near') {
      const zone = vp.px(state.zoneRadius);
      const inner = vp.px(state.zoneInner);
      g.lineStyle(vp.px(0.18), 0xfff8ec, state.sliding ? 0.4 : 0.14);
      for (const marble of state.marbles) {
        const m = vp.toScreen(marble);
        g.strokeCircle(m.x, m.y, zone);
        if (inner > 0) g.strokeCircle(m.x, m.y, inner);
      }
      const r = vp.px(state.radius + 1 + 0.5 * pulse);
      g.lineStyle(vp.px(0.3), state.color, 0.45 + 0.35 * pulse);
      g.strokeCircle(p.x, p.y, r);
      g.lineStyle(vp.px(0.15), 0xfff8ec, 0.35 + 0.3 * pulse);
      g.strokeCircle(p.x, p.y, r + vp.px(0.45));
      return;
    }

    const from = vp.toScreen({ x: this.line.minX, z: this.line.z });
    const to = vp.toScreen({ x: this.line.maxX, z: this.line.z });
    g.lineStyle(vp.px(0.7), state.color, state.sliding ? 0.75 : 0.25 + 0.15 * pulse);
    g.lineBetween(from.x, from.y, to.x, to.y);

    // Chevrons either side of the striker, pointing along the line.
    const gap = vp.px(state.radius + 1.8);
    const size = vp.px(0.9);
    g.fillStyle(0xfff8ec, state.sliding ? 0.95 : 0.45 + 0.4 * pulse);
    for (const side of [-1, 1]) {
      const x = p.x + side * gap;
      g.fillTriangle(x + side * size, p.y, x - side * size * 0.6, p.y - size * 0.8, x - side * size * 0.6, p.y + size * 0.8);
    }
  }

  destroy(): void {
    this.g.destroy();
  }
}
