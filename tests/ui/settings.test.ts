import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SETTINGS,
  loadSettings,
  MAX_NAME_LENGTH,
  normalizeNames,
  normalizeSettings,
  sanitizeName,
  saveSettings,
} from '../../src/ui/settings';

const memoryStorage = () => {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    data,
  };
};

describe('player names', () => {
  it('trims, collapses spaces and drops control characters', () => {
    expect(sanitizeName('  Ali   Raza \n', 'X')).toBe('Ali Raza');
    expect(sanitizeName('Zo\u0000ya', 'X')).toBe('Zoya');
  });

  it('falls back when empty or not text', () => {
    expect(sanitizeName('   ', 'Shan')).toBe('Shan');
    expect(sanitizeName(42, 'Shan')).toBe('Shan');
  });

  it('limits the length without splitting characters (Urdu and emoji are fine)', () => {
    expect(sanitizeName('A'.repeat(40), 'X')).toHaveLength(MAX_NAME_LENGTH);
    expect(sanitizeName('شان', 'X')).toBe('شان');
    expect([...sanitizeName('😀'.repeat(20), 'X')]).toHaveLength(MAX_NAME_LENGTH);
  });

  it('keeps the two players distinguishable', () => {
    expect(normalizeNames(['Ali', 'ali'])).toEqual(['Ali', 'ali 2']);
    expect(normalizeNames(['', ''])).toEqual(['Shan', 'Asfand']);
  });
});

describe('sound settings', () => {
  it('keeps volume between 0 and 1 and defaults sound and vibration to on', () => {
    expect(normalizeSettings({ volume: 7 }).volume).toBe(1);
    expect(normalizeSettings({ volume: -1 }).volume).toBe(0);
    expect(normalizeSettings({ volume: 'loud' }).volume).toBe(DEFAULT_SETTINGS.volume);
    expect(normalizeSettings({}).soundOn).toBe(true);
    expect(normalizeSettings({ soundOn: false, vibration: false })).toMatchObject({ soundOn: false, vibration: false });
  });
});

describe('settings storage', () => {
  it('round-trips saved settings', () => {
    const storage = memoryStorage();
    const saved = {
      names: ['Bilal', 'Hina'],
      layoutId: 'gate',
      groundId: 'bricks',
      opponent: 'hard',
      strikers: ['heavy', 'light'],
      designs: ['night', 'candy'],
      cameraMode: 'close',
      coachSeen: true,
      soundOn: false,
      volume: 0.35,
      vibration: false,
    } as const;
    saveSettings(storage, saved);
    expect(loadSettings(storage)).toEqual(saved);
  });

  it('keeps settings saved before opponents, grounds and strikers existed', () => {
    const old = normalizeSettings({ names: ['Bilal', 'Hina'], layoutId: 'split' });
    expect(old).toMatchObject({ layoutId: 'split', opponent: 'friend', groundId: 'stones', strikers: ['allround', 'allround'] });
    expect(normalizeSettings({ strikers: ['heavy', 'nope'] }).strikers).toEqual(['heavy', 'allround']);
  });

  it('keeps each striker look, and gives the classic look to one it does not know', () => {
    expect(normalizeSettings({}).designs).toEqual(['classic', 'classic']);
    expect(normalizeSettings({ designs: ['pearl', 'rainbow'] }).designs).toEqual(['pearl', 'classic']);
  });

  it('gives the defaults for missing, broken or invalid data', () => {
    expect(loadSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(loadSettings(memoryStorage())).toEqual(DEFAULT_SETTINGS);
    const broken = memoryStorage();
    broken.setItem('desi-kanchay:settings:v1', '{not json');
    expect(loadSettings(broken)).toEqual(DEFAULT_SETTINGS);
    const odd = memoryStorage();
    odd.setItem('desi-kanchay:settings:v1', JSON.stringify({ names: 'x', layoutId: 'nope', cameraMode: 'drone' }));
    expect(loadSettings(odd)).toEqual(DEFAULT_SETTINGS);
  });

  it('never throws when storage is blocked', () => {
    const blocked = {
      getItem: () => {
        throw new Error('SecurityError');
      },
      setItem: () => {
        throw new Error('QuotaExceeded');
      },
    };
    expect(loadSettings(blocked)).toEqual(DEFAULT_SETTINGS);
    expect(() => saveSettings(blocked, DEFAULT_SETTINGS)).not.toThrow();
  });
});
