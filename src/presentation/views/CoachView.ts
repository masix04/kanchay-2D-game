import Phaser from 'phaser';
import { normalize, sub, type Vec2 } from '../../core/vec2';
import type { Viewport } from '../Viewport';

/** One demo loop: press, drag back, let go, watch the arrow fly the other way. */
const LOOP_MS = 2200;
/** How far back (cm) the ghost finger drags. */
const PULL_CM = 9;

/**
 * A ghost finger that shows a new player how to shoot: it presses by the
 * striker, drags straight back, lets go, and an arrow shows the shot going the
 * opposite way. Drawn in the scene so it sits exactly on the striker at any
 * zoom, on any screen.
 */
export class CoachView {
  private readonly g: Phaser.GameObjects.Graphics;

  constructor(
    scene: Phaser.Scene,
    private readonly viewport: Viewport,
  ) {
    this.g = scene.add.graphics().setDepth(5.5);
  }

  /** Draws the demo for a striker at `striker`, aiming at `target`; `null` hides it. */
  render(demo: { striker: Vec2; target: Vec2 } | null, timeMs: number): void {
    const g = this.g;
    g.clear();
    if (!demo) return;

    const vp = this.viewport;
    const toTarget = normalize(sub(demo.target, demo.striker));
    const t = (timeMs % LOOP_MS) / LOOP_MS;
    // 0–0.15 press, 0.15–0.55 drag back, 0.55–0.7 hold, 0.7–1 released.
    const pull = smooth(clamp01((t - 0.15) / 0.4));
    const released = t >= 0.7;
    const fade = released ? 1 - clamp01((t - 0.7) / 0.3) : clamp01(t / 0.12);

    const start = vp.toScreen(demo.striker);
    const back = vp.px(PULL_CM * pull);
    const finger = { x: start.x - toTarget.x * back, y: start.y - toTarget.z * back };

    if (!released) {
      // The drag line and the finger.
      g.lineStyle(vp.px(0.25), 0xffffff, 0.55 * fade).lineBetween(start.x, start.y, finger.x, finger.y);
      g.fillStyle(0xffffff, 0.28 * fade).fillCircle(finger.x, finger.y, vp.px(2.2));
      g.lineStyle(vp.px(0.3), 0xffffff, 0.9 * fade).strokeCircle(finger.x, finger.y, vp.px(2.2));
      g.fillStyle(0xffffff, 0.9 * fade).fillCircle(finger.x, finger.y, vp.px(0.7));
    }

    // The shot: an arrow that grows with the pull and flies off on release.
    const reach = vp.px(6 + 14 * pull) + (released ? vp.px(10) * (1 - fade) : 0);
    const from = vp.px(2.4);
    const alpha = 0.85 * (released ? fade : pull);
    if (alpha <= 0.02) return;
    const dx = toTarget.x;
    const dy = toTarget.z;
    g.fillStyle(0xffe08a, alpha);
    for (let d = from; d < reach; d += vp.px(1.4)) g.fillCircle(start.x + dx * d, start.y + dy * d, vp.px(0.32));
    const tip = { x: start.x + dx * reach, y: start.y + dy * reach };
    const head = vp.px(1.4);
    g.fillTriangle(
      tip.x + dx * head,
      tip.y + dy * head,
      tip.x - dy * head * 0.7,
      tip.y + dx * head * 0.7,
      tip.x + dy * head * 0.7,
      tip.y - dx * head * 0.7,
    );
  }

  destroy(): void {
    this.g.destroy();
  }
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (v: number) => v * v * (3 - 2 * v);
