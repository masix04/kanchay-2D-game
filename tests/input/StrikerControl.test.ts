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
    c.move({ x: 0.5, z: 35.5 + 14 }); // pull straight back 14 cm (away from the centre)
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

  it('a press away from the ring aims too, measured from the press', () => {
    const c = make();
    expect(c.press({ x: 0, z: 5 })).toBe('aiming'); // inside the circle among the marbles
    c.move({ x: 0, z: 12 }); // drag 7 cm towards the player
    expect(c.aim.power).toBeCloseTo(0.5);
    expect(c.release()!.direction.z).toBeCloseTo(-1);
    expect(c.press({ x: 70, z: 0 })).toBe('aiming'); // far outside
    c.cancel();
    expect(c.angle).toBeCloseTo(Math.PI / 2); // the striker never moved
  });

  it('a striker on a fixed spot cannot be slid, only aimed', () => {
    const c = make();
    c.setStart({ kind: 'spot', position: { x: 60, z: 20 } });
    expect(c.canPlace).toBe(false);
    expect(c.strikerPosition).toEqual({ x: 60, z: 20 });
    expect(c.press({ x: 36, z: 0 })).toBe('aiming'); // on the ring, but placing is not allowed
    c.cancel();
    c.nudge(5);
    expect(c.strikerPosition).toEqual({ x: 60, z: 20 });
    c.setStart({ kind: 'ring', angle: 0 });
    expect(c.canPlace).toBe(true);
    expect(c.strikerPosition.x).toBeCloseTo(35);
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
