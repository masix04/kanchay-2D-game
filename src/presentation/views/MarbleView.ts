import Phaser from 'phaser';
import type { MarbleSnapshot } from '../../simulation/PhysicsWorld';
import { TEX } from '../textures';
import type { Viewport } from '../Viewport';

/** Sprite + soft shadow for one marble, driven by physics snapshots. */
export class MarbleView {
  private readonly shadow: Phaser.GameObjects.Image;
  private readonly sprite: Phaser.GameObjects.Image;
  private readonly radiusPx: number;

  constructor(
    scene: Phaser.Scene,
    private readonly viewport: Viewport,
    textureKey: string,
    private readonly radiusCm: number,
  ) {
    this.radiusPx = viewport.px(radiusCm);
    const d = this.radiusPx * 2;
    this.shadow = scene.add.image(0, 0, TEX.shadow).setDisplaySize(d * 1.5, d * 1.2).setDepth(2);
    this.sprite = scene.add.image(0, 0, textureKey).setDisplaySize(d, d).setDepth(3);
  }

  sync(snapshot: MarbleSnapshot, dtSec: number): void {
    const p = this.viewport.toScreen(snapshot.position);
    this.sprite.setPosition(p.x, p.y);
    // Light comes from the top-left, so the shadow falls down-right.
    this.shadow.setPosition(p.x + this.radiusPx * 0.35, p.y + this.radiusPx * 0.55);
    // Spin the vanes while rolling so motion reads clearly (cosmetic only).
    if (snapshot.speed > 0) {
      const turn = (snapshot.speed * dtSec) / this.radiusCm;
      this.sprite.rotation += snapshot.velocity.x >= 0 ? turn : -turn;
    }
  }

  destroy(): void {
    this.shadow.destroy();
    this.sprite.destroy();
  }
}
