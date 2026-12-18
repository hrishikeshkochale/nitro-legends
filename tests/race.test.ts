import { describe, it, expect } from 'vitest';
import { RaceTracker } from '../shared/race';
import { getTrack } from '../shared/tracks/track';
import { V3 } from '../shared/math';

const at = (trackId: string, s: number, lateral = 0): V3 => {
  const t = getTrack(trackId);
  const f = t.frameAt(s);
  return { x: f.p.x + f.r.x * lateral, y: f.p.y, z: f.p.z + f.r.z * lateral };
};

/** Drive a racer along the centreline from s0 by `meters`, sampling every `step` metres at speed (m/s). */
function drive(rt: RaceTracker, id: string, s0: number, meters: number, speed: number, t0: number, step = 5) {
  const ev = [];
  let t = t0;
  for (let d = step; d <= meters; d += step) {
    t += (step / speed) * 1000;
    ev.push(...rt.update(id, at(rt.track.def.id, s0 + d), t));
  }
  return { ev, t };
}

describe('race tracker: checkpoints and laps', () => {
  const track = getTrack('proving_grounds');
  const L = track.length;
  const start = track.def.startS;

  it('counts laps only after passing every checkpoint and records lap times', () => {
    const rt = new RaceTracker(track, { mode: 'circuit', laps: 2 });
    const g = track.gridSlot(0);
    rt.addRacer('a', g.p, 0);
    const { ev } = drive(rt, 'a', g.s, L + 20, 50, 0);
    const laps = ev.filter((e) => e.type === 'lap');
    expect(laps.length).toBe(1);
    const r = rt.racers.get('a')!;
    expect(r.lap).toBe(1);
    expect(r.cp).toBe(rt.cpPerLap);
    // lap time ~ L / 50 m/s from crossing the line
    expect(laps[0].type === 'lap' && laps[0].lapTime).toBeGreaterThan(((L - 30) / 50) * 1000);
    expect(r.finished).toBe(false);
    drive(rt, 'a', g.s + L + 20, L, 50, 999999);
    expect(r.finished).toBe(true);
    expect(r.lap).toBe(2);
  });

  it('does not award checkpoints when driving backwards or cutting across', () => {
    const rt = new RaceTracker(track, { mode: 'circuit', laps: 1 });
    rt.addRacer('a', at('proving_grounds', start + 1), 0);
    // reverse a long way
    for (let d = 5; d < 300; d += 5) rt.update('a', at('proving_grounds', start + 1 - d), d * 10);
    expect(rt.racers.get('a')!.cp).toBe(0);
    // far off track points are ignored for checkpoint credit
    const r2 = new RaceTracker(track, { mode: 'circuit', laps: 1 });
    r2.addRacer('b', at('proving_grounds', start + 1), 0);
    r2.update('b', at('proving_grounds', start + 200, 60), 1000);
    expect(r2.racers.get('b')!.cp).toBe(0);
  });

  it('sprint on a loop finishes after one full lap; drag finishes at the strip distance', () => {
    const rt = new RaceTracker(track, { mode: 'sprint', laps: 5 });
    const g = track.gridSlot(0);
    rt.addRacer('a', g.p, 0);
    const { ev } = drive(rt, 'a', g.s, L + 20, 60, 0);
    expect(ev.some((e) => e.type === 'finish')).toBe(true);
    const drag = getTrack('drag_strip');
    const rd = new RaceTracker(drag, { mode: 'drag', laps: 1, dragDistance: 402.336 });
    const dg = drag.gridSlot(0);
    rd.addRacer('d', dg.p, 0);
    const res = drive(rd, 'd', dg.s, 400, 60, 0, 2);
    expect(rd.racers.get('d')!.finished).toBe(false);
    drive(rd, 'd', dg.s + 400, 10, 60, res.t, 2);
    expect(rd.racers.get('d')!.finished).toBe(true);
    // interpolated crossing time ~ (402.336 + 3) / 60 s
    expect(rd.racers.get('d')!.finishTime).toBeCloseTo((405.3 / 60) * 1000, -2);
  });
});

describe('race tracker: positions', () => {
  const track = getTrack('night_city');
  it('orders by laps, checkpoints and distance, with finishers first by time', () => {
    const rt = new RaceTracker(track, { mode: 'circuit', laps: 2 });
    for (let i = 0; i < 4; i++) rt.addRacer(`p${i}`, track.gridSlot(i).p, 0);
    const g = (i: number) => track.gridSlot(i).s;
    drive(rt, 'p0', g(0), 300, 50, 0);
    drive(rt, 'p1', g(1), 600, 50, 0);
    drive(rt, 'p2', g(2), 450, 50, 0);
    drive(rt, 'p3', g(3), 100, 50, 0);
    expect(rt.standings().map((r) => r.id)).toEqual(['p1', 'p2', 'p0', 'p3']);
    // p3 completes the whole race first, then p0
    drive(rt, 'p3', g(3) + 100, track.length * 2, 80, 10000);
    drive(rt, 'p0', g(0) + 300, track.length * 2, 70, 10000);
    const st = rt.standings().map((r) => r.id);
    expect(st[0]).toBe('p3');
    expect(st[1]).toBe('p0');
    expect(rt.racers.get('p3')!.finishTime).toBeLessThan(rt.racers.get('p0')!.finishTime);
  });

  it('cutting a corner does not move a racer ahead of the next checkpoint', () => {
    const rt = new RaceTracker(track, { mode: 'circuit', laps: 1 });
    rt.addRacer('a', track.gridSlot(0).p, 0);
    rt.addRacer('b', track.gridSlot(1).p, 0);
    drive(rt, 'a', track.gridSlot(0).s, 200, 50, 0);
    // b teleports far ahead on track (e.g. a shortcut) without passing checkpoints
    rt.update('b', at('night_city', track.gridSlot(1).s + 700), 4000);
    expect(rt.standings()[0].id).toBe('a');
  });

  it('drift mode ranks by score; DNF racers are last', () => {
    const rt = new RaceTracker(track, { mode: 'drift', laps: 1 });
    rt.addRacer('a', track.gridSlot(0).p); rt.addRacer('b', track.gridSlot(1).p);
    rt.racers.get('a')!.driftScore = 1000; rt.racers.get('b')!.driftScore = 5000;
    expect(rt.standings().map((r) => r.id)).toEqual(['b', 'a']);
    const rc = new RaceTracker(track, { mode: 'circuit', laps: 1 });
    rc.addRacer('x', track.gridSlot(0).p); rc.addRacer('y', track.gridSlot(1).p);
    drive(rc, 'x', track.gridSlot(0).s, 400, 50, 0);
    rc.racers.get('x')!.dnf = true;
    expect(rc.standings().map((r) => r.id)).toEqual(['y', 'x']);
  });
});

describe('race tracker: anti-shortcut', () => {
  it('a jump past a checkpoint is never credited, even on later samples', () => {
    const track = getTrack('night_city');
    const rt = new RaceTracker(track, { mode: 'circuit', laps: 1 });
    const g = track.gridSlot(0);
    rt.addRacer('a', g.p, 0);
    rt.update('a', at('night_city', g.s + 300), 1000);
    drive(rt, 'a', g.s + 300, 200, 50, 1000);
    expect(rt.racers.get('a')!.cp).toBe(0);
  });
});
