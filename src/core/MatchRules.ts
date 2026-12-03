/**
 * Match rule settings. These are plain data so they can be saved, sent over a
 * network, loaded from JSON, or ported to another engine unchanged.
 *
 * Human-readable specification: docs/RULES.md
 */

/**
 * What happens when a match would end level:
 * - 'closest-striker': one more shot each; if neither takes the lead, the striker
 *   that stopped closest to the gaddha wins
 * - 'sudden-death': play on until someone leads
 * - 'draw': the match ends as a draw
 *
 * Both extra-shot kinds re-rack the marbles first if none are left.
 */
export type TieBreak = 'closest-striker' | 'sudden-death' | 'draw';

export interface MatchRules {
  /** Number of target marbles placed at the start. */
  readonly targetMarbleCount: number;
  /**
   * Total turns shared by both players (alternating). A bonus shot earned by
   * scoring (see extraShotOnScore) does not use one up.
   */
  readonly sharedShots: number;
  /** Points for a target marble that drops into the gaddha: the only way to score. */
  readonly gaddhaPoints: number;
  /** Reaching this score wins the match (see equalTurns). */
  readonly winningScore: number;
  /**
   * If true, a player who reaches the winning score having taken more shots
   * than the opponent does not win yet: the opponent first gets reply shots
   * until both have shot equally often. Cannot be combined with extraShotOnScore.
   */
  readonly equalTurns: boolean;
  /**
   * If true, a scoring shot lets the same player shoot again (regular shots
   * only; sudden death always alternates).
   */
  readonly extraShotOnScore: boolean;
  /** What happens when the match would otherwise end level. */
  readonly tieBreak: TieBreak;
  /** If true, a striker falling into the gaddha voids that shot's points. */
  readonly strikerInGaddhaIsFoul: boolean;
  /**
   * If true, target marbles sunk on a foul shot go back to their starting
   * spots; otherwise they leave play without scoring.
   */
  readonly foulReturnsMarbles: boolean;
}

export const DEFAULT_RULES: MatchRules = Object.freeze({
  targetMarbleCount: 7,
  sharedShots: 24,
  gaddhaPoints: 1,
  // More than half of the marbles: once reached, the opponent cannot catch up.
  winningScore: 4,
  equalTurns: false,
  extraShotOnScore: true,
  tieBreak: 'closest-striker',
  strikerInGaddhaIsFoul: true,
  foulReturnsMarbles: true,
});

/** Returns a list of problems; an empty list means the rules are usable. */
export function validateRules(rules: MatchRules): string[] {
  const errors: string[] = [];
  const positiveInt = (name: keyof MatchRules, value: number) => {
    if (!Number.isInteger(value) || value <= 0) errors.push(`${name} must be a positive integer`);
  };
  positiveInt('targetMarbleCount', rules.targetMarbleCount);
  positiveInt('sharedShots', rules.sharedShots);
  positiveInt('winningScore', rules.winningScore);
  positiveInt('gaddhaPoints', rules.gaddhaPoints);
  if (rules.sharedShots % 2 !== 0) {
    errors.push('sharedShots must be even so both players get the same number of turns');
  }
  if (rules.equalTurns && rules.extraShotOnScore) {
    errors.push('equalTurns cannot be combined with extraShotOnScore');
  }
  return errors;
}
