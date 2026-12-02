import { isInsideCircle, type Circle } from './geometry';
import type { Vec2 } from './vec2';

export interface RestingMarble {
  readonly id: string;
  readonly position: Vec2;
}

/**
 * What physically happened during one shot, collected by whatever runs the
 * simulation (Matter.js here, a 3D engine later). The judge never sees the engine.
 */
export interface ShotEvidence {
  readonly strikerId: string;
  /** Marbles that dropped into the gaddha during the shot, in the order they fell. */
  readonly gaddhaDrops: readonly string[];
  /** Every marble still on the floor once all motion stopped. */
  readonly resting: readonly RestingMarble[];
}

export interface ShotOutcome {
  /** Target marbles that came to rest with their centre outside the chalk circle. */
  readonly knockedOut: readonly string[];
  /** Target marbles that dropped into the gaddha. */
  readonly inGaddha: readonly string[];
  readonly strikerInGaddha: boolean;
}

/**
 * Decides which target marbles left play on this shot. Only marbles in
 * `targetsInPlay` can be judged, so a marble can never be scored twice.
 * Knockouts are judged where a marble finally stops, so one that rolls back
 * into the circle does not count.
 */
export function judgeShot(
  evidence: ShotEvidence,
  chalkCircle: Circle,
  targetsInPlay: Iterable<string>,
): ShotOutcome {
  const inPlay = new Set(targetsInPlay);
  const inGaddha = unique(evidence.gaddhaDrops.filter((id) => inPlay.has(id)));
  const dropped = new Set(inGaddha);
  const knockedOut = unique(
    evidence.resting
      .filter((m) => inPlay.has(m.id) && !dropped.has(m.id))
      .filter((m) => !isInsideCircle(chalkCircle, m.position))
      .map((m) => m.id),
  );
  return {
    knockedOut,
    inGaddha,
    strikerInGaddha: evidence.gaddhaDrops.includes(evidence.strikerId),
  };
}

const unique = (ids: readonly string[]): string[] => [...new Set(ids)];
