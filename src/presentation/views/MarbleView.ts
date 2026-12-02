import Phaser from 'phaser';
import type { Vec2 } from '../../core/vec2';
import type { MarbleSnapshot } from '../../simulation/PhysicsWorld';
import { TEX } from '../textures';
import type { Viewport } from '../Viewport';

/** Sprite + soft shadow for one marble, driven by physics snapshots. */
export class MarbleView {
  private readonly shadow: Phaser.GameObjects.Image;
  private readonly sprite: Phaser.GameObjects.Image;
  private readonly radiusPx: number;
  private readonly baseScale: { sprite: number; shadowX: number; shadowY: number };

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly viewport: Viewport,
    textureKey: string,
    private readonly radiusCm: number,
  ) {
    this.radiusPx = viewport.px(radiusCm);
    const d = this.radiusPx * 2;
    this.shadow = scene.add.image(0, 0, TEX.shadow).setDisplaySize(d * 1.5, d * 1.2).setDepth(2);
    this.sprite = scene.add.image(0, 0, textureKey).setDisplaySize(d, d).setDepth(3);
    this.baseScale = { sprite: this.sprite.scaleX, shadowX: this.shadow.scaleX, shadowY: this.shadow.scaleY };
  }

  sync(snapshot: MarbleSnapshot, dtSec: number): void {
    this.setPosition(snapshot.position);
    // Spin the vanes while rolling so motion reads clearly (cosmetic only).
    if (snapshot.speed > 0) {
      const turn = (snapshot.speed * dtSec) / this.radiusCm;
      this.sprite.rotation += snapshot.velocity.x >= 0 ? turn : -turn;
    }
  }

  setPosition(position: Vec2): void {
    const p = this.viewport.toScreen(position);
    this.sprite.setPosition(p.x, p.y);
    // Light comes from the top-left, so the shadow falls down-right.
    this.shadow.setPosition(p.x + this.radiusPx * 0.35, p.y + this.radiusPx * 0.55);
  }

  setTexture(textureKey: string): void {
    this.sprite.setTexture(textureKey);
  }

  /** Restores a marble that sank or faded, e.g. the striker at the start of a turn. */
  reset(): void {
    this.scene.tweens.killTweensOf([this.sprite, this.shadow]);
    this.sprite.setScale(this.baseScale.sprite).setAlpha(1).clearTint().setVisible(true);
    this.shadow.setScale(this.baseScale.shadowX, this.baseScale.shadowY).setAlpha(1).setVisible(true);
  }

  /** Rolls into the hole, shrinking and darkening as it drops. */
  sinkInto(holeCenter: Vec2): void {
    const hole = this.viewport.toScreen(holeCenter);
    this.scene.tweens.killTweensOf([this.sprite, this.shadow]);
    this.shadow.setVisible(false);
    this.sprite.setTint(0x8a7a6a);
    this.scene.tweens.add({
      targets: this.sprite,
      x: hole.x,
      y: hole.y,
      scale: this.baseScale.sprite * 0.55,
      alpha: 0,
      duration: 380,
      ease: 'Quad.easeIn',
      onComplete: () => this.sprite.setVisible(false),
    });
  }

  /** Pops the marble in at a new spot, e.g. returned after a foul or re-racked. */
  reappear(position: Vec2, delayMs = 0): void {
    this.reset();
    this.setPosition(position);
    this.sprite.setAlpha(0).setScale(this.baseScale.sprite * 1.6);
    this.shadow.setAlpha(0);
    this.scene.tweens.add({
      targets: this.sprite,
      alpha: 1,
      scale: this.baseScale.sprite,
      duration: 320,
      delay: delayMs,
      ease: 'Bounce.easeOut',
    });
    this.scene.tweens.add({ targets: this.shadow, alpha: 1, duration: 320, delay: delayMs });
  }

  /** Lifts off the floor and fades away, for a knocked-out marble being collected. */
  collect(): void {
    this.scene.tweens.add({
      targets: this.sprite,
      scale: this.baseScale.sprite * 1.35,
      alpha: 0,
      duration: 520,
      ease: 'Quad.easeOut',
    });
    this.scene.tweens.add({ targets: this.shadow, alpha: 0, duration: 300 });
  }

  destroy(): void {
    this.scene.tweens.killTweensOf([this.sprite, this.shadow]);
    this.shadow.destroy();
    this.sprite.destroy();
  }
}
