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
 * Shows the active player where they shoot from, and that the striker can be
 * dragged: two chevrons beside it point the ways it moves. On the throwing
 * line, the line lights up in the player's colour. Beside the marbles, a
 * pulsing ring marks the striker and a faint circle round each marble shows
 * where it may be put down (on a bonus shot, two circles: between them, a
 * hand-span away); the chevrons point round the marble it is beside.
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
      this.chevrons(p, roundNearest(state.position, state.marbles), state, pulse);
      return;
    }

    const from = vp.toScreen({ x: this.line.minX, z: this.line.z });
    const to = vp.toScreen({ x: this.line.maxX, z: this.line.z });
    g.lineStyle(vp.px(0.7), state.color, state.sliding ? 0.75 : 0.25 + 0.15 * pulse);
    g.lineBetween(from.x, from.y, to.x, to.y);

    this.chevrons(p, { x: 1, z: 0 }, state, pulse);
  }

  /** Two chevrons either side of the striker, pointing the ways it can be dragged (`along`, a unit vector). */
  private chevrons(p: { x: number; y: number }, along: Vec2, state: StrikerGuideState, pulse: number): void {
    const vp = this.viewport;
    const gap = vp.px(state.radius + 2.2);
    const size = vp.px(1.25);
    const ax = along.x;
    const ay = along.z;
    this.g.fillStyle(0xfff8ec, state.sliding ? 0.95 : 0.45 + 0.4 * pulse);
    for (const side of [-1, 1]) {
      const cx = p.x + side * ax * gap;
      const cy = p.y + side * ay * gap;
      const tip = { x: cx + side * ax * size, y: cy + side * ay * size };
      const back = { x: cx - side * ax * size * 0.6, y: cy - side * ay * size * 0.6 };
      this.g.fillTriangle(
        tip.x,
        tip.y,
        back.x - ay * size * 0.8,
        back.y + ax * size * 0.8,
        back.x + ay * size * 0.8,
        back.y - ax * size * 0.8,
      );
    }
  }

  destroy(): void {
    this.g.destroy();
  }
}

/** The direction round the marble nearest to `at` (a unit vector); along +X when there is none. */
export function roundNearest(at: Vec2, marbles: readonly Vec2[]): Vec2 {
  let nearest: Vec2 | null = null;
  let best = Infinity;
  for (const m of marbles) {
    const d = Math.hypot(m.x - at.x, m.z - at.z);
    if (d < best) {
      best = d;
      nearest = m;
    }
  }
  if (!nearest || best === 0) return { x: 1, z: 0 };
  return { x: -(at.z - nearest.z) / best, z: (at.x - nearest.x) / best };
}
