import { describe, expect, it } from 'vitest';
import {
  closeFraming,
  computeFraming,
  designToScreen,
  NO_INSETS,
  rectAround,
  unionRect,
  wholeFraming,
  type FramingInput,
} from '../../src/presentation/framing';

const base = (screen: { width: number; height: number }, insets = NO_INSETS): FramingInput => ({
  screen,
  design: { width: 1280, height: 720 },
  playArea: { x: 350, y: 70, width: 580, height: 580 },
  insets,
  marbleDiameter: 18,
  minMarbleCss: 14,
});

describe('computeFraming', () => {
  it('shows the whole courtyard on a desktop screen', () => {
    const f = computeFraming(base({ width: 1920, height: 1080 }));
    expect(f.mode).toBe('full');
    expect(f.zoom).toBeCloseTo(1.5);
    expect(f.center).toEqual({ x: 640, y: 360 });
  });

  it('letterboxes the courtyard on a 4:3 tablet without cropping it', () => {
    const f = computeFraming(base({ width: 1366, height: 1024 }));
    expect(f.mode).toBe('full');
    expect(1280 * f.zoom).toBeLessThanOrEqual(1366);
    expect(720 * f.zoom).toBeLessThanOrEqual(1024);
  });

  it('zooms in on the play area on a landscape phone, between side HUD columns', () => {
    const screen = { width: 844, height: 390 };
    const insets = { top: 0, right: 190, bottom: 0, left: 190 };
    const f = computeFraming(base(screen, insets));
    expect(f.mode).toBe('play');
    expect(f.zoom).toBeCloseTo(390 / 580);
    // The play area fits inside the free space between the columns.
    const topLeft = designToScreen(f, screen, { x: 350, y: 70 });
    const bottomRight = designToScreen(f, screen, { x: 930, y: 650 });
    expect(topLeft.x).toBeGreaterThanOrEqual(190 - 1e-6);
    expect(bottomRight.x).toBeLessThanOrEqual(844 - 190 + 1e-6);
    expect(topLeft.y).toBeGreaterThanOrEqual(-1e-6);
    expect(bottomRight.y).toBeLessThanOrEqual(390 + 1e-6);
  });

  it('keeps the full view when zooming in would not make marbles any bigger', () => {
    const f = computeFraming(base({ width: 844, height: 390 }, { top: 120, right: 0, bottom: 60, left: 0 }));
    expect(f.mode).toBe('full');
  });

  it('uses the full width of a portrait phone for the play area', () => {
    const screen = { width: 390, height: 844 };
    const insets = { top: 120, right: 0, bottom: 60, left: 0 };
    const f = computeFraming(base(screen, insets));
    expect(f.mode).toBe('play');
    expect(f.zoom).toBeCloseTo(390 / 580);
    // Centred in the free space between the HUD bars.
    const c = designToScreen(f, screen, { x: 640, y: 360 });
    expect(c.x).toBeCloseTo(195);
    expect(c.y).toBeCloseTo(120 + (844 - 120 - 60) / 2);
  });

  it('marbles get bigger on a phone than the plain fit would make them', () => {
    const screen = { width: 390, height: 844 };
    const fullOnly = Math.min(390 / 1280, 844 / 720);
    expect(computeFraming(base(screen)).zoom).toBeGreaterThan(fullOnly * 2);
  });
});

describe('camera views', () => {
  const design = { width: 1280, height: 720 };

  it('the whole view always fits the courtyard', () => {
    const f = wholeFraming({ width: 390, height: 844 }, design);
    expect(f.zoom).toBeCloseTo(390 / 1280);
    expect(f.center).toEqual({ x: 640, y: 360 });
  });

  it('the close-up zooms past the automatic view, up to a limit', () => {
    const screen = { width: 390, height: 844 };
    const f = closeFraming({ screen, design, baseZoom: 0.6, factor: 1.8, maxZoom: 3, focus: { x: 640, y: 360 } });
    expect(f.zoom).toBeCloseTo(1.08);
    const capped = closeFraming({ screen, design, baseZoom: 2, factor: 1.8, maxZoom: 3, focus: { x: 640, y: 360 } });
    expect(capped.zoom).toBe(3);
  });

  it('the close-up stays inside the courtyard near its edges', () => {
    const screen = { width: 390, height: 844 };
    const f = closeFraming({ screen, design, baseZoom: 0.6, factor: 1.8, maxZoom: 3, focus: { x: 10, y: 700 } });
    const halfW = screen.width / f.zoom / 2;
    expect(f.center.x).toBeCloseTo(halfW); // left edge of the view on the courtyard's edge
    // Taller than the courtyard at this zoom: it still follows the focus up and down.
    expect(screen.height / f.zoom).toBeGreaterThan(720);
    expect(f.center.y).toBe(700);
  });

  it('the close-up keeps the focus clear of the HUD', () => {
    const screen = { width: 390, height: 844 };
    const insets = { top: 140, right: 0, bottom: 60, left: 0 };
    const f = closeFraming({ screen, design, insets, baseZoom: 0.6, factor: 1.8, maxZoom: 3, focus: { x: 640, y: 300 } });
    const onScreen = designToScreen(f, screen, { x: 640, y: 300 });
    expect(onScreen.y).toBeCloseTo(140 + (844 - 140 - 60) / 2);
  });

  it('unionRect and rectAround', () => {
    expect(unionRect(rectAround({ x: 0, y: 0 }, 10), rectAround({ x: 50, y: 5 }, 2))).toEqual({
      x: -10,
      y: -10,
      width: 62,
      height: 20,
    });
  });
});
