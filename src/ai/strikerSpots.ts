import { placeNearMarble, type NearPlacement } from '../core/strikerStart';
import { distance, normalize, sub, type Vec2 } from '../core/vec2';

/** Gaps (cm) between striker and marble that the computer considers, when it may go right beside one. */
const GAPS = [0.6, 3];
/** When it must keep further off (a bonus shot), gaps this far inside the allowed band. */
const BAND_INSET = 0.5;
/** Turns (radians) away from straight behind the marble, for cut shots. */
const TURNS = [0, -0.4, 0.4];

/**
 * Places beside the marbles where the computer might put its striker down:
 * behind each marble as seen from the gaddha (to knock it straight in), and a
 * little to either side. Every place obeys the placement rule (right beside a
 * marble, or a hand-span away on a bonus shot).
 */
export function spotsBesideMarbles(placement: NearPlacement, gaddha: Vec2): Vec2[] {
  const spots: Vec2[] = [];
  const { minGap, reach } = placement;
  const gaps = minGap === undefined ? GAPS : [minGap + BAND_INSET, Math.max(minGap + BAND_INSET, reach - BAND_INSET)];
  for (const marble of placement.marbles) {
    const out = normalize(sub(marble.position, gaddha));
    const base = out.x === 0 && out.z === 0 ? 0 : Math.atan2(out.z, out.x);
    for (const gap of gaps) {
      const radius = marble.radius + placement.strikerRadius + gap;
      for (const turn of TURNS) {
        const a = base + turn;
        const wanted = { x: marble.position.x + Math.cos(a) * radius, z: marble.position.z + Math.sin(a) * radius };
        const spot = placeNearMarble(wanted, placement);
        if (spot && spots.every((s) => distance(s, spot) > 0.3)) spots.push(spot);
      }
    }
  }
  return spots;
}
