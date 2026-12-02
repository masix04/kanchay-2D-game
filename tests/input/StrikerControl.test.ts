import { describe, expect, it } from 'vitest';
import type { Circle } from '../../src/core/geometry';
import { StrikerControl } from '../../src/input/StrikerControl';

const RING: Circle = { center: { x: 0, z: 0 }, radius: 35 };
const AIM = { grabRadius: 6, maxPullDistance: 14, minPower: 0.04 };
const make = () => new StrikerControl(AIM, { ring: RING, bandWidth: 8, keyStep: Math.PI / 90 }, Math.PI / 2);

describe('StrikerControl', () => {
  it('starts on the near side of the ring', () => {
    const c = make();
    expect(c.strikerPosition.x).toBeCloseTo(0);
    expect(c.strikerPosition.z).toBeCloseTo(35);
    expect(c.mode).toBe('idle');
  });

  it('a press on the striker aims; pulling back and releasing fires the opposite way', () => {
    const c = make();
    expect(c.press({ x: 0.5, z: 35.5 })).toBe('aiming');
    c.move({ x: 0, z: 35 + 14 }); // pull straight back (away from the centre)
    expect(c.aim.power).toBeCloseTo(1);
    const shot = c.release()!;
    expect(shot.direction.x).toBeCloseTo(0);
    expect(shot.direction.z).toBeCloseTo(-1); // towards the marbles
    expect(c.mode).toBe('idle');
  });

  it('a press elsewhere on the ring slides the striker there and follows the drag', () => {
    const c = make();
    expect(c.press({ x: 36, z: 0 })).toBe('placing');
    expect(c.angle).toBeCloseTo(0);
    c.move({ x: 0, z: -30 }); // drag round to the far side
    expect(c.strikerPosition.x).toBeCloseTo(0);
    expect(c.strikerPosition.z).toBeCloseTo(-35);
    expect(c.release()).toBeNull(); // moving never shoots
    expect(c.angle).toBeCloseTo(-Math.PI / 2);
  });

  it('ignores presses away from both the striker and the ring', () => {
    const c = make();
    expect(c.press({ x: 0, z: 5 })).toBe('idle'); // inside the circle among the marbles
    expect(c.press({ x: 70, z: 0 })).toBe('idle'); // far outside
    expect(c.angle).toBeCloseTo(Math.PI / 2);
  });

  it('a weak pull is a cancel, not a shot', () => {
    const c = make();
    c.press({ x: 0, z: 35 });
    c.move({ x: 0, z: 35.2 });
    expect(c.release()).toBeNull();
  });

  it('keyboard nudges move it around the ring, but not mid-gesture', () => {
    const c = make();
    c.nudge(10);
    expect(c.angle).toBeCloseTo(Math.PI / 2 + Math.PI / 9);
    c.press({ x: 36, z: 0 });
    c.nudge(10);
    expect(c.angle).toBeCloseTo(0);
  });

  it('setAngle wraps and cancels any gesture', () => {
    const c = make();
    c.press(c.strikerPosition);
    c.setAngle(Math.PI * 3);
    expect(c.mode).toBe('idle');
    expect(Math.abs(c.angle)).toBeCloseTo(Math.PI);
  });
});
