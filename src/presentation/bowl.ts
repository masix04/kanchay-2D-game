import { add, type Vec2 } from '../core/vec2';

/**
 * Where the n-th marble to drop into the gaddha comes to rest in the bowl:
 * the first at the bottom, the next six around it, any more piled on top in
 * the gaps. Pure maths, so it is unit tested.
 */
export function bowlSlot(center: Vec2, index: number, spacing: number): Vec2 {
  // The lowest point is a touch towards the near, sunlit side so the first marble is easy to see.
  const bottom = add(center, { x: spacing * 0.04, z: spacing * 0.05 });
  if (index <= 0) return bottom;
  const ring = index <= 6 ? 0 : 1;
  const i = ring === 0 ? index - 1 : index - 7;
  // Second layer sits in the hollows between the first ring's marbles.
  const angle = -Math.PI / 2 + (i * Math.PI) / 3 + (ring === 0 ? 0 : Math.PI / 6);
  const radius = ring === 0 ? spacing : spacing * 0.58;
  return add(bottom, { x: Math.cos(angle) * radius, z: Math.sin(angle) * radius });
}
