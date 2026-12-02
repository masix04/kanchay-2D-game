import { describe, expect, it } from 'vitest';
import { AimModel } from '../../src/input/AimModel';

const tuning = { grabRadius: 6, maxPullDistance: 14, minPower: 0.04 };
const striker = { x: 0, z: 35 };

describe('AimModel (pull-and-release)', () => {
  it('only starts when the press is near the striker', () => {
    const aim = new AimModel(tuning);
    expect(aim.begin(striker, { x: 20, z: 35 })).toBe(false);
    expect(aim.state.active).toBe(false);
    expect(aim.begin(striker, { x: 3, z: 37 })).toBe(true);
    expect(aim.state.active).toBe(true);
  });

  it('shoots opposite to the pull, with power proportional to pull distance', () => {
    const aim = new AimModel(tuning);
    aim.begin(striker, striker);
    aim.update({ x: 0, z: 35 + 7 }); // pull towards the player (down the screen)
    expect(aim.state.direction.x).toBeCloseTo(0);
    expect(aim.state.direction.z).toBeCloseTo(-1); // shot goes up, into the circle
    expect(aim.state.power).toBeCloseTo(0.5);

    const shot = aim.release();
    expect(shot).not.toBeNull();
    expect(shot!.power).toBeCloseTo(0.5);
    expect(aim.state.active).toBe(false);
  });

  it('caps power at 1 for long pulls', () => {
    const aim = new AimModel(tuning);
    aim.begin(striker, striker);
    aim.update({ x: -40, z: 70 });
    expect(aim.state.power).toBe(1);
  });

  it('treats a tiny pull as a cancel, not a shot', () => {
    const aim = new AimModel(tuning);
    aim.begin(striker, striker);
    aim.update({ x: 0.2, z: 35.2 });
    expect(aim.state.willShoot).toBe(false);
    expect(aim.release()).toBeNull();
  });

  it('ignores updates and releases when not aiming', () => {
    const aim = new AimModel(tuning);
    aim.update({ x: 10, z: 10 });
    expect(aim.state.active).toBe(false);
    expect(aim.release()).toBeNull();
  });

  it('cancel() discards the shot', () => {
    const aim = new AimModel(tuning);
    aim.begin(striker, striker);
    aim.update({ x: 0, z: 45 });
    aim.cancel();
    expect(aim.release()).toBeNull();
  });
});
