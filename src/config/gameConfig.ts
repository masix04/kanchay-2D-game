/**
 * Tunable game settings. All distances are centimetres on the ground plane,
 * speeds are cm/s. Rules (scoring, shots, winning score) live in
 * core/MatchRules.ts; this file covers the physical table, marbles and feel.
 */
import type { ShotTuning } from '../core/shot';
import type { PlayerProfile } from '../core/types';
import type { Vec2 } from '../core/vec2';
import type { AimTuning } from '../input/AimModel';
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

/** A typical kancha is ~1.6–2.5 cm across; slightly enlarged for readability. */
export const TARGET_MARBLE: MarbleSpec = { radius: 1.2, mass: 5 };
/** The striker ("bantaa") is a little bigger and heavier. */
export const STRIKER_MARBLE: MarbleSpec = { radius: 1.45, mass: 8 };

export const PHYSICS: PhysicsTuning = {
  stepMs: 1000 / 240,
  rollingDeceleration: 80,
  linearDamping: 0.4,
  restSpeed: 0.6,
  restitution: 0.9,
  friction: 0.02,
};

export const SHOT: ShotTuning = {
  maxSpeed: 170,
  powerCurve: 1.25,
};

export const AIM: AimTuning = {
  grabRadius: 6,
  maxPullDistance: 14,
  minPower: 0.04,
};

export const PLAYERS: readonly PlayerProfile[] = [
  { id: 'ahmed', name: 'Ahmed', color: 0x2f6fd6 },
  { id: 'ayesha', name: 'Ayesha', color: 0xd6336c },
];

/** Portion of the courtyard visible on screen, and the design resolution it maps to. */
export const VIEW = {
  widthCm: 160,
  heightCm: 90,
  designWidth: 1280,
  designHeight: 720,
} as const;
