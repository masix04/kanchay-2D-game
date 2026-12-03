import Phaser from 'phaser';
import type { Obstacle } from '../../core/obstacles';
import { obstacleTexture } from '../textures';
import type { Viewport } from '../Viewport';
import { MARBLE_DEPTH } from './MarbleView';

/** The stones, bumps, bricks and sticks on the ground for this match. */
export class ObstacleView {
  private objects: Phaser.GameObjects.GameObject[] = [];

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly viewport: Viewport,
  ) {}

  show(obstacles: readonly Obstacle[]): void {
    this.clear();
    const vp = this.viewport;
    for (const obstacle of obstacles) {
      const p = vp.toScreen(obstacle.center);
      const round = obstacle.kind === 'stone' || obstacle.kind === 'bump';
      const width = vp.px(round ? obstacle.radius * 2 : obstacle.width);
      const height = vp.px(round ? obstacle.radius * 2 : obstacle.depth);
      const angle = round ? 0 : obstacle.angle;
      const texture = obstacleTexture(this.scene, obstacle, width, height);
      if (obstacle.kind === 'bump') {
        // Part of the floor: it is shaded in its own painting and lies under the marbles' shadows.
        this.objects.push(
          this.scene.add.image(p.x, p.y, texture).setDisplaySize(width, height).setDepth(MARBLE_DEPTH.shadow - 0.3),
        );
        continue;
      }
      // The shadow falls down-right: a dark copy of the shape, offset.
      const drop = vp.px(obstacle.kind === 'stick' ? 0.5 : 0.9);
      const shadow = this.scene.add
        .image(p.x + drop, p.y + drop * 1.2, texture)
        .setDisplaySize(width * 1.04, height * 1.08)
        .setRotation(angle)
        .setTintFill(0x24150a)
        .setAlpha(0.35)
        .setDepth(MARBLE_DEPTH.shadow - 0.2);
      const body = this.scene.add
        .image(p.x, p.y, texture)
        .setDisplaySize(width, height)
        .setRotation(angle)
        .setDepth(MARBLE_DEPTH.shadow - 0.1);
      this.objects.push(shadow, body);
    }
  }

  clear(): void {
    for (const object of this.objects) object.destroy();
    this.objects = [];
  }
}
