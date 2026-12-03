import { describe, expect, it } from 'vitest';
import { StrikerControl, type NearMarbles } from '../../src/input/StrikerControl';

const LINE = { z: 34, minX: -34, maxX: 34 };
const AIM = { maxPullDistance: 14, minPower: 0.04 };
const PLACE = { line: LINE, pickRadius: 2.5, keyStep: 1.5 };
const make = () => new StrikerControl(AIM, PLACE);

describe('StrikerControl', () => {
  it('starts in the middle of the throwing line', () => {
    const c = make();
    expect(c.strikerPosition).toEqual({ x: 0, z: 34 });
    expect(c.mode).toBe('idle');
  });

  it('a press on the striker picks it up; dragging slides it along the line without jumping', () => {
    const c = make();
    expect(c.press({ x: 1, z: 34.5 })).toBe('placing');
    expect(c.x).toBe(0); // pressing alone does not move it
    c.move({ x: 11, z: 30 });
    expect(c.x).toBe(10); // moved as far as the finger did
    c.move({ x: -90, z: 10 }); // dragged past the end
    expect(c.strikerPosition).toEqual({ x: -34, z: 34 });
    expect(c.release()).toBeNull(); // moving never shoots
  });

  it('a press off the striker aims, even just behind it; pulling back fires the opposite way', () => {
    const c = make();
    expect(c.press({ x: 0, z: 38 })).toBe('aiming');
    c.move({ x: 0, z: 38 + 14 }); // pull straight back 14 cm
    expect(c.aim.power).toBeCloseTo(1);
    const shot = c.release()!;
    expect(shot.direction.x).toBeCloseTo(0);
    expect(shot.direction.z).toBeCloseTo(-1); // towards the marbles
    expect(c.x).toBe(0); // the striker never moved
  });

  it('a press elsewhere on the line aims too, measured from the press', () => {
    const c = make();
    expect(c.press({ x: 20, z: 34 })).toBe('aiming');
    c.move({ x: 20, z: 41 }); // drag 7 cm towards the player
    expect(c.aim.power).toBeCloseTo(0.5);
    expect(c.release()!.direction.z).toBeCloseTo(-1);
    expect(c.x).toBe(0);
  });

  it('the pick-up area can be widened for fingers', () => {
    const c = make();
    expect(c.isOnStriker({ x: 4, z: 34 })).toBe(false);
    c.setPickRadius(4.5);
    expect(c.isOnStriker({ x: 4, z: 34 })).toBe(true);
    expect(c.press({ x: 4, z: 34 })).toBe('placing');
  });

  it('the computer can aim from right on the striker', () => {
    const c = make();
    c.aimFrom(c.strikerPosition);
    expect(c.mode).toBe('aiming');
    c.move({ x: 0, z: 41 });
    expect(c.release()!.power).toBeCloseTo(0.5);
  });

  describe('beside a marble', () => {
    // One marble at the origin; the striker may lie 3 to 8 cm from its centre.
    const MARBLE = { x: 0, z: 0 };
    const snap = (p: { x: number; z: number }) => {
      const d = Math.hypot(p.x, p.z);
      const r = Math.min(8, Math.max(3, d));
      return d === 0 ? { x: 0, z: 3 } : { x: (p.x / d) * r, z: (p.z / d) * r };
    };
    const near: NearMarbles = {
      snap,
      grabs: (p, striker) => Math.hypot(p.x - MARBLE.x, p.z - MARBLE.z) <= 3 && Math.hypot(p.x - striker.x, p.z - striker.z) > 2,
      step: (from, how, steps) => (how === 'around' ? snap({ x: from.x + steps, z: from.z }) : { x: 0, z: -3 }),
    };
    const makeNear = () => new StrikerControl(AIM, { ...PLACE, near });

    it('starts at the allowed spot nearest to where it is asked to', () => {
      const c = makeNear();
      c.setStart({ kind: 'near', position: { x: 20, z: 0 } });
      expect(c.placementKind).toBe('near');
      expect(c.strikerPosition).toEqual({ x: 8, z: 0 });
    });

    it('dragging the striker moves it round the marble', () => {
      const c = makeNear();
      c.setStart({ kind: 'near', position: { x: 20, z: 0 } });
      expect(c.press({ x: 8, z: 0 })).toBe('placing');
      c.move({ x: 0, z: 5 });
      expect(c.strikerPosition).toEqual({ x: 0, z: 5 });
      expect(c.release()).toBeNull(); // moving never shoots
    });

    it('a press on the marble puts the striker beside it, on the finger side', () => {
      const c = makeNear();
      c.setStart({ kind: 'near', position: { x: 20, z: 0 } });
      expect(c.press({ x: -1, z: 0 })).toBe('placing');
      expect(c.strikerPosition).toEqual({ x: -3, z: 0 });
    });

    it('a press anywhere else aims', () => {
      const c = makeNear();
      c.setStart({ kind: 'near', position: { x: 20, z: 0 } });
      expect(c.press({ x: 14, z: 0 })).toBe('aiming');
      c.cancel();
      expect(c.press({ x: 20, z: 34 })).toBe('aiming');
    });

    it('the keyboard moves it round the marble and on to the next one', () => {
      const c = makeNear();
      c.setStart({ kind: 'near', position: { x: 0, z: 5 } });
      c.nudge(1);
      expect(c.strikerPosition.x).toBeGreaterThan(0);
      c.nextMarble(1);
      expect(c.strikerPosition).toEqual({ x: 0, z: -3 });
    });

    it('goes on the line when there is no room beside any marble', () => {
      const c = new StrikerControl(AIM, { ...PLACE, near: { ...near, snap: () => null } });
      c.setStart({ kind: 'near', position: { x: 5, z: 0 } });
      expect(c.placementKind).toBe('line');
      expect(c.strikerPosition).toEqual({ x: 5, z: 34 });
    });

    it('the computer can put it down directly', () => {
      const c = makeNear();
      c.setStart({ kind: 'near', position: { x: 20, z: 0 } });
      c.placeAt({ x: 0, z: -30 });
      expect(c.strikerPosition).toEqual({ x: 0, z: -8 });
      c.setStart({ kind: 'line', x: 0 });
      c.placeAt({ x: 12, z: 0 });
      expect(c.strikerPosition).toEqual({ x: 12, z: 34 });
    });
  });

  it('a weak pull is a cancel, not a shot', () => {
    const c = make();
    c.press({ x: 0, z: 40 });
    c.move({ x: 0, z: 40.2 });
    expect(c.release()).toBeNull();
  });

  it('keyboard nudges move it along the line, but not mid-gesture', () => {
    const c = make();
    c.nudge(10);
    expect(c.x).toBe(15);
    c.press({ x: 25, z: 20 });
    c.nudge(10);
    expect(c.x).toBe(15);
  });

  it('moves aside from anything lying on the line', () => {
    const c = new StrikerControl(AIM, { ...PLACE, clear: (p) => (p.x === 0 ? { x: 3, z: p.z } : p) });
    expect(c.strikerPosition).toEqual({ x: 3, z: 34 });
    c.setLineX(8);
    expect(c.strikerPosition).toEqual({ x: 8, z: 34 });
  });
});
