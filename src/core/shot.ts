import type { ShotCommand } from './types';
import { scale, type Vec2 } from './vec2';

export interface ShotTuning {
  /** Striker launch speed at full power (cm/s). */
  readonly maxSpeed: number;
  /**
   * Exponent applied to power. Values above 1 give finer control over soft
   * shots, which matters for delicate gaddha shots.
   */
  readonly powerCurve: number;
}

/** Converts normalised power (0..1) into launch speed in cm/s. */
export function launchSpeed(power: number, tuning: ShotTuning): number {
  const p = Math.min(1, Math.max(0, power));
  return tuning.maxSpeed * Math.pow(p, tuning.powerCurve);
}

/** Initial striker velocity (cm/s) for a shot command. */
export function launchVelocity(shot: ShotCommand, tuning: ShotTuning): Vec2 {
  return scale(shot.direction, launchSpeed(shot.power, tuning));
}
