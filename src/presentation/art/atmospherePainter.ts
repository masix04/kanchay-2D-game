import { mulberry32, randRange } from './random';

/**
 * Moving and overlay atmosphere: the dappled shadow of a neem tree that leans
 * over the courtyard, a warm vignette, and the small sprites used by effects.
 */

/**
 * Neem canopy shadow: clusters of soft leaf shadows with sunlit gaps.
 * Drawn dark on transparent; shown with a multiply blend at low opacity.
 */
export function paintCanopyShadow(ctx: CanvasRenderingContext2D, size: number, seed = 31): void {
  const rand = mulberry32(seed);
  const c = size / 2;
  // Leaf clusters, denser towards the middle of the tree.
  for (let i = 0; i < 260; i++) {
    const a = rand() * Math.PI * 2;
    const d = Math.sqrt(rand()) * c * 0.92;
    const x = c + Math.cos(a) * d;
    const y = c + Math.sin(a) * d;
    const r = randRange(rand, size * 0.025, size * 0.07) * (1 - (d / c) * 0.4);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(30,26,12,0.30)');
    g.addColorStop(1, 'rgba(30,26,12,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  // Branches.
  ctx.strokeStyle = 'rgba(30,22,10,0.14)';
  ctx.lineCap = 'round';
  for (let i = 0; i < 5; i++) {
    let x = c;
    let y = c;
    let a = rand() * Math.PI * 2;
    ctx.lineWidth = size * 0.012;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let s = 0; s < 8; s++) {
      a += randRange(rand, -0.35, 0.35);
      x += Math.cos(a) * size * 0.05;
      y += Math.sin(a) * size * 0.05;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  // Sun dapples: soft holes punched through the leaves.
  ctx.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 90; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = randRange(rand, size * 0.008, size * 0.025);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(0,0,0,0.9)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalCompositeOperation = 'source-over';
}

/** Warm darkening towards the screen edges, to focus the eye on the circle. */
export function paintVignette(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  const cx = width / 2;
  const cy = height / 2;
  const g = ctx.createRadialGradient(cx, cy, Math.min(width, height) * 0.38, cx, cy, Math.hypot(cx, cy));
  g.addColorStop(0, 'rgba(40,20,6,0)');
  g.addColorStop(1, 'rgba(40,20,6,0.42)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, width, height);
  // A faint golden late-afternoon wash from the top-left.
  const sun = ctx.createRadialGradient(0, 0, 0, 0, 0, Math.hypot(width, height) * 0.7);
  sun.addColorStop(0, 'rgba(255,214,150,0.10)');
  sun.addColorStop(1, 'rgba(255,214,150,0)');
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, width, height);
}

/** Soft white dot for dust and puffs (tinted at runtime). */
export function paintSoftDot(ctx: CanvasRenderingContext2D, size: number): void {
  const c = size / 2;
  const g = ctx.createRadialGradient(c, c, 0, c, c, c);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.5, 'rgba(255,255,255,0.45)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
}

/** Thin bright ring for the flash when two marbles clack together. */
export function paintFlashRing(ctx: CanvasRenderingContext2D, size: number): void {
  const c = size / 2;
  ctx.strokeStyle = 'rgba(255,255,255,0.95)';
  ctx.lineWidth = size * 0.06;
  ctx.beginPath();
  ctx.arc(c, c, c * 0.8, 0, Math.PI * 2);
  ctx.stroke();
  const g = ctx.createRadialGradient(c, c, 0, c, c, c * 0.5);
  g.addColorStop(0, 'rgba(255,255,255,0.9)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
}
