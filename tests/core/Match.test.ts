import { describe, expect, it } from 'vitest';
import { Match } from '../../src/core/Match';
import { DEFAULT_RULES, type MatchRules } from '../../src/core/MatchRules';
import type { ShotOutcome } from '../../src/core/ShotJudge';

const PLAYERS = ['shan', 'asfand'];
const TARGETS = ['t0', 't1', 't2', 't3', 't4', 't5', 't6'];

const miss: ShotOutcome = { knockedOut: [], inGaddha: [], strikerInGaddha: false };
const knock = (...ids: string[]): ShotOutcome => ({ ...miss, knockedOut: ids });
const gaddha = (...ids: string[]): ShotOutcome => ({ ...miss, inGaddha: ids });
const foul = (...knockedOut: string[]): ShotOutcome => ({ ...miss, knockedOut, strikerInGaddha: true });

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

describe('Match — turns', () => {
  it('starts with the first player, no score and all shots available', () => {
    const m = newMatch();
    expect(m.activePlayerId).toBe('shan');
    expect(m.scores).toEqual({ shan: 0, asfand: 0 });
    expect(m.shotsRemaining).toBe(12);
    expect(m.targetsInPlay).toHaveLength(7);
    expect(m.phase).toBe('awaiting-shot');
    expect(m.isReplyShot).toBe(false);
  });

  it('alternates every shot, even after scoring', () => {
    const m = newMatch();
    expect(play(m, knock('t0')).nextPlayerId).toBe('asfand');
    expect(play(m).nextPlayerId).toBe('shan');
    expect(play(m, gaddha('t1')).nextPlayerId).toBe('asfand');
    expect(m.shotsTakenBy('shan')).toBe(2);
    expect(m.shotsTakenBy('asfand')).toBe(1);
  });

  it('gives the same player another shot after scoring when extraShotOnScore is on', () => {
    const m = newMatch({ extraShotOnScore: true });
    expect(play(m, knock('t0')).nextPlayerId).toBe('shan');
    expect(play(m).nextPlayerId).toBe('asfand');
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
  it('scores +1 per knockout and +3 per gaddha, several per shot', () => {
    const m = newMatch();
    const r = play(m, { knockedOut: ['t0', 't1'], inGaddha: ['t2'], strikerInGaddha: false });
    expect(r.points).toBe(5); // 1 + 1 + 3
    expect(r.events.map((e) => [e.marbleId, e.kind, e.points])).toEqual([
      ['t2', 'gaddha', 3],
      ['t0', 'knockout', 1],
      ['t1', 'knockout', 1],
    ]);
  });

  it('removes scored marbles and never scores a marble twice', () => {
    const m = newMatch();
    play(m, knock('t0'));
    expect(m.targetsInPlay).not.toContain('t0');
    const r = play(m, { knockedOut: ['t0', 'striker', 'nonsense'], inGaddha: ['t0'], strikerInGaddha: false });
    expect(r.events).toEqual([]);
    expect(m.scores).toEqual({ shan: 1, asfand: 0 });
  });

  it('a marble reported as both sunk and knocked out scores once, as a gaddha', () => {
    const m = newMatch();
    const r = play(m, { knockedOut: ['t0'], inGaddha: ['t0'], strikerInGaddha: false });
    expect(r.events).toHaveLength(1);
    expect(r.points).toBe(3);
  });
});

describe('Match — fouls', () => {
  it('voids the points and puts the marbles back into play', () => {
    const m = newMatch();
    const r = play(m, { knockedOut: ['t0'], inGaddha: ['t1'], strikerInGaddha: true });
    expect(r.foul).toBe('striker-in-gaddha');
    expect(r.points).toBe(0);
    expect(r.events.every((e) => e.voided && e.points === 0)).toBe(true);
    expect([...r.returnedToPlay].sort()).toEqual(['t0', 't1']);
    expect(m.scores.shan).toBe(0);
    expect(m.targetsInPlay).toHaveLength(7);
    expect(r.nextPlayerId).toBe('asfand');
    // A returned marble can be scored again later.
    expect(play(m, knock('t0')).points).toBe(1);
  });

  it('a foul that touches nothing just uses up the shot', () => {
    const m = newMatch();
    const r = play(m, foul());
    expect(r.foul).toBe('striker-in-gaddha');
    expect(r.events).toEqual([]);
    expect(r.returnedToPlay).toEqual([]);
    expect(m.shotsRemaining).toBe(11);
  });

  it('with foulReturnsMarbles off, foul marbles leave play unscored', () => {
    const m = newMatch({ foulReturnsMarbles: false });
    const r = play(m, foul('t0'));
    expect(r.returnedToPlay).toEqual([]);
    expect(m.targetsInPlay).not.toContain('t0');
  });

  it('does not treat the striker in the gaddha as a foul when the rule is off', () => {
    const m = newMatch({ strikerInGaddhaIsFoul: false });
    const r = play(m, foul('t0'));
    expect(r.foul).toBeNull();
    expect(r.points).toBe(1);
  });
});

describe('Match — winning score and equal turns', () => {
  it('the second player reaching the winning score wins at once (turns are already equal)', () => {
    const m = newMatch();
    play(m); // shan 0
    play(m, gaddha('t0')); // asfand 3
    play(m); // shan 0
    const r = play(m, knock('t1', 't2')); // asfand 5
    expect(r.result).toEqual({ winnerId: 'asfand', reason: 'winning-score', scores: { shan: 0, asfand: 5 } });
    expect(r.nextPlayerId).toBeNull();
    expect(m.phase).toBe('finished');
    expect(m.shotsRemaining).toBe(0);
    expect(() => m.startShot()).toThrow();
  });

  it('the first player reaching it gives the opponent a reply shot', () => {
    const m = newMatch();
    play(m, gaddha('t0')); // shan 3
    play(m); // asfand 0
    const r = play(m, knock('t1', 't2')); // shan 5; asfand has shot once fewer
    expect(r.result).toBeNull();
    expect(r.replyShotNext).toBe(true);
    expect(r.nextPlayerId).toBe('asfand');
    expect(m.isReplyShot).toBe(true);
    const final = play(m, knock('t3')); // asfand 1
    expect(final.result).toMatchObject({ winnerId: 'shan', reason: 'winning-score' });
    expect(m.isReplyShot).toBe(false);
  });

  it('a reply can overtake', () => {
    const m = newMatch();
    play(m, gaddha('t0')); // shan 3
    play(m, knock('t1')); // asfand 1
    play(m, knock('t2', 't3')); // shan 5
    const r = play(m, gaddha('t4', 't5')); // asfand 7
    expect(r.result).toMatchObject({ winnerId: 'asfand', reason: 'winning-score' });
  });

  it('a reply that levels the score goes to sudden death', () => {
    const m = newMatch();
    play(m, gaddha('t0')); // shan 3
    play(m, gaddha('t1')); // asfand 3
    play(m, knock('t2', 't3')); // shan 5
    const r = play(m, knock('t4', 't5')); // asfand 5
    expect(r.result).toBeNull();
    expect(r.suddenDeathStarted).toBe(true);
    expect(r.nextPlayerId).toBe('shan');
    expect(m.isReplyShot).toBe(false);
  });

  it('no reply when the winning shot also cleared the last marble', () => {
    const m = newMatch();
    play(m, knock('t0', 't1', 't2')); // shan 3
    play(m, knock('t3')); // asfand 1
    const r = play(m, knock('t4', 't5', 't6')); // shan 6, nothing left to reply at
    expect(r.result).toMatchObject({ winnerId: 'shan', reason: 'winning-score' });
  });

  it('with equalTurns off, the first player to reach it wins at once', () => {
    const m = newMatch({ equalTurns: false });
    play(m, gaddha('t0'));
    play(m);
    expect(play(m, knock('t1', 't2')).result).toMatchObject({ winnerId: 'shan', reason: 'winning-score' });
  });

  it('with extra shots, the opponent replies until both have shot equally often', () => {
    const m = newMatch({ extraShotOnScore: true, winningScore: 3 });
    play(m, knock('t0')); // shan 1, shoots again
    play(m, knock('t1')); // shan 2, again
    expect(play(m, knock('t2')).nextPlayerId).toBe('asfand'); // shan 3 after 3 shots
    expect(play(m).nextPlayerId).toBe('asfand'); // 1 vs 3
    expect(play(m, knock('t3')).nextPlayerId).toBe('asfand'); // 2 vs 3, scoring gives no extra here
    expect(play(m).result).toMatchObject({ winnerId: 'shan', reason: 'winning-score' });
  });
});

describe('Match — other endings', () => {
  it('ends when every target is cleared; higher score wins', () => {
    const m = newMatch({ winningScore: 99 });
    play(m, knock('t0', 't1', 't2', 't3')); // shan 4
    const r = play(m, knock('t4', 't5', 't6')); // asfand 3
    expect(r.result).toMatchObject({ winnerId: 'shan', reason: 'targets-cleared' });
  });

  it('after all shots the higher score wins', () => {
    const m = newMatch();
    play(m, knock('t0'));
    playMisses(m, 10);
    expect(m.shotsRemaining).toBe(1);
    const r = play(m);
    expect(r.shotNumber).toBe(12);
    expect(r.result).toMatchObject({ winnerId: 'shan', reason: 'shots-exhausted' });
  });

  it('a draw tie-break ends a level match when the shots run out', () => {
    const m = newMatch({ tieBreak: 'draw' });
    playMisses(m, 11);
    expect(play(m).result).toMatchObject({ winnerId: null, reason: 'shots-exhausted' });
  });
});

describe('Match — re-rack', () => {
  it('cannot be needed with the default scoring: 7 marbles at 1 or 3 points always sum to an odd total', () => {
    for (let gaddhaCount = 0; gaddhaCount <= 7; gaddhaCount++) {
      const total = gaddhaCount * DEFAULT_RULES.gaddhaPoints + (7 - gaddhaCount) * DEFAULT_RULES.knockoutPoints;
      expect(total % 2).toBe(1);
    }
  });

  // Level clears need marbles that leave play unscored, i.e. foulReturnsMarbles off.
  const custom = { foulReturnsMarbles: false, winningScore: 99 } as const;

  it('marbles running out level puts all seven back, and regular shots continue', () => {
    const m = newMatch(custom);
    play(m, foul('t0')); // shan 0, t0 gone unscored
    play(m, knock('t1', 't2')); // asfand 2
    play(m, knock('t3', 't4')); // shan 2
    play(m, knock('t5')); // asfand 3
    const r = play(m, knock('t6')); // shan 3: level, nothing left
    expect(r.result).toBeNull();
    expect(r.reracked).toBe(true);
    expect(r.suddenDeathStarted).toBe(false);
    expect(m.targetsInPlay).toEqual(TARGETS);
    expect(m.isSuddenDeath).toBe(false);
    expect(r.nextPlayerId).toBe('asfand');
    expect(m.shotsRemaining).toBe(7);
  });

  it('a level clear on the last regular shot re-racks and starts sudden death', () => {
    const m = newMatch(custom);
    play(m, foul('t0')); // 1: shan 0
    play(m, knock('t1')); // 2: asfand 1
    play(m, knock('t2', 't3')); // 3: shan 2
    play(m, knock('t4')); // 4: asfand 2
    play(m, knock('t5')); // 5: shan 3
    playMisses(m, 6); // 6–11
    const r = play(m, knock('t6')); // 12: asfand 3, level, nothing left, no shots left
    expect(r.reracked).toBe(true);
    expect(r.suddenDeathStarted).toBe(true);
    expect(r.nextPlayerId).toBe('shan');
    expect(m.targetsInPlay).toHaveLength(7);
  });

  it('with a draw tie-break, a level clear is a draw instead', () => {
    const m = newMatch({ ...custom, tieBreak: 'draw' });
    play(m, foul('t0'));
    play(m, knock('t1', 't2'));
    play(m, knock('t3', 't4'));
    play(m, knock('t5'));
    expect(play(m, knock('t6')).result).toMatchObject({ winnerId: null, reason: 'targets-cleared' });
  });
});

describe('Match — sudden death', () => {
  const toSuddenDeath = () => {
    const m = newMatch();
    playMisses(m, 11);
    const r = play(m);
    expect(r.result).toBeNull();
    expect(r.suddenDeathStarted).toBe(true);
    expect(m.isSuddenDeath).toBe(true);
    expect(r.nextPlayerId).toBe('shan');
    expect(m.shotsRemaining).toBe(2);
    return m;
  };

  it('starts when the shots run out level, with the first player shooting first', () => {
    toSuddenDeath();
  });

  it('does not end mid-pair; a lead after the pair wins', () => {
    const m = toSuddenDeath();
    expect(play(m, knock('t0')).result).toBeNull(); // shan leads, but asfand still shoots
    expect(m.shotsRemaining).toBe(1);
    expect(play(m).result).toMatchObject({ winnerId: 'shan', reason: 'sudden-death' });
  });

  it('the second player can level the pair, and it continues', () => {
    const m = toSuddenDeath();
    play(m, knock('t0'));
    const r = play(m, knock('t1'));
    expect(r.result).toBeNull();
    expect(r.suddenDeathStarted).toBe(false);
    expect(r.nextPlayerId).toBe('shan');
    play(m);
    expect(play(m, knock('t2')).result).toMatchObject({ winnerId: 'asfand', reason: 'sudden-death' });
  });

  it('never grants extra shots in sudden death', () => {
    const m = newMatch({ extraShotOnScore: true });
    playMisses(m, 12);
    expect(m.isSuddenDeath).toBe(true);
    expect(play(m, knock('t0')).nextPlayerId).toBe('asfand');
  });

  it('reaching the winning score in sudden death still lets the opponent finish the pair', () => {
    const m = newMatch({ winningScore: 3 });
    playMisses(m, 12);
    expect(play(m, gaddha('t0')).result).toBeNull(); // shan 3, asfand still shoots
    expect(play(m, gaddha('t1')).result).toBeNull(); // asfand 3: level, next pair
    play(m);
    expect(play(m, knock('t2')).result).toMatchObject({ winnerId: 'asfand', reason: 'sudden-death' });
  });

  it('clearing the last marble while leading mid-pair wins (nothing left to reply at)', () => {
    const m = newMatch({ winningScore: 99 });
    playMisses(m, 12);
    const r = play(m, knock('t0', 't1', 't2', 't3', 't4', 't5', 't6'));
    expect(r.result).toMatchObject({ winnerId: 'shan', reason: 'targets-cleared' });
  });
});
