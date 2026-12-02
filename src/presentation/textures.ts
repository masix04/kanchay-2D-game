import Phaser from 'phaser';
import { PLAYERS } from '../config/gameConfig';

/**
 * Procedurally generated placeholder textures. They are drawn once at boot
 * (no image downloads) and will be replaced by painted art in Milestone 4.
 * Keys are stable so swapping in image files later needs no gameplay changes.
 */
export const TEX = {
  shadow: 'marble-shadow',
  gaddha: 'gaddha',
  ground: 'ground-tile',
  target: (i: number) => `marble-${i % TARGET_VANES.length}`,
  striker: (playerId: string) => `striker-${playerId}`,
} as const;

const MARBLE_TEX_SIZE = 96;

/** Cat's-eye vane colours for the target marbles. */
const TARGET_VANES = ['#1f9d55', '#2563eb', '#f97316', '#dc2626', '#eab308', '#0d9488', '#7c3aed'];

export function generateTextures(scene: Phaser.Scene): void {
  TARGET_VANES.forEach((vane, i) => {
    canvasTexture(scene, TEX.target(i), MARBLE_TEX_SIZE, MARBLE_TEX_SIZE, (ctx) =>
      drawMarble(ctx, MARBLE_TEX_SIZE, { glass: '#d7ece6', vane, vanes: 4, seed: i * 1.7 }),
    );
  });
  for (const player of PLAYERS) {
    const color = '#' + player.color.toString(16).padStart(6, '0');
    canvasTexture(scene, TEX.striker(player.id), MARBLE_TEX_SIZE, MARBLE_TEX_SIZE, (ctx) =>
      drawMarble(ctx, MARBLE_TEX_SIZE, { glass: color, vane: '#ffffff', vanes: 3, seed: 0.4 }),
    );
  }
  canvasTexture(scene, TEX.shadow, 64, 64, drawShadow);
  canvasTexture(scene, TEX.gaddha, 128, 128, drawGaddha);
  canvasTexture(scene, TEX.ground, 256, 256, drawGround);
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

interface MarbleStyle {
  glass: string;
  vane: string;
  vanes: number;
  seed: number;
}

function drawMarble(ctx: CanvasRenderingContext2D, size: number, style: MarbleStyle): void {
  const c = size / 2;
  const r = c - 1;
  ctx.save();
  ctx.beginPath();
  ctx.arc(c, c, r, 0, Math.PI * 2);
  ctx.clip();

  // Glass body, lit from the top-left.
  const body = ctx.createRadialGradient(c - r * 0.3, c - r * 0.35, r * 0.1, c, c, r);
  body.addColorStop(0, '#ffffff');
  body.addColorStop(0.35, style.glass);
  body.addColorStop(1, shade(style.glass, -0.45));
  ctx.fillStyle = body;
  ctx.fillRect(0, 0, size, size);

  // Cat's-eye vanes twisting out from the centre.
  ctx.globalAlpha = 0.9;
  ctx.fillStyle = style.vane;
  for (let i = 0; i < style.vanes; i++) {
    const a = style.seed + (i * Math.PI * 2) / style.vanes;
    ctx.beginPath();
    ctx.moveTo(c, c);
    // A broad, curved petal: out along one edge to the tip, back along the other.
    ctx.quadraticCurveTo(
      c + Math.cos(a + 1.0) * r * 0.85,
      c + Math.sin(a + 1.0) * r * 0.85,
      c + Math.cos(a) * r * 0.95,
      c + Math.sin(a) * r * 0.95,
    );
    ctx.quadraticCurveTo(
      c + Math.cos(a - 0.45) * r * 0.55,
      c + Math.sin(a - 0.45) * r * 0.55,
      c,
      c,
    );
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Darker rim gives the sphere depth.
  const rim = ctx.createRadialGradient(c, c, r * 0.55, c, c, r);
  rim.addColorStop(0, 'rgba(0,0,0,0)');
  rim.addColorStop(1, 'rgba(0,0,0,0.38)');
  ctx.fillStyle = rim;
  ctx.fillRect(0, 0, size, size);

  // Specular highlight plus a soft bounce light on the opposite side.
  const spec = ctx.createRadialGradient(c - r * 0.38, c - r * 0.42, 0, c - r * 0.38, c - r * 0.42, r * 0.42);
  spec.addColorStop(0, 'rgba(255,255,255,0.95)');
  spec.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = spec;
  ctx.fillRect(0, 0, size, size);
  const bounce = ctx.createRadialGradient(c + r * 0.4, c + r * 0.45, 0, c + r * 0.4, c + r * 0.45, r * 0.35);
  bounce.addColorStop(0, 'rgba(255,255,255,0.25)');
  bounce.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = bounce;
  ctx.fillRect(0, 0, size, size);
  ctx.restore();
}

function drawShadow(ctx: CanvasRenderingContext2D, w: number): void {
  const c = w / 2;
  const g = ctx.createRadialGradient(c, c, 0, c, c, c);
  g.addColorStop(0, 'rgba(30,18,8,0.55)');
  g.addColorStop(0.6, 'rgba(30,18,8,0.25)');
  g.addColorStop(1, 'rgba(30,18,8,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, w);
}

function drawGaddha(ctx: CanvasRenderingContext2D, w: number): void {
  const c = w / 2;
  // Raised lip of loose soil around the hole.
  const lip = ctx.createRadialGradient(c, c, c * 0.6, c, c, c);
  lip.addColorStop(0, 'rgba(120,84,50,0.9)');
  lip.addColorStop(1, 'rgba(120,84,50,0)');
  ctx.fillStyle = lip;
  ctx.fillRect(0, 0, w, w);
  // The hole itself, darker towards the bottom.
  const hole = ctx.createRadialGradient(c + c * 0.08, c + c * 0.12, 0, c, c, c * 0.68);
  hole.addColorStop(0, '#120a04');
  hole.addColorStop(0.7, '#2b1a0c');
  hole.addColorStop(1, '#5a3d22');
  ctx.fillStyle = hole;
  ctx.beginPath();
  ctx.arc(c, c, c * 0.68, 0, Math.PI * 2);
  ctx.fill();
}

function drawGround(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  const rand = mulberry32(7);
  ctx.fillStyle = '#b48a5c';
  ctx.fillRect(0, 0, w, h);
  // Mottled packed earth.
  for (let i = 0; i < 90; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const r = 8 + rand() * 26;
    const tone = rand() < 0.5 ? '90,60,32' : '214,180,130';
    const alpha = 0.08 + rand() * 0.08;
    // Draw wrapped copies so the tile repeats seamlessly.
    for (const dx of [-w, 0, w]) {
      for (const dy of [-h, 0, h]) {
        const cx = x + dx;
        const cy = y + dy;
        const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
        g.addColorStop(0, `rgba(${tone},${alpha})`);
        g.addColorStop(1, `rgba(${tone},0)`);
        ctx.fillStyle = g;
        ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
      }
    }
  }
  // Grit and small pebbles.
  for (let i = 0; i < 900; i++) {
    const light = rand() < 0.4;
    ctx.fillStyle = light ? 'rgba(235,210,170,0.45)' : 'rgba(70,45,22,0.35)';
    const s = rand() < 0.95 ? 1 + rand() : 2 + rand() * 2;
    ctx.fillRect(rand() * w, rand() * h, s, s);
  }
}

/** Darkens (amount < 0) or lightens (amount > 0) a #rrggbb colour. */
function shade(hex: string, amount: number): string {
  const n = Number.parseInt(hex.slice(1), 16);
  const channel = (v: number) => {
    const out = amount < 0 ? v * (1 + amount) : v + (255 - v) * amount;
    return Math.round(Math.min(255, Math.max(0, out)));
  };
  const r = channel((n >> 16) & 255);
  const g = channel((n >> 8) & 255);
  const b = channel(n & 255);
  return `rgb(${r},${g},${b})`;
}

/** Small deterministic PRNG so generated textures look identical every load. */
function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
