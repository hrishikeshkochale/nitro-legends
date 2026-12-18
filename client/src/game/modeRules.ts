// Client-side mode rules on top of a networked race: drag launch/shift/nitro, drift time limit and tandem,
// per-mode HUD extras and the stats sent to the server for the results screen.
import { MODES } from '../../../shared/config';
import { RoomSettings, RunStats } from '../../../shared/lobby';
import { DragControl, DragEvent } from '../../../shared/sim/dragControl';
import { MSG } from '../../../shared/sim/protocol';
import { VehicleInput } from '../../../shared/sim/vehicle';
import { toKmh } from '../../../shared/math';
import { HudData } from '../ui/hud';
import { Net } from '../net/net';
import { RaceSession } from './raceSession';
import { RemoteCars } from './remoteCars';

const LAUNCH_TEXT: Record<string, [string, string]> = {
  perfect: ['PERFECT LAUNCH!', 'green'], good: ['GOOD LAUNCH', 'blue'], wheelspin: ['WHEELSPIN!', 'red'], bogged: ['BOGGED DOWN', 'red'],
};
const SHIFT_TEXT: Record<string, [string, string]> = {
  perfect: ['PERFECT SHIFT', 'green'], good: ['GOOD SHIFT', 'blue'], late: ['LATE SHIFT', 'red'], early: ['EARLY SHIFT', ''],
};

export class ModeRules {
  go = false;
  private drag: DragControl | null = null;
  private dragDone = false;
  private driftEnded = false;
  private maxCombo = 1;
  private topSpeed = 0;
  private statsSent = false;
  ended = false; // local run is over (finished or time up)

  constructor(readonly session: RaceSession, readonly net: Net, readonly settings: RoomSettings, readonly remotes: RemoteCars) {
    const s = session;
    if (settings.mode === 'drag') {
      this.drag = new DragControl(s.vehicle, s.scene.track, MODES.drag.distances[settings.drag]);
      s.stepFilter = (inp, dt) => this.dragStep(inp, dt);
      s.onPostStep.push(() => { for (const e of this.drag!.post()) this.onDrag(e); });
    } else if (settings.mode === 'drift') {
      s.onFixedStep.push(() => { s.tandem = this.tandem(); });
      s.stepFilter = (inp) => (this.driftEnded ? { ...inp, throttle: 0, nitro: false, brake: 0.3 } : inp);
    }
    s.onPostStep.push(() => { this.topSpeed = Math.max(this.topSpeed, s.vehicle.speed); this.maxCombo = Math.max(this.maxCombo, s.drift.combo); });
  }

  /** Drag mode lets the throttle through during the countdown (launch control). */
  get stagedControls(): boolean { return this.drag !== null; }

  private dragStep(inp: VehicleInput, dt: number): VehicleInput {
    const dc = this.drag!;
    if (this.dragDone) return { throttle: 0, brake: 0.7, steer: inp.steer, handbrake: false, nitro: false };
    let want = inp;
    if (this.session.autopilotOn) { const a = dc.autoInput(this.go); want = { ...a, steer: inp.steer }; }
    const { inp: out, events } = dc.input(want, this.go, dt);
    for (const e of events) this.onDrag(e);
    return out;
  }

  private onDrag(e: DragEvent): void {
    const hud = this.session.hud;
    if (e.type === 'launch') hud.popup(...LAUNCH_TEXT[e.rating]);
    else if (e.type === 'shift') hud.popup(...SHIFT_TEXT[e.rating]);
    else if (e.type === 'nitro') hud.popup('NITRO!', 'blue');
    else if (e.type === 'finish') {
      this.dragDone = true;
      this.ended = true;
      hud.popup(`${(e.stats.etMs / 1000).toFixed(3)} s @ ${e.stats.trapKmh.toFixed(0)} km/h`, 'green');
      this.sendStats({ ...e.stats, topKmh: toKmh(this.topSpeed) });
    }
  }

  private tandem(): boolean {
    const v = this.session.vehicle;
    if (!v.drift.active) return false;
    const p = v.position;
    for (const rc of this.remotes.cars.values()) {
      if (!rc.visible || !rc.entity.drifting) continue;
      const q = rc.track.pose.p;
      if (Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z) < MODES.drift.tandemDistance) return true;
    }
    return false;
  }

  /** Called every frame by NetRace with the server time and deadline. */
  update(now: number, deadline: number): void {
    if (this.settings.mode === 'drift' && deadline && now >= deadline && !this.driftEnded) {
      this.driftEnded = true;
      this.ended = true;
      const d = this.session.drift;
      d.bank();
      this.session.hud.popup('TIME UP!', 'pink');
      this.sendStats({ bestChain: d.bestChain, maxCombo: this.maxCombo, topKmh: toKmh(this.topSpeed) });
    }
  }

  /** Circuit / sprint finish (server event). */
  onFinish(): void {
    this.ended = true;
    if (!this.drag) this.sendStats({ topKmh: toKmh(this.topSpeed) });
  }

  private sendStats(s: RunStats): void {
    if (this.statsSent) return;
    this.statsSent = true;
    this.net.send(MSG.stats, s);
  }

  hudExtras(): Partial<HudData> {
    const dc = this.drag;
    if (!dc) return {};
    return { shiftLight: dc.shiftLight, ...(dc.staged ? { launchRpm: dc.rpm, rpmNorm: dc.rpm } : {}) };
  }
}
