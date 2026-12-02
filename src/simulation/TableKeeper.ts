import type { ShotReport } from '../core/Match';
import { findFreeSpot, type RespotArea } from '../core/respot';
import type { Vec2 } from '../core/vec2';
import type { PhysicsWorld } from './PhysicsWorld';

export interface TableKeeperOptions {
  readonly strikerId: string;
  readonly target: { readonly radius: number; readonly mass: number };
  readonly striker: { readonly radius: number };
  /** Each target marble's starting spot, in rack order. */
  readonly homes: ReadonlyMap<string, Vec2>;
  readonly respotArea: RespotArea;
}

/** What changed on the floor, so the presentation can animate it. */
export interface TableChanges {
  /** Scored marbles taken off the floor (gaddha marbles had already left it). */
  readonly removed: readonly string[];
  /** Marbles put back into the circle after a foul, with where they went. */
  readonly returned: ReadonlyMap<string, Vec2>;
  /** Marbles placed by a re-rack. */
  readonly racked: ReadonlyMap<string, Vec2>;
  /** True when the striker was lifted off the floor to make room for a re-rack. */
  readonly strikerLifted: boolean;
}

/**
 * Keeps the physical table in line with the match: racks the marbles, takes
 * scored ones away, and puts marbles back after a foul or when re-racking.
 * Works against the PhysicsWorld contract, so any physics engine can use it.
 */
export class TableKeeper {
  constructor(
    private readonly world: PhysicsWorld,
    private readonly options: TableKeeperOptions,
  ) {}

  /** Places every target marble on its starting spot (or the nearest free one). */
  rack(): Map<string, Vec2> {
    const placed = new Map<string, Vec2>();
    for (const id of this.options.homes.keys()) placed.set(id, this.putBack(id));
    return placed;
  }

  applyReport(report: ShotReport): TableChanges {
    const returnedIds = new Set(report.returnedToPlay);
    const removed: string[] = [];
    for (const event of report.events) {
      if (returnedIds.has(event.marbleId)) continue;
      if (this.world.hasMarble(event.marbleId)) {
        this.world.removeMarble(event.marbleId);
        removed.push(event.marbleId);
      }
    }

    const returned = new Map<string, Vec2>();
    for (const id of report.returnedToPlay) returned.set(id, this.putBack(id));

    let strikerLifted = false;
    let racked = new Map<string, Vec2>();
    if (report.reracked) {
      if (this.world.hasMarble(this.options.strikerId)) {
        this.world.removeMarble(this.options.strikerId);
        strikerLifted = true;
      }
      racked = this.rack();
    }
    return { removed, returned, racked, strikerLifted };
  }

  /** Puts one target back as close to its starting spot as the other marbles allow. */
  private putBack(id: string): Vec2 {
    const home = this.options.homes.get(id);
    if (!home) throw new Error(`Unknown target marble "${id}"`);
    const occupied = this.world
      .getMarbles()
      .filter((m) => m.id !== id)
      .map((m) => ({
        position: m.position,
        radius: m.id === this.options.strikerId ? this.options.striker.radius : this.options.target.radius,
      }));
    const spot = findFreeSpot(home, this.options.target.radius, occupied, this.options.respotArea);
    if (this.world.hasMarble(id)) this.world.placeMarble(id, spot);
    else this.world.addMarble({ id, position: spot, ...this.options.target });
    return spot;
  }
}
