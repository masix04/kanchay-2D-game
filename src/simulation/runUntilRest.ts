import type { PhysicsWorld } from './PhysicsWorld';

/**
 * Runs the world headlessly (as fast as possible) until every marble stops.
 * Used by tests now, and later by shot preview and the computer player.
 * Returns the simulated time in ms, or -1 if the marbles were still moving at maxMs.
 */
export function runUntilRest(world: PhysicsWorld, maxMs = 15_000, frameMs = 1000 / 60): number {
  let elapsed = 0;
  // Always take at least one frame so a freshly launched marble starts moving.
  do {
    world.advance(frameMs);
    elapsed += frameMs;
  } while (!world.isAtRest() && elapsed < maxMs);
  return world.isAtRest() ? elapsed : -1;
}
