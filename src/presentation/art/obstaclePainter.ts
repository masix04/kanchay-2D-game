import { mulberry32, randRange, type Random } from './random';

/**
 * Stones, bumps, bricks and sticks, each painted once to fill a canvas of its own
 * size. Light comes from the top-left, as everywhere in the scene.
 */

export function paintStone(ctx: CanvasRenderingContext2D, width: number, height: number, seed: number): void {
  const rand = mulberry32(seed);
  const cx = width / 2;
  const cy = height / 2;
  const r = Math.min(cx, cy) - 1;
  // A slightly lumpy outline that stays close to the circle the marbles bounce off.
  ctx.beginPath();
  const points = 18;
  for (let i = 0; i < points; i++) {
    const a = (i / points) * Math.PI * 2;
    const d = r * randRange(rand, 0.94, 1);
    const x = cx + Math.cos(a) * d;
    const y = cy + Math.sin(a) * d;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  const body = ctx.createRadialGradient(cx - r * 0.4, cy - r * 0.45, r * 0.1, cx, cy, r * 1.15);
  body.addColorStop(0, 'rgb(205,194,174)');
  body.addColorStop(0.5, 'rgb(148,136,118)');
  body.addColorStop(1, 'rgb(86,76,64)');
  ctx.fillStyle = body;
  ctx.fill();
  ctx.lineWidth = Math.max(1, r * 0.04);
  ctx.strokeStyle = 'rgba(50,38,26,0.7)';
  ctx.stroke();
  ctx.save();
  ctx.clip();
  speckle(ctx, rand, width, height, 90);
  ctx.restore();
}

/**
 * A low mound of packed earth: no hard edge, just a sunlit top-left side, a
 * shaded bottom-right side and a soft foot that fades into the floor.
 */
export function paintBump(ctx: CanvasRenderingContext2D, width: number, height: number, seed: number): void {
  const rand = mulberry32(seed);
  const cx = width / 2;
  const cy = height / 2;
  const r = Math.min(cx, cy);
  // The mound's body, fading out at the foot.
  const body = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
  body.addColorStop(0, 'rgba(158,112,66,0.75)');
  body.addColorStop(0.7, 'rgba(140,96,54,0.55)');
  body.addColorStop(1, 'rgba(140,96,54,0)');
  ctx.fillStyle = body;
  ctx.fillRect(0, 0, width, height);
  // Sunlight on the top-left slope.
  const lit = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.32, 0, cx - r * 0.3, cy - r * 0.32, r * 0.72);
  lit.addColorStop(0, 'rgba(248,218,170,0.85)');
  lit.addColorStop(0.55, 'rgba(240,206,156,0.35)');
  lit.addColorStop(1, 'rgba(240,206,156,0)');
  ctx.fillStyle = lit;
  ctx.fillRect(0, 0, width, height);
  // Shade on the bottom-right slope.
  const shade = ctx.createRadialGradient(cx + r * 0.42, cy + r * 0.45, 0, cx + r * 0.42, cy + r * 0.45, r * 0.62);
  shade.addColorStop(0, 'rgba(58,34,14,0.7)');
  shade.addColorStop(0.6, 'rgba(58,34,14,0.3)');
  shade.addColorStop(1, 'rgba(58,34,14,0)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, width, height);
  // A little loose grit on top.
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.8, 0, Math.PI * 2);
  ctx.clip();
  speckle(ctx, rand, width, height, 40);
  ctx.restore();
}

export function paintBrick(ctx: CanvasRenderingContext2D, width: number, height: number, seed: number): void {
  const rand = mulberry32(seed);
  const edge = Math.max(2, height * 0.16);
  const body = ctx.createLinearGradient(0, 0, 0, height);
  body.addColorStop(0, 'rgb(186,92,62)');
  body.addColorStop(1, 'rgb(146,64,42)');
  ctx.fillStyle = body;
  ctx.fillRect(0, 0, width, height);
  speckle(ctx, rand, width, height, 160);
  // Worn bevels: lit along the top and left, shaded along the bottom and right.
  ctx.fillStyle = 'rgba(255,205,170,0.35)';
  ctx.fillRect(0, 0, width, edge);
  ctx.fillRect(0, 0, edge, height);
  ctx.fillStyle = 'rgba(60,20,8,0.4)';
  ctx.fillRect(0, height - edge, width, edge);
  ctx.fillRect(width - edge, 0, edge, height);
  // Chipped corners.
  for (const [x, y] of [
    [0, 0],
    [width, 0],
    [0, height],
    [width, height],
  ]) {
    ctx.fillStyle = 'rgba(90,40,24,0.5)';
    ctx.beginPath();
    ctx.arc(x, y, randRange(rand, edge * 0.5, edge * 1.3), 0, Math.PI * 2);
    ctx.fill();
  }
}

export function paintStick(ctx: CanvasRenderingContext2D, width: number, height: number, seed: number): void {
  const rand = mulberry32(seed);
  const wood = ctx.createLinearGradient(0, 0, 0, height);
  wood.addColorStop(0, 'rgb(158,114,70)');
  wood.addColorStop(0.45, 'rgb(122,84,48)');
  wood.addColorStop(1, 'rgb(72,46,26)');
  ctx.fillStyle = wood;
  const r = height / 2;
  ctx.beginPath();
  ctx.moveTo(r, 0);
  ctx.arcTo(width, 0, width, height, r);
  ctx.arcTo(width, height, 0, height, r);
  ctx.arcTo(0, height, 0, 0, r);
  ctx.arcTo(0, 0, width, 0, r);
  ctx.closePath();
  ctx.fill();
  ctx.save();
  ctx.clip();
  // Bark grain running along the stick.
  ctx.lineWidth = Math.max(0.6, height * 0.07);
  for (let i = 0; i < 22; i++) {
    const x = rand() * width;
    const y = randRange(rand, 0.15, 0.85) * height;
    ctx.strokeStyle = rand() < 0.5 ? 'rgba(210,170,120,0.4)' : 'rgba(50,30,14,0.5)';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + randRange(rand, 0.05, 0.18) * width, y + randRange(rand, -0.1, 0.1) * height);
    ctx.stroke();
  }
  ctx.restore();
}

function speckle(ctx: CanvasRenderingContext2D, rand: Random, width: number, height: number, count: number): void {
  for (let i = 0; i < count; i++) {
    ctx.fillStyle = rand() < 0.5 ? 'rgba(240,225,200,0.3)' : 'rgba(40,24,14,0.3)';
    const s = randRange(rand, 0.8, 2.4);
    ctx.fillRect(rand() * width, rand() * height, s, s);
  }
}
