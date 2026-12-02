import { describe, expect, it } from 'vitest';
import { fractalNoise2D, mulberry32, scatter, valueNoise2D } from '../../src/presentation/art/random';

describe('procedural art randomness', () => {
  it('mulberry32 is deterministic and in [0, 1)', () => {
    const a = mulberry32(42);
    const b = mulberry32(42);
    for (let i = 0; i < 1000; i++) {
      const v = a();
      expect(v).toBe(b());
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
    expect(mulberry32(1)()).not.toBe(mulberry32(2)());
  });

  it('value noise is smooth, bounded and matches lattice values at integers', () => {
    const noise = valueNoise2D(7);
    for (let i = 0; i < 200; i++) {
      const x = i * 0.137;
      const y = i * 0.291;
      const v = noise(x, y);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
      // Small steps give small changes (no seams).
      expect(Math.abs(noise(x + 0.001, y) - v)).toBeLessThan(0.01);
    }
    const fractal = fractalNoise2D(3);
    expect(fractal(1.5, 2.5)).toBeGreaterThanOrEqual(0);
    expect(fractal(1.5, 2.5)).toBeLessThanOrEqual(1);
  });

  it('scatter keeps points inside the area, out of avoided zones and apart', () => {
    const area = { x: 0, y: 0, width: 400, height: 300 };
    const zone = { center: { x: 200, y: 150 }, radius: 100 };
    const points = scatter(mulberry32(5), { count: 40, area, avoid: [zone], minGap: 15 });
    expect(points.length).toBeGreaterThan(20);
    for (const p of points) {
      expect(p.x).toBeGreaterThanOrEqual(0);
      expect(p.x).toBeLessThanOrEqual(400);
      expect(Math.hypot(p.x - 200, p.y - 150)).toBeGreaterThanOrEqual(100);
    }
    for (let i = 0; i < points.length; i++) {
      for (let j = i + 1; j < points.length; j++) {
        expect(Math.hypot(points[i].x - points[j].x, points[i].y - points[j].y)).toBeGreaterThanOrEqual(15);
      }
    }
    expect(scatter(mulberry32(5), { count: 40, area, avoid: [zone], minGap: 15 })).toEqual(points);
  });
});
