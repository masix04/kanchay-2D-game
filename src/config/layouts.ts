import type { Vec2 } from '../core/vec2';

export type LayoutId = 'classic' | 'gate' | 'split';

export interface MarbleLayout {
  readonly id: LayoutId;
  readonly name: string;
  readonly description: string;
  /** Target marble centres in cm, relative to the gaddha. -Z is "far", +Z is "near". */
  readonly positions: readonly Vec2[];
}

export const LAYOUTS: Readonly<Record<LayoutId, MarbleLayout>> = {
  classic: {
    id: 'classic',
    name: 'Classic',
    description: 'A plus-shaped cross of marbles around the gaddha.',
    positions: [
      { x: 0, z: -8.5 },
      { x: 0, z: -13.5 },
      { x: 8.5, z: 0 },
      { x: 13.5, z: 0 },
      { x: -8.5, z: 0 },
      { x: -13.5, z: 0 },
      { x: 0, z: 8.5 },
    ],
  },
  gate: {
    id: 'gate',
    name: 'Gate',
    description: 'Two rows form a gate in front of the gaddha, with one guard behind it.',
    positions: [
      { x: -7, z: 4 },
      { x: -7, z: 8.5 },
      { x: -7, z: 13 },
      { x: 7, z: 4 },
      { x: 7, z: 8.5 },
      { x: 7, z: 13 },
      { x: 0, z: -9.5 },
    ],
  },
  split: {
    id: 'split',
    name: 'Split',
    description: 'A diamond of four on the left and a triangle of three on the right.',
    positions: [
      { x: -14, z: -4 },
      { x: -18, z: 0 },
      { x: -10, z: 0 },
      { x: -14, z: 4 },
      { x: 11, z: 2.5 },
      { x: 17, z: 2.5 },
      { x: 14, z: -3 },
    ],
  },
};

export const LAYOUT_ORDER: readonly LayoutId[] = ['classic', 'gate', 'split'];
