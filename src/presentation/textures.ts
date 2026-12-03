import Phaser from 'phaser';
import { TABLE, VIEW } from '../config/gameConfig';
import { STRIKER_DESIGNS, type StrikerDesignId } from '../config/strikerDesigns';
import type { Obstacle } from '../core/obstacles';
import type { PlayerProfile } from '../core/types';
import { paintCanopyShadow, paintFlashRing, paintSoftDot } from './art/atmospherePainter';
import { paintCourtyard } from './art/courtyardPainter';
import {
  paintCaustic,
  paintMarbleCore,
  paintMarbleLighting,
  paintMarbleShadow,
  strikerStyle,
} from './art/marblePainter';
import { paintBrick, paintBump, paintStick, paintStone } from './art/obstaclePainter';
import { cssColor } from './textStyle';
import { Viewport } from './Viewport';

/**
 * All artwork is painted procedurally into canvas textures once at boot: no
 * image downloads, no licensing questions, identical on every device. Keys are
 * stable, so swapping in painted image files later needs no gameplay changes.
 */
export const TEX = {
  courtyard: 'courtyard',
  canopy: 'canopy-shadow',
  shadow: 'marble-shadow',
  caustic: 'marble-caustic',
  marbleLight: 'marble-light',
  dust: 'fx-dust',
  flash: 'fx-flash',
  /** Rotating core of target marble i. */
  target: (i: number) => `marble-${i % TARGET_STYLES.length}`,
  /** Rotating core of a player's striker in one design. */
  striker: (playerId: string, design: StrikerDesignId) => `striker-${playerId}-${design}`,
} as const;

/** Caustic colour of each striker texture painted so far. */
const strikerTints = new Map<string, number>();

/** The screen mapping every scene uses (design resolution ↔ centimetres). */
export const createViewport = (): Viewport =>
  new Viewport(VIEW.designWidth, VIEW.designHeight, VIEW.widthCm, VIEW.heightCm);

const MARBLE_TEX_SIZE = 128;

/** Cat's-eye vane colours of the seven target marbles, in clear greenish glass. */
const TARGET_STYLES = ['#1f9d55', '#2563eb', '#f97316', '#dc2626', '#eab308', '#0d9488', '#7c3aed'].map(
  (vane, i) => ({ glass: '#cfe6df', vane, vanes: 4, seed: i * 1.7 }),
);

/** Colour of the light a marble focuses onto the ground (tints its caustic). */
export function causticTint(textureKey: string): number {
  const target = TARGET_STYLES.find((_, i) => TEX.target(i) === textureKey);
  if (target) return Number.parseInt(target.vane.slice(1), 16);
  return strikerTints.get(textureKey) ?? 0xffffff;
}

/** The core texture of a player's striker in a design, painted the first time it is needed. */
export function strikerTexture(scene: Phaser.Scene, player: PlayerProfile, design: StrikerDesignId): string {
  const key = TEX.striker(player.id, design);
  const style = strikerStyle(design, cssColor(player.color));
  canvasTexture(scene, key, MARBLE_TEX_SIZE, MARBLE_TEX_SIZE, (ctx) => paintMarbleCore(ctx, MARBLE_TEX_SIZE, style));
  // Light through the glass takes the glass colour; through pearl, its sheen.
  const tint = STRIKER_DESIGNS[design].pattern === 'pearl' ? style.vane : style.glass;
  strikerTints.set(key, Number.parseInt(tint.slice(1), 16));
  return key;
}

/**
 * Paints every texture. `courtyardScale` paints the courtyard at a higher
 * resolution than the design size, so it stays sharp when the camera zooms in
 * on high-density screens.
 */
export function generateTextures(scene: Phaser.Scene, courtyardScale = 1): void {
  TARGET_STYLES.forEach((style, i) => {
    canvasTexture(scene, TEX.target(i), MARBLE_TEX_SIZE, MARBLE_TEX_SIZE, (ctx) =>
      paintMarbleCore(ctx, MARBLE_TEX_SIZE, style),
    );
  });
  canvasTexture(scene, TEX.marbleLight, MARBLE_TEX_SIZE, MARBLE_TEX_SIZE, (ctx) =>
    paintMarbleLighting(ctx, MARBLE_TEX_SIZE),
  );
  canvasTexture(scene, TEX.shadow, 64, 64, (ctx) => paintMarbleShadow(ctx, 64));
  canvasTexture(scene, TEX.caustic, 32, 32, (ctx) => paintCaustic(ctx, 32));
  canvasTexture(scene, TEX.dust, 32, 32, (ctx) => paintSoftDot(ctx, 32));
  canvasTexture(scene, TEX.flash, 64, 64, (ctx) => paintFlashRing(ctx, 64));
  canvasTexture(scene, TEX.canopy, 512, 512, (ctx) => paintCanopyShadow(ctx, 512));
  const s = courtyardScale;
  canvasTexture(scene, TEX.courtyard, Math.round(VIEW.designWidth * s), Math.round(VIEW.designHeight * s), (ctx) => {
    ctx.scale(s, s);
    paintCourtyard(ctx, { viewport: createViewport(), table: TABLE, width: VIEW.designWidth, height: VIEW.designHeight });
  });
}

const OBSTACLE_PAINTERS = { stone: paintStone, bump: paintBump, brick: paintBrick, stick: paintStick } as const;

/** The texture for one obstacle, painted the first time it is needed, at twice its screen size. */
export function obstacleTexture(scene: Phaser.Scene, obstacle: Obstacle, width: number, height: number): string {
  const key = `obstacle-${obstacle.id}`;
  const seed = [...obstacle.id].reduce((s, c) => s * 31 + c.charCodeAt(0), 7) >>> 0;
  canvasTexture(scene, key, Math.ceil(width * 2), Math.ceil(height * 2), (ctx, w, h) =>
    OBSTACLE_PAINTERS[obstacle.kind](ctx, w, h, seed),
  );
  return key;
}

function canvasTexture(
  scene: Phaser.Scene,
  key: string,
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
): void {
  if (scene.textures.exists(key)) return;
  const tex = scene.textures.createCanvas(key, width, height);
  if (!tex) return;
  draw(tex.getContext(), width, height);
  tex.refresh();
}
