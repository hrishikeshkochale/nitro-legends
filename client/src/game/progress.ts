// Turns a finished online race into XP, level-ups, finish unlocks and personal records on the local profile.
import { PROGRESSION } from '../../../shared/config';
import { parseStats, RoomView } from '../../../shared/lobby';
import { levelForXp, raceXp, unlockedBetween, updateRecords } from '../../../shared/progression';
import type { ModeId } from '../../../shared/tracks/defs';
import type { XpSummary } from '../ui/results';
import { StoredProfile } from './profile';

export function awardRace(p: StoredProfile, st: RoomView, myId: string): { profile: StoredProfile; summary: XpSummary } | null {
  const me = st.players.get(myId);
  if (!me || me.spectator) return null;
  let racers = 0;
  st.players.forEach((x) => { if (!x.spectator) racers++; });
  const stats = parseStats(me.stats);
  const outcome = {
    mode: st.settings.mode as ModeId, position: me.pos, racers, gridSlot: me.slot, dnf: me.dnf,
    driftScore: me.score, dragEtMs: stats.etMs ?? 0, dragDistance: st.settings.drag === 'half' ? 'half' as const : 'quarter' as const,
  };
  const award = raceXp(outcome);
  const before = levelForXp(p.xp);
  const xp = p.xp + award.total;
  const level = levelForXp(xp);
  const rec = updateRecords(p.records, outcome);
  const profile: StoredProfile = { ...p, xp, level, records: rec.records };
  return {
    profile,
    summary: {
      award, level, levelUp: level > before, unlocked: unlockedBetween(before, level), records: rec.beaten,
      xpInLevel: xp - (level - 1) * PROGRESSION.levelXp, levelXp: PROGRESSION.levelXp,
    },
  };
}

/** One-line summary of personal records for the menu profile card. */
export function recordLine(p: StoredProfile): string {
  const r = p.records;
  const parts = [`${r.wins} win${r.wins === 1 ? '' : 's'} / ${r.races} race${r.races === 1 ? '' : 's'}`];
  if (r.bestDrag.quarter) parts.push(`1/4 mi ${(r.bestDrag.quarter / 1000).toFixed(2)} s`);
  if (r.bestDrift) parts.push(`drift ${Math.round(r.bestDrift).toLocaleString()}`);
  return parts.join(' · ');
}
