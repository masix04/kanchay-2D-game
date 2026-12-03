/**
 * Decides how the game world is framed on the player's screen. Pure maths,
 * no Phaser, so it is unit tested.
 *
 * The world is laid out in "design pixels" (the 1280 × 720 courtyard). On a
 * big screen the whole courtyard is shown. On a small screen that would make
 * the marbles tiny, so the camera zooms in on the play area (the marbles
 * and the throwing line, plus a margin) and fits it into the space the HUD leaves free. Portrait
 * phones then show the play area across the full width, with the scoreboard
 * above it and hints below.
 *
 * Players can also pick a camera view: the automatic framing above, the whole
 * courtyard, or a close-up that follows the striker and the action.
 */

export type CameraMode = 'auto' | 'whole' | 'close';
export const CAMERA_MODES: readonly CameraMode[] = ['auto', 'whole', 'close'];

export interface Size {
  readonly width: number;
  readonly height: number;
}

export interface Rect extends Size {
  readonly x: number;
  readonly y: number;
}

export interface Insets {
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
  readonly left: number;
}

export const NO_INSETS: Insets = { top: 0, right: 0, bottom: 0, left: 0 };

export interface FramingInput {
  /** Screen size in CSS pixels. */
  readonly screen: Size;
  /** The whole designed scene (design pixels). */
  readonly design: Size;
  /** The part that must stay visible and as large as possible on small screens (design pixels). */
  readonly playArea: Rect;
  /** Screen space covered by the HUD, kept clear when zoomed in (CSS pixels). */
  readonly insets: Insets;
  /** A marble's diameter in design pixels. */
  readonly marbleDiameter: number;
  /** Below this on-screen marble size (CSS pixels), zoom in on the play area. */
  readonly minMarbleCss: number;
}

export interface Framing {
  readonly mode: 'full' | 'play' | 'close';
  /** CSS pixels per design pixel. */
  readonly zoom: number;
  /** Design-pixel point that must sit at the centre of the screen. */
  readonly center: { readonly x: number; readonly y: number };
}

export function computeFraming(input: FramingInput): Framing {
  const { screen, design, playArea, insets } = input;
  const fullZoom = Math.min(screen.width / design.width, screen.height / design.height);
  const full: Framing = { mode: 'full', zoom: fullZoom, center: { x: design.width / 2, y: design.height / 2 } };
  if (input.marbleDiameter * fullZoom >= input.minMarbleCss) return full;

  // Fit the play area into the screen space the HUD leaves free.
  const free = {
    x: insets.left,
    y: insets.top,
    width: Math.max(1, screen.width - insets.left - insets.right),
    height: Math.max(1, screen.height - insets.top - insets.bottom),
  };
  const zoom = Math.min(free.width / playArea.width, free.height / playArea.height);
  if (zoom <= fullZoom) return full;

  // The play area's centre must land on the centre of the free space, not of the screen.
  const freeCenterX = free.x + free.width / 2;
  const freeCenterY = free.y + free.height / 2;
  const playCenterX = playArea.x + playArea.width / 2;
  const playCenterY = playArea.y + playArea.height / 2;
  return {
    mode: 'play',
    zoom,
    center: {
      x: playCenterX - (freeCenterX - screen.width / 2) / zoom,
      y: playCenterY - (freeCenterY - screen.height / 2) / zoom,
    },
  };
}

/** Converts a design-pixel point to CSS pixels on screen for a framing. */
export function designToScreen(framing: Framing, screen: Size, p: { x: number; y: number }): { x: number; y: number } {
  return {
    x: screen.width / 2 + (p.x - framing.center.x) * framing.zoom,
    y: screen.height / 2 + (p.y - framing.center.y) * framing.zoom,
  };
}

/** The whole courtyard, whatever the screen size. */
export function wholeFraming(screen: Size, design: Size): Framing {
  return {
    mode: 'full',
    zoom: Math.min(screen.width / design.width, screen.height / design.height),
    center: { x: design.width / 2, y: design.height / 2 },
  };
}

export interface CloseFramingInput {
  readonly screen: Size;
  readonly design: Size;
  /** The zoom the automatic view would use; the close-up is a multiple of it. */
  readonly baseZoom: number;
  /** How much closer than the automatic view. */
  readonly factor: number;
  /** Never zoom in further than this (CSS pixels per design pixel). */
  readonly maxZoom: number;
  /** Design-pixel point to keep in the middle of the space the HUD leaves free. */
  readonly focus: { readonly x: number; readonly y: number };
  readonly insets?: Insets;
}

/**
 * A close-up around a point. Where the screen allows, the view stays inside the
 * courtyard rather than showing the bare ground beyond it.
 */
export function closeFraming(input: CloseFramingInput): Framing {
  const { screen, design, focus } = input;
  const zoom = Math.min(input.maxZoom, input.baseZoom * input.factor);
  const insets = input.insets ?? NO_INSETS;
  // Shift so the focus lands in the middle of the free area, not under the HUD.
  const shiftX = (insets.left - insets.right) / 2 / zoom;
  const shiftY = (insets.top - insets.bottom) / 2 / zoom;
  // Keep the part of the view the HUD leaves free inside the courtyard (the HUD
  // may cover bare ground beyond it). Where the free part is bigger than the
  // courtyard, just keep the focus point on the courtyard.
  const clamp = (value: number, size: number, before: number, after: number, total: number) => {
    const lo = size / zoom / 2 - before / zoom;
    const hi = total - size / zoom / 2 + after / zoom;
    return lo > hi ? Math.min(total, Math.max(0, value)) : Math.min(hi, Math.max(lo, value));
  };
  return {
    mode: 'close',
    zoom,
    center: {
      x: clamp(focus.x - shiftX, screen.width, insets.left, insets.right, design.width),
      y: clamp(focus.y - shiftY, screen.height, insets.top, insets.bottom, design.height),
    },
  };
}

/** The smallest rectangle containing both. */
export function unionRect(a: Rect, b: Rect): Rect {
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return {
    x,
    y,
    width: Math.max(a.x + a.width, b.x + b.width) - x,
    height: Math.max(a.y + a.height, b.y + b.height) - y,
  };
}

/** A square reaching `r` from a point in every direction. */
export const rectAround = (p: { x: number; y: number }, r: number): Rect => ({
  x: p.x - r,
  y: p.y - r,
  width: r * 2,
  height: r * 2,
});
