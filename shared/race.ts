// Server-authoritative race progress: checkpoints, laps, finish detection and live standings.
import { MODES } from './config';
import { V3 } from './math';
import { ModeId } from './tracks/defs';
import { Track } from './tracks/track';

export interface RacerProgress {
  id: string;
  dist: number; // unwrapped distance from the start line (m)
  cp: number; // checkpoints passed (all laps)
  lap: number; // completed laps
  finished: boolean;
  finishTime: number; // race ms (0 = not finished)
  lapStart: number; // race ms when current lap started
  lastLap: number;
  bestLap: number;
  hint: number;
  lastT: number;
  dnf: boolean;
  driftScore: number;
  armed: boolean; // was seen on track just before the next checkpoint
}

export type RaceEvent =
  | { type: 'checkpoint'; id: string; cp: number }
  | { type: 'lap'; id: string; lap: number; lapTime: number; best: boolean }
  | { type: 'finish'; id: string; time: number };

export interface RaceRules { mode: ModeId; laps: number; dragDistance?: number }

export class RaceTracker {
  readonly racers = new Map<string, RacerProgress>();
  readonly lapLength: number;
  readonly lapsTotal: number;
  readonly cpPerLap: number;
  readonly spacing: number;
  readonly raceLength: number;

  constructor(readonly track: Track, readonly rules: RaceRules) {
    if (rules.mode === 'drag') {
      this.lapLength = rules.dragDistance ?? MODES.drag.distances.quarter;
      this.lapsTotal = 1;
    } else if (rules.mode === 'circuit') {
      this.lapLength = track.length;
      this.lapsTotal = Math.max(MODES.lapsMin, Math.min(MODES.lapsMax, rules.laps));
    } else if (rules.mode === 'drift') {
      this.lapLength = track.length;
      this.lapsTotal = 999; // time-limited
    } else {
      this.lapLength = track.closed ? track.length : track.length - track.def.startS;
      this.lapsTotal = 1;
    }
    this.cpPerLap = Math.max(2, Math.round(this.lapLength / MODES.checkpointSpacing));
    this.spacing = this.lapLength / this.cpPerLap;
    this.raceLength = this.lapLength * this.lapsTotal;
  }

  /** Signed distance from the start line for a point, in (-L/2, L/2] for closed tracks. */
  private relDist(s: number): number {
    const d = s - this.track.def.startS;
    if (!this.track.closed) return d;
    const L = this.track.length;
    let r = ((d % L) + L) % L;
    if (r > L / 2) r -= L;
    return r;
  }

  addRacer(id: string, pos: V3, t = 0): RacerProgress {
    const pr = this.track.project(pos);
    const r: RacerProgress = {
      id, dist: this.relDist(pr.s), cp: 0, lap: 0, finished: false, finishTime: 0, lapStart: t,
      lastLap: 0, bestLap: 0, hint: pr.idx, lastT: t, dnf: false, driftScore: 0, armed: false,
    };
    this.racers.set(id, r);
    return r;
  }

  removeRacer(id: string): void { this.racers.delete(id); }

  /** Feed a new position sample at race time t (ms since the start). */
  update(id: string, pos: V3, t: number): RaceEvent[] {
    const r = this.racers.get(id);
    if (!r || r.finished || r.dnf) return [];
    const ev: RaceEvent[] = [];
    const pr = this.track.project(pos, r.hint);
    r.hint = pr.idx;
    const L = this.track.length;
    let delta: number;
    if (this.track.closed) {
      const prevS = ((r.dist % L) + L) % L;
      const curS = ((this.relDist(pr.s) % L) + L) % L;
      delta = curS - prevS;
      if (delta > L / 2) delta -= L;
      if (delta < -L / 2) delta += L;
    } else {
      delta = this.relDist(pr.s) - r.dist;
    }
    const prevDist = r.dist, prevT = r.lastT;
    r.dist += delta;
    r.lastT = t;
    const sample = this.track.samples[pr.idx];
    const onTrack = pr.distance <= sample.w + this.track.def.shoulder + MODES.checkpointRadiusExtra;
    const total = this.lapsTotal * this.cpPerLap;
    const next = (r.cp + 1) * this.spacing;
    if (onTrack && r.dist < next && r.dist >= next - MODES.checkpointMaxGap) r.armed = true;
    // A checkpoint only counts if the racer was seen on track shortly before it (no jumps or shortcuts).
    while (onTrack && r.armed && r.cp < total && r.dist >= (r.cp + 1) * this.spacing) {
      const cpDist = (r.cp + 1) * this.spacing;
      r.cp++;
      r.armed = r.dist < (r.cp + 1) * this.spacing && r.dist >= (r.cp + 1) * this.spacing - MODES.checkpointMaxGap;
      const frac = r.dist > prevDist ? Math.min(1, Math.max(0, (cpDist - prevDist) / (r.dist - prevDist))) : 1;
      const crossT = prevT + (t - prevT) * frac;
      ev.push({ type: 'checkpoint', id, cp: r.cp });
      if (r.cp % this.cpPerLap === 0) {
        r.lap++;
        const lapTime = crossT - r.lapStart;
        const best = r.bestLap === 0 || lapTime < r.bestLap;
        r.lastLap = lapTime;
        if (best) r.bestLap = lapTime;
        r.lapStart = crossT;
        ev.push({ type: 'lap', id, lap: r.lap, lapTime, best });
      }
      if (r.cp >= total) {
        r.finished = true;
        r.finishTime = crossT;
        ev.push({ type: 'finish', id, time: crossT });
      }
    }
    return ev;
  }

  /** Progress used for ordering: cannot run ahead of the next checkpoint (no shortcut advantage). */
  orderingProgress(r: RacerProgress): number {
    return Math.min(r.dist, (r.cp + 1) * this.spacing);
  }

  /** Standings: finished (by time), then by checkpoints and distance; DNF last. Drift mode ranks by score. */
  standings(): RacerProgress[] {
    const list = [...this.racers.values()];
    if (this.rules.mode === 'drift') {
      return list.sort((a, b) => (b.driftScore - a.driftScore) || (a.id < b.id ? -1 : 1));
    }
    return list.sort((a, b) => {
      if (a.dnf !== b.dnf) return a.dnf ? 1 : -1;
      if (a.finished !== b.finished) return a.finished ? -1 : 1;
      if (a.finished && b.finished) return a.finishTime - b.finishTime || (a.id < b.id ? -1 : 1);
      if (a.cp !== b.cp) return b.cp - a.cp;
      const d = this.orderingProgress(b) - this.orderingProgress(a);
      if (Math.abs(d) > 1e-6) return d;
      return a.id < b.id ? -1 : 1;
    });
  }

  allFinished(): boolean {
    for (const r of this.racers.values()) if (!r.finished && !r.dnf) return false;
    return this.racers.size > 0;
  }

  currentLap(r: RacerProgress): number { return Math.min(this.lapsTotal, r.lap + 1); }
}
