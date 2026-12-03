/** How strong the computer opponent plays. */
export type ComputerLevel = 'easy' | 'medium' | 'hard';

/** Who player 2 is. */
export type OpponentId = 'friend' | ComputerLevel;

export interface ComputerSkill {
  /** How many shots it tries out in its head before choosing one. */
  readonly candidates: number;
  /** Typical aiming mistake (degrees, one standard deviation). */
  readonly aimErrorDeg: number;
  /** Typical power mistake (fraction, one standard deviation). */
  readonly powerError: number;
}

export const COMPUTER_SKILLS: Readonly<Record<ComputerLevel, ComputerSkill>> = {
  easy: { candidates: 30, aimErrorDeg: 3.5, powerError: 0.1 },
  medium: { candidates: 80, aimErrorDeg: 1.8, powerError: 0.05 },
  hard: { candidates: 170, aimErrorDeg: 0.6, powerError: 0.02 },
};

export const OPPONENT_ORDER: readonly OpponentId[] = ['friend', 'easy', 'medium', 'hard'];

export const OPPONENT_NAMES: Readonly<Record<OpponentId, string>> = {
  friend: 'Friend',
  easy: 'Easy',
  medium: 'Medium',
  hard: 'Hard',
};

export const COMPUTER_NAME = 'Computer';
