// Drag race rules around a Vehicle: launch control at the line, manual shift ratings, timed nitro shot,
// and run statistics (reaction, 0-100, trap speed, ET). Used by players and server bots.
import { MODES } from '../config';
import { fromKmh, toKmh } from '../math';
import { Track } from '../tracks/track';
import { Vehicle, VehicleInput } from './vehicle';

const D = MODES.drag;

export type LaunchRating = 'perfect' | 'good' | 'wheelspin' | 'bogged';
export type ShiftRating = 'perfect' | 'good' | 'late' | 'early';

export interface DragStats {
  reactionMs: number;
  zeroTo100Ms: number;
  trapKmh: number;
  etMs: number; // from leaving the line to the finish
  launch: LaunchRating | '';
  perfectShifts: number;
  shifts: number;
}

export type DragEvent = { type: 'launch'; rating: LaunchRating } | { type: 'shift'; rating: ShiftRating } | { type: 'nitro' } | { type: 'finish'; stats: DragStats };

export class DragControl {
  /** ms since GO; negative while staged */
  t = -1;
  staged = true;
  rpm = 0; // launch-control rev level while staged
  readonly stats: DragStats = { reactionMs: 0, zeroTo100Ms: 0, trapKmh: 0, etMs: 0, launch: '', perfectShifts: 0, shifts: 0 };
  private leftAt = -1;
  private launchTimer = 0;
  private bonusTimer = 0;
  private bonus = 0;
  private limiterTime = 0;
  private nitroLeft = 0;
  nitroUsed = false;
  finished = false;
  private startS: number;
  private trapEntry = -1;

  constructor(readonly v: Vehicle, readonly track: Track, readonly distance: number) {
    this.startS = track.def.startS;
    v.nitro = 1;
  }

  get nitroBurning(): boolean { return this.nitroLeft > 0; }
  get shiftLight(): boolean { return this.staged ? this.inGreen : this.v.gearbox.rpmNorm >= D.shiftLightRpm; }
  get inGreen(): boolean { return this.rpm >= D.launchGreenLow && this.rpm <= D.launchGreenHigh; }

  /** Filter the player's input before the vehicle step. `go` = the race has started. */
  input(inp: VehicleInput, go: boolean, dt: number): { inp: VehicleInput; events: DragEvent[] } {
    const ev: DragEvent[] = [];
    const v = this.v;
    if (!go) {
      // staged: revs follow the throttle, the car is held on the line
      this.rpm += (inp.throttle > 0.5 ? D.revRiseRate : -D.revFallRate) * dt;
      this.rpm = Math.max(0, Math.min(D.revLimit, this.rpm));
      v.powerMul = 0;
      v.launchMul = 0;
      return { inp: { ...inp, nitro: false, shiftUp: false, shiftDown: false, handbrake: false, steer: 0 }, events: ev };
    }
    if (this.staged) {
      this.staged = false;
      this.t = 0;
      const r: LaunchRating = this.inGreen ? 'perfect' : this.rpm > D.launchGreenHigh ? 'wheelspin' : this.rpm >= D.launchGreenLow - 0.17 ? 'good' : 'bogged';
      this.stats.launch = r;
      this.launchTimer = D.launchBoostTime;
      v.launchMul = r === 'perfect' ? D.launchBoost : r === 'good' ? 1 : D.badLaunchMul;
      v.powerMul = 1;
      ev.push({ type: 'launch', rating: r });
    } else this.t += dt * 1000;
    if (this.launchTimer > 0) { this.launchTimer -= dt; if (this.launchTimer <= 0) v.launchMul = 1; }
    if (this.bonusTimer > 0) { this.bonusTimer -= dt; if (this.bonusTimer <= 0) this.bonus = 0; }
    v.powerMul = (1 + this.bonus) * (this.nitroLeft > 0 ? D.nitroPowerMul : 1);
    // timed nitro: one shot, fixed duration, can't be feathered
    let nitro = false;
    if (!this.nitroUsed && inp.nitro && !this.finished) { this.nitroUsed = true; this.nitroLeft = D.nitroDurationSec; ev.push({ type: 'nitro' }); }
    if (this.nitroLeft > 0) { nitro = true; this.nitroLeft -= dt; v.nitro = Math.max(0.01, this.nitroLeft / D.nitroDurationSec); if (this.nitroLeft <= 0) v.nitro = 0; }
    // shift rating from the revs just before the shift
    const rpm = v.gearbox.rpmNorm;
    this.limiterTime = rpm >= D.limiterRpm ? this.limiterTime + dt : 0;
    if (inp.shiftUp && v.gearbox.gear < v.phys.gearTop.length - 1 && v.gearbox.shiftTimer <= 0) {
      const late = this.limiterTime > D.limiterLateTime || rpm > D.perfectShiftHigh + 0.03;
      const r: ShiftRating = late ? 'late' : rpm >= D.perfectShiftLow ? 'perfect' : rpm >= D.goodShiftLow ? 'good' : 'early';
      this.stats.shifts++;
      if (r === 'perfect') this.stats.perfectShifts++;
      this.bonus = r === 'perfect' ? D.perfectShiftBonus : r === 'good' ? D.goodShiftBonus : 0;
      this.bonusTimer = D.shiftBonusTime;
      this.pendingShift = r;
      ev.push({ type: 'shift', rating: r });
    }
    return { inp: { ...inp, nitro, handbrake: false }, events: ev };
  }

  private pendingShift: ShiftRating | null = null;

  /** After the vehicle step: apply shift timing effects and track stats. */
  post(): DragEvent[] {
    const v = this.v;
    const ev: DragEvent[] = [];
    if (this.pendingShift && v.gearbox.shifted === 1) {
      if (this.pendingShift === 'perfect') v.gearbox.shiftTimer = 0;
      else if (this.pendingShift === 'late') v.gearbox.shiftTimer += D.lateShiftPenalty;
    }
    this.pendingShift = null;
    if (this.staged || this.finished) return ev;
    const sp = Math.abs(v.forwardSpeed);
    if (this.leftAt < 0 && sp > D.leaveSpeed) { this.leftAt = this.t; this.stats.reactionMs = Math.round(this.t); }
    if (!this.stats.zeroTo100Ms && this.leftAt >= 0 && sp >= fromKmh(D.zeroToKmh)) this.stats.zeroTo100Ms = Math.round(this.t - this.leftAt);
    const d = v.lastProjS - this.startS;
    if (this.trapEntry < 0 && d >= this.distance - D.trapLengthM) this.trapEntry = this.t;
    if (d >= this.distance) {
      this.finished = true;
      this.stats.trapKmh = Math.round(toKmh(sp) * 10) / 10;
      this.stats.etMs = Math.round(this.t - Math.max(0, this.leftAt));
      ev.push({ type: 'finish', stats: { ...this.stats } });
    }
    return ev;
  }

  /** Scripted driver for bots / autopilot: rev in the green, shift at the perfect point, fire nitro mid-run. */
  autoInput(go: boolean): VehicleInput {
    const v = this.v;
    if (!go) return { throttle: this.rpm < D.botTargetRpm ? 1 : 0, brake: 0, steer: 0, handbrake: false, nitro: false };
    const shift = v.gearbox.rpmNorm >= D.botShiftRpm && v.gearbox.shiftTimer <= 0;
    return { throttle: 1, brake: 0, steer: 0, handbrake: false, nitro: v.gearbox.gear >= D.botNitroGear, shiftUp: shift };
  }
}
