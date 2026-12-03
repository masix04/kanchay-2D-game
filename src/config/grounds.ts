import type { Obstacle } from '../core/obstacles';

/** What lies on the courtyard for a match. */
export type GroundId = 'open' | 'stones' | 'bricks';

export interface Ground {
  readonly id: GroundId;
  readonly name: string;
  readonly description: string;
  readonly obstacles: readonly Obstacle[];
}

const round = (id: string, kind: 'stone' | 'bump', x: number, z: number, radius: number): Obstacle => ({
  id,
  kind,
  center: { x, z },
  radius,
});

const bar = (
  id: string,
  kind: 'brick' | 'stick',
  x: number,
  z: number,
  width: number,
  depth: number,
  angle: number,
): Obstacle => ({ id, kind, center: { x, z }, width, depth, angle });

export const GROUNDS: Readonly<Record<GroundId, Ground>> = {
  open: { id: 'open', name: 'Open', description: 'Nothing in the way.', obstacles: [] },
  stones: {
    id: 'stones',
    name: 'Stone & bumps',
    description: 'One small stone off to the side, and two low bumps that bend rolling marbles.',
    obstacles: [
      round('stone-1', 'stone', -32, -24, 1.8),
      round('bump-1', 'bump', 22, -13, 4.5),
      round('bump-2', 'bump', -21, 11, 4.5),
    ],
  },
  bricks: {
    id: 'bricks',
    name: 'Bricks',
    description: 'Bricks and sticks to bank shots off.',
    obstacles: [
      bar('brick-1', 'brick', -29, 12, 11, 4.5, 0.6),
      bar('brick-2', 'brick', 29, 12, 11, 4.5, -0.6),
      bar('brick-3', 'brick', 2, -22, 14, 4.5, 0),
      bar('stick-1', 'stick', -29, -10, 16, 1.4, 1.2),
      bar('stick-2', 'stick', 29, -9, 14, 1.4, -1.1),
    ],
  },
};

export const GROUND_ORDER: readonly GroundId[] = ['open', 'stones', 'bricks'];
