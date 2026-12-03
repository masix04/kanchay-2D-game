import { DEFAULT_RULES, validateRules, type MatchRules } from './MatchRules';
import type { ShotOutcome } from './ShotJudge';
import type { PlayerId } from './types';

export type MatchPhase = 'awaiting-shot' | 'shot-in-progress' | 'finished';

export type MatchEndReason =
  /** A player reached the winning score. */
  | 'winning-score'
  /** No target marbles are left. */
  | 'targets-cleared'
  /** All regular shots were used. */
  | 'shots-exhausted'
  /** A player led after a pair of sudden-death shots. */
  | 'sudden-death'
  /** Still level after the pair: the closer striker to the gaddha won. */
  | 'closest-striker';

export type Foul = 'striker-in-gaddha';

/** A target marble that dropped into the gaddha. */
export interface ScoreEvent {
  readonly marbleId: string;
  /** Points actually awarded (0 when a foul voided the shot). */
  readonly points: number;
  /** True when a foul cancelled these points. */
  readonly voided: boolean;
}

export type Scores = Readonly<Record<PlayerId, number>>;

export interface MatchResult {
  /** null means a draw (only possible with tieBreak 'draw'). */
  readonly winnerId: PlayerId | null;
  readonly reason: MatchEndReason;
  readonly scores: Scores;
}

export interface ShotReport {
  /** 1-based count of all shots in the match, including sudden death. */
  readonly shotNumber: number;
  readonly playerId: PlayerId;
  readonly events: readonly ScoreEvent[];
  readonly foul: Foul | null;
  /** Points added to the shooter's score by this shot. */
  readonly points: number;
  readonly scores: Scores;
  /**
   * Target marbles that stay in play although they fell in the gaddha (a foul
   * shot). The caller puts them back on the ground.
   */
  readonly returnedToPlay: readonly string[];
  /** True when the marbles ran out level and every target was put back. */
  readonly reracked: boolean;
  /** True when this shot started sudden death. */
  readonly suddenDeathStarted: boolean;
  /** True when the next shot is a reply to an opponent who reached the winning score. */
  readonly replyShotNext: boolean;
  /** True when the shooter scored and shoots again. */
  readonly bonusShotNext: boolean;
  /** Set when this shot ended the match. */
  readonly result: MatchResult | null;
  /** Who shoots next, or null when the match is over. */
  readonly nextPlayerId: PlayerId | null;
}

/**
 * The rules of one match as a small state machine, independent of physics,
 * rendering and input. The caller reports each shot's outcome; the match
 * keeps score, decides whose turn it is and when the match ends.
 *
 *   awaiting-shot --startShot()--> shot-in-progress --endShot()--> awaiting-shot | finished
 *
 * Specification: docs/RULES.md
 */
export class Match {
  readonly rules: MatchRules;
  readonly players: readonly PlayerId[];
  /** Every target marble of the rack, in the order given. */
  readonly allTargets: readonly string[];

  private readonly score = new Map<PlayerId, number>();
  private readonly shotsBy = new Map<PlayerId, number>();
  private targets: Set<string>;
  private activeIndex = 0;
  private currentPhase: MatchPhase = 'awaiting-shot';
  /** Regular turns used up; a scoring shot that earns a bonus shot does not use one. */
  private turnsUsed = 0;
  private totalShots = 0;
  private suddenDeathShotsTaken = 0;
  private bonusShot = false;
  /** How far from the gaddha each player's striker stopped, in the current sudden-death pair. */
  private readonly pairDistance = new Map<PlayerId, number>();
  private inSuddenDeath = false;
  private rerackedThisShot = false;
  private finalResult: MatchResult | null = null;

  constructor(players: readonly PlayerId[], targetIds: readonly string[], rules: MatchRules = DEFAULT_RULES) {
    const problems = validateRules(rules);
    if (problems.length > 0) throw new Error(`Invalid match rules: ${problems.join('; ')}`);
    if (players.length !== 2 || players[0] === players[1]) {
      throw new Error('A match needs exactly two different players');
    }
    const targets = new Set(targetIds);
    if (targets.size !== targetIds.length) throw new Error('Target marble ids must be unique');
    if (targets.size !== rules.targetMarbleCount) {
      throw new Error(`Expected ${rules.targetMarbleCount} target marbles, got ${targets.size}`);
    }
    this.rules = rules;
    this.players = [...players];
    this.allTargets = [...targetIds];
    this.targets = targets;
    for (const id of players) {
      this.score.set(id, 0);
      this.shotsBy.set(id, 0);
    }
  }

  // --- State ----------------------------------------------------------------

  get phase(): MatchPhase {
    return this.currentPhase;
  }

  /** The player who is shooting, or about to shoot. Unchanged once the match is over. */
  get activePlayerId(): PlayerId {
    return this.players[this.activeIndex];
  }

  get scores(): Scores {
    return Object.fromEntries(this.score);
  }

  scoreOf(playerId: PlayerId): number {
    return this.score.get(playerId) ?? 0;
  }

  /** Shots this player has taken so far. */
  shotsTakenBy(playerId: PlayerId): number {
    return this.shotsBy.get(playerId) ?? 0;
  }

  get targetsInPlay(): readonly string[] {
    return [...this.targets];
  }

  get isSuddenDeath(): boolean {
    return this.inSuddenDeath;
  }

  /** True when the next shot is a reply to an opponent who already reached the winning score. */
  get isReplyShot(): boolean {
    return this.currentPhase !== 'finished' && this.replyOwed();
  }

  /** True when the next shot is a bonus earned by scoring. */
  get isBonusShot(): boolean {
    return this.currentPhase !== 'finished' && this.bonusShot;
  }

  /** Total shots taken so far, including bonus shots and sudden death. */
  get shotsTaken(): number {
    return this.totalShots;
  }

  /** Regular turns left; in sudden death, shots left in the current pair. */
  get shotsRemaining(): number {
    if (this.currentPhase === 'finished') return 0;
    if (this.inSuddenDeath) return 2 - (this.suddenDeathShotsTaken % 2);
    return Math.max(0, this.rules.sharedShots - this.turnsUsed);
  }

  get result(): MatchResult | null {
    return this.finalResult;
  }

  // --- Commands -------------------------------------------------------------

  /** Locks the turn while the marbles move. Returns the shooter. */
  startShot(): PlayerId {
    this.expectPhase('awaiting-shot', 'startShot');
    this.currentPhase = 'shot-in-progress';
    return this.activePlayerId;
  }

  /** Applies a finished shot's outcome, then passes the turn or ends the match. */
  endShot(outcome: ShotOutcome): ShotReport {
    this.expectPhase('shot-in-progress', 'endShot');
    const shooter = this.activePlayerId;
    const foul: Foul | null =
      this.rules.strikerInGaddhaIsFoul && outcome.strikerInGaddha ? 'striker-in-gaddha' : null;

    const events = this.collectScoreEvents(outcome, foul !== null);
    const returnedToPlay =
      foul && this.rules.foulReturnsMarbles ? events.map((e) => e.marbleId) : [];
    const points = events.reduce((sum, e) => sum + e.points, 0);
    this.score.set(shooter, this.scoreOf(shooter) + points);
    this.shotsBy.set(shooter, this.shotsTakenBy(shooter) + 1);
    this.totalShots++;
    const bonus = this.rules.extraShotOnScore && !this.inSuddenDeath && points > 0 && foul === null;
    if (this.inSuddenDeath) this.suddenDeathShotsTaken++;
    else if (!bonus) this.turnsUsed++;

    if (this.inSuddenDeath) {
      this.pairDistance.set(shooter, foul ? Infinity : (outcome.strikerToGaddha ?? Infinity));
    }

    const wasSuddenDeath = this.inSuddenDeath;
    this.rerackedThisShot = false;
    this.finalResult = this.checkForEnd();
    const suddenDeathStarted = !wasSuddenDeath && this.inSuddenDeath;

    this.bonusShot = bonus && !this.finalResult;
    if (this.finalResult) {
      this.currentPhase = 'finished';
    } else {
      this.currentPhase = 'awaiting-shot';
      this.passTurn(bonus, suddenDeathStarted);
    }

    return {
      shotNumber: this.shotsTaken,
      playerId: shooter,
      events,
      foul,
      points,
      scores: this.scores,
      returnedToPlay,
      reracked: this.rerackedThisShot,
      suddenDeathStarted,
      replyShotNext: this.isReplyShot,
      bonusShotNext: this.isBonusShot,
      result: this.finalResult,
      nextPlayerId: this.finalResult ? null : this.activePlayerId,
    };
  }

  // --- Internals ------------------------------------------------------------

  /** Scores the marbles that fell in. On a foul the points are void and the marbles may return. */
  private collectScoreEvents(outcome: ShotOutcome, voided: boolean): ScoreEvent[] {
    const events: ScoreEvent[] = [];
    const keepInPlay = voided && this.rules.foulReturnsMarbles;
    for (const marbleId of new Set(outcome.inGaddha)) {
      if (!this.targets.has(marbleId)) continue; // unknown or already scored
      if (!keepInPlay) this.targets.delete(marbleId);
      events.push({ marbleId, points: voided ? 0 : this.rules.gaddhaPoints, voided });
    }
    return events;
  }

  private checkForEnd(): MatchResult | null {
    const leader = this.leader();

    // Sudden death is decided after each complete pair of shots.
    if (this.inSuddenDeath) {
      if (this.targets.size === 0) {
        if (leader) return this.resultFor(leader, 'targets-cleared');
        this.rerack();
      }
      if (this.suddenDeathShotsTaken % 2 !== 0) return null;
      if (leader) return this.resultFor(leader, 'sudden-death');
      const closer = this.rules.tieBreak === 'closest-striker' ? this.closerStriker() : null;
      return closer ? this.resultFor(closer, 'closest-striker') : null;
    }

    // 1. Reaching the winning score wins, once both players have shot equally often.
    if (this.players.some((p) => this.scoreOf(p) >= this.rules.winningScore)) {
      if (this.replyOwed() && this.targets.size > 0) return null;
      return leader ? this.resultFor(leader, 'winning-score') : this.level('winning-score');
    }
    // 2. Nothing left to shoot at: the higher score wins.
    if (this.targets.size === 0) {
      return leader ? this.resultFor(leader, 'targets-cleared') : this.level('targets-cleared');
    }
    // 3. Regular turns used up: the higher score wins.
    if (this.turnsUsed >= this.rules.sharedShots) {
      return leader ? this.resultFor(leader, 'shots-exhausted') : this.level('shots-exhausted');
    }
    return null;
  }

  /** The match would end level: apply the tie-break. Returns a result only for a draw. */
  private level(reason: MatchEndReason): MatchResult | null {
    if (this.rules.tieBreak === 'draw') return this.resultFor(null, reason);
    if (this.targets.size === 0) this.rerack();
    // Regular turns continue after a re-rack; otherwise it is sudden death.
    if (reason !== 'targets-cleared' || this.turnsUsed >= this.rules.sharedShots) {
      this.inSuddenDeath = true;
    }
    return null;
  }

  private rerack(): void {
    this.targets = new Set(this.allTargets);
    this.rerackedThisShot = true;
  }

  /** A player reached the winning score while the opponent has taken fewer shots. */
  private replyOwed(): boolean {
    if (!this.rules.equalTurns || this.inSuddenDeath) return false;
    const [a, b] = this.players;
    const reached = this.players.some((p) => this.scoreOf(p) >= this.rules.winningScore);
    return reached && this.shotsTakenBy(a) !== this.shotsTakenBy(b);
  }

  private passTurn(bonus: boolean, suddenDeathStarted: boolean): void {
    if (suddenDeathStarted) {
      this.activeIndex = 0; // the first player always opens sudden death
    } else if (this.replyOwed()) {
      // The player with fewer shots replies.
      const [a, b] = this.players;
      this.activeIndex = this.shotsTakenBy(a) < this.shotsTakenBy(b) ? 0 : 1;
    } else if (!bonus) {
      this.activeIndex = 1 - this.activeIndex;
    }
  }

  /** Whose striker stopped nearer the gaddha in this pair; null if neither can be told apart. */
  private closerStriker(): PlayerId | null {
    const [a, b] = this.players;
    const da = this.pairDistance.get(a) ?? Infinity;
    const db = this.pairDistance.get(b) ?? Infinity;
    if (da === db) return null; // e.g. both fouled: play another pair
    return da < db ? a : b;
  }

  /** The player with the higher score, or null when level. */
  private leader(): PlayerId | null {
    const [a, b] = this.players;
    const diff = this.scoreOf(a) - this.scoreOf(b);
    if (diff === 0) return null;
    return diff > 0 ? a : b;
  }

  private resultFor(winnerId: PlayerId | null, reason: MatchEndReason): MatchResult {
    return { winnerId, reason, scores: this.scores };
  }

  private expectPhase(phase: MatchPhase, action: string): void {
    if (this.currentPhase !== phase) {
      throw new Error(`Cannot ${action}() while the match is "${this.currentPhase}"`);
    }
  }
}
