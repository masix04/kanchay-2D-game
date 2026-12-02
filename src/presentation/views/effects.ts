import type Phaser from 'phaser';
import { TEXT_STYLE } from '../textStyle';
import type { ScreenPoint } from '../Viewport';

/** A short text that pops up at a point and floats away, e.g. "+3" over the gaddha. */
export function popText(
  scene: Phaser.Scene,
  at: ScreenPoint,
  text: string,
  color: string,
  delayMs = 0,
): void {
  const label = scene.add
    .text(at.x, at.y, text, { ...TEXT_STYLE, fontSize: '30px', fontStyle: 'bold', color, strokeThickness: 6 })
    .setOrigin(0.5)
    .setDepth(20)
    .setScale(0.4)
    .setAlpha(0);
  scene.tweens.chain({
    targets: label,
    tweens: [
      { scale: 1, alpha: 1, duration: 180, ease: 'Back.easeOut', delay: delayMs },
      { y: at.y - 46, alpha: 0, duration: 900, ease: 'Quad.easeIn', delay: 350 },
    ],
    onComplete: () => label.destroy(),
  });
}
