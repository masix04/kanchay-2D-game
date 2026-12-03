import type { ComputerSkill } from '../config/computer';
import { judgeShot } from '../core/ShotJudge';
import { launchVelocity, type ShotTuning } from '../core/shot';
import { distance, dot, normalize, sub, type Vec2 } from '../core/vec2';
import type { AimResult } from '../input/AimModel';
import type { MarbleBodySpec, PhysicsWorld } from '../simulation/PhysicsWorld';

/** The computer's chosen shot, and where it takes it from. */
export interface PlannedShot extends AimResult {
  readonly origin: Vec2;
}

export interface PlannerInput {
  /** The target marbles in play, as they lie. */
  readonly targets: readonly MarbleBodySpec[];
  readonly striker: Omit<MarbleBodySpec, 'position'>;
  /** Where the striker may be put down: places on the throwing line, or beside the marbles. */
  readonly origins: readonly Vec2[];
  readonly gaddha: Vec2;
  readonly tuning: ShotTuning;
  readonly skill: ComputerSkill;
  /**
   * What the shot is for: sinking marbles (the usual), or, on the last shot of a
   * level match, also stopping the striker as close to the gaddha as possible.
   */
  readonly goal?: 'score' | 'closest-striker';
  /** A fresh, empty world with the same floor, holes and obstacles as the real one. */
  readonly createWorld: () => PhysicsWorld;
  readonly random?: () => number;
}

interface Candidate {
  readonly origin: Vec2;
  readonly direction: Vec2;
  readonly power: number;
  /** A guess at how promising it is, used to decide which shots to try first. */
  readonly promise: number;
}

/** A try-out shot being played in its private world; it may take several frames. */
interface Trial {
  readonly candidate: Candidate;
  readonly world: PhysicsWorld;
  readonly drops: string[];
  elapsedMs: number;
}

const POWERS = [0.4, 0.5, 0.6, 0.7, 0.82, 0.95];
/** Thinner cuts than this (cosine) are not worth trying. */
const MIN_CUT = 0.35;
/** A try-out shot that has not stopped after this long is given up. */
const MAX_SIM_MS = 12_000;
/** Try-outs advance in steps of one 60 Hz frame of simulated time, as runUntilRest() does... */
const SIM_FRAME_MS = 1000 / 60;
/** ...and check the clock every few of them, so one long try-out cannot overrun the frame budget. */
const FRAMES_PER_CLOCK_CHECK = 6;

/**
 * The computer player. It tries shots out in a private copy of the table, using
 * the same physics as the real game, picks the best one, then adds a human-like
 * mistake that depends on its level. Work is done a little at a time (step), so
 * the screen never freezes while it thinks.
 */
export class ShotPlanner {
  private readonly candidates: readonly Candidate[];
  private readonly random: () => number;
  private next = 0;
  /** The try-out in progress, carried over to the next step() if the budget ran out. */
  private trial: Trial | null = null;
  private best: { candidate: Candidate; value: number } | null = null;

  constructor(private readonly input: PlannerInput) {
    this.random = input.random ?? Math.random;
    this.candidates = this.buildCandidates();
  }

  /**
   * Thinks for about `budgetMs`. Returns the shot once decided, otherwise null.
   * A try-out that does not finish in time carries on in the next call, so the
   * chosen shot is the same however the work is split up.
   */
  step(budgetMs: number, now: () => number = () => performance.now()): PlannedShot | null {
    const stopAt = now() + budgetMs;
    while (this.trial || this.next < this.candidates.length) {
      const trial = (this.trial ??= this.startTrial(this.candidates[this.next++]));
      if (!this.runTrial(trial, stopAt, now)) return null;
      this.trial = null;
      const value = this.judge(trial);
      if (!this.best || value > this.best.value) this.best = { candidate: trial.candidate, value };
      if (now() >= stopAt && this.next < this.candidates.length) return null;
    }
    return this.withMistake(this.best?.candidate ?? this.fallback());
  }

  /** Shots that hit a marble towards the gaddha, best-looking first, plus a few looser ideas. */
  private buildCandidates(): Candidate[] {
    const { targets, striker, origins, gaddha, skill } = this.input;
    const aimed: Candidate[] = [];
    if (this.input.goal === 'closest-striker') aimed.push(...this.rollUpCandidates());
    for (const origin of origins) {
      for (const target of targets) {
        const toHole = normalize(sub(gaddha, target.position));
        // Where the striker must be at the moment of contact to send the marble at the hole.
        const reach = striker.radius + target.radius;
        const contact = { x: target.position.x - toHole.x * reach, z: target.position.z - toHole.z * reach };
        const direction = normalize(sub(contact, origin));
        const cut = dot(direction, toHole);
        if (cut < MIN_CUT) continue;
        const travel = distance(origin, contact) + distance(target.position, gaddha) * 2;
        for (const power of POWERS) {
          const promise = (cut / (1 + travel / 60)) * (0.8 + 0.4 * this.random());
          aimed.push({ origin, direction, power, promise });
        }
      }
    }
    aimed.sort((a, b) => b.promise - a.promise);
    // Without marbles lined up there may be nothing yet to choose from.
    const chosen = aimed.slice(0, Math.ceil(skill.candidates * 0.8));
    // Bank shots and escapes that straight aiming would miss.
    while (chosen.length < skill.candidates && targets.length > 0) {
      const origin = origins[Math.floor(this.random() * origins.length)];
      const target = targets[Math.floor(this.random() * targets.length)];
      const base = Math.atan2(target.position.z - origin.z, target.position.x - origin.x);
      const angle = base + (this.random() - 0.5) * 0.5;
      chosen.push({
        origin,
        direction: { x: Math.cos(angle), z: Math.sin(angle) },
        power: 0.3 + this.random() * 0.65,
        promise: 0,
      });
    }
    return chosen;
  }

  /** Gentle shots that try to stop the striker beside the gaddha, on either side of it. */
  private rollUpCandidates(): Candidate[] {
    const { origins, gaddha } = this.input;
    const shots: Candidate[] = [];
    for (const origin of origins) {
      for (const aside of [-7, 7]) {
        const direction = normalize(sub({ x: gaddha.x + aside, z: gaddha.z }, origin));
        for (const power of [0.34, 0.4, 0.46, 0.52, 0.58]) {
          shots.push({ origin, direction, power, promise: 1 + this.random() });
        }
      }
    }
    return shots;
  }

  /** Sets one candidate up in a private world and launches it. */
  private startTrial(candidate: Candidate): Trial {
    const { targets, striker, tuning, createWorld } = this.input;
    const world = createWorld();
    const drops: string[] = [];
    world.onCapture((e) => drops.push(e.marbleId));
    for (const target of targets) world.addMarble(target);
    world.addMarble({ ...striker, position: candidate.origin });
    world.launchMarble(striker.id, launchVelocity({ marbleId: striker.id, ...candidate }, tuning));
    return { candidate, world, drops, elapsedMs: 0 };
  }

  /**
   * Plays the try-out on until everything stops (true), or until the clock
   * passes `stopAt` (false: call again to carry on). Steps exactly as
   * runUntilRest() does, so the result never depends on the frame budget.
   */
  private runTrial(trial: Trial, stopAt: number, now: () => number): boolean {
    for (let frames = 1; ; frames++) {
      trial.world.advance(SIM_FRAME_MS);
      trial.elapsedMs += SIM_FRAME_MS;
      if (trial.world.isAtRest() || trial.elapsedMs >= MAX_SIM_MS) return true;
      if (frames % FRAMES_PER_CLOCK_CHECK === 0 && now() >= stopAt) return false;
    }
  }

  /** Says how good a finished try-out turned out, and frees its world. */
  private judge({ world, drops }: Trial): number {
    const { targets, striker, gaddha } = this.input;
    const rest = world.getMarble(striker.id)?.position;
    const outcome = judgeShot(
      { strikerId: striker.id, gaddhaDrops: drops, strikerToGaddha: rest ? distance(rest, gaddha) : null },
      targets.map((t) => t.id),
    );
    let value = 0;
    if (outcome.strikerInGaddha) {
      value = -10_000;
    } else if (outcome.inGaddha.length > 0) {
      value = outcome.inGaddha.length * 1000;
      // It shoots again: better if the striker ends up near another marble.
      const others = world.getMarbles().filter((m) => m.id !== striker.id);
      if (rest && others.length > 0) value -= Math.min(...others.map((m) => distance(m.position, rest)));
    } else if (this.input.goal === 'closest-striker') {
      value = -(outcome.strikerToGaddha ?? 1000);
    } else {
      for (const target of targets) {
        const end = world.getMarble(target.id)?.position;
        if (!end) continue;
        if (distance(end, target.position) > 0.5) value += 20;
        // Do not leave the opponent an easy marble beside the gaddha.
        value -= Math.max(0, 16 - distance(end, gaddha)) * 5;
      }
    }
    world.destroy();
    return value;
  }

  /** With nothing worth aiming at, roll at the first marble. */
  private fallback(): Candidate {
    const origin = this.input.origins[0];
    const target = this.input.targets[0]?.position ?? this.input.gaddha;
    return { origin, direction: normalize(sub(target, origin)), power: 0.5, promise: 0 };
  }

  private withMistake({ origin, direction, power }: Candidate): PlannedShot {
    const { aimErrorDeg, powerError } = this.input.skill;
    const angle = Math.atan2(direction.z, direction.x) + (this.gaussian() * aimErrorDeg * Math.PI) / 180;
    return {
      origin,
      direction: { x: Math.cos(angle), z: Math.sin(angle) },
      power: Math.min(1, Math.max(0.1, power * (1 + this.gaussian() * powerError))),
    };
  }

  /** A normally distributed random number (mean 0, standard deviation 1). */
  private gaussian(): number {
    return Math.sqrt(-2 * Math.log(1 - this.random())) * Math.cos(2 * Math.PI * this.random());
  }
}
