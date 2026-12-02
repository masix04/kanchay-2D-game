import { TABLE, TARGET_MARBLE } from '../config/gameConfig';
import type { MarbleLayout } from '../config/layouts';
import { svg } from './dom';

const MARBLE_COLOURS = ['#1f9d55', '#2563eb', '#f97316', '#dc2626', '#eab308', '#0d9488', '#7c3aed'];

/** A small drawing of a layout (chalk circle, gaddha and marbles) for the layout picker. */
export function layoutPreview(layout: MarbleLayout): SVGSVGElement {
  const r = TABLE.circleRadius;
  const pad = 3;
  const marbles = layout.positions.map((p, i) =>
    svg('circle', {
      cx: p.x,
      cy: p.z,
      r: TARGET_MARBLE.radius * 1.35,
      fill: MARBLE_COLOURS[i % MARBLE_COLOURS.length],
      stroke: 'rgba(255,255,255,0.7)',
      'stroke-width': 0.4,
    }),
  );
  return svg(
    'svg',
    {
      viewBox: `${-r - pad} ${-r - pad} ${(r + pad) * 2} ${(r + pad) * 2}`,
      'aria-hidden': 'true',
      focusable: 'false',
      class: 'layout-preview',
    },
    svg('circle', { cx: 0, cy: 0, r: r + pad, fill: '#b68b5c' }),
    svg('circle', { cx: 0, cy: 0, r, fill: 'none', stroke: '#f7f2e6', 'stroke-width': 0.9 }),
    svg('circle', { cx: 0, cy: 0, r: TABLE.gaddhaRadius, fill: '#1b1008' }),
    ...marbles,
  );
}
