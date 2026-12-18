// Player settings persisted in localStorage (graphics now; audio, controls and units join in M7).
import { QualityName } from '../../../shared/config';

const KEY = 'nitro.settings.v1';
export type QualitySetting = 'auto' | QualityName;
export interface Settings { quality: QualitySetting }

const DEFAULTS: Settings = { quality: 'auto' };
const QUALITIES: QualitySetting[] = ['auto', 'low', 'medium', 'high', 'ultra'];

export function loadSettings(): Settings {
  try {
    const raw = JSON.parse(window.localStorage.getItem(KEY) ?? '{}') as Partial<Settings>;
    return { quality: QUALITIES.includes(raw.quality as QualitySetting) ? (raw.quality as QualitySetting) : DEFAULTS.quality };
  } catch { return { ...DEFAULTS }; }
}

export function saveSettings(s: Settings): void {
  try { window.localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* storage unavailable */ }
}
