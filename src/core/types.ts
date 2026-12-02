import type { Vec2 } from './vec2';

export type PlayerId = string;

export type MarbleKind = 'target' | 'striker';

export interface PlayerProfile {
  readonly id: PlayerId;
  readonly name: string;
  /** Striker colour as 0xRRGGBB. Presentation hint only; rules never read it. */
  readonly color: number;
}

/**
 * A fully interpreted shot. Every input method (mouse, touch, keyboard, a future
 * 3D gesture or an AI player) produces this same command, so the rules and the
 * physics never see raw input.
 */
export interface ShotCommand {
  readonly marbleId: string;
  /** Where the striker is when it is flicked (cm). */
  readonly origin: Vec2;
  /** Unit vector on the ground plane. */
  readonly direction: Vec2;
  /** Normalised power, 0..1. */
  readonly power: number;
}
