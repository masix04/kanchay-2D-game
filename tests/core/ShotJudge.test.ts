import { describe, expect, it } from 'vitest';
import { judgeShot } from '../../src/core/ShotJudge';

const IN_PLAY = ['a', 'b', 'c'];

describe('judgeShot', () => {
  it('counts only marbles that fell into the gaddha', () => {
    expect(judgeShot({ strikerId: 's', gaddhaDrops: ['b'], strikerToGaddha: 12 }, IN_PLAY)).toEqual({
      inGaddha: ['b'],
      strikerInGaddha: false,
      strikerToGaddha: 12,
    });
  });

  it('scores nothing when no marble fell in, however far they were knocked', () => {
    expect(judgeShot({ strikerId: 's', gaddhaDrops: [], strikerToGaddha: 50 }, IN_PLAY).inGaddha).toEqual([]);
  });

  it('reports the striker falling in, and ignores repeats and marbles not in play', () => {
    expect(judgeShot({ strikerId: 's', gaddhaDrops: ['b', 's', 'z', 'b'], strikerToGaddha: 0 }, IN_PLAY)).toEqual({
      inGaddha: ['b'],
      strikerInGaddha: true,
      strikerToGaddha: null,
    });
  });
});
