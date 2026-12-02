import { angleAround, pointOnCircle, type Circle } from './geometry';
import { distance, type Vec2 } from './vec2';

/**
 * Where a player shoots from on their next turn.
 *
 * - `ring`: anywhere on the shooting ring; the player slides the striker to
 *   the angle they like (the start of a match, after a foul, after a re-rack).
 * - `spot`: exactly where their striker came to rest; it cannot be moved.
 */
export type StrikerStart =
  | { readonly kind: 'ring'; readonly angle: number }
  | { readonly kind: 'spot'; readonly position: Vec2 };

/**
 * The striker is played from where it stopped. A striker that stops outside
 * the shooting ring stays put, however far away that is: a long way out just
 * makes the next shot harder. One that stops closer in (inside the ring, or
 * inside the chalk circle) is moved straight back out onto the ring, so nobody
 * ever shoots from among the marbles.
 */
export function strikerStartAfterRest(restingAt: Vec2, shootingRing: Circle): StrikerStart {
  const fromCentre = distance(shootingRing.center, restingAt);
  if (fromCentre >= shootingRing.radius) return { kind: 'spot', position: restingAt };
  const angle = fromCentre === 0 ? Math.PI / 2 : angleAround(shootingRing.center, restingAt);
  return { kind: 'spot', position: pointOnCircle(shootingRing, angle) };
}
