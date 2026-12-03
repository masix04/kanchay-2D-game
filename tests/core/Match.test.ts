import { describe, expect, it } from 'vitest';
import { Match } from '../../src/core/Match';
import { DEFAULT_RULES, type MatchRules } from '../../src/core/MatchRules';
import type { ShotOutcome } from '../../src/core/ShotJudge';

const PLAYERS = ['shan', 'asfand'];
const TARGETS = ['t0', 't1', 't2', 't3', 't4', 't5', 't6'];

const miss: ShotOutcome = { inGaddha: [], strikerInGaddha: false, strikerToGaddha: 20 };
const sink = (...ids: string[]): ShotOutcome => ({ ...miss, inGaddha: ids });
const foul = (...inGaddha: string[]): ShotOutcome => ({ inGaddha, strikerInGaddha: true, strikerToGaddha: null });
const missAt = (strikerToGaddha: number): ShotOutcome => ({ ...miss, strikerToGaddha });

const newMatch = (rules: Partial<MatchRules> = {}) =>
  new Match(PLAYERS, TARGETS, { ...DEFAULT_RULES, ...rules });

/** Plays one shot for whoever is active. */
const play = (match: Match, outcome: ShotOutcome = miss) => {
  match.startShot();
  return match.endShot(outcome);
};

const playMisses = (match: Match, count: number) => {
  for (let i = 0; i < count; i++) play(match);
};

const TURNS = DEFAULT_RULES.sharedShots;

describe('Match — turns', () => {
  it('starts with the first player, no score and all turns available', () => {
    const m = newMatch();
    expect(m.activePlayerId).toBe('shan');
    expect(m.scores).toEqual({ shan: 0, asfand: 0 });
    expect(m.shotsRemaining).toBe(TURNS);
    expect(m.targetsInPlay).toHaveLength(7);
    expect(m.phase).toBe('awaiting-shot');
    expect(m.isBonusShot).toBe(false);
  });

  it('alternates after a miss', () => {
    const m = newMatch();
    expect(play(m).nextPlayerId).toBe('asfand');
    expect(play(m).nextPlayerId).toBe('shan');
    expect(m.shotsRemaining).toBe(TURNS - 2);
  });

  it('scoring earns a bonus shot that does not use up a turn', () => {
    const m = newMatch();
    const r = play(m, sink('t0'));
    expect(r.nextPlayerId).toBe('shan');
    expect(r.bonusShotNext).toBe(true);
    expect(m.isBonusShot).toBe(true);
    expect(m.shotsRemaining).toBe(TURNS);
    const after = play(m); // the bonus shot misses: the turn is now over
    expect(after.nextPlayerId).toBe('asfand');
    expect(after.bonusShotNext).toBe(false);
    expect(m.shotsRemaining).toBe(TURNS - 1);
    expect(m.shotsTaken).toBe(2);
    expect(m.shotsTakenBy('shan')).toBe(2);
  });

  it('with extraShotOnScore off, scoring passes the turn', () => {
    const m = newMatch({ extraShotOnScore: false });
    expect(play(m, sink('t0')).nextPlayerId).toBe('asfand');
    expect(m.shotsRemaining).toBe(TURNS - 1);
  });

  it('guards the shot lifecycle', () => {
    const m = newMatch();
    expect(() => m.endShot(miss)).toThrow();
    m.startShot();
    expect(m.phase).toBe('shot-in-progress');
    expect(() => m.startShot()).toThrow();
  });

  it('rejects a bad setup', () => {
    expect(() => new Match(['a'], TARGETS)).toThrow();
    expect(() => new Match(['a', 'a'], TARGETS)).toThrow();
    expect(() => new Match(PLAYERS, ['t0', 't0', 't1', 't2', 't3', 't4', 't5'])).toThrow();
    expect(() => new Match(PLAYERS, TARGETS.slice(1))).toThrow();
    expect(() => new Match(PLAYERS, TARGETS, { ...DEFAULT_RULES, sharedShots: 7 })).toThrow();
  });
});

describe('Match — scoring', () => {
  it('scores one point for each marble in the gaddha', () => {
    const m = newMatch();
    const r = play(m, sink('t0', 't1'));
    expect(r.points).toBe(2);
    expect(r.events.map((e) => [e.marbleId, e.points])).toEqual([
      ['t0', 1],
      ['t1', 1],
    ]);
  });

  it('removes scored marbles and never scores a marble twice', () => {
    const m = newMatch();
    play(m, sink('t0'));
    expect(m.targetsInPlay).not.toContain('t0');
    const r = play(m, sink('t0', 'striker', 'nonsense'));
    expect(r.events).toEqual([]);
    expect(m.scores).toEqual({ shan: 1, asfand: 0 });
  });
});

describe('Match — fouls', () => {
  it('voids the points, puts the marbles back and gives no bonus shot', () => {
    const m = newMatch();
    const r = play(m, foul('t0', 't1'));
    expect(r.foul).toBe('striker-in-gaddha');
    expect(r.points).toBe(0);
    expect(r.events.every((e) => e.voided && e.points === 0)).toBe(true);
    expect([...r.returnedToPlay].sort()).toEqual(['t0', 't1']);
    expect(m.targetsInPlay).toHaveLength(7);
    expect(r.nextPlayerId).toBe('asfand');
    expect(r.bonusShotNext).toBe(false);
    // A returned marble can be scored again later.
    expect(play(m, sink('t0')).points).toBe(1);
  });

  it('a foul that sinks nothing else just uses up the turn', () => {
    const m = newMatch();
    const r = play(m, foul());
    expect(r.events).toEqual([]);
    expect(r.returnedToPlay).toEqual([]);
    expect(m.shotsRemaining).toBe(TURNS - 1);
  });

  it('with foulReturnsMarbles off, foul marbles leave play unscored', () => {
    const m = newMatch({ foulReturnsMarbles: false });
    expect(play(m, foul('t0')).returnedToPlay).toEqual([]);
    expect(m.targetsInPlay).not.toContain('t0');
  });

  it('does not treat the striker in the gaddha as a foul when the rule is off', () => {
    const m = newMatch({ strikerInGaddhaIsFoul: false });
    const r = play(m, foul('t0'));
    expect(r.foul).toBeNull();
    expect(r.points).toBe(1);
  });
});

describe('Match — winning', () => {
  it('four marbles wins at once, since the opponent can no longer catch up', () => {
    const m = newMatch();
    play(m, sink('t0', 't1', 't2'));
    const r = play(m, sink('t3'));
    expect(r.result).toEqual({ winnerId: 'shan', reason: 'winning-score', scores: { shan: 4, asfand: 0 } });
    expect(r.nextPlayerId).toBeNull();
    expect(r.bonusShotNext).toBe(false);
    expect(m.phase).toBe('finished');
    expect(() => m.startShot()).toThrow();
  });

  it('ends when every target is cleared; higher score wins', () => {
    const m = newMatch({ winningScore: 99 });
    play(m, sink('t0', 't1', 't2', 't3')); // shan 4, shoots again
    play(m); // shan misses
    const r = play(m, sink('t4', 't5', 't6')); // asfand 3
    expect(r.result).toMatchObject({ winnerId: 'shan', reason: 'targets-cleared' });
  });

  it('after all turns the higher score wins', () => {
    const m = newMatch();
    play(m, sink('t0'));
    playMisses(m, TURNS - 1);
    expect(m.shotsRemaining).toBe(1);
    const r = play(m);
    expect(r.shotNumber).toBe(TURNS + 1); // the bonus shot counts as a shot, not as a turn
    expect(r.result).toMatchObject({ winnerId: 'shan', reason: 'shots-exhausted' });
  });

  it('a draw tie-break ends a level match when the turns run out', () => {
    const m = newMatch({ tieBreak: 'draw' });
    playMisses(m, TURNS - 1);
    expect(play(m).result).toMatchObject({ winnerId: null, reason: 'shots-exhausted' });
  });
});

describe('Match — equal turns (optional rule)', () => {
  const rules = { equalTurns: true, extraShotOnScore: false } as const;

  it('the first player reaching the winning score gives the opponent a reply shot', () => {
    const m = newMatch(rules);
    play(m, sink('t0', 't1', 't2'));
    play(m);
    const r = play(m, sink('t3'));
    expect(r.result).toBeNull();
    expect(r.replyShotNext).toBe(true);
    expect(r.nextPlayerId).toBe('asfand');
    expect(play(m).result).toMatchObject({ winnerId: 'shan', reason: 'winning-score' });
  });

  it('cannot be combined with bonus shots', () => {
    expect(() => newMatch({ equalTurns: true })).toThrow();
  });
});

describe('Match — re-rack', () => {
  it('cannot be needed with the default scoring: 7 marbles never split level', () => {
    expect((DEFAULT_RULES.targetMarbleCount * DEFAULT_RULES.gaddhaPoints) % 2).toBe(1);
  });

  // Level clears need marbles that leave play unscored, i.e. foulReturnsMarbles off.
  const custom = { foulReturnsMarbles: false, winningScore: 99, extraShotOnScore: false } as const;

  it('marbles running out level puts all seven back, and regular turns continue', () => {
    const m = newMatch(custom);
    play(m, foul('t0'));
    play(m, sink('t1', 't2')); // asfand 2
    play(m, sink('t3', 't4')); // shan 2
    play(m, sink('t5')); // asfand 3
    const r = play(m, sink('t6')); // shan 3: level, nothing left
    expect(r.result).toBeNull();
    expect(r.reracked).toBe(true);
    expect(r.suddenDeathStarted).toBe(false);
    expect(m.targetsInPlay).toEqual(TARGETS);
    expect(r.nextPlayerId).toBe('asfand');
    expect(m.shotsRemaining).toBe(TURNS - 5);
  });

  it('with a draw tie-break, a level clear is a draw instead', () => {
    const m = newMatch({ ...custom, tieBreak: 'draw' });
    play(m, foul('t0'));
    play(m, sink('t1', 't2'));
    play(m, sink('t3', 't4'));
    play(m, sink('t5'));
    expect(play(m, sink('t6')).result).toMatchObject({ winnerId: null, reason: 'targets-cleared' });
  });
});

describe('Match — last shot each (closest striker)', () => {
  const level = () => {
    const m = newMatch();
    playMisses(m, TURNS);
    expect(m.isSuddenDeath).toBe(true);
    return m;
  };

  it('if neither sinks, the striker closest to the gaddha wins', () => {
    const m = level();
    expect(play(m, missAt(9)).result).toBeNull();
    expect(play(m, missAt(6)).result).toMatchObject({ winnerId: 'asfand', reason: 'closest-striker' });
  });

  it('sinking a marble beats getting close', () => {
    const m = level();
    play(m, { ...missAt(30), inGaddha: ['t0'] });
    expect(play(m, missAt(4)).result).toMatchObject({ winnerId: 'shan', reason: 'sudden-death' });
  });

  it('a foul counts as farthest; if both foul, they shoot again', () => {
    const m = level();
    play(m, foul());
    expect(play(m, missAt(60)).result).toMatchObject({ winnerId: 'asfand', reason: 'closest-striker' });
    const again = level();
    play(again, foul());
    expect(play(again, foul()).result).toBeNull();
    play(again, missAt(8));
    expect(play(again, missAt(12)).result).toMatchObject({ winnerId: 'shan', reason: 'closest-striker' });
  });
});

describe('Match — open-ended sudden death (optional rule)', () => {
  const toSuddenDeath = () => {
    const m = newMatch({ tieBreak: 'sudden-death' });
    playMisses(m, TURNS - 1);
    const r = play(m);
    expect(r.result).toBeNull();
    expect(r.suddenDeathStarted).toBe(true);
    expect(r.nextPlayerId).toBe('shan');
    expect(m.shotsRemaining).toBe(2);
    return m;
  };

  it('does not end mid-pair; a lead after the pair wins, with no bonus shots', () => {
    const m = toSuddenDeath();
    const r = play(m, sink('t0'));
    expect(r.result).toBeNull(); // shan leads, but asfand still shoots
    expect(r.bonusShotNext).toBe(false);
    expect(r.nextPlayerId).toBe('asfand');
    expect(play(m).result).toMatchObject({ winnerId: 'shan', reason: 'sudden-death' });
  });

  it('the second player can level the pair, and it continues', () => {
    const m = toSuddenDeath();
    play(m, sink('t0'));
    const r = play(m, sink('t1'));
    expect(r.result).toBeNull();
    expect(r.suddenDeathStarted).toBe(false);
    expect(r.nextPlayerId).toBe('shan');
    play(m);
    expect(play(m, sink('t2')).result).toMatchObject({ winnerId: 'asfand', reason: 'sudden-death' });
  });

  it('clearing the last marble while leading mid-pair wins', () => {
    const m = toSuddenDeath();
    const r = play(m, sink(...TARGETS));
    expect(r.result).toMatchObject({ winnerId: 'shan', reason: 'targets-cleared' });
  });
});
