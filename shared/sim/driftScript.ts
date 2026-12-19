// Drift-mode driving layered on the racing line: brake before corners, handbrake flick, hold the slide
// with countersteer, then recover. Used by server drift bots and the client autopilot.
import { BOT_DRIFT } from '../config/bots';
import { clamp, wrapAngle } from '../math';
import { BotDriver } from './botDriver';
import type { Vehicle, VehicleInput } from './vehicle';

type DriftPhase = 'grip' | 'flick' | 'hold' | 'recover';

export class DriftScript {
  private phase: DriftPhase = 'grip';
  private phaseT = 0;
  private turnDir = 0;

  constructor(private readonly driver: BotDriver) {}

  /** Turn the racing-line input into a drift-style input. Call once per fixed step. */
  input(v: Vehicle, base: VehicleInput, dt: number): VehicleInput {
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
    return { throttle: D.holdThrottle, brake: 0, steer: dir * clamp(err * D.angleGain, -1, 1), handbrake: true, nitro: false }; // drift key held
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
}
