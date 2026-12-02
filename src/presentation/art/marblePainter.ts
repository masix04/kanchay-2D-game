import { mulberry32, randRange } from './random';

/**
 * Glass marbles in two layers:
 *
 * - the **core** (glass colour, cat's-eye vanes, air bubbles) rotates as the marble rolls;
 * - the **lighting** (rim shading, specular highlight, bounce light) stays fixed,
 *   because the sun does not move when the marble does.
 *
 * Separating them is what makes a rolling marble read as a sphere instead of
 * a spinning disc. Light comes from the top-left, as everywhere in the scene.
 */

export interface MarbleStyle {
  /** Glass colour, '#rrggbb'. */
  readonly glass: string;
  /** Cat's-eye vane colour, '#rrggbb'. */
  readonly vane: string;
  readonly vanes: number;
  readonly seed: number;
}

export function paintMarbleCore(ctx: CanvasRenderingContext2D, size: number, style: MarbleStyle): void {
  const c = size / 2;
  const r = c - 1;
  const rand = mulberry32(Math.round(style.seed * 1000) + 3);
  ctx.save();
  ctx.beginPath();
  ctx.arc(c, c, r, 0, Math.PI * 2);
  ctx.clip();

  // Glass body: slightly brighter in the middle where it is thinnest to look through.
  const body = ctx.createRadialGradient(c, c, r * 0.1, c, c, r);
  body.addColorStop(0, shade(style.glass, 0.25));
  body.addColorStop(0.6, style.glass);
  body.addColorStop(1, shade(style.glass, -0.3));
  ctx.fillStyle = body;
  ctx.fillRect(0, 0, size, size);

  // Cat's-eye vanes: a darker "back" copy offset slightly gives them depth inside the glass.
  for (const [offset, colour, alpha] of [
    [r * 0.05, shade(style.vane, -0.45), 0.55],
    [0, style.vane, 0.92],
  ] as const) {
    ctx.globalAlpha = alpha;
    ctx.fillStyle = colour;
    for (let i = 0; i < style.vanes; i++) {
      const a = style.seed + (i * Math.PI * 2) / style.vanes;
      ctx.beginPath();
      ctx.moveTo(c + offset, c + offset);
      ctx.quadraticCurveTo(
        c + offset + Math.cos(a + 1.0) * r * 0.82,
        c + offset + Math.sin(a + 1.0) * r * 0.82,
        c + offset + Math.cos(a) * r * 0.92,
        c + offset + Math.sin(a) * r * 0.92,
      );
      ctx.quadraticCurveTo(
        c + offset + Math.cos(a - 0.45) * r * 0.5,
        c + offset + Math.sin(a - 0.45) * r * 0.5,
        c + offset,
        c + offset,
      );
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;

  // A few tiny air bubbles: they turn with the marble, which sells the roll.
  for (let i = 0; i < 4; i++) {
    const a = rand() * Math.PI * 2;
    const d = randRange(rand, 0.2, 0.75) * r;
    const br = randRange(rand, 0.025, 0.05) * size;
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath();
    ctx.arc(c + Math.cos(a) * d, c + Math.sin(a) * d, br, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** Shared, colourless lighting overlay drawn on top of every marble core. */
export function paintMarbleLighting(ctx: CanvasRenderingContext2D, size: number): void {
  const c = size / 2;
  const r = c - 1;
  ctx.save();
  ctx.beginPath();
  ctx.arc(c, c, r, 0, Math.PI * 2);
  ctx.clip();

  // Rim: glass looks darker towards the edge, more so on the side away from the light.
  const rim = ctx.createRadialGradient(c - r * 0.15, c - r * 0.15, r * 0.5, c, c, r * 1.02);
  rim.addColorStop(0, 'rgba(0,0,0,0)');
  rim.addColorStop(0.8, 'rgba(0,0,0,0.22)');
  rim.addColorStop(1, 'rgba(0,0,0,0.5)');
  ctx.fillStyle = rim;
  ctx.fillRect(0, 0, size, size);

  // Light passing through the glass brightens the far (lower-right) inside edge.
  const glow = ctx.createRadialGradient(c + r * 0.45, c + r * 0.5, 0, c + r * 0.45, c + r * 0.5, r * 0.55);
  glow.addColorStop(0, 'rgba(255,255,255,0.32)');
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, size, size);

  // Soft sky reflection, then the sharp sun highlight.
  const sky = ctx.createRadialGradient(c - r * 0.35, c - r * 0.4, 0, c - r * 0.35, c - r * 0.4, r * 0.6);
  sky.addColorStop(0, 'rgba(255,255,255,0.5)');
  sky.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  ctx.beginPath();
  ctx.ellipse(c - r * 0.38, c - r * 0.44, r * 0.17, r * 0.11, -Math.PI / 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Thin bright rim line on the lit edge (Fresnel).
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = size * 0.02;
  ctx.beginPath();
  ctx.arc(c, c, r - size * 0.015, Math.PI * 0.95, Math.PI * 1.55);
  ctx.stroke();
}

/** Soft contact shadow, falling down-right. */
export function paintMarbleShadow(ctx: CanvasRenderingContext2D, size: number): void {
  const c = size / 2;
  const g = ctx.createRadialGradient(c, c, 0, c, c, c);
  g.addColorStop(0, 'rgba(30,18,8,0.6)');
  g.addColorStop(0.55, 'rgba(30,18,8,0.28)');
  g.addColorStop(1, 'rgba(30,18,8,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
}

/**
 * Caustic: sunlight focused through the glass onto the ground, a bright spot
 * inside the shadow. White here; tinted with each marble's colour at runtime.
 */
export function paintCaustic(ctx: CanvasRenderingContext2D, size: number): void {
  const c = size / 2;
  const g = ctx.createRadialGradient(c, c, 0, c, c, c);
  g.addColorStop(0, 'rgba(255,255,255,0.9)');
  g.addColorStop(0.4, 'rgba(255,255,255,0.35)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
}

/** Darkens (amount < 0) or lightens (amount > 0) a '#rrggbb' colour. */
export function shade(hex: string, amount: number): string {
  const n = Number.parseInt(hex.slice(1), 16);
  const channel = (v: number) => {
    const out = amount < 0 ? v * (1 + amount) : v + (255 - v) * amount;
    return Math.round(Math.min(255, Math.max(0, out)));
  };
  return `rgb(${channel((n >> 16) & 255)},${channel((n >> 8) & 255)},${channel(n & 255)})`;
}
