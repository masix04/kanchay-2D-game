import type { OpponentId } from '../config/computer';
import type { GroundId } from '../config/grounds';
import type { LayoutId } from '../config/layouts';
import type { StrikerDesignId } from '../config/strikerDesigns';
import type { StrikerTypeId } from '../config/strikers';
import type { PlayerId, PlayerProfile } from '../core/types';
import type { CameraMode, Insets } from './framing';

/**
 * The contract between the game scene and the user interface (HUD, menus).
 * The scene only talks to this interface, so the UI can be HTML today and
 * something else in a 3D build, and the scene never touches the DOM.
 */

export interface StatusText {
  /** Short, always shown, e.g. "Turn 3 of 24". */
  readonly main: string;
  /** Extra detail, e.g. "5 marbles left · Classic". */
  readonly detail: string;
}

export interface GameOverText {
  readonly title: string;
  /** 0xRRGGBB accent colour (the winner's colour). */
  readonly color: number;
  readonly scoreLine: string;
  readonly reason: string;
  /** Who shoots first in the next match. */
  readonly nextBreaker: string;
}

/** Pictures the UI shows next to hints, so a player sees at a glance what to do. */
export type HintIcon = 'pull' | 'slide' | 'spot' | 'star';

/** One instruction in the hint bar, e.g. a pull icon with "Drag back and let go". */
export interface HintItem {
  readonly icon: HintIcon;
  readonly text: string;
  /** Keyboard shortcuts, shown only on devices with a keyboard and mouse. */
  readonly keys?: readonly string[];
}

/** What the scene asks of the UI. */
export interface GameUiPort {
  setPlayers(players: readonly PlayerProfile[]): void;
  setScores(scores: Readonly<Record<PlayerId, number>>, animate: boolean): void;
  /** Highlights whose turn it is; null when nobody is shooting. */
  setActive(playerId: PlayerId | null): void;
  setStatus(status: StatusText): void;
  /** What the active player can do now; an empty list hides the hint bar. */
  setHint(items: readonly HintItem[]): void;
  /** The player has taken their first shot, so the animated how-to-shoot demo is no longer needed. */
  coachDone(): void;
  /** A short message across the middle that fades by itself (also announced to screen readers). */
  showBanner(text: string, color: number, holdMs?: number): void;
  /** Announces something to screen readers only. */
  announce(text: string): void;
  showGameOver(text: GameOverText): void;
  hideGameOver(): void;
  /** Opens the pause menu (e.g. on Escape). */
  openMenu(): void;
  /** Turns sound on or off (e.g. on the M key); the UI remembers the choice. */
  toggleSound(): void;
  /** Opens the controls guide (e.g. on the H key). */
  openHelp(): void;
  /** Switches to the next camera view (e.g. on the C key); the UI remembers the choice. */
  cycleCameraView(): void;
  /** Screen space the HUD covers, in CSS pixels, so the camera can keep the play area clear of it. */
  reservedInsets(): Insets;
  /** Called once the scene can take commands. */
  sceneReady(controls: GameControls): void;
}

export interface MatchSetup {
  readonly names: readonly [string, string];
  readonly layoutId: LayoutId;
  /** What lies on the ground. */
  readonly groundId: GroundId;
  /** Whether player 2 is a friend or the computer. */
  readonly opponent: OpponentId;
  readonly strikers: readonly [StrikerTypeId, StrikerTypeId];
  /** How each player's striker looks (only the look). */
  readonly designs: readonly [StrikerDesignId, StrikerDesignId];
}

/** What the UI asks of the scene. */
export interface GameControls {
  /** Starts a fresh match with this setup; the first player breaks. */
  startMatch(setup: MatchSetup): void;
  /** Starts the current match over, same setup and breaker. */
  restartMatch(): void;
  /** Starts the next match after one finished (the break alternates). */
  playAgain(): void;
  setPaused(paused: boolean): void;
  /** Re-frames the camera, e.g. after the HUD changed size. */
  refreshFraming(): void;
  /** Auto (fit the action), whole courtyard, or a close-up that follows the play. */
  setCameraMode(mode: CameraMode): void;
  /** Shows an animated demo of the pull-and-release shot until the player first shoots. */
  setCoach(enabled: boolean): void;
}
