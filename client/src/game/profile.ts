// Local player profile persisted in localStorage (name, car, paint, finish, driver, XP).
import { DEFAULT_CAR_ID, getCar } from '../../../shared/cars';
import { sanitizeCar, sanitizeColor, sanitizeFinish, sanitizeName } from '../../../shared/lobby';
import { Profile } from '../net/net';

const KEY = 'nitro.profile.v1';

export interface StoredProfile extends Profile { xp: number }

function safeStorage(): Storage | null {
  try { return window.localStorage; } catch { return null; }
}

export function loadProfile(): StoredProfile {
  let raw: Partial<StoredProfile> = {};
  try { raw = JSON.parse(safeStorage()?.getItem(KEY) ?? '{}') as Partial<StoredProfile>; } catch { raw = {}; }
  const carId = sanitizeCar(raw.carId ?? DEFAULT_CAR_ID);
  return {
    name: raw.name ? sanitizeName(raw.name) : '',
    carId,
    paint: sanitizeColor(raw.paint, getCar(carId).shape.defaultPaint),
    finish: sanitizeFinish(raw.finish),
    driver: typeof raw.driver === 'string' ? raw.driver : '',
    level: typeof raw.level === 'number' ? raw.level : 1,
    xp: typeof raw.xp === 'number' ? raw.xp : 0,
  };
}

export function saveProfile(p: StoredProfile): void {
  try { safeStorage()?.setItem(KEY, JSON.stringify(p)); } catch { /* storage unavailable */ }
}
