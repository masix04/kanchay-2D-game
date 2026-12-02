import Phaser from 'phaser';
import type { TableConfig } from '../../config/gameConfig';
import { TEX } from '../textures';
import type { Viewport } from '../Viewport';

/** Draws the static courtyard floor, chalk circle, shooting ring and gaddha. */
export function drawTable(scene: Phaser.Scene, viewport: Viewport, table: TableConfig): void {
  const { courtyard } = table;
  const topLeft = viewport.toScreen({ x: courtyard.minX, z: courtyard.minZ });
  const bottomRight = viewport.toScreen({ x: courtyard.maxX, z: courtyard.maxZ });
  const width = bottomRight.x - topLeft.x;
  const height = bottomRight.y - topLeft.y;

  scene.add.tileSprite(topLeft.x, topLeft.y, width, height, TEX.ground).setOrigin(0, 0).setDepth(0);

  // Edge of the courtyard floor.
  scene.add
    .graphics()
    .lineStyle(viewport.px(0.8), 0x5b3b22, 0.8)
    .strokeRect(topLeft.x, topLeft.y, width, height)
    .setDepth(0);

  const center = viewport.toScreen(table.gaddhaCenter);
  const chalk = scene.add.graphics().setDepth(1);

  // Faint dashed guide where strikers are placed.
  const ringR = viewport.px(table.shootingRingRadius);
  chalk.lineStyle(viewport.px(0.25), 0xf4efe2, 0.22);
  const dashes = 72;
  for (let i = 0; i < dashes; i++) {
    const a0 = (i / dashes) * Math.PI * 2;
    const a1 = a0 + Math.PI / dashes;
    chalk.beginPath();
    chalk.arc(center.x, center.y, ringR, a0, a1);
    chalk.strokePath();
  }

  // Hand-drawn chalk circle: one firm stroke and two lighter, slightly offset passes.
  const r = viewport.px(table.circleRadius);
  chalk.lineStyle(viewport.px(0.55), 0xf8f5ec, 0.9).strokeCircle(center.x, center.y, r);
  chalk.lineStyle(viewport.px(0.3), 0xf8f5ec, 0.35).strokeCircle(center.x + 1.5, center.y - 1, r + 1.5);
  chalk.lineStyle(viewport.px(0.25), 0xf8f5ec, 0.25).strokeCircle(center.x - 1, center.y + 1.5, r - 1.5);

  // The texture includes a soil lip around the hole (hole = 68% of its width).
  const gaddhaSize = (viewport.px(table.gaddhaRadius) * 2) / 0.68;
  scene.add.image(center.x, center.y, TEX.gaddha).setDisplaySize(gaddhaSize, gaddhaSize).setDepth(1);
}
