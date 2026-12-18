// One AI opponent: a Vehicle in a shared PhysicsWorld driven by BotDriver (race), DragControl (drag)
// or a drift script layered on BotDriver (drift). Produces the same snapshots a player client sends.
import { BOT, BOT_SIM } from '../config/bots';
import { getCar } from '../cars';
import { DriftScorer } from '../drift';
import type { ModeId } from '../tracks/defs';
import { BotDriver } from './botDriver';
import { DriftScript } from './driftScript';
import { DragControl, DragStats } from './dragControl';
import { CarSnap, SNAP_FLAGS } from './protocol';
import { Vehicle, VehicleInput } from './vehicle';
import { PhysicsWorld } from './world';

const HOLD: VehicleInput = { throttle: 0, brake: 0, steer: 0, handbrake: BOT_SIM.holdHandbrake, nitro: false };


export interface BotRacerOptions { mode: ModeId; skill: number; laneOffset: number; dragDistance: number }

export class BotRacer {
  readonly vehicle: Vehicle;
  readonly driver: BotDriver;
  readonly drag: DragControl | null;
  readonly scorer = new DriftScorer();
  dragStats: DragStats | null = null;
  private readonly drifter: DriftScript | null;
  private lastInput: VehicleInput = HOLD;
  private lastResets = 0;

  constructor(pw: PhysicsWorld, carId: string, slot: number, readonly opts: BotRacerOptions) {
    const g = pw.track.gridSlot(slot);
    const drag = opts.mode === 'drag';
    this.vehicle = new Vehicle(pw, getCar(carId), g.p, g.q, { manualGears: drag });
    this.driver = new BotDriver(pw.track, { skill: opts.skill, laneOffset: opts.laneOffset });
    this.drag = drag ? new DragControl(this.vehicle, pw.track, opts.dragDistance) : null;
    this.drifter = opts.mode === 'drift' ? new DriftScript(this.driver) : null;
  }

  /** Decide the input and apply it to the vehicle. Call before PhysicsWorld.step(). */
  step(go: boolean, dt: number): void {
    const v = this.vehicle;
    let inp: VehicleInput;
    if (this.drag) {
      inp = this.drag.input(this.drag.autoInput(go), go, dt).inp;
    } else if (!go) {
      inp = HOLD;
    } else {
      const base = this.driver.update(v.botView(), dt);
      inp = this.drifter ? this.drifter.input(v, base, dt) : base;
    }
    this.lastInput = inp;
    v.step(inp, dt);
  }

  /** After PhysicsWorld.step(). */
  post(dt: number): void {
    const v = this.vehicle;
    v.postStep(dt);
    if (this.drag) {
      for (const e of this.drag.post()) if (e.type === 'finish') this.dragStats = e.stats;
    }
    if (this.opts.mode === 'drift') {
      this.scorer.update(dt, { drifting: v.drift.active, angleRad: v.drift.angle, speedMs: v.speed, wallHit: v.timeSinceWall === 0 && v.lastImpact > 0, tandem: false });
    }
    if (v.needsReset) v.resetToTrack();
  }

  get driftTotal(): number { return Math.round(this.scorer.total + this.scorer.live); }

  snap(t: number): CarSnap {
    const v = this.vehicle;
    const inp = this.lastInput;
    let flags = 0;
    if (v.nitroActive) flags |= SNAP_FLAGS.nitro;
    if (v.drift.active) flags |= SNAP_FLAGS.drift;
    if (inp.brake > 0.1 && !v.gearbox.reverse) flags |= SNAP_FLAGS.brake;
    if (v.gearbox.reverse) flags |= SNAP_FLAGS.reverse;
    if (inp.handbrake) flags |= SNAP_FLAGS.handbrake;
    if (!v.wheels.some((w) => w.contact)) flags |= SNAP_FLAGS.air;
    if (v.resets !== this.lastResets) { flags |= SNAP_FLAGS.reset; this.lastResets = v.resets; }
    return {
      t, p: v.position, q: v.rotation, v: v.velocity, steer: v.steerAngle, rpm: v.gearbox.rpmNorm, gear: v.gearbox.gear,
      flags, drift: v.drift.angle, score: this.driftTotal, nitro: v.nitro,
    };
  }
}

/** Deterministic-ish bot skill and lane spread for a slot. */
export function botSkill(i: number, rand: () => number): { skill: number; laneOffset: number } {
  const skill = BOT.skillMin + (BOT.skillMax - BOT.skillMin) * rand();
  const laneOffset = ((i % 3) - 1) * BOT.laneSpread * (0.6 + 0.4 * rand());
  return { skill, laneOffset };
}
