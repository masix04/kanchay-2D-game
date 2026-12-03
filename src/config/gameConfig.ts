/**
 * Tunable game settings. All distances are centimetres on the ground plane,
 * speeds are cm/s. Rules (scoring, shots, winning score) live in
 * core/MatchRules.ts; this file covers the physical table, marbles and feel.
 */
import type { Obstacle } from '../core/obstacles';
import type { PlacedMarble, RespotArea } from '../core/respot';
import type { ShotTuning } from '../core/shot';
import type { NearPlacement, ThrowingLine } from '../core/strikerStart';
import type { PlayerProfile } from '../core/types';
import type { Vec2 } from '../core/vec2';
import type { AimTuning } from '../input/AimModel';
import type { HoleSpec } from '../simulation/holes';
import type { PhysicsTuning, WorldBounds } from '../simulation/PhysicsWorld';
import { STRIKERS } from './strikers';

export interface TableConfig {
  readonly gaddhaCenter: Vec2;
  readonly gaddhaRadius: number;
  /** Target marbles start within this distance of the gaddha. */
  readonly rackRadius: number;
  /** Each player's first shot is played from anywhere along this line. */
  readonly throwingLine: ThrowingLine;
  /** Playable courtyard floor; marbles bounce off its edges. */
  readonly courtyard: WorldBounds;
}

export const TABLE: TableConfig = {
  gaddhaCenter: { x: 0, z: 0 },
  gaddhaRadius: 4.2,
  rackRadius: 20,
  // Close to the marbles, so the first shot is a fair break.
  throwingLine: { z: 22, minX: -24, maxX: 24 },
  courtyard: { minX: -78, maxX: 78, minZ: -44, maxZ: 44 },
};

export interface MarbleSpec {
  readonly radius: number;
  readonly mass: number;
}

/** A typical marble is ~1.6–2.5 cm across; slightly enlarged for readability. */
export const TARGET_MARBLE: MarbleSpec = { radius: 1.2, mass: 5 };
/** The all-round striker, a little bigger and heavier than a target (see strikers.ts). */
export const STRIKER_MARBLE: MarbleSpec = { radius: STRIKERS.allround.radius, mass: STRIKERS.allround.mass };

export const PHYSICS: PhysicsTuning = {
  stepMs: 1000 / 240,
  rollingDeceleration: 80,
  linearDamping: 0.4,
  restSpeed: 0.6,
  restitution: 0.9,
  friction: 0.02,
  // Above rolling resistance plus rest speed (80 + 0.6 × 240 = 224), so a marble left on a bump's side rolls off.
  bumpSlope: 260,
};

/**
 * How the gaddha behaves. Slow marbles over the hole drop in, fast ones skip
 * across, and the sloped rim tips in any marble that stops right at the edge.
 */
export const GADDHA_PHYSICS = {
  captureSpeed: 115,
  rimWidth: 1.8,
  slopeAcceleration: 260,
} as const;

/** The gaddha as a physics hole, built from the table and the tuning above. */
export const gaddhaHole = (table: TableConfig = TABLE): HoleSpec => ({
  id: 'gaddha',
  center: table.gaddhaCenter,
  radius: table.gaddhaRadius,
  ...GADDHA_PHYSICS,
});

/**
 * The gaddha is dug as a shallow bowl: the hole plus the sloped rim around it.
 * Marbles that drop in stay visible at the bottom of the bowl.
 */
export const gaddhaBowlRadius = (table: TableConfig = TABLE): number => table.gaddhaRadius + GADDHA_PHYSICS.rimWidth;

/**
 * Where target marbles may be put back (after a foul, or when re-racking):
 * clear of the gaddha's rim, so they cannot roll in by themselves.
 */
export const respotArea = (obstacles: readonly Obstacle[] = [], table: TableConfig = TABLE): RespotArea => ({
  bounds: table.courtyard,
  keepOut: { center: table.gaddhaCenter, radius: gaddhaBowlRadius(table) + TARGET_MARBLE.radius },
  obstacles,
  gap: 0.3,
});

/**
 * Where a striker may be put down (on the line, or beside a marble): touching
 * nothing, with its centre off the gaddha's bowl.
 */
export const strikerArea = (obstacles: readonly Obstacle[] = [], table: TableConfig = TABLE): RespotArea => ({
  bounds: table.courtyard,
  keepOut: { center: table.gaddhaCenter, radius: gaddhaBowlRadius(table) + 0.3 },
  obstacles,
  gap: 0.3,
});

/** The rule for putting a striker of this radius down beside the marbles in play. */
export const nearPlacement = (
  strikerRadius: number,
  marbles: readonly PlacedMarble[],
  obstacles: readonly Obstacle[] = [],
  table: TableConfig = TABLE,
): NearPlacement => ({ strikerRadius, marbles, area: strikerArea(obstacles, table), reach: PLACEMENT.nearReach });

/** The rule for a bonus shot: the striker goes down a hand-span from the marbles, not right beside one. */
export const handSpanPlacement = (
  strikerRadius: number,
  marbles: readonly PlacedMarble[],
  obstacles: readonly Obstacle[] = [],
  table: TableConfig = TABLE,
): NearPlacement => ({
  ...nearPlacement(strikerRadius, marbles, obstacles, table),
  minGap: PLACEMENT.handSpan,
  reach: PLACEMENT.handSpan + PLACEMENT.handBand,
});

export const SHOT: ShotTuning = {
  maxSpeed: 170,
  powerCurve: 1.25,
};

export const AIM: AimTuning = {
  maxPullDistance: 14,
  minPower: 0.04,
};

/** Putting the striker down before a shot. */
export const PLACEMENT = {
  /**
   * A press this close (cm) to the striker's centre picks it up to move it; a press
   * anywhere else aims. The scene keeps it at least fingertip-sized on small screens...
   */
  pickRadius: 2.4,
  /** ...that is, at least this many CSS pixels... */
  pickMinCssPx: 22,
  /** ...but never more than this far (cm) beyond the striker's edge, so aiming from just behind it still works. */
  pickMaxExtra: 2.6,
  /** Arrow keys move the striker this far per press (cm). */
  keyStep: 1.5,
  /** Where each player's striker starts along the line. */
  startX: 0,
  /** Beside a marble: the largest gap (cm) between the striker and the marble. */
  nearReach: 6,
  /**
   * Bonus shot: the gap (cm) between the striker and the nearest marble is one
   * hand-span, from `handSpan` to `handSpan + handBand`, so a run of bonus shots
   * is harder than the turn's first shot.
   */
  handSpan: 18,
  handBand: 2,
  /** A press this close (cm) to a marble's edge picks the striker up and puts it beside that marble. */
  marbleGrab: 2,
} as const;

export const PLAYERS: readonly PlayerProfile[] = [
  { id: 'p1', name: 'Shan', color: 0x2f6fd6 },
  { id: 'p2', name: 'Asfand', color: 0xd6336c },
];

/** Portion of the courtyard visible on screen, and the design resolution it maps to. */
export const VIEW = {
  // A little wider than the 156 × 88 cm courtyard, leaving room for the soil ridge around it.
  widthCm: 172,
  heightCm: 96.75,
  designWidth: 1280,
  designHeight: 720,
} as const;
