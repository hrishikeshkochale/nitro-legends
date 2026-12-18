// Server-side race authority: validates snapshots, tracks checkpoints/laps and computes standings.
import { MODES, NET } from '../../shared/config';
import { carPhysics, getCar } from '../../shared/cars';
import { RaceEvent, RaceTracker } from '../../shared/race';
import { RoomSettings } from '../../shared/lobby';
import { CarSnap, SNAP_FLAGS } from '../../shared/sim/protocol';
import { getTrack, Track } from '../../shared/tracks/track';
import { dist } from '../../shared/math';

interface RacerNet { last: CarSnap | null; topSpeed: number; rejects: number; pending: number[][] }

export interface StandingRow { id: string; pos: number; lap: number; cp: number; finished: boolean; finishTime: number; bestLap: number; lastLap: number; dnf: boolean; score: number }

export class RaceRunner {
  readonly track: Track;
  readonly tracker: RaceTracker;
  private readonly net = new Map<string, RacerNet>();
  firstFinishAt = 0;

  constructor(readonly settings: RoomSettings, public startAt: number) {
    this.track = getTrack(settings.track);
    this.tracker = new RaceTracker(this.track, {
      mode: settings.mode, laps: settings.laps, dragDistance: MODES.drag.distances[settings.drag],
    });
  }

  addRacer(id: string, carId: string, slot: number): void {
    const g = this.track.gridSlot(slot);
    this.tracker.addRacer(id, g.p, 0);
    this.net.set(id, { last: null, topSpeed: carPhysics(getCar(carId)).topSpeed, rejects: 0, pending: [] });
  }

  removeRacer(id: string): void { this.tracker.removeRacer(id); this.net.delete(id); }

  /** Validate and apply a snapshot. Returns race events, or null if the snapshot was rejected. */
  onSnap(id: string, s: CarSnap, raw: number[], now: number): RaceEvent[] | null {
    const n = this.net.get(id);
    if (!n) return null;
    if (n.last) {
      if (s.t <= n.last.t) return null; // stale / reordered
      const dt = Math.min(2, (s.t - n.last.t) / 1000);
      const maxD = n.topSpeed * NET.maxSpeedSlack * dt + NET.teleportSlack;
      const d = dist(s.p, n.last.p);
      const reset = (s.flags & SNAP_FLAGS.reset) !== 0;
      if (d > maxD && !(reset && this.onTrack(s))) { n.rejects++; return null; }
    }
    n.last = s;
    n.pending.push(raw);
    const r = this.tracker.racers.get(id);
    if (r) r.driftScore = Math.max(0, s.score);
    if (now < this.startAt) return [];
    return this.tracker.update(id, s.p, now - this.startAt);
  }

  private onTrack(s: CarSnap): boolean {
    const pr = this.track.project(s.p);
    return pr.distance < this.track.samples[pr.idx].w + this.track.def.shoulder + 4;
  }

  /** Snapshots received since the last relay, keyed by player id. */
  takePending(): Record<string, number[][]> | null {
    let out: Record<string, number[][]> | null = null;
    for (const [id, n] of this.net) {
      if (!n.pending.length) continue;
      (out ??= {})[id] = n.pending;
      n.pending = [];
    }
    return out;
  }

  /** Latest accepted snapshot of a racer (used to place player proxies in the bot world). */
  lastSnap(id: string): CarSnap | null { return this.net.get(id)?.last ?? null; }

  rejects(id: string): number { return this.net.get(id)?.rejects ?? 0; }

  standings(): StandingRow[] {
    return this.tracker.standings().map((r, i) => ({
      id: r.id, pos: i + 1, lap: r.lap, cp: r.cp, finished: r.finished, finishTime: r.finishTime,
      bestLap: r.bestLap, lastLap: r.lastLap, dnf: r.dnf, score: Math.round(r.driftScore),
    }));
  }

  markDnf(id: string): void { const r = this.tracker.racers.get(id); if (r && !r.finished) r.dnf = true; }

  /** Drift mode: everyone "finishes" when the timer runs out, in score order. */
  finishAllAt(raceMs: number): void {
    for (const r of this.tracker.racers.values()) if (!r.finished && !r.dnf) { r.finished = true; r.finishTime = raceMs; }
  }

  allDone(): boolean { return this.tracker.allFinished(); }
}
