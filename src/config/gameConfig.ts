/**
 * Tunable game settings. All distances are centimetres on the ground plane,
 * speeds are cm/s. Rules (scoring, shots, winning score) live in
 * core/MatchRules.ts; this file covers the physical table, marbles and feel.
 */
import type { RespotArea } from '../core/respot';
import type { ShotTuning } from '../core/shot';
import type { PlayerProfile } from '../core/types';
import type { Vec2 } from '../core/vec2';
import type { AimTuning } from '../input/AimModel';
import type { HoleSpec } from '../simulation/holes';
import type { PhysicsTuning, WorldBounds } from '../simulation/PhysicsWorld';

export interface TableConfig {
  /** Radius of the chalk playing circle. */
  readonly circleRadius: number;
  readonly gaddhaCenter: Vec2;
  readonly gaddhaRadius: number;
  /** Strikers are placed on this ring, just outside the chalk circle. */
  readonly shootingRingRadius: number;
  /** Playable courtyard floor; marbles bounce off its edges. */
  readonly courtyard: WorldBounds;
}

export const TABLE: TableConfig = {
  circleRadius: 30,
  gaddhaCenter: { x: 0, z: 0 },
  gaddhaRadius: 2.2,
  shootingRingRadius: 35,
  courtyard: { minX: -78, maxX: 78, minZ: -44, maxZ: 44 },
};

export interface MarbleSpec {
  readonly radius: number;
  readonly mass: number;
}

/** A typical marble is ~1.6–2.5 cm across; slightly enlarged for readability. */
export const TARGET_MARBLE: MarbleSpec = { radius: 1.2, mass: 5 };
/** The striker is a little bigger and heavier. */
export const STRIKER_MARBLE: MarbleSpec = { radius: 1.45, mass: 8 };

export const PHYSICS: PhysicsTuning = {
  stepMs: 1000 / 240,
  rollingDeceleration: 80,
  linearDamping: 0.4,
  restSpeed: 0.6,
  restitution: 0.9,
  friction: 0.02,
};

/**
 * How the gaddha behaves. Slow marbles over the hole drop in, fast ones skip
 * across, and the sloped rim tips in any marble that stops right at the edge.
 */
export const GADDHA_PHYSICS = {
  captureSpeed: 70,
  rimWidth: 0.7,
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
 * Where marbles may be put back (after a foul, or when re-racking): well inside
 * the chalk circle and clear of the gaddha's rim, so they cannot roll in by themselves.
 */
export const respotArea = (table: TableConfig = TABLE): RespotArea => ({
  inside: { center: table.gaddhaCenter, radius: table.circleRadius - 2 },
  keepOut: {
    center: table.gaddhaCenter,
    radius: table.gaddhaRadius + GADDHA_PHYSICS.rimWidth + TARGET_MARBLE.radius,
  },
  gap: 0.3,
});

export const SHOT: ShotTuning = {
  maxSpeed: 170,
  powerCurve: 1.25,
};

export const AIM: AimTuning = {
  grabRadius: 6,
  maxPullDistance: 14,
  minPower: 0.04,
};

/** Moving the striker around the shooting ring before a shot. */
export const PLACEMENT = {
  /** A press within this distance (cm) of the ring slides the striker there. */
  bandWidth: 8,
  /** Arrow keys move the striker this far around the ring per press (radians). */
  keyStep: Math.PI / 90,
  /** Where each player's striker starts: π/2 is the near side, closest to the players. */
  startAngle: Math.PI / 2,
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
