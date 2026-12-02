import { describe, expect, it } from 'vitest';
import { AimModel } from '../../src/input/AimModel';

const tuning = { grabRadius: 6, maxPullDistance: 14, minPower: 0.04 };
const striker = { x: 0, z: 35 };

describe('AimModel (pull-and-release)', () => {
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

  it('measures the pull from where the press started, so the drag can start anywhere', () => {
    const aim = new AimModel(tuning);
    aim.begin(striker, { x: -20, z: 0 }); // finger far from the striker
    expect(aim.state.power).toBe(0); // pressing alone is no pull
    expect(aim.state.pointer).toEqual(striker);
    aim.update({ x: -27, z: 0 }); // drag 7 cm to the left
    expect(aim.state.direction.x).toBeCloseTo(1); // shot goes right
    expect(aim.state.power).toBeCloseTo(0.5);
    // The band is drawn back from the striker, not from the finger.
    expect(aim.state.pointer.x).toBeCloseTo(-7);
    expect(aim.state.pointer.z).toBeCloseTo(35);
    expect(aim.state.touch).toEqual({ x: -27, z: 0 });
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
