import Phaser from 'phaser';
import { prefersReducedMotion } from '../motion';
import { TEX } from '../textures';
import type { ScreenPoint } from '../Viewport';

const FX_DEPTH = 3.5;

/**
 * Small, cheap effects that make contact feel physical: dust kicked up by
 * rolling and hits, chalk dust where a marble crosses the line, a puff of soil
 * at the gaddha and a bright flash when glass clacks on glass. Particle
 * emitters are created once and reused, so effects never allocate per frame.
 */
export class FxView {
  private readonly dust: Phaser.GameObjects.Particles.ParticleEmitter;
  private readonly trail: Phaser.GameObjects.Particles.ParticleEmitter;
  private readonly chalk: Phaser.GameObjects.Particles.ParticleEmitter;
  private readonly soil: Phaser.GameObjects.Particles.ParticleEmitter;
  private readonly reducedMotion = prefersReducedMotion();

  constructor(private readonly scene: Phaser.Scene) {
    const puff = (tint: number[], extra: Phaser.Types.GameObjects.Particles.ParticleEmitterConfig) =>
      scene.add
        .particles(0, 0, TEX.dust, {
          emitting: false,
          tint,
          lifespan: { min: 380, max: 700 },
          speed: { min: 12, max: 55 },
          angle: { min: 0, max: 360 },
          scale: { start: 0.35, end: 0.9 },
          alpha: { start: 0.45, end: 0 },
          ...extra,
        })
        .setDepth(FX_DEPTH);

    this.dust = puff([0xd9b98a, 0xc9a26e, 0xe6cfa6], {});
    this.trail = puff([0xd9b98a, 0xcfae80], {
      lifespan: { min: 450, max: 750 },
      speed: { min: 2, max: 10 },
      scale: { start: 0.22, end: 0.5 },
      alpha: { start: 0.28, end: 0 },
    });
    this.chalk = puff([0xffffff, 0xf7f2e6], {
      speed: { min: 18, max: 60 },
      scale: { start: 0.18, end: 0.55 },
      alpha: { start: 0.75, end: 0 },
    });
    this.soil = puff([0x6b4a2b, 0x8a6338, 0xb48a5c], {
      speed: { min: 20, max: 70 },
      scale: { start: 0.25, end: 0.6 },
      alpha: { start: 0.7, end: 0 },
      lifespan: { min: 300, max: 600 },
    });
  }

  /** Glass on glass: a brief flash at the contact point; harder hits flash bigger and kick up dust. */
  impact(at: ScreenPoint, strength: number): void {
    const s = Phaser.Math.Clamp(strength, 0, 1);
    const flash = this.scene.add
      .image(at.x, at.y, TEX.flash)
      .setDepth(FX_DEPTH + 0.1)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setScale(0.12 + 0.1 * s)
      .setAlpha(0.5 + 0.5 * s);
    this.scene.tweens.add({
      targets: flash,
      scale: 0.3 + 0.45 * s,
      alpha: 0,
      duration: 160 + 120 * s,
      ease: 'Quad.easeOut',
      onComplete: () => flash.destroy(),
    });
    if (s > 0.25) this.dust.explode(Math.round(2 + 6 * s), at.x, at.y);
    if (s > 0.8) this.shake(0.0025);
  }

  /** A marble bumping the soil ridge. */
  ridgeBump(at: ScreenPoint, strength: number): void {
    this.dust.explode(Math.round(3 + 8 * Phaser.Math.Clamp(strength, 0, 1)), at.x, at.y);
  }

  /** Faint dust left behind a fast-rolling marble. */
  trailAt(at: ScreenPoint): void {
    this.trail.emitParticleAt(at.x, at.y, 1);
  }

  /** The striker leaving the player's fingers. */
  launch(at: ScreenPoint): void {
    this.dust.explode(6, at.x, at.y);
  }

  /** Chalk dust where a marble rolls across the chalk circle. */
  chalkPuff(at: ScreenPoint): void {
    this.chalk.explode(9, at.x, at.y);
  }

  /** Soil flicked up as a marble drops into the gaddha. */
  gaddhaPuff(at: ScreenPoint): void {
    this.soil.explode(12, at.x, at.y);
  }

  private shake(intensity: number): void {
    if (this.reducedMotion) return;
    this.scene.cameras.main.shake(90, intensity);
  }
}
