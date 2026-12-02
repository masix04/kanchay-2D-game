/**
 * True when the player's device asks for reduced motion (an accessibility
 * setting). Decorative movement such as swaying shadows and screen shake is
 * then switched off; gameplay motion is unaffected.
 */
export function prefersReducedMotion(): boolean {
  try {
    return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  } catch {
    return false;
  }
}
