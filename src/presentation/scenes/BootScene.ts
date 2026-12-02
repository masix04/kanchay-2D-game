import Phaser from 'phaser';
import { VIEW } from '../../config/gameConfig';
import { generateTextures } from '../textures';

export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  create(): void {
    generateTextures(this, courtyardPaintScale(this));
    this.scene.start('Game');
  }
}

/**
 * How finely to paint the courtyard. On a large or high-density screen the
 * camera shows it at more than one canvas pixel per design pixel, so it is
 * painted at up to 2× to stay sharp (half steps keep memory reasonable).
 */
function courtyardPaintScale(scene: Phaser.Scene): number {
  const fit = Math.min(scene.scale.width / VIEW.designWidth, scene.scale.height / VIEW.designHeight);
  // Small screens zoom in on the play area (~1.6× the fit), so allow for that too.
  const needed = Math.max(fit, Math.min(fit * 1.6, 2));
  return Math.min(2, Math.max(1, Math.ceil(needed * 2) / 2));
}
