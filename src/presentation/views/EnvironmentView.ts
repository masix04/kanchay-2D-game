import Phaser from 'phaser';
import { VIEW } from '../../config/gameConfig';
import { prefersReducedMotion } from '../motion';
import { TEX } from '../textures';

/**
 * The courtyard around the game. Draw order, back to front:
 *
 *   0    painted courtyard (floor, ridge, throwing line, gaddha) — one static image
 *   1.5  striker guide on the throwing line
 *   1.8  stones, bricks and sticks
 *   2–3  marbles (shadow, caustic, rolling core, lighting)
 *   3.5  effects (dust, chalk puffs, flashes)
 *   4.5  neem-tree shadow, swaying gently over everything on the floor
 *   5    aim guide
 *   (the vignette is a CSS layer over the canvas, so it frames the screen, not the world)
 *   10+  HUD, popups, banners
 */
export const ENV_DEPTH = { courtyard: 0, canopy: 4.5 } as const;

export class EnvironmentView {
  private readonly canopy: Phaser.GameObjects.Image;

  constructor(scene: Phaser.Scene) {
    // World space is the design size; the camera scales it to the screen.
    const width = VIEW.designWidth;
    const height = VIEW.designHeight;
    scene.add
      .image(0, 0, TEX.courtyard)
      .setOrigin(0, 0)
      .setDisplaySize(width, height)
      .setDepth(ENV_DEPTH.courtyard);

    // The tree stands beyond the top-right corner; its shadow reaches into the courtyard.
    this.canopy = scene.add
      .image(width * 0.97, height * 0.02, TEX.canopy)
      .setDisplaySize(width * 0.55, width * 0.55)
      .setDepth(ENV_DEPTH.canopy)
      .setBlendMode(Phaser.BlendModes.MULTIPLY)
      .setAlpha(0.85);

    if (!prefersReducedMotion()) {
      // Leaves stir in a light breeze.
      scene.tweens.add({
        targets: this.canopy,
        x: this.canopy.x - 7,
        y: this.canopy.y + 4,
        angle: 1.4,
        duration: 3800,
        ease: 'Sine.easeInOut',
        yoyo: true,
        repeat: -1,
      });
    }
  }
}
