import { gaddhaBowlRadius, type TableConfig } from '../../config/gameConfig';
import type { Viewport } from '../Viewport';
import { fractalNoise2D, mulberry32, randRange, scatter, type Point, type Random } from './random';

/**
 * Paints the static courtyard once, into a single canvas: packed-earth floor,
 * broom marks, cracks, leaves, the soil ridge that bounds play, the scratched
 * shooting ring, the chalk circle and the gaddha. Nothing here changes during
 * play, so the whole scene costs one image draw per frame.
 *
 * Light comes from the top-left everywhere (matching the marble shadows).
 */
export interface CourtyardPaintInput {
  readonly viewport: Viewport;
  readonly table: TableConfig;
  readonly width: number;
  readonly height: number;
  readonly seed?: number;
}

const EARTH = { base: [184, 137, 90], light: [208, 166, 116], dark: [150, 108, 68], damp: [128, 92, 58] } as const;

/** Average colour of the ground outside the courtyard; also the camera background beyond the painting. */
const OUTER_RGB = [110, 81, 53] as const;
export const OUTER_GROUND = (OUTER_RGB[0] << 16) | (OUTER_RGB[1] << 8) | OUTER_RGB[2];
const CHALK = '#f7f2e6';

export function paintCourtyard(ctx: CanvasRenderingContext2D, input: CourtyardPaintInput): void {
  const { viewport: vp, table, width, height } = input;
  const seed = input.seed ?? 1947;
  const rand = mulberry32(seed);
  const floor = floorRect(vp, table);
  const center = vp.toScreen(table.gaddhaCenter);
  const playZone = { center, radius: vp.px(table.shootingRingRadius + 4) };

  paintOuterGround(ctx, width, height, seed);
  paintEarth(ctx, floor, seed);
  paintWornPatch(ctx, vp, table);
  paintBroomMarks(ctx, rand, floor, playZone);
  paintCracks(ctx, rand, floor, playZone, vp);
  paintGrit(ctx, rand, floor, vp, playZone);
  paintLeaves(ctx, rand, floor, playZone, vp);
  paintRidge(ctx, floor, vp, seed);
  paintWallShadow(ctx, floor, vp);
  paintShootingRing(ctx, rand, vp, table);
  paintChalkCircle(ctx, rand, vp, table, width, height);
  paintGaddha(ctx, rand, vp, table);
}

// --- Helpers ------------------------------------------------------------------

interface ScreenRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

function floorRect(vp: Viewport, table: TableConfig): ScreenRect {
  const tl = vp.toScreen({ x: table.courtyard.minX, z: table.courtyard.minZ });
  const br = vp.toScreen({ x: table.courtyard.maxX, z: table.courtyard.maxZ });
  return { x: tl.x, y: tl.y, width: br.x - tl.x, height: br.y - tl.y };
}

function offscreen(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.ceil(width));
  canvas.height = Math.max(1, Math.ceil(height));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D is not available');
  return [canvas, ctx];
}

/** Noise image at low resolution, scaled up smoothly: cheap and naturally soft. */
function noiseImage(
  width: number,
  height: number,
  scale: number,
  colour: (n: number, m: number) => readonly number[],
  seed: number,
): HTMLCanvasElement {
  const w = Math.ceil(width / scale);
  const h = Math.ceil(height / scale);
  const [canvas, ctx] = offscreen(w, h);
  const img = ctx.createImageData(w, h);
  const coarse = fractalNoise2D(seed, 4);
  const blotch = fractalNoise2D(seed + 77, 3);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const c = colour(coarse(x / 22, y / 22), blotch(x / 70, y / 70));
      const i = (y * w + x) * 4;
      img.data[i] = c[0];
      img.data[i + 1] = c[1];
      img.data[i + 2] = c[2];
      img.data[i + 3] = c[3] ?? 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

const mix = (a: readonly number[], b: readonly number[], t: number) => a.map((v, i) => v + (b[i] - v) * t);

// --- Layers -------------------------------------------------------------------

function paintOuterGround(ctx: CanvasRenderingContext2D, width: number, height: number, seed: number): void {
  const img = noiseImage(width, height, 4, (n) => mix([96, 70, 46], [124, 92, 60], n), seed + 5);
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(img, 0, 0, width, height);
  // Fade the edges into the plain outer colour, so a camera that shows more than
  // the painting (tall or wide screens) sees no seam against the background.
  const solid = `rgb(${OUTER_RGB.join(',')})`;
  const clear = `rgba(${OUTER_RGB.join(',')},0)`;
  const feather = 28;
  const edges: Array<[number, number, number, number, number, number, number, number]> = [
    [0, 0, 0, feather, 0, 0, width, feather],
    [0, height, 0, height - feather, 0, height - feather, width, feather],
    [0, 0, feather, 0, 0, 0, feather, height],
    [width, 0, width - feather, 0, width - feather, 0, feather, height],
  ];
  for (const [x0, y0, x1, y1, rx, ry, rw, rh] of edges) {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, solid);
    g.addColorStop(1, clear);
    ctx.fillStyle = g;
    ctx.fillRect(rx, ry, rw, rh);
  }
}

function paintEarth(ctx: CanvasRenderingContext2D, floor: ScreenRect, seed: number): void {
  const img = noiseImage(
    floor.width,
    floor.height,
    3,
    (n, m) => {
      let c = n < 0.5 ? mix(EARTH.dark, EARTH.base, n * 2) : mix(EARTH.base, EARTH.light, (n - 0.5) * 2);
      if (m > 0.62) c = mix(c, EARTH.damp, Math.min(1, (m - 0.62) * 2.2)); // darker damp patches
      return c;
    },
    seed,
  );
  ctx.drawImage(img, floor.x, floor.y, floor.width, floor.height);
}

/** Packed, slightly darker earth where players kneel and the marbles roll most. */
function paintWornPatch(ctx: CanvasRenderingContext2D, vp: Viewport, table: TableConfig): void {
  const c = vp.toScreen(table.gaddhaCenter);
  const r = vp.px(table.shootingRingRadius + 8);
  const g = ctx.createRadialGradient(c.x, c.y, r * 0.2, c.x, c.y, r);
  g.addColorStop(0, 'rgba(110,78,48,0.10)');
  g.addColorStop(0.75, 'rgba(110,78,48,0.08)');
  g.addColorStop(1, 'rgba(110,78,48,0)');
  ctx.fillStyle = g;
  ctx.fillRect(c.x - r, c.y - r, r * 2, r * 2);

  // Knee marks just outside the shooting ring on the near and far sides.
  for (const side of [-1, 1]) {
    const k = vp.toScreen({ x: table.gaddhaCenter.x, z: table.gaddhaCenter.z + side * (table.shootingRingRadius + 6) });
    for (const dx of [-1, 1]) {
      ctx.save();
      ctx.translate(k.x + dx * vp.px(5), k.y);
      ctx.scale(1, 0.55);
      const kr = vp.px(4.5);
      const kg = ctx.createRadialGradient(0, 0, 0, 0, 0, kr);
      kg.addColorStop(0, 'rgba(95,66,40,0.16)');
      kg.addColorStop(1, 'rgba(95,66,40,0)');
      ctx.fillStyle = kg;
      ctx.beginPath();
      ctx.arc(0, 0, kr, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
}

type Zone = { center: Point; radius: number };

/** A jharoo (broom) sweeps the courtyard every morning, leaving faint arcs. */
function paintBroomMarks(ctx: CanvasRenderingContext2D, rand: Random, floor: ScreenRect, playZone: Zone): void {
  const spots = scatter(rand, {
    count: 9,
    area: floor,
    avoid: [{ center: playZone.center, radius: playZone.radius * 0.7 }],
    minGap: 120,
  });
  ctx.save();
  ctx.beginPath();
  ctx.rect(floor.x, floor.y, floor.width, floor.height);
  ctx.clip();
  ctx.lineCap = 'round';
  for (const s of spots) {
    const pivotAngle = rand() * Math.PI * 2;
    const reach = randRange(rand, 70, 130);
    const px = s.x - Math.cos(pivotAngle) * reach;
    const py = s.y - Math.sin(pivotAngle) * reach;
    const sweep = randRange(rand, 0.5, 0.9);
    const strands = 10 + Math.floor(rand() * 10);
    for (let i = 0; i < strands; i++) {
      const r = reach + randRange(rand, -22, 22);
      const a0 = pivotAngle - sweep / 2 + randRange(rand, -0.08, 0.08);
      const light = rand() < 0.55;
      ctx.strokeStyle = light ? 'rgba(230,200,150,0.10)' : 'rgba(90,62,36,0.08)';
      ctx.lineWidth = randRange(rand, 0.6, 1.6);
      ctx.beginPath();
      ctx.arc(px, py, r, a0, a0 + sweep * randRange(rand, 0.6, 1));
      ctx.stroke();
    }
  }
  ctx.restore();
}

/** Hairline cracks where the mud dried, kept away from the playing area. */
function paintCracks(ctx: CanvasRenderingContext2D, rand: Random, floor: ScreenRect, playZone: Zone, vp: Viewport): void {
  const origins = scatter(rand, {
    count: 4,
    area: floor,
    avoid: [{ center: playZone.center, radius: playZone.radius + vp.px(6) }],
    minGap: 200,
  });
  const branch = (x: number, y: number, angle: number, length: number, depth: number) => {
    let cx = x;
    let cy = y;
    let a = angle;
    const points: Point[] = [{ x: cx, y: cy }];
    // Dried mud splits in short straight-ish segments that meet at angles, forming loose polygons.
    const segment = 9;
    const steps = Math.ceil(length / segment);
    for (let i = 0; i < steps; i++) {
      a += randRange(rand, -0.75, 0.75);
      cx += Math.cos(a) * segment;
      cy += Math.sin(a) * segment;
      if (Math.hypot(cx - playZone.center.x, cy - playZone.center.y) < playZone.radius) break;
      points.push({ x: cx, y: cy });
      if (depth < 1 && rand() < 0.22) branch(cx, cy, a + randRange(rand, 1.0, 1.6) * (rand() < 0.5 ? -1 : 1), length * 0.45, depth + 1);
    }
    // Lit lower lip, then the dark crack itself.
    for (const [dx, colour, w] of [
      [1, 'rgba(225,190,140,0.22)', 1],
      [0, 'rgba(60,38,20,0.30)', depth === 0 ? 1.1 : 0.7],
    ] as const) {
      ctx.strokeStyle = colour;
      ctx.lineWidth = w;
      ctx.beginPath();
      points.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x + dx, p.y + dx) : ctx.lineTo(p.x + dx, p.y + dx)));
      ctx.stroke();
    }
  };
  ctx.save();
  ctx.lineJoin = 'round';
  for (const o of origins) {
    const arms = 3 + Math.floor(rand() * 2);
    for (let i = 0; i < arms; i++) branch(o.x, o.y, (i / arms) * Math.PI * 2 + rand(), randRange(rand, 25, 55), 0);
  }
  ctx.restore();
}

/** Sand grains everywhere; small pebbles only outside the play area so they never look like obstacles. */
function paintGrit(ctx: CanvasRenderingContext2D, rand: Random, floor: ScreenRect, vp: Viewport, playZone: Zone): void {
  const area = floor.width * floor.height;
  for (let i = 0; i < area / 260; i++) {
    const light = rand() < 0.45;
    ctx.fillStyle = light ? 'rgba(240,215,175,0.45)' : 'rgba(70,46,24,0.32)';
    const s = rand() < 0.93 ? randRange(rand, 0.8, 1.6) : randRange(rand, 1.6, 2.6);
    ctx.fillRect(floor.x + rand() * floor.width, floor.y + rand() * floor.height, s, s);
  }
  const pebbles = scatter(rand, { count: 26, area: floor, avoid: [playZone], minGap: 30 });
  for (const p of pebbles) {
    const r = vp.px(randRange(rand, 0.25, 0.6));
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(rand() * Math.PI);
    ctx.fillStyle = 'rgba(40,26,14,0.35)'; // shadow down-right
    ctx.beginPath();
    ctx.ellipse(r * 0.35, r * 0.45, r * 1.2, r * 0.85, 0, 0, Math.PI * 2);
    ctx.fill();
    const tone = Math.floor(randRange(rand, 120, 185));
    const g = ctx.createRadialGradient(-r * 0.4, -r * 0.4, 0, 0, 0, r * 1.2);
    g.addColorStop(0, `rgb(${tone + 50},${tone + 40},${tone + 25})`);
    g.addColorStop(1, `rgb(${tone - 30},${tone - 40},${tone - 50})`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.2, r * 0.85, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

/** Fallen neem leaves and a few twigs, near the edges of the courtyard. */
function paintLeaves(ctx: CanvasRenderingContext2D, rand: Random, floor: ScreenRect, playZone: Zone, vp: Viewport): void {
  const spots = scatter(rand, {
    count: 22,
    area: floor,
    avoid: [{ center: playZone.center, radius: playZone.radius + vp.px(4) }],
    minGap: 28,
  });
  const colours = [
    [158, 150, 62],
    [128, 120, 48],
    [176, 140, 64],
    [140, 96, 44],
    [110, 126, 52],
  ];
  for (const p of spots) {
    if (rand() < 0.2) {
      paintTwig(ctx, rand, p, vp);
      continue;
    }
    const len = vp.px(randRange(rand, 3.2, 5.5));
    const wid = len * randRange(rand, 0.22, 0.3);
    const colour = colours[Math.floor(rand() * colours.length)];
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(rand() * Math.PI * 2);
    // Soft shadow (leaves curl slightly off the ground).
    ctx.fillStyle = 'rgba(50,32,16,0.25)';
    leafPath(ctx, len, wid, 1.5, 2);
    ctx.fill();
    ctx.fillStyle = `rgb(${colour.join(',')})`;
    leafPath(ctx, len, wid, 0, 0);
    ctx.fill();
    // Midrib.
    ctx.strokeStyle = `rgba(${colour.map((v) => Math.min(255, v + 45)).join(',')},0.7)`;
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(-len / 2, 0);
    ctx.quadraticCurveTo(0, -wid * 0.12, len / 2, 0);
    ctx.stroke();
    ctx.restore();
  }
}

function leafPath(ctx: CanvasRenderingContext2D, len: number, wid: number, dx: number, dy: number): void {
  ctx.beginPath();
  ctx.moveTo(-len / 2 + dx, dy);
  // Neem leaflets are slender, slightly sickle-shaped, with a serrated edge suggested by small bumps.
  ctx.bezierCurveTo(-len / 4 + dx, -wid + dy, len / 4 + dx, -wid * 0.9 + dy, len / 2 + dx, -wid * 0.15 + dy);
  ctx.bezierCurveTo(len / 4 + dx, wid * 0.55 + dy, -len / 4 + dx, wid * 0.7 + dy, -len / 2 + dx, dy);
  ctx.closePath();
}

function paintTwig(ctx: CanvasRenderingContext2D, rand: Random, p: Point, vp: Viewport): void {
  const len = vp.px(randRange(rand, 4, 8));
  const a = rand() * Math.PI * 2;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(a);
  ctx.lineCap = 'round';
  for (const [dx, colour, w] of [
    [1.5, 'rgba(40,26,12,0.3)', 2.4],
    [0, 'rgb(98,68,40)', 1.8],
  ] as const) {
    ctx.strokeStyle = colour;
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(-len / 2 + dx, dx);
    ctx.quadraticCurveTo(0 + dx, len * 0.06 + dx, len / 2 + dx, -len * 0.04 + dx);
    ctx.moveTo(len * 0.1 + dx, len * 0.03 + dx);
    ctx.lineTo(len * 0.25 + dx, -len * 0.12 + dx);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * The low ridge of piled soil that bounds the courtyard floor (where marbles
 * bounce back). Its crest is lit from the top-left, so the bottom and right
 * ridges show a lit inner slope and the top and left ones a shaded one.
 */
function paintRidge(ctx: CanvasRenderingContext2D, floor: ScreenRect, vp: Viewport, seed: number): void {
  const w = vp.px(3.2);
  const x = floor.x - w / 2;
  const y = floor.y - w / 2;
  const rw = floor.width + w;
  const rh = floor.height + w;
  const radius = vp.px(2.5);

  // Shadow the ridge casts onto the floor (down-right of the top and left ridges).
  ctx.save();
  ctx.beginPath();
  ctx.rect(floor.x, floor.y, floor.width, floor.height);
  ctx.clip();
  // Soft edge from stacked strokes (canvas blur filters are not supported everywhere, e.g. Safari).
  for (let i = 0; i < 6; i++) {
    ctx.strokeStyle = 'rgba(45,28,14,0.07)';
    ctx.lineWidth = w + i * 3;
    roundRectPath(ctx, x + vp.px(1.2), y + vp.px(1.6), rw, rh, radius);
    ctx.stroke();
  }
  ctx.restore();

  const strokeRidge = (dx: number, dy: number, width: number, colour: string) => {
    ctx.strokeStyle = colour;
    ctx.lineWidth = width;
    roundRectPath(ctx, x + dx, y + dy, rw, rh, radius);
    ctx.stroke();
  };
  ctx.save();
  ctx.lineJoin = 'round';
  strokeRidge(0, 0, w, 'rgb(122,86,52)'); // body
  strokeRidge(vp.px(0.45), vp.px(0.45), w * 0.55, 'rgba(84,56,30,0.55)'); // shaded side
  strokeRidge(-vp.px(0.45), -vp.px(0.45), w * 0.45, 'rgba(214,174,122,0.55)'); // lit crest
  strokeRidge(-vp.px(0.6), -vp.px(0.6), w * 0.15, 'rgba(240,210,160,0.35)'); // sharp highlight

  // Loose clods along the ridge.
  const rand = mulberry32(seed + 9);
  const perimeter = 2 * (rw + rh);
  for (let d = 0; d < perimeter; d += randRange(rand, 5, 11)) {
    const p = pointOnRectPerimeter(x, y, rw, rh, d);
    const off = randRange(rand, -w * 0.4, w * 0.4);
    const nx = p.side === 'top' || p.side === 'bottom' ? 0 : off;
    const ny = p.side === 'top' || p.side === 'bottom' ? off : 0;
    const r = randRange(rand, 1, 2.6);
    ctx.fillStyle = rand() < 0.5 ? 'rgba(230,195,145,0.5)' : 'rgba(70,45,22,0.45)';
    ctx.beginPath();
    ctx.arc(p.x + nx, p.y + ny, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function roundRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function pointOnRectPerimeter(x: number, y: number, w: number, h: number, d: number) {
  const t = d % (2 * (w + h));
  if (t < w) return { x: x + t, y, side: 'top' as const };
  if (t < w + h) return { x: x + w, y: y + (t - w), side: 'right' as const };
  if (t < 2 * w + h) return { x: x + w - (t - w - h), y: y + h, side: 'bottom' as const };
  return { x, y: y + h - (t - 2 * w - h), side: 'left' as const };
}

/** A courtyard wall just out of view casts a soft shadow across the top of the floor. */
function paintWallShadow(ctx: CanvasRenderingContext2D, floor: ScreenRect, vp: Viewport): void {
  const depth = vp.px(9);
  const g = ctx.createLinearGradient(0, floor.y - vp.px(3), 0, floor.y + depth);
  g.addColorStop(0, 'rgba(40,24,12,0.30)');
  g.addColorStop(1, 'rgba(40,24,12,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, ctx.canvas.width, floor.y + depth);
}

/** The shooting ring, scratched into the dirt with a stick: a groove with a lit lower lip. */
function paintShootingRing(ctx: CanvasRenderingContext2D, rand: Random, vp: Viewport, table: TableConfig): void {
  const c = vp.toScreen(table.gaddhaCenter);
  const r = vp.px(table.shootingRingRadius);
  ctx.save();
  ctx.lineCap = 'round';
  let a = 0;
  while (a < Math.PI * 2) {
    const len = randRange(rand, 0.18, 0.42);
    const jitter = randRange(rand, -1.2, 1.2);
    for (const [dx, dy, colour, width] of [
      [0.9, 1.1, 'rgba(235,205,160,0.40)', 1.4],
      [0, 0, 'rgba(70,44,22,0.50)', randRange(rand, 1.4, 2.2)],
    ] as const) {
      ctx.strokeStyle = colour;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.arc(c.x + dx, c.y + dy, r + jitter, a, a + len);
      ctx.stroke();
    }
    a += len + randRange(rand, 0.02, 0.08); // small gaps where the stick skipped
  }
  ctx.restore();
}

/** The chalk circle: many short, uneven strokes, then powdery grain rubbed out of them. */
function paintChalkCircle(
  ctx: CanvasRenderingContext2D,
  rand: Random,
  vp: Viewport,
  table: TableConfig,
  width: number,
  height: number,
): void {
  // Paint the chalk at the same resolution as the target canvas (it may be scaled up for sharp screens).
  const scale = ctx.getTransform().a || 1;
  const [layer, lc] = offscreen(width * scale, height * scale);
  lc.scale(scale, scale);
  const c = vp.toScreen(table.gaddhaCenter);
  const r = vp.px(table.circleRadius);
  lc.lineCap = 'round';

  // Faint dust halo.
  lc.strokeStyle = 'rgba(247,242,230,0.07)';
  lc.lineWidth = vp.px(1.6);
  lc.beginPath();
  lc.arc(c.x, c.y, r, 0, Math.PI * 2);
  lc.stroke();

  for (let pass = 0; pass < 3; pass++) {
    let a = rand() * 0.3;
    while (a < Math.PI * 2 + 0.2) {
      const len = randRange(rand, 0.12, 0.3);
      lc.strokeStyle = CHALK;
      lc.globalAlpha = pass === 0 ? randRange(rand, 0.75, 0.95) : randRange(rand, 0.25, 0.5);
      lc.lineWidth = vp.px(pass === 0 ? randRange(rand, 0.38, 0.55) : randRange(rand, 0.15, 0.3));
      const rr = r + randRange(rand, -0.6, 0.6) + (pass - 1) * 1.2;
      lc.beginPath();
      lc.arc(c.x, c.y, rr, a, a + len);
      lc.stroke();
      a += len * randRange(rand, 0.7, 0.95);
    }
  }
  lc.globalAlpha = 1;

  // Rub powdery holes into the chalk so the ground shows through.
  lc.globalCompositeOperation = 'destination-out';
  const band = vp.px(1.2);
  for (let i = 0; i < 2600; i++) {
    const a = rand() * Math.PI * 2;
    const rr = r + randRange(rand, -band, band);
    lc.fillStyle = `rgba(0,0,0,${randRange(rand, 0.35, 0.9)})`;
    lc.fillRect(c.x + Math.cos(a) * rr, c.y + Math.sin(a) * rr, randRange(rand, 0.8, 1.8), randRange(rand, 0.8, 1.8));
  }
  lc.globalCompositeOperation = 'source-over';
  ctx.drawImage(layer, 0, 0, width, height);
}

/**
 * The gaddha: a shallow bowl dug into the floor, loose soil round its rim.
 * Marbles that drop in stay visible at the bottom, so the bowl is earth-coloured
 * rather than a black hole, shaded so it clearly reads as a dip.
 */
function paintGaddha(ctx: CanvasRenderingContext2D, rand: Random, vp: Viewport, table: TableConfig): void {
  const c = vp.toScreen(table.gaddhaCenter);
  const r = vp.px(gaddhaBowlRadius(table));

  // Trodden, darker soil around the bowl.
  const dish = ctx.createRadialGradient(c.x, c.y, r * 0.95, c.x, c.y, r * 1.8);
  dish.addColorStop(0, 'rgba(80,52,28,0.40)');
  dish.addColorStop(1, 'rgba(80,52,28,0)');
  ctx.fillStyle = dish;
  ctx.beginPath();
  ctx.arc(c.x, c.y, r * 1.8, 0, Math.PI * 2);
  ctx.fill();

  // Loose, lighter soil thrown out when it was dug.
  for (let i = 0; i < 80; i++) {
    const a = rand() * Math.PI * 2;
    const d = r * randRange(rand, 1.08, 1.85);
    const s = randRange(rand, 0.8, 2.2);
    ctx.fillStyle = rand() < 0.6 ? 'rgba(206,166,112,0.7)' : 'rgba(92,62,34,0.6)';
    ctx.beginPath();
    ctx.arc(c.x + Math.cos(a) * d, c.y + Math.sin(a) * d, s, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.save();
  ctx.beginPath();
  ctx.arc(c.x, c.y, r, 0, Math.PI * 2);
  ctx.clip();
  const box = [c.x - r, c.y - r, r * 2, r * 2] as const;

  // Damp, darker earth at the bottom, lighter up the sides.
  const floor = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, r);
  floor.addColorStop(0, 'rgb(104,70,40)');
  floor.addColorStop(0.65, 'rgb(128,90,54)');
  floor.addColorStop(1, 'rgb(150,108,66)');
  ctx.fillStyle = floor;
  ctx.fillRect(...box);

  // Sun from the top-left: the wall under the top-left lip is in shadow...
  const shade = ctx.createRadialGradient(c.x + r * 0.45, c.y + r * 0.45, r * 0.6, c.x + r * 0.2, c.y + r * 0.2, r * 1.45);
  shade.addColorStop(0, 'rgba(40,22,8,0)');
  shade.addColorStop(0.55, 'rgba(40,22,8,0.35)');
  shade.addColorStop(1, 'rgba(30,16,6,0.8)');
  ctx.fillStyle = shade;
  ctx.fillRect(...box);

  // ...and the opposite wall faces the sun and catches it.
  const lit = ctx.createRadialGradient(c.x - r * 0.35, c.y - r * 0.35, r * 0.75, c.x - r * 0.1, c.y - r * 0.1, r * 1.3);
  lit.addColorStop(0, 'rgba(236,200,150,0)');
  lit.addColorStop(0.7, 'rgba(236,200,150,0.18)');
  lit.addColorStop(1, 'rgba(244,214,168,0.55)');
  ctx.fillStyle = lit;
  ctx.fillRect(...box);

  // Grit on the bowl's floor.
  for (let i = 0; i < 26; i++) {
    const a = rand() * Math.PI * 2;
    const d = r * Math.sqrt(rand()) * 0.85;
    ctx.fillStyle = rand() < 0.5 ? 'rgba(70,46,24,0.55)' : 'rgba(190,150,100,0.45)';
    ctx.beginPath();
    ctx.arc(c.x + Math.cos(a) * d, c.y + Math.sin(a) * d, randRange(rand, 0.5, 1.2), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Crisp lip: a dark edge where the shaded wall drops away, a lit edge opposite.
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = 'rgba(40,24,10,0.65)';
  ctx.beginPath();
  ctx.arc(c.x, c.y, r, Math.PI * 0.8, Math.PI * 1.7);
  ctx.stroke();
  ctx.lineWidth = 1.3;
  ctx.strokeStyle = 'rgba(240,206,156,0.6)';
  ctx.beginPath();
  ctx.arc(c.x, c.y, r + 0.7, -Math.PI * 0.2, Math.PI * 0.7);
  ctx.stroke();
}
