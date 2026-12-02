/**
 * Match rule settings. These are plain data so they can be saved, sent over a
 * network, loaded from JSON, or ported to another engine unchanged.
 *
 * Human-readable specification: docs/RULES.md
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
  /** First player to reach this score wins immediately. */
  readonly winningScore: number;
  /** If true, a scoring shot lets the same player shoot again. */
  readonly extraShotOnScore: boolean;
  /** End the match as soon as no target marbles remain in play. */
  readonly endWhenTargetsCleared: boolean;
  /** What happens when shots run out with the scores level. */
  readonly tieBreak: TieBreak;
  /** If true, a striker falling into the gaddha voids that shot's points. */
  readonly strikerInGaddhaIsFoul: boolean;
}

export const DEFAULT_RULES: MatchRules = Object.freeze({
  targetMarbleCount: 7,
  sharedShots: 12,
  knockoutPoints: 1,
  gaddhaPoints: 3,
  winningScore: 5,
  extraShotOnScore: false,
  endWhenTargetsCleared: true,
  tieBreak: 'sudden-death',
  strikerInGaddhaIsFoul: true,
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
  if (rules.sharedShots % 2 !== 0) {
    errors.push('sharedShots must be even so both players get the same number of shots');
  }
  return errors;
}
