/**
 * How a player's striker looks. Only the look: the striker type (All-round,
 * Heavy, Light) decides how it plays. Plain data, so any renderer can paint it.
 */
export type StrikerDesignId = 'classic' | 'tiger' | 'ocean' | 'candy' | 'pearl' | 'night' | 'emerald';

/** What is painted inside the glass. */
export type GlassPattern = 'cats-eye' | 'swirl' | 'stripes' | 'pearl' | 'speckle';

export interface StrikerDesign {
  readonly id: StrikerDesignId;
  readonly name: string;
  /** Glass colour, '#rrggbb'; null means the player's own colour. */
  readonly glass: string | null;
  /** Colour of the pattern inside, '#rrggbb'. */
  readonly accent: string;
  readonly pattern: GlassPattern;
}

export const STRIKER_DESIGNS: Readonly<Record<StrikerDesignId, StrikerDesign>> = {
  classic: { id: 'classic', name: 'Classic', glass: null, accent: '#ffffff', pattern: 'cats-eye' },
  tiger: { id: 'tiger', name: 'Tiger eye', glass: '#c8791e', accent: '#3b2410', pattern: 'cats-eye' },
  ocean: { id: 'ocean', name: 'Ocean swirl', glass: '#1e6fb8', accent: '#a7e8ff', pattern: 'swirl' },
  candy: { id: 'candy', name: 'Candy stripe', glass: '#f4efe6', accent: '#d62839', pattern: 'stripes' },
  pearl: { id: 'pearl', name: 'Pearl', glass: '#eee7dc', accent: '#c7b6ea', pattern: 'pearl' },
  night: { id: 'night', name: 'Night sky', glass: '#18204a', accent: '#ffd56b', pattern: 'speckle' },
  emerald: { id: 'emerald', name: 'Emerald', glass: '#0f7a4a', accent: '#f3c46a', pattern: 'cats-eye' },
};

export const STRIKER_DESIGN_ORDER: readonly StrikerDesignId[] = [
  'classic',
  'tiger',
  'ocean',
  'candy',
  'pearl',
  'night',
  'emerald',
];

/** The colours to paint a design with, for a player whose own colour is `playerColour` ('#rrggbb'). */
export function designColours(id: StrikerDesignId, playerColour: string): { glass: string; accent: string } {
  const design = STRIKER_DESIGNS[id];
  return { glass: design.glass ?? playerColour, accent: design.accent };
}
