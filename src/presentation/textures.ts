import Phaser from 'phaser';
import { PLAYERS, TABLE, VIEW } from '../config/gameConfig';
import { paintCanopyShadow, paintFlashRing, paintSoftDot } from './art/atmospherePainter';
import { paintCourtyard } from './art/courtyardPainter';
import { paintCaustic, paintMarbleCore, paintMarbleLighting, paintMarbleShadow } from './art/marblePainter';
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
  /** Rotating core of a player's striker. */
  striker: (playerId: string) => `striker-${playerId}`,
} as const;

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
  const player = PLAYERS.find((p) => TEX.striker(p.id) === textureKey);
  return player?.color ?? 0xffffff;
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
  for (const player of PLAYERS) {
    canvasTexture(scene, TEX.striker(player.id), MARBLE_TEX_SIZE, MARBLE_TEX_SIZE, (ctx) =>
      paintMarbleCore(ctx, MARBLE_TEX_SIZE, { glass: cssColor(player.color), vane: '#ffffff', vanes: 3, seed: 0.4 }),
    );
  }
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
