/**
 * Match rule settings. These are plain data so they can be saved, sent over a
 * network, loaded from JSON, or ported to another engine unchanged.
 *
 * Human-readable specification: docs/RULES.md
 */

/**
 * What happens when a match would end level:
 * - 'sudden-death': play on until someone leads (if the marbles ran out, they are re-racked first)
 * - 'draw': the match ends as a draw
 */
export type TieBreak = 'sudden-death' | 'draw';

export interface MatchRules {
  /** Number of target marbles placed at the start. */
  readonly targetMarbleCount: number;
  /** Total shots shared by both players (alternating). */
  readonly sharedShots: number;
  /** Points for a target marble that comes to rest outside the chalk circle. */
  readonly knockoutPoints: number;
  /** Points for a target marble that drops into the gaddha. */
  readonly gaddhaPoints: number;
  /** Reaching this score wins the match (see equalTurns). */
  readonly winningScore: number;
  /**
   * If true, a player who reaches the winning score having taken more shots
   * than the opponent does not win yet: the opponent first gets reply shots
   * until both have shot equally often. Removes the first player's advantage.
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
   * If true, target marbles knocked out or sunk on a foul shot go back into
   * the circle; otherwise they leave play without scoring.
   */
  readonly foulReturnsMarbles: boolean;
}

export const DEFAULT_RULES: MatchRules = Object.freeze({
  targetMarbleCount: 7,
  sharedShots: 12,
  knockoutPoints: 1,
  gaddhaPoints: 3,
  winningScore: 5,
  equalTurns: true,
  extraShotOnScore: false,
  tieBreak: 'sudden-death',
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
  if (!Number.isInteger(rules.knockoutPoints) || rules.knockoutPoints < 0) {
    errors.push('knockoutPoints must be a non-negative integer');
  }
  if (!Number.isInteger(rules.gaddhaPoints) || rules.gaddhaPoints < 0) {
    errors.push('gaddhaPoints must be a non-negative integer');
  }
  if (rules.knockoutPoints + rules.gaddhaPoints === 0) {
    errors.push('at least one way of scoring must be worth points');
  }
  if (rules.sharedShots % 2 !== 0) {
    errors.push('sharedShots must be even so both players get the same number of shots');
  }
  return errors;
}
