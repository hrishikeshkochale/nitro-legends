// Local progression: XP awarded per race result and personal records (wins, best drag ETs, best drift scores).
import { PROGRESSION } from './config';
import type { ModeId } from './tracks/defs';

export interface RaceOutcome {
  mode: ModeId;
  position: number; // 1-based final position
  racers: number;
  gridSlot: number; // 0-based start slot (positions gained = slot + 1 - position)
  dnf: boolean;
  driftScore: number;
  dragEtMs: number; // 0 when no valid run
  dragDistance: 'quarter' | 'half';
}

export interface Records {
  races: number;
  wins: number;
  bestDrag: { quarter: number; half: number }; // ms, 0 = none
  bestDrift: number;
}

export const EMPTY_RECORDS: Records = { races: 0, wins: 0, bestDrag: { quarter: 0, half: 0 }, bestDrift: 0 };

export interface XpAward { total: number; lines: { label: string; xp: number }[] }

export function raceXp(o: RaceOutcome): XpAward {
  const lines: { label: string; xp: number }[] = [];
  if (o.dnf) {
    lines.push({ label: 'Took part', xp: Math.round(PROGRESSION.xpPerRace * PROGRESSION.dnfFactor) });
  } else {
    lines.push({ label: 'Race finished', xp: PROGRESSION.xpPerRace });
    if (o.position === 1 && o.racers > 1) lines.push({ label: 'Victory', xp: PROGRESSION.xpPerWin });
    else if (o.position <= 3 && o.racers > 2) lines.push({ label: 'Podium', xp: PROGRESSION.xpPerPodium });
    const gained = o.gridSlot + 1 - o.position;
    if (gained > 0 && o.mode !== 'drift' && o.mode !== 'drag') lines.push({ label: `${gained} place${gained > 1 ? 's' : ''} gained`, xp: gained * PROGRESSION.xpPerPositionGained });
    if (o.mode === 'drift' && o.driftScore > 0) lines.push({ label: 'Drift points', xp: Math.min(PROGRESSION.maxDriftXp, Math.round(o.driftScore * PROGRESSION.xpPerDriftPoint)) });
  }
  return { total: lines.reduce((a, l) => a + l.xp, 0), lines };
}

export function levelForXp(xp: number): number { return 1 + Math.floor(Math.max(0, xp) / PROGRESSION.levelXp); }

/** Finishes newly unlocked between two levels. */
export function unlockedBetween(fromLevel: number, toLevel: number): string[] {
  return Object.entries(PROGRESSION.unlocks).filter(([, lv]) => lv > fromLevel && lv <= toLevel).map(([f]) => f);
}

/** Update personal records; returns the new records and which ones were beaten. */
export function updateRecords(r: Records, o: RaceOutcome): { records: Records; beaten: string[] } {
  const out: Records = { races: r.races + 1, wins: r.wins, bestDrag: { ...r.bestDrag }, bestDrift: r.bestDrift };
  const beaten: string[] = [];
  if (!o.dnf && o.position === 1 && o.racers > 1) out.wins++;
  if (!o.dnf && o.mode === 'drag' && o.dragEtMs > 0) {
    const prev = out.bestDrag[o.dragDistance];
    if (!prev || o.dragEtMs < prev) { out.bestDrag[o.dragDistance] = o.dragEtMs; beaten.push(o.dragDistance === 'quarter' ? 'Best 1/4 mile' : 'Best 1/2 mile'); }
  }
  if (o.mode === 'drift' && o.driftScore > out.bestDrift) { out.bestDrift = o.driftScore; beaten.push('Best drift score'); }
  return { records: out, beaten };
}

export function sanitizeRecords(v: unknown): Records {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  const num = (x: unknown): number => (typeof x === 'number' && Number.isFinite(x) && x >= 0 ? x : 0);
  const d = (o.bestDrag && typeof o.bestDrag === 'object' ? o.bestDrag : {}) as Record<string, unknown>;
  return { races: num(o.races), wins: num(o.wins), bestDrag: { quarter: num(d.quarter), half: num(d.half) }, bestDrift: num(o.bestDrift) };
}
