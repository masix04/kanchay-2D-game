/**
 * How many canvas pixels to draw per CSS pixel. Matching the device pixel
 * ratio keeps the game sharp on high-density phone and laptop screens; it is
 * capped at 2 because 3× screens cost 2.25× more fill-rate for little visible gain.
 */
export const MAX_RENDER_SCALE = 2;

export function renderScale(): number {
  const dpr = typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1;
  return Math.min(Math.max(dpr, 1), MAX_RENDER_SCALE);
}

/** True on touch-first devices (phones, tablets), to word hints for fingers rather than a mouse. */
export function isCoarsePointer(): boolean {
  try {
    return window.matchMedia?.('(pointer: coarse)').matches ?? false;
  } catch {
    return false;
  }
}

/**
 * The screen size in CSS pixels. Uses the layout viewport (innerWidth/innerHeight),
 * the same box the fixed-position HUD is laid out in, so canvas and HUD agree.
 */
export function screenSize(): { width: number; height: number } {
  return { width: Math.round(window.innerWidth), height: Math.round(window.innerHeight) };
}
