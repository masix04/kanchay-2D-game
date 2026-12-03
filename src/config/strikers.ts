/** The strikers a player can pick before a match. */
export type StrikerTypeId = 'allround' | 'heavy' | 'light';

export interface StrikerType {
  readonly id: StrikerTypeId;
  readonly name: string;
  readonly description: string;
  /** cm */
  readonly radius: number;
  /** grams (only the ratio between marbles matters) */
  readonly mass: number;
  /** Multiplies the launch speed. */
  readonly speed: number;
}

export const STRIKERS: Readonly<Record<StrikerTypeId, StrikerType>> = {
  allround: { id: 'allround', name: 'All-round', description: 'Balanced', radius: 1.45, mass: 8, speed: 1 },
  heavy: { id: 'heavy', name: 'Heavy', description: 'Hits harder, rolls less far', radius: 1.75, mass: 13, speed: 0.9 },
  light: { id: 'light', name: 'Light', description: 'Rolls farther, hits softer', radius: 1.2, mass: 5, speed: 1.12 },
};

export const STRIKER_ORDER: readonly StrikerTypeId[] = ['allround', 'heavy', 'light'];
