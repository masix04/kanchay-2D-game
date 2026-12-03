import type { Bounds } from '../core/geometry';
import type { Obstacle } from '../core/obstacles';
import type { Vec2 } from '../core/vec2';
import type { HoleSpec } from './holes';

/**
 * Engine-agnostic physics contract. Everything is in centimetres, seconds
 * and grams on the ground plane. MatterPhysicsWorld implements it for the
 * HTML5 build; a 3D build implements the same contract with its own engine.
 */

export interface MarbleBodySpec {
  readonly id: string;
  readonly position: Vec2;
  /** cm */
  readonly radius: number;
  /** grams (only the ratio between marbles matters) */
  readonly mass: number;
}

export interface MarbleSnapshot {
  readonly id: string;
  readonly position: Vec2;
  /** cm/s */
  readonly velocity: Vec2;
  /** cm/s */
  readonly speed: number;
}

export interface CollisionEvent {
  readonly marbleA: string;
  /** The other marble, or null when the marble hit the courtyard boundary or an obstacle. */
  readonly marbleB: string | null;
  /** Closing speed along the contact normal just before impact (cm/s). */
  readonly impactSpeed: number;
}

export type CollisionListener = (event: CollisionEvent) => void;

export interface CaptureEvent {
  readonly marbleId: string;
  readonly holeId: string;
  /** Where the marble was when it dropped (cm). */
  readonly position: Vec2;
  /** Its speed at that moment (cm/s). */
  readonly speed: number;
}

export type CaptureListener = (event: CaptureEvent) => void;

export type WorldBounds = Bounds;

export interface PhysicsTuning {
  /** Fixed simulation step in milliseconds. Small steps prevent fast marbles tunnelling. */
  readonly stepMs: number;
  /** Constant rolling resistance of the courtyard floor (cm/s²). */
  readonly rollingDeceleration: number;
  /** Speed-proportional damping (1/s). */
  readonly linearDamping: number;
  /** Below this speed (cm/s) a marble is stopped dead. */
  readonly restSpeed: number;
  /** Bounciness of marble collisions, 0..1. */
  readonly restitution: number;
  /** Surface friction between marbles, 0..1. */
  readonly friction: number;
  /** Steepest push (cm/s²) of a bump's slope, see bumps.ts. No bumps push when left out. */
  readonly bumpSlope?: number;
}

export interface PhysicsWorldOptions {
  readonly bounds: WorldBounds;
  readonly tuning: PhysicsTuning;
  /** Holes in the floor (the gaddha). Captured marbles leave the world. */
  readonly holes?: readonly HoleSpec[];
  /** Fixed things lying on the floor. */
  readonly obstacles?: readonly Obstacle[];
}

export interface PhysicsWorld {
  addMarble(spec: MarbleBodySpec): void;
  removeMarble(id: string): void;
  hasMarble(id: string): boolean;
  /** Teleports a marble and stops it. */
  placeMarble(id: string, position: Vec2): void;
  /** Sets a marble's velocity (cm/s), e.g. when the striker is flicked. */
  launchMarble(id: string, velocity: Vec2): void;
  /**
   * Advances the simulation by real elapsed time. Internally runs whole fixed
   * steps and carries the remainder over, so results do not depend on frame rate.
   * Returns the number of fixed steps taken.
   */
  advance(elapsedMs: number): number;
  getMarble(id: string): MarbleSnapshot | undefined;
  getMarbles(): MarbleSnapshot[];
  /** True when every marble has stopped. */
  isAtRest(): boolean;
  /** Subscribes to collisions; returns an unsubscribe function. */
  onCollision(listener: CollisionListener): () => void;
  /**
   * Subscribes to marbles dropping into a hole; returns an unsubscribe function.
   * The marble has already been removed from the world when the listener runs.
   */
  onCapture(listener: CaptureListener): () => void;
  /** Replaces the fixed things lying on the floor. */
  setObstacles(obstacles: readonly Obstacle[]): void;
  /** Removes all marbles (the boundary and obstacles stay). */
  clear(): void;
  destroy(): void;
}
