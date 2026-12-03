/**
 * What physically happened during one shot, collected by whatever runs the
 * simulation (Matter.js here, a 3D engine later). The judge never sees the engine.
 */
export interface ShotEvidence {
  readonly strikerId: string;
  /** Marbles that dropped into the gaddha during the shot, in the order they fell. */
  readonly gaddhaDrops: readonly string[];
  /** Distance (cm) from the gaddha to where the striker stopped; null if it is not on the floor. */
  readonly strikerToGaddha: number | null;
}

export interface ShotOutcome {
  /** Target marbles that dropped into the gaddha. */
  readonly inGaddha: readonly string[];
  readonly strikerInGaddha: boolean;
  /** Decides a tie-break; null when the striker is not on the floor. */
  readonly strikerToGaddha: number | null;
}

/**
 * Decides which target marbles left play on this shot. The gaddha is the only
 * way to score: a marble knocked far away simply stays where it stops. Only
 * marbles in `targetsInPlay` can be judged, so a marble can never score twice.
 */
export function judgeShot(evidence: ShotEvidence, targetsInPlay: Iterable<string>): ShotOutcome {
  const inPlay = new Set(targetsInPlay);
  const strikerInGaddha = evidence.gaddhaDrops.includes(evidence.strikerId);
  return {
    inGaddha: [...new Set(evidence.gaddhaDrops.filter((id) => inPlay.has(id)))],
    strikerInGaddha,
    strikerToGaddha: strikerInGaddha ? null : evidence.strikerToGaddha,
  };
}
