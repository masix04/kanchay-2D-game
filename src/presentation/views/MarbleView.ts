import Phaser from 'phaser';
import type { Vec2 } from '../../core/vec2';
import type { MarbleSnapshot } from '../../simulation/PhysicsWorld';
import { causticTint, TEX } from '../textures';
import type { Viewport } from '../Viewport';

/** Draw order of a marble's layers (see EnvironmentView for the full stack). */
export const MARBLE_DEPTH = { shadow: 2, caustic: 2.1, core: 3, light: 3.1 } as const;
/** Marbles lying in the gaddha bowl are drawn under everything still rolling on the floor. */
const BOWL_DEPTH = { shadow: 1, core: 1.1, light: 1.15 } as const;
/** Marbles in the bowl look a little smaller and darker: they lie below the floor, partly in shade. */
export const BOWL_MARBLE_SCALE = 0.78;
const BOWL_TINT = 0xb8a48e;

/**
 * One marble on screen, in four layers driven by physics snapshots:
 * contact shadow, caustic (light focused through the glass), the core that
 * rolls, and the fixed lighting on top.
 */
export class MarbleView {
  private readonly shadow: Phaser.GameObjects.Image;
  private readonly caustic: Phaser.GameObjects.Image;
  private readonly core: Phaser.GameObjects.Image;
  private readonly light: Phaser.GameObjects.Image;
  private readonly radiusPx: number;
  private readonly base: { core: number; shadowX: number; shadowY: number; caustic: number };

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly viewport: Viewport,
    coreTexture: string,
    private readonly radiusCm: number,
  ) {
    this.radiusPx = viewport.px(radiusCm);
    const d = this.radiusPx * 2;
    this.shadow = scene.add.image(0, 0, TEX.shadow).setDisplaySize(d * 1.55, d * 1.25).setDepth(MARBLE_DEPTH.shadow);
    this.caustic = scene.add
      .image(0, 0, TEX.caustic)
      .setDisplaySize(d * 0.75, d * 0.6)
      .setDepth(MARBLE_DEPTH.caustic)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setAlpha(0.55);
    this.core = scene.add.image(0, 0, coreTexture).setDisplaySize(d, d).setDepth(MARBLE_DEPTH.core);
    this.light = scene.add.image(0, 0, TEX.marbleLight).setDisplaySize(d, d).setDepth(MARBLE_DEPTH.light);
    this.base = {
      core: this.core.scaleX,
      shadowX: this.shadow.scaleX,
      shadowY: this.shadow.scaleY,
      caustic: this.caustic.scaleX,
    };
    this.caustic.setTint(causticTint(coreTexture));
  }

  private get layers(): Phaser.GameObjects.Image[] {
    return [this.shadow, this.caustic, this.core, this.light];
  }

  sync(snapshot: MarbleSnapshot, dtSec: number): void {
    this.setPosition(snapshot.position);
    // Turn the core while rolling; the lighting layer stays put, like the sun.
    if (snapshot.speed > 0) {
      const turn = (snapshot.speed * dtSec) / this.radiusCm;
      this.core.rotation += snapshot.velocity.x >= 0 ? turn : -turn;
    }
  }

  setPosition(position: Vec2): void {
    const p = this.viewport.toScreen(position);
    const r = this.radiusPx;
    this.core.setPosition(p.x, p.y);
    this.light.setPosition(p.x, p.y);
    // Light comes from the top-left, so the shadow falls down-right with the caustic inside it.
    this.shadow.setPosition(p.x + r * 0.4, p.y + r * 0.6);
    this.caustic.setPosition(p.x + r * 0.7, p.y + r * 0.9);
  }

  setTexture(coreTexture: string): void {
    this.core.setTexture(coreTexture);
    this.caustic.setTint(causticTint(coreTexture));
  }

  /** Restores a marble that sank or faded, e.g. the striker at the start of a turn. */
  reset(): void {
    this.scene.tweens.killTweensOf(this.layers);
    this.shadow.setDepth(MARBLE_DEPTH.shadow);
    this.caustic.setDepth(MARBLE_DEPTH.caustic);
    this.core.setDepth(MARBLE_DEPTH.core);
    this.light.setDepth(MARBLE_DEPTH.light);
    this.core.setScale(this.base.core).setAlpha(1).clearTint().setVisible(true);
    this.light.setScale(this.base.core).setAlpha(1).setVisible(true);
    this.shadow.setScale(this.base.shadowX, this.base.shadowY).setAlpha(1).setVisible(true);
    this.caustic.setScale(this.base.caustic).setAlpha(0.55).setVisible(true);
  }

  /**
   * Shows a striker waiting for its owner's next turn, faded, where it will be
   * played from. It is not on the floor physically, so it is drawn under
   * everything that is.
   */
  showParked(position: Vec2, coreTexture: string): void {
    this.reset();
    this.setTexture(coreTexture);
    this.setPosition(position);
    this.caustic.setVisible(false);
    this.shadow.setDepth(BOWL_DEPTH.shadow).setAlpha(0.3);
    this.core.setDepth(BOWL_DEPTH.core).setAlpha(0.5);
    this.light.setDepth(BOWL_DEPTH.light).setAlpha(0.4);
  }

  hide(): void {
    this.scene.tweens.killTweensOf(this.layers);
    for (const layer of this.layers) layer.setVisible(false);
  }

  /**
   * Rolls down into the gaddha bowl and settles at `slot`, where it stays in view.
   * `order` stacks later marbles on top of earlier ones.
   */
  dropIntoBowl(slot: Vec2, order: number): void {
    const to = this.viewport.toScreen(slot);
    const r = this.radiusPx * BOWL_MARBLE_SCALE;
    this.scene.tweens.killTweensOf(this.layers);
    this.caustic.setVisible(false);
    const lift = order * 0.01;
    this.shadow.setDepth(BOWL_DEPTH.shadow + lift);
    this.core.setDepth(BOWL_DEPTH.core + lift).setTint(BOWL_TINT);
    this.light.setDepth(BOWL_DEPTH.light + lift);
    const scale = this.base.core * BOWL_MARBLE_SCALE;
    const tween = { duration: 420, ease: 'Quad.easeOut' };
    this.scene.tweens.add({ targets: [this.core, this.light], x: to.x, y: to.y, scale, ...tween });
    this.scene.tweens.add({
      targets: this.shadow,
      x: to.x + r * 0.25,
      y: to.y + r * 0.35,
      scaleX: this.base.shadowX * BOWL_MARBLE_SCALE * 0.85,
      scaleY: this.base.shadowY * BOWL_MARBLE_SCALE * 0.85,
      alpha: 0.8,
      ...tween,
    });
  }

  /** Lifts off the floor and fades away, for a knocked-out marble being collected. */
  collect(): void {
    this.scene.tweens.add({
      targets: [this.core, this.light],
      scale: this.base.core * 1.35,
      alpha: 0,
      duration: 520,
      ease: 'Quad.easeOut',
    });
    this.scene.tweens.add({ targets: [this.shadow, this.caustic], alpha: 0, duration: 300 });
  }

  /** Pops the marble in at a spot, e.g. racked at the start, returned after a foul or re-racked. */
  reappear(position: Vec2, delayMs = 0): void {
    this.reset();
    this.setPosition(position);
    for (const layer of this.layers) layer.setAlpha(0);
    this.core.setScale(this.base.core * 1.6);
    this.light.setScale(this.base.core * 1.6);
    this.scene.tweens.add({
      targets: [this.core, this.light],
      alpha: 1,
      scale: this.base.core,
      duration: 320,
      delay: delayMs,
      ease: 'Bounce.easeOut',
    });
    this.scene.tweens.add({ targets: this.shadow, alpha: 1, duration: 320, delay: delayMs });
    this.scene.tweens.add({ targets: this.caustic, alpha: 0.55, duration: 320, delay: delayMs });
  }

  destroy(): void {
    this.scene.tweens.killTweensOf(this.layers);
    for (const layer of this.layers) layer.destroy();
  }
}
