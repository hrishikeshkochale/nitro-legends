// One AI opponent: a Vehicle in a shared PhysicsWorld driven by BotDriver (race), DragControl (drag)
// or a drift script layered on BotDriver (drift). Produces the same snapshots a player client sends.
import { BOT, BOT_DRIFT, BOT_SIM } from '../config/bots';
import { getCar } from '../cars';
import { DriftScorer } from '../drift';
import type { ModeId } from '../tracks/defs';
import { clamp, wrapAngle } from '../math';
import { BotDriver } from './botDriver';
import { DragControl, DragStats } from './dragControl';
import { CarSnap, SNAP_FLAGS } from './protocol';
import { Vehicle, VehicleInput } from './vehicle';
import { PhysicsWorld } from './world';

const HOLD: VehicleInput = { throttle: 0, brake: 0, steer: 0, handbrake: BOT_SIM.holdHandbrake, nitro: false };

type DriftPhase = 'grip' | 'flick' | 'hold' | 'recover';

export interface BotRacerOptions { mode: ModeId; skill: number; laneOffset: number; dragDistance: number }

export class BotRacer {
  readonly vehicle: Vehicle;
  readonly driver: BotDriver;
  readonly drag: DragControl | null;
  readonly scorer = new DriftScorer();
  dragStats: DragStats | null = null;
  private phase: DriftPhase = 'grip';
  private phaseT = 0;
  private turnDir = 0;
  private lastInput: VehicleInput = HOLD;
  private lastResets = 0;

  constructor(pw: PhysicsWorld, carId: string, slot: number, readonly opts: BotRacerOptions) {
    const g = pw.track.gridSlot(slot);
    const drag = opts.mode === 'drag';
    this.vehicle = new Vehicle(pw, getCar(carId), g.p, g.q, { manualGears: drag });
    this.driver = new BotDriver(pw.track, { skill: opts.skill, laneOffset: opts.laneOffset });
    this.drag = drag ? new DragControl(this.vehicle, pw.track, opts.dragDistance) : null;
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
      inp = this.opts.mode === 'drift' ? this.driftInput(base, dt) : base;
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

  private driftInput(base: VehicleInput, dt: number): VehicleInput {
    const v = this.vehicle;
    const D = BOT_DRIFT;
    this.phaseT += dt;
    const b = v.drift.angle;
    const turn = this.turnAhead(D.entryNear, D.entryFar); // + = left
    if (this.phase === 'grip') {
      if (this.phaseT > D.cooldown && Math.abs(turn) > D.entryTurn && v.speed > D.flickMinSpeed && v.speed < D.entrySpeed * D.entrySlack) {
        this.phase = 'flick';
        this.phaseT = 0;
        this.turnDir = -Math.sign(turn); // steer + = right
      }
      // scrub speed before a corner so the slide starts at a controllable pace
      const brakeDist = (v.speed * v.speed - D.entrySpeed * D.entrySpeed) / (2 * D.brakeDecel) + D.entryFar;
      if (this.phase === 'grip' && v.speed > D.entrySpeed && this.cornerWithin(brakeDist)) return { ...base, throttle: 0, brake: D.entryBrake, nitro: false };
      if (this.phase === 'grip') return base;
    }
    if (this.phase === 'flick') {
      if (this.phaseT >= D.flickTime) { this.phase = 'hold'; this.phaseT = 0; }
      return { ...base, throttle: 0.4, brake: 0, steer: this.turnDir, handbrake: true, nitro: false };
    }
    // hold: countersteer to keep the target angle until the corner straightens out
    const done = this.phaseT > D.maxHold || Math.abs(b) > D.spinAngle
      || (this.phaseT > D.minHold && Math.abs(this.turnAhead(0, D.exitFar)) < D.exitTurn);
    const dir = Math.sign(b) || -this.turnDir;
    if (this.phase === 'recover') {
      // straighten out: steer into the slide until the car points along its velocity again
      if (Math.abs(b) < D.recoverAngle || this.phaseT > D.maxRecover) { this.phase = 'grip'; this.phaseT = 0; return base; }
      return { throttle: D.recoverThrottle, brake: 0, steer: dir * clamp(Math.abs(b) * D.recoverGain, 0, 1), handbrake: false, nitro: false };
    }
    if (done || (!v.drift.active && this.phaseT > 0.3)) { this.phase = 'recover'; this.phaseT = 0; return base; }
    const err = Math.abs(b) - D.targetAngle;
    return { throttle: D.holdThrottle, brake: 0, steer: dir * clamp(err * D.angleGain, -1, 1), handbrake: false, nitro: false };
  }

  private cornerWithin(dist: number): boolean {
    const span = BOT_DRIFT.entryFar - BOT_DRIFT.entryNear;
    for (let d = BOT_DRIFT.entryNear; d + span <= dist; d += 10) if (Math.abs(this.turnAhead(d, d + span)) > BOT_DRIFT.entryTurn) return true;
    return false;
  }

  /** Heading change of the track between two distances ahead of the car (rad, + = left). */
  private turnAhead(near: number, far: number): number {
    const t = this.driver.track;
    const s = this.driver.lastS;
    const a = t.frameAt(s + near).t, b = t.frameAt(s + far).t;
    return wrapAngle(Math.atan2(b.x, b.z) - Math.atan2(a.x, a.z));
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
