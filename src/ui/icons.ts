import type { HintIcon } from '../presentation/GameUiPort';
import { svg } from './dom';

/**
 * The game's icons, drawn as inline SVG so they stay sharp at any size and
 * need no image files. They use currentColor, so CSS sets their colour.
 */

const icon = (...children: SVGElement[]) =>
  svg('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true', class: 'icon' }, ...children);

const stroke = { fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' };

export function menuIcon(): SVGSVGElement {
  return icon(
    ...[6, 12, 18].map((y) => svg('rect', { x: 4, y: y - 1.25, width: 16, height: 2.5, rx: 1.25, fill: 'currentColor' })),
  );
}

/** A movie camera: switches camera views. */
export function cameraIcon(): SVGSVGElement {
  return icon(
    svg('rect', { x: 2.5, y: 7, width: 13, height: 10, rx: 2.2, fill: 'currentColor' }),
    svg('path', { d: 'M16.5 10.6 21.5 7.6v8.8l-5-3z', fill: 'currentColor' }),
  );
}

/** A question mark: opens the controls guide. */
export function helpIcon(): SVGSVGElement {
  return icon(
    svg('path', { d: 'M9.2 9.2a2.9 2.9 0 1 1 4.3 2.5c-.9.5-1.5 1.1-1.5 2.1v.6', ...stroke, 'stroke-width': 2.4 }),
    svg('circle', { cx: 12, cy: 18.2, r: 1.5, fill: 'currentColor' }),
  );
}

/** Pull back and let go: a marble, a finger dragged away from it, and the shot going the other way. */
export function pullIcon(): SVGSVGElement {
  return icon(
    svg('circle', { cx: 10, cy: 10, r: 3.2, fill: 'currentColor' }),
    svg('path', { d: 'M12.6 12.6 18.5 18.5', ...stroke, 'stroke-dasharray': '1.5 2.6' }),
    svg('circle', { cx: 19, cy: 19, r: 2.4, ...stroke, 'stroke-width': 1.6 }),
    svg('path', { d: 'M7.2 7.2 2.8 2.8M2.8 6.6V2.8h3.8', ...stroke }),
  );
}

/** Slide along the ring: a curved double-headed arrow round a marble. */
export function slideIcon(): SVGSVGElement {
  return icon(
    svg('path', { d: 'M4.3 15.5a8.5 8.5 0 0 0 15.4 0', ...stroke }),
    svg('path', { d: 'M2.6 12.6l1.7 2.9 3-1.4M21.4 12.6l-1.7 2.9-3-1.4', ...stroke }),
    svg('circle', { cx: 12, cy: 20.3, r: 2.6, fill: 'currentColor' }),
    svg('circle', { cx: 12, cy: 8.5, r: 2.4, ...stroke, 'stroke-width': 1.6 }),
  );
}

/** Shoot from where it stopped: a marble inside a target ring. */
export function spotIcon(): SVGSVGElement {
  return icon(
    svg('circle', { cx: 12, cy: 12, r: 3.4, fill: 'currentColor' }),
    svg('circle', { cx: 12, cy: 12, r: 7.5, ...stroke, 'stroke-dasharray': '3 2.4' }),
    svg('path', { d: 'M12 1.8v2.6M12 19.6v2.6M1.8 12h2.6M19.6 12h2.6', ...stroke }),
  );
}

/** A star: a reply shot or other special moment. */
export function starIcon(): SVGSVGElement {
  return icon(
    svg('path', {
      d: 'M12 2.8l2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 16.6l-5.4 2.9 1.1-6.1-4.5-4.2 6.1-.8z',
      fill: 'currentColor',
    }),
  );
}

/** The gaddha: a bowl dug into the ground, seen from the side, with a marble dropping in. */
export function gaddhaIcon(): SVGSVGElement {
  return icon(
    svg('path', { d: 'M1.5 9.5h3.5M19 9.5h3.5M5 9.5c1 7.5 13 7.5 14 0', ...stroke }),
    svg('circle', { cx: 12, cy: 12.2, r: 2.7, fill: 'currentColor' }),
    svg('path', { d: 'M12 1.8v4.6M9.6 4.2 12 6.6l2.4-2.4', ...stroke }),
  );
}

export const HINT_ICONS: Readonly<Record<HintIcon, () => SVGSVGElement>> = {
  pull: pullIcon,
  slide: slideIcon,
  spot: spotIcon,
  star: starIcon,
};
