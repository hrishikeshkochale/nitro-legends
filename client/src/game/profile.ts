// Local player profile persisted in localStorage (name, car, paint, finish, driver, XP).
import { DEFAULT_CAR_ID, getCar } from '../../../shared/cars';
import { sanitizeCar, sanitizeColor, sanitizeFinish, sanitizeName } from '../../../shared/lobby';
import { Profile } from '../net/net';
import { CustomDriver, DRIVERS, encodeDriver, normalizeDriverString, sanitizeCustom } from '../../../shared/drivers';
import { PROGRESSION } from '../../../shared/config';
import { Records, levelForXp, sanitizeRecords } from '../../../shared/progression';

const KEY = 'nitro.profile.v1';

export interface StoredProfile extends Profile { xp: number; custom: CustomDriver; records: Records }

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
    driver: typeof raw.driver === 'string' ? normalizeDriverString(raw.driver) : encodeDriver({ presetId: DRIVERS[0].id }),
    custom: sanitizeCustom(raw.custom ?? { name: 'Rookie', catchphrase: "Let's race!", look: {} }),
    level: typeof raw.level === 'number' ? raw.level : 1,
    xp: typeof raw.xp === 'number' && Number.isFinite(raw.xp) ? Math.max(0, raw.xp) : 0,
    records: sanitizeRecords(raw.records),
  };
}

export function saveProfile(p: StoredProfile): void {
  try { safeStorage()?.setItem(KEY, JSON.stringify(p)); } catch { /* storage unavailable */ }
}

/** Level from XP (also stored for the lobby). */
export function levelFor(xp: number): number { return levelForXp(xp); }

/** Paint finishes unlocked at a level. */
export function finishUnlocked(finish: string, level: number): boolean {
  return level >= (PROGRESSION.unlocks[finish] ?? 0);
}
