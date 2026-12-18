// Player settings persisted in localStorage: graphics, audio volumes, music, controls and units.
import { AUDIO, QualityName } from '../../../shared/config';

const KEY = 'nitro.settings.v1';
export type QualitySetting = 'auto' | QualityName;
export type Units = 'kmh' | 'mph';
export interface Settings {
  quality: QualitySetting;
  master: number; // 0..1
  music: number;
  sfx: number;
  musicOn: boolean;
  units: Units;
  rumble: boolean;
}

export const DEFAULT_SETTINGS: Settings = { quality: 'auto', master: AUDIO.master, music: AUDIO.music, sfx: AUDIO.sfx, musicOn: true, units: 'kmh', rumble: true };
export const QUALITIES: QualitySetting[] = ['auto', 'low', 'medium', 'high', 'ultra'];

const vol = (v: unknown, d: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : d);

export function loadSettings(): Settings {
  try {
    const raw = JSON.parse(window.localStorage.getItem(KEY) ?? '{}') as Partial<Settings>;
    const d = DEFAULT_SETTINGS;
    return {
      quality: QUALITIES.includes(raw.quality as QualitySetting) ? (raw.quality as QualitySetting) : d.quality,
      master: vol(raw.master, d.master), music: vol(raw.music, d.music), sfx: vol(raw.sfx, d.sfx),
      musicOn: typeof raw.musicOn === 'boolean' ? raw.musicOn : d.musicOn,
      units: raw.units === 'mph' ? 'mph' : 'kmh',
      rumble: typeof raw.rumble === 'boolean' ? raw.rumble : d.rumble,
    };
  } catch { return { ...DEFAULT_SETTINGS }; }
}

export function saveSettings(s: Settings): void {
  try { window.localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* storage unavailable */ }
}
