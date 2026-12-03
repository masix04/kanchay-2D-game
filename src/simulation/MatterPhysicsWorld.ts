import Matter from 'matter-js';
import { isSolid, type Obstacle, type SolidObstacle } from '../core/obstacles';
import type { Vec2 } from '../core/vec2';
import { bumpPush, type BumpSpec } from './bumps';
import { holePull, isCapturedBy } from './holes';
import type {
  CaptureEvent,
  CaptureListener,
  CollisionListener,
  MarbleBodySpec,
  MarbleSnapshot,
  PhysicsWorld,
  PhysicsWorldOptions,
  WorldBounds,
} from './PhysicsWorld';

/**
 * Matter.js is tuned for pixel-sized numbers, so centimetres are scaled up
 * internally. Nothing outside this file ever sees Matter units.
 */
const UNITS_PER_CM = 20;
/** Matter expresses velocity as displacement per 1/60 s "base step". */
const MATTER_BASE_DELTA_MS = 1000 / 60;
/** Longest real time processed in one advance() call, so a stalled tab cannot freeze the game. */
const MAX_ADVANCE_MS = 100;
const WALL_THICKNESS_CM = 40;

const cmPerSecToMatter = (v: number) => (v * UNITS_PER_CM * MATTER_BASE_DELTA_MS) / 1000;
const matterToCmPerSec = (v: number) => (v * 1000) / (UNITS_PER_CM * MATTER_BASE_DELTA_MS);

export class MatterPhysicsWorld implements PhysicsWorld {
  private readonly engine: Matter.Engine;
  private readonly bodies = new Map<string, Matter.Body>();
  /** Matter body id → marble id */
  private readonly marbleIds = new Map<number, string>();
  private readonly walls: Matter.Body[] = [];
  private obstacles: Matter.Body[] = [];
  private bumps: BumpSpec[] = [];
  private readonly listeners = new Set<CollisionListener>();
  private readonly captureListeners = new Set<CaptureListener>();
  private accumulatorMs = 0;

  constructor(private readonly options: PhysicsWorldOptions) {
    this.engine = Matter.Engine.create({
      positionIterations: 8,
      velocityIterations: 8,
      enableSleeping: false,
    });
    // Top-down view: no gravity on the ground plane.
    this.engine.gravity.x = 0;
    this.engine.gravity.y = 0;
    this.engine.gravity.scale = 0;

    this.createWalls(options.bounds);
    this.setObstacles(options.obstacles ?? []);
    Matter.Events.on(this.engine, 'collisionStart', this.handleCollisionStart);
  }

  addMarble(spec: MarbleBodySpec): void {
    if (this.bodies.has(spec.id)) throw new Error(`Marble "${spec.id}" already exists`);
    const { tuning } = this.options;
    const body = Matter.Bodies.circle(
      spec.position.x * UNITS_PER_CM,
      spec.position.z * UNITS_PER_CM,
      spec.radius * UNITS_PER_CM,
      {
        label: spec.id,
        restitution: tuning.restitution,
        friction: tuning.friction,
        frictionStatic: 0,
        frictionAir: 0, // rolling resistance is applied manually, see applyRollingResistance()
        inertia: Infinity, // marbles are perfect spheres; spin is irrelevant on the 2D plane
      },
    );
    Matter.Body.setMass(body, spec.mass);
    this.bodies.set(spec.id, body);
    this.marbleIds.set(body.id, spec.id);
    Matter.Composite.add(this.engine.world, body);
  }

  removeMarble(id: string): void {
    const body = this.bodies.get(id);
    if (!body) return;
    Matter.Composite.remove(this.engine.world, body);
    this.bodies.delete(id);
    this.marbleIds.delete(body.id);
  }

  hasMarble(id: string): boolean {
    return this.bodies.has(id);
  }

  placeMarble(id: string, position: Vec2): void {
    const body = this.requireBody(id);
    Matter.Body.setPosition(body, { x: position.x * UNITS_PER_CM, y: position.z * UNITS_PER_CM });
    Matter.Body.setVelocity(body, { x: 0, y: 0 });
  }

  launchMarble(id: string, velocity: Vec2): void {
    const body = this.requireBody(id);
    Matter.Body.setVelocity(body, {
      x: cmPerSecToMatter(velocity.x),
      y: cmPerSecToMatter(velocity.z),
    });
  }

  advance(elapsedMs: number): number {
    const stepMs = this.options.tuning.stepMs;
    this.accumulatorMs += Math.min(Math.max(elapsedMs, 0), MAX_ADVANCE_MS);
    let steps = 0;
    while (this.accumulatorMs >= stepMs) {
      this.applyRollingResistance(stepMs / 1000);
      this.applySlopes(stepMs / 1000);
      Matter.Engine.update(this.engine, stepMs);
      // Checked every fixed step, so a marble crossing the hole cannot slip past between frames.
      this.captureMarbles();
      this.accumulatorMs -= stepMs;
      steps++;
    }
    return steps;
  }

  getMarble(id: string): MarbleSnapshot | undefined {
    const body = this.bodies.get(id);
    return body ? this.snapshot(id, body) : undefined;
  }

  getMarbles(): MarbleSnapshot[] {
    return [...this.bodies].map(([id, body]) => this.snapshot(id, body));
  }

  isAtRest(): boolean {
    const restSpeed = this.options.tuning.restSpeed;
    for (const body of this.bodies.values()) {
      if (matterToCmPerSec(Matter.Body.getSpeed(body)) >= restSpeed) return false;
    }
    return true;
  }

  onCollision(listener: CollisionListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  onCapture(listener: CaptureListener): () => void {
    this.captureListeners.add(listener);
    return () => this.captureListeners.delete(listener);
  }

  setObstacles(obstacles: readonly Obstacle[]): void {
    for (const body of this.obstacles) Matter.Composite.remove(this.engine.world, body);
    this.obstacles = obstacles.filter(isSolid).map(createObstacle);
    Matter.Composite.add(this.engine.world, this.obstacles);
    this.bumps = obstacles.flatMap((o) => (o.kind === 'bump' ? [{ center: o.center, radius: o.radius }] : []));
  }

  clear(): void {
    for (const id of [...this.bodies.keys()]) this.removeMarble(id);
    this.accumulatorMs = 0;
  }

  destroy(): void {
    Matter.Events.off(this.engine, 'collisionStart', this.handleCollisionStart);
    this.listeners.clear();
    this.captureListeners.clear();
    Matter.Composite.clear(this.engine.world, false);
    Matter.Engine.clear(this.engine);
    this.bodies.clear();
    this.marbleIds.clear();
  }

  // ---------------------------------------------------------------------------

  /**
   * Real marbles on packed earth slow down at a roughly constant rate (rolling
   * resistance) plus a little speed-dependent loss. Matter's built-in air
   * friction is purely exponential and gives an unrealistic long, slow creep.
   */
  private applyRollingResistance(dtSec: number): void {
    const { rollingDeceleration, linearDamping, restSpeed } = this.options.tuning;
    for (const body of this.bodies.values()) {
      const v = Matter.Body.getVelocity(body);
      const speedU = Math.hypot(v.x, v.y);
      if (speedU === 0) continue;
      const speed = matterToCmPerSec(speedU);
      let next = speed * (1 - linearDamping * dtSec) - rollingDeceleration * dtSec;
      if (next < restSpeed) next = 0;
      const k = next / speed;
      Matter.Body.setVelocity(body, { x: v.x * k, y: v.y * k });
    }
  }

  /**
   * The floor slopes down into each hole, pulling nearby marbles towards it,
   * and down off each bump, pushing marbles away from its top. A marble lying
   * still where a bump is too gentle to set it rolling stays put (rolling
   * resistance holds it), so it can never creep along forever.
   */
  private applySlopes(dtSec: number): void {
    const holes = this.options.holes ?? [];
    const { bumpSlope = 0, rollingDeceleration, restSpeed } = this.options.tuning;
    // The push that gets a still marble past both rolling resistance and the rest speed in one step.
    const startRolling = rollingDeceleration + restSpeed / dtSec;
    if (holes.length === 0 && (this.bumps.length === 0 || bumpSlope === 0)) return;
    for (const body of this.bodies.values()) {
      const position = { x: body.position.x / UNITS_PER_CM, z: body.position.y / UNITS_PER_CM };
      let ax = 0;
      let az = 0;
      for (const hole of holes) {
        const pull = holePull(hole, position);
        ax += pull.x;
        az += pull.z;
      }
      if (bumpSlope > 0 && this.bumps.length > 0) {
        let bx = 0;
        let bz = 0;
        for (const bump of this.bumps) {
          const push = bumpPush(bump, position, bumpSlope);
          bx += push.x;
          bz += push.z;
        }
        const still = body.velocity.x === 0 && body.velocity.y === 0;
        if (!still || Math.hypot(bx, bz) > startRolling) {
          ax += bx;
          az += bz;
        }
      }
      if (ax === 0 && az === 0) continue;
      const v = Matter.Body.getVelocity(body);
      Matter.Body.setVelocity(body, {
        x: v.x + cmPerSecToMatter(ax * dtSec),
        y: v.y + cmPerSecToMatter(az * dtSec),
      });
    }
  }

  private captureMarbles(): void {
    const holes = this.options.holes;
    if (!holes?.length) return;
    const captured: CaptureEvent[] = [];
    for (const [id, body] of this.bodies) {
      const { position, speed } = this.snapshot(id, body);
      const hole = holes.find((h) => isCapturedBy(h, position, speed));
      if (hole) captured.push({ marbleId: id, holeId: hole.id, position, speed });
    }
    for (const event of captured) {
      this.removeMarble(event.marbleId);
      for (const listener of this.captureListeners) listener(event);
    }
  }

  private readonly handleCollisionStart =(event: Matter.IEventCollision<Matter.Engine>) => {
    if (this.listeners.size === 0) return;
    for (const pair of event.pairs) {
      const idA = this.marbleIds.get(pair.bodyA.id);
      const idB = this.marbleIds.get(pair.bodyB.id);
      const first = idA ?? idB;
      if (!first) continue;
      const va = Matter.Body.getVelocity(pair.bodyA);
      const vb = Matter.Body.getVelocity(pair.bodyB);
      const n = pair.collision.normal;
      const closing = Math.abs((va.x - vb.x) * n.x + (va.y - vb.y) * n.y);
      const collision = {
        marbleA: first,
        marbleB: idA && idB ? idB : null,
        impactSpeed: matterToCmPerSec(closing),
      };
      for (const listener of this.listeners) listener(collision);
    }
  };

  private snapshot(id: string, body: Matter.Body): MarbleSnapshot {
    const v = Matter.Body.getVelocity(body);
    const velocity = { x: matterToCmPerSec(v.x), z: matterToCmPerSec(v.y) };
    return {
      id,
      position: { x: body.position.x / UNITS_PER_CM, z: body.position.y / UNITS_PER_CM },
      velocity,
      speed: Math.hypot(velocity.x, velocity.z),
    };
  }

  private requireBody(id: string): Matter.Body {
    const body = this.bodies.get(id);
    if (!body) throw new Error(`Unknown marble "${id}"`);
    return body;
  }

  private createWalls(bounds: WorldBounds): void {
    const t = WALL_THICKNESS_CM;
    const width = bounds.maxX - bounds.minX;
    const depth = bounds.maxZ - bounds.minZ;
    const cx = (bounds.minX + bounds.maxX) / 2;
    const cz = (bounds.minZ + bounds.maxZ) / 2;
    const rects: Array<[number, number, number, number]> = [
      [cx, bounds.minZ - t / 2, width + 2 * t, t], // far
      [cx, bounds.maxZ + t / 2, width + 2 * t, t], // near
      [bounds.minX - t / 2, cz, t, depth], // left
      [bounds.maxX + t / 2, cz, t, depth], // right
    ];
    for (const [x, z, w, d] of rects) {
      const wall = Matter.Bodies.rectangle(
        x * UNITS_PER_CM,
        z * UNITS_PER_CM,
        w * UNITS_PER_CM,
        d * UNITS_PER_CM,
        { isStatic: true, label: 'wall', restitution: 0, friction: 0 },
      );
      this.walls.push(wall);
    }
    Matter.Composite.add(this.engine.world, this.walls);
  }
}

/** A solid body for a stone, brick or stick (bumps have none: they are slopes, see applySlopes). */
function createObstacle(o: SolidObstacle): Matter.Body {
  const options = { isStatic: true, label: o.id, restitution: 0, friction: 0 };
  const x = o.center.x * UNITS_PER_CM;
  const y = o.center.z * UNITS_PER_CM;
  if (o.kind === 'stone') return Matter.Bodies.circle(x, y, o.radius * UNITS_PER_CM, options, 40);
  return Matter.Bodies.rectangle(x, y, o.width * UNITS_PER_CM, o.depth * UNITS_PER_CM, { ...options, angle: o.angle });
}
