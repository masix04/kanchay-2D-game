import type Phaser from 'phaser';
import { TEXT_STYLE } from '../textStyle';
import type { ScreenPoint } from '../Viewport';

/**
 * A short text that pops up at a point in the world and floats away, e.g. "+3"
 * over the gaddha. It keeps the same size on screen whatever the camera zoom,
 * and is rendered at the canvas resolution so it stays sharp.
 */
export function popText(
  scene: Phaser.Scene,
  at: ScreenPoint,
  text: string,
  color: string,
  delayMs = 0,
): void {
  const renderScale = 1 / scene.scale.zoom; // canvas pixels per CSS pixel
  const zoom = scene.cameras.main.zoom; // canvas pixels per world unit
  const size = renderScale / zoom; // world units per CSS pixel
  const label = scene.add
    .text(at.x, at.y, text, {
      ...TEXT_STYLE,
      fontSize: '30px',
      fontStyle: 'bold',
      color,
      strokeThickness: 6,
      resolution: renderScale,
    })
    .setOrigin(0.5)
    .setDepth(20)
    .setScale(0.4 * size)
    .setAlpha(0);
  scene.tweens.chain({
    targets: label,
    tweens: [
      { scale: size, alpha: 1, duration: 180, ease: 'Back.easeOut', delay: delayMs },
      { y: at.y - 46 * size, alpha: 0, duration: 900, ease: 'Quad.easeIn', delay: 350 },
    ],
    onComplete: () => label.destroy(),
  });
}
