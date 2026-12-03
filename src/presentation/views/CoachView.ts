import Phaser from 'phaser';
import { normalize, sub, type Vec2 } from '../../core/vec2';
import type { Viewport } from '../Viewport';

/** The demo alternates: first how to move the striker, then how to shoot. */
const MOVE_MS = 1800;
const SHOOT_MS = 2200;
const LOOP_MS = MOVE_MS + SHOOT_MS;
/** How far (cm) the ghost finger slides the striker each way. */
const SLIDE_CM = 3.5;
/** How far back (cm) the ghost finger drags to shoot. */
const PULL_CM = 9;
/** The shooting finger presses this far (cm) beyond the part of the striker that picks it up. */
const OFF_STRIKER_CM = 2;

export interface CoachDemo {
  readonly striker: Vec2;
  /** Where the demo shot goes. */
  readonly target: Vec2;
  /** A press this close (cm) to the striker moves it; the shooting finger presses further off. */
  readonly pickRadius: number;
  /** The way the striker can be dragged from where it is (unit vector). */
  readonly slide: Vec2;
}

/**
 * A ghost finger that shows a new player the two gestures: it drags the
 * striker itself to move it, then presses away from the striker, drags back
 * and lets go, and an arrow shows the shot going the opposite way. Drawn in
 * the scene so it sits exactly on the striker at any zoom, on any screen.
 */
export class CoachView {
  private readonly g: Phaser.GameObjects.Graphics;

  constructor(
    scene: Phaser.Scene,
    private readonly viewport: Viewport,
  ) {
    this.g = scene.add.graphics().setDepth(5.5);
  }

  /** Draws the demo; `null` hides it. */
  render(demo: CoachDemo | null, timeMs: number): void {
    this.g.clear();
    if (!demo) return;
    const t = timeMs % LOOP_MS;
    if (t < MOVE_MS) this.drawMove(demo, t / MOVE_MS);
    else this.drawShoot(demo, (t - MOVE_MS) / SHOOT_MS);
  }

  /** The finger on the striker slides it one way, then the other, then back. */
  private drawMove(demo: CoachDemo, t: number): void {
    const vp = this.viewport;
    const g = this.g;
    const fade = Math.min(clamp01(t / 0.1), clamp01((1 - t) / 0.1));
    const swing = Math.sin(clamp01((t - 0.1) / 0.8) * Math.PI * 2) * SLIDE_CM;
    const at = vp.toScreen({ x: demo.striker.x + demo.slide.x * swing, z: demo.striker.z + demo.slide.z * swing });
    // A ghost of the striker under the finger, so it is clear the striker itself is being dragged.
    g.lineStyle(vp.px(0.25), 0xffffff, 0.7 * fade).strokeCircle(at.x, at.y, vp.px(1.5));
    this.finger(at, fade);
  }

  /** The finger presses off the striker, drags straight back and lets go; the arrow flies. */
  private drawShoot(demo: CoachDemo, t: number): void {
    const vp = this.viewport;
    const g = this.g;
    const toTarget = normalize(sub(demo.target, demo.striker));
    // 0–0.15 press, 0.15–0.55 drag back, 0.55–0.7 hold, 0.7–1 released.
    const pull = smooth(clamp01((t - 0.15) / 0.4));
    const released = t >= 0.7;
    const fade = released ? 1 - clamp01((t - 0.7) / 0.3) : clamp01(t / 0.12);

    const start = vp.toScreen(demo.striker);
    const pressAt = vp.px(demo.pickRadius + OFF_STRIKER_CM);
    const grab = { x: start.x - toTarget.x * pressAt, y: start.y - toTarget.z * pressAt };
    const back = vp.px(PULL_CM * pull);
    const finger = { x: grab.x - toTarget.x * back, y: grab.y - toTarget.z * back };

    if (!released) {
      g.lineStyle(vp.px(0.25), 0xffffff, 0.55 * fade).lineBetween(grab.x, grab.y, finger.x, finger.y);
      this.finger(finger, fade);
    }

    // The shot: an arrow from the striker that grows with the pull and flies off on release.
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

  private finger(at: { x: number; y: number }, alpha: number): void {
    const vp = this.viewport;
    this.g.fillStyle(0xffffff, 0.28 * alpha).fillCircle(at.x, at.y, vp.px(2.2));
    this.g.lineStyle(vp.px(0.3), 0xffffff, 0.9 * alpha).strokeCircle(at.x, at.y, vp.px(2.2));
    this.g.fillStyle(0xffffff, 0.9 * alpha).fillCircle(at.x, at.y, vp.px(0.7));
  }

  destroy(): void {
    this.g.destroy();
  }
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (v: number) => v * v * (3 - 2 * v);
