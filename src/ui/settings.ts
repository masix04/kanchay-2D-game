import { OPPONENT_ORDER, type OpponentId } from '../config/computer';
import { GROUND_ORDER, type GroundId } from '../config/grounds';
import { LAYOUT_ORDER, type LayoutId } from '../config/layouts';
import { STRIKER_DESIGN_ORDER, type StrikerDesignId } from '../config/strikerDesigns';
import { STRIKER_ORDER, type StrikerTypeId } from '../config/strikers';
import { CAMERA_MODES, type CameraMode } from '../presentation/framing';

/**
 * What the player chooses on the start screen, remembered on this device.
 * Pure functions with the storage passed in, so they are unit tested.
 */
export interface Settings {
  readonly names: readonly [string, string];
  readonly layoutId: LayoutId;
  readonly groundId: GroundId;
  readonly opponent: OpponentId;
  readonly strikers: readonly [StrikerTypeId, StrikerTypeId];
  /** How each player's striker looks. */
  readonly designs: readonly [StrikerDesignId, StrikerDesignId];
  readonly cameraMode: CameraMode;
  /** True once this device has seen the first-shot demo and taken a shot. */
  readonly coachSeen: boolean;
  readonly soundOn: boolean;
  /** Master volume, 0..1. */
  readonly volume: number;
  /** Vibrate on hits and scores, on phones that can. */
  readonly vibration: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  names: ['Shan', 'Asfand'],
  layoutId: 'classic',
  groundId: 'stones',
  opponent: 'friend',
  strikers: ['allround', 'allround'],
  designs: ['classic', 'classic'],
  cameraMode: 'auto',
  coachSeen: false,
  soundOn: true,
  volume: 0.8,
  vibration: true,
};

export const MAX_NAME_LENGTH = 14;
const STORAGE_KEY = 'desi-kanchay:settings:v1';

/** Trims, removes control characters, collapses spaces and shortens a typed name. */
export function sanitizeName(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = [...raw.replace(/\p{Cc}/gu, '').replace(/\s+/g, ' ').trim()]
    .slice(0, MAX_NAME_LENGTH)
    .join('')
    .trim();
  return cleaned.length > 0 ? cleaned : fallback;
}

/** Makes sure both players have a name and the two names differ. */
export function normalizeNames(raw: readonly unknown[]): readonly [string, string] {
  const first = sanitizeName(raw[0], DEFAULT_SETTINGS.names[0]);
  let second = sanitizeName(raw[1], DEFAULT_SETTINGS.names[1]);
  if (second.toLocaleLowerCase() === first.toLocaleLowerCase()) {
    second = sanitizeName(`${second.slice(0, MAX_NAME_LENGTH - 2)} 2`, DEFAULT_SETTINGS.names[1]);
  }
  return [first, second];
}

export function normalizeSettings(raw: unknown): Settings {
  const value = (raw ?? {}) as Partial<Record<keyof Settings, unknown>>;
  const names = Array.isArray(value.names) ? normalizeNames(value.names) : DEFAULT_SETTINGS.names;
  const oneOf = <T>(allowed: readonly T[], given: unknown, fallback: T): T =>
    allowed.includes(given as T) ? (given as T) : fallback;
  const strikers = Array.isArray(value.strikers) ? value.strikers : [];
  const striker = (i: 0 | 1) => oneOf(STRIKER_ORDER, strikers[i], DEFAULT_SETTINGS.strikers[i]);
  const designs = Array.isArray(value.designs) ? value.designs : [];
  const design = (i: 0 | 1) => oneOf(STRIKER_DESIGN_ORDER, designs[i], DEFAULT_SETTINGS.designs[i]);
  const volume =
    typeof value.volume === 'number' && Number.isFinite(value.volume)
      ? Math.min(1, Math.max(0, value.volume))
      : DEFAULT_SETTINGS.volume;
  return {
    names,
    layoutId: oneOf(LAYOUT_ORDER, value.layoutId, DEFAULT_SETTINGS.layoutId),
    groundId: oneOf(GROUND_ORDER, value.groundId, DEFAULT_SETTINGS.groundId),
    opponent: oneOf(OPPONENT_ORDER, value.opponent, DEFAULT_SETTINGS.opponent),
    strikers: [striker(0), striker(1)],
    designs: [design(0), design(1)],
    cameraMode: oneOf(CAMERA_MODES, value.cameraMode, DEFAULT_SETTINGS.cameraMode),
    coachSeen: value.coachSeen === true,
    soundOn: value.soundOn !== false,
    volume,
    vibration: value.vibration !== false,
  };
}

type ReadStorage = Pick<Storage, 'getItem'>;
type WriteStorage = Pick<Storage, 'setItem'>;

/** Loads saved settings; any missing, broken or blocked storage gives the defaults. */
export function loadSettings(storage: ReadStorage | null): Settings {
  try {
    const text = storage?.getItem(STORAGE_KEY);
    return text ? normalizeSettings(JSON.parse(text)) : DEFAULT_SETTINGS;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

/** Saves settings; silently does nothing where storage is unavailable (e.g. private browsing). */
export function saveSettings(storage: WriteStorage | null, settings: Settings): void {
  try {
    storage?.setItem(STORAGE_KEY, JSON.stringify(normalizeSettings(settings)));
  } catch {
    // Storage full or blocked: the game still works, it just will not remember.
  }
}

/** The browser's localStorage, or null where it is blocked. */
export function browserStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}
