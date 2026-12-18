import { describe, it, expect } from 'vitest';
import { EMPTY_RECORDS, levelForXp, raceXp, unlockedBetween, updateRecords, RaceOutcome, sanitizeRecords } from '../shared/progression';
import { PROGRESSION } from '../shared/config';

const base: RaceOutcome = { mode: 'circuit', position: 1, racers: 4, gridSlot: 3, dnf: false, driftScore: 0, dragEtMs: 0, dragDistance: 'quarter' };

describe('progression', () => {
  it('awards more XP for winning than for finishing last, and little for a DNF', () => {
    const win = raceXp(base).total;
    const last = raceXp({ ...base, position: 4, gridSlot: 0 }).total;
    const dnf = raceXp({ ...base, dnf: true }).total;
    expect(win).toBe(PROGRESSION.xpPerRace + PROGRESSION.xpPerWin + 3 * PROGRESSION.xpPerPositionGained);
    expect(last).toBe(PROGRESSION.xpPerRace);
    expect(dnf).toBeLessThan(last);
    expect(dnf).toBeGreaterThan(0);
  });
  it('levels and unlocks follow the config', () => {
    expect(levelForXp(0)).toBe(1);
    expect(levelForXp(PROGRESSION.levelXp * 4)).toBe(5);
    expect(unlockedBetween(4, 5)).toEqual(['chrome']);
    expect(unlockedBetween(1, 8).sort()).toEqual(['chameleon', 'chrome', 'pearlescent']);
  });
  it('keeps best drag times and drift scores', () => {
    let r = updateRecords(EMPTY_RECORDS, { ...base, mode: 'drag', dragEtMs: 9000 });
    expect(r.beaten).toContain('Best 1/4 mile');
    r = updateRecords(r.records, { ...base, mode: 'drag', dragEtMs: 9500 });
    expect(r.records.bestDrag.quarter).toBe(9000);
    expect(r.beaten).toEqual([]);
    r = updateRecords(r.records, { ...base, mode: 'drift', driftScore: 12000, position: 2 });
    expect(r.records.bestDrift).toBe(12000);
    expect(r.records.wins).toBe(2);
    expect(r.records.races).toBe(3);
    expect(sanitizeRecords(JSON.parse(JSON.stringify(r.records)))).toEqual(r.records);
    expect(sanitizeRecords('junk')).toEqual(EMPTY_RECORDS);
  });
});
