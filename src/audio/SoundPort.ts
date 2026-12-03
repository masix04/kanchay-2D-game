/**
 * The contract between the game and its sound. The scene only names what
 * happened ("a clack this hard", "a +3"); the sound engine decides how that
 * sounds and whether the phone vibrates. Engine-free, so a 3D build reuses it.
 */

export type SoundCue =
  /** Glass marble striking glass marble. */
  | 'clack'
  /** A marble bumping the soil ridge, a stone or a brick. */
  | 'bump'
  /** The striker flicked off the thumb. */
  | 'launch'
  /** A marble dropping into the gaddha bowl. */
  | 'gaddha'
  /** One marble scored. */
  | 'score'
  /** Several marbles scored in one shot. */
  | 'bigScore'
  /** Points that did not count (a foul shot). */
  | 'void'
  /** Striker in the gaddha. */
  | 'foul'
  /** The next player's turn. */
  | 'turn'
  /** Marbles poured back onto the ground. */
  | 'rerack'
  | 'win'
  | 'draw'
  /** A menu button. */
  | 'ui';

export interface CueOptions {
  /** How hard, 0..1 (impact speed, shot power). Defaults to 1. */
  readonly strength?: number;
  /** Seconds from now, to line sounds up with staggered animations. */
  readonly delay?: number;
}

export interface SoundPort {
  play(cue: SoundCue, options?: CueOptions): void;
  /** How much rolling is happening now, 0 (all still) .. 1 (a hard break). */
  setRolling(level: number): void;
}

/** A sound port that does nothing: tests, headless runs, or no Web Audio. */
export const SILENT: SoundPort = {
  play: () => undefined,
  setRolling: () => undefined,
};
