import Phaser from 'phaser';
import { distance } from '../../core/vec2';
import type { AimState } from '../../input/AimModel';
import type { Viewport } from '../Viewport';

const GUIDE_MIN_CM = 8;
const GUIDE_MAX_CM = 45;
/** Drags that start further than this from the striker also show the finger's path. */
const FINGER_TRAIL_MIN_CM = 3;

/** Draws the pull band, power ring and dotted direction guide while aiming. */
export class AimGuideView {
  private readonly g: Phaser.GameObjects.Graphics;

  constructor(
    scene: Phaser.Scene,
    private readonly viewport: Viewport,
    private readonly strikerRadiusCm: number,
  ) {
    this.g = scene.add.graphics().setDepth(5);
  }

  render(aim: AimState): void {
    const g = this.g;
    g.clear();
    if (!aim.active) return;

    const vp = this.viewport;
    const a = vp.toScreen(aim.anchor);
    const p = vp.toScreen(aim.pointer);
    const color = aim.willShoot ? powerColor(aim.power) : 0x9ca3af;

    // When the drag started away from the striker, show the finger's own drag faintly.
    if (distance(aim.grab, aim.anchor) > FINGER_TRAIL_MIN_CM) {
      const from = vp.toScreen(aim.grab);
      const to = vp.toScreen(aim.touch);
      g.lineStyle(2, 0xffffff, 0.18).lineBetween(from.x, from.y, to.x, to.y);
      g.fillStyle(0xffffff, 0.18).fillCircle(from.x, from.y, 4);
      g.fillStyle(0xffffff, 0.3).fillCircle(to.x, to.y, 7);
    }

    // Pull band from the striker back, as if the finger were pulling it.
    g.lineStyle(3, 0xffffff, 0.35).lineBetween(a.x, a.y, p.x, p.y);
    g.fillStyle(0xffffff, 0.35).fillCircle(p.x, p.y, 6);

    // Power ring around the striker.
    const ringR = vp.px(this.strikerRadiusCm) + 7;
    g.lineStyle(3, 0x000000, 0.25).strokeCircle(a.x, a.y, ringR);
    if (aim.power > 0) {
      g.lineStyle(4, color, 0.95);
      g.beginPath();
      g.arc(a.x, a.y, ringR, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * aim.power);
      g.strokePath();
    }

    if (!aim.willShoot) return;

    // Dotted guide in the shot direction; longer means harder.
    const lengthPx = vp.px(GUIDE_MIN_CM + (GUIDE_MAX_CM - GUIDE_MIN_CM) * aim.power);
    const dx = aim.direction.x;
    const dy = aim.direction.z;
    const start = ringR + 6;
    g.fillStyle(color, 0.9);
    for (let d = start; d < lengthPx; d += 11) {
      const fade = 1 - (d - start) / Math.max(1, lengthPx - start);
      g.fillStyle(color, 0.35 + 0.6 * fade);
      g.fillCircle(a.x + dx * d, a.y + dy * d, 2.6);
    }
    // Arrow head.
    const tipX = a.x + dx * lengthPx;
    const tipY = a.y + dy * lengthPx;
    const back = 12;
    const side = 7;
    g.fillStyle(color, 0.9).fillTriangle(
      tipX,
      tipY,
      tipX - dx * back - dy * side,
      tipY - dy * back + dx * side,
      tipX - dx * back + dy * side,
      tipY - dy * back - dx * side,
    );
  }

  destroy(): void {
    this.g.destroy();
  }
}

/** Green → yellow → red as power rises. */
function powerColor(power: number): number {
  const from = power < 0.5 ? 0x22c55e : 0xfacc15;
  const to = power < 0.5 ? 0xfacc15 : 0xef4444;
  const t = power < 0.5 ? power / 0.5 : (power - 0.5) / 0.5;
  const c = Phaser.Display.Color.Interpolate.ColorWithColor(
    Phaser.Display.Color.ValueToColor(from),
    Phaser.Display.Color.ValueToColor(to),
    100,
    Math.round(t * 100),
  );
  return Phaser.Display.Color.GetColor(c.r, c.g, c.b);
}
