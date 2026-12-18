// Racing-line follower used for AI opponents, autopilot and driving-feel tests.
import { BOT } from '../config/bots';
import { V3, clamp, cross, dot, norm, sub, v3, wrapAngle } from '../math';
import { Track } from '../tracks/track';
import type { VehicleInput } from './vehicle';

export interface BotView {
  position: V3;
  forward: V3;
  speed: number;
  forwardSpeed: number;
  steerMax: number; // current max steering angle (rad) for full input
  trackHint: number;
}

const curvatureCache = new Map<string, Float32Array>();
function curvatureOf(track: Track): Float32Array {
  let c = curvatureCache.get(track.def.id);
  if (c) return c;
  const s = track.samples;
  const n = s.length;
  c = new Float32Array(n);
  const k = BOT.curvatureSpan;
  for (let i = 0; i < n; i++) {
    const a = s[track.closed ? (i - k + n) % n : Math.max(0, i - k)];
    const b = s[track.closed ? (i + k) % n : Math.min(n - 1, i + k)];
    const ang = Math.abs(wrapAngle(Math.atan2(b.t.x, b.t.z) - Math.atan2(a.t.x, a.t.z)));
    const d = Math.max(1, b.s - a.s + (b.s < a.s ? track.length : 0));
    c[i] = ang / d;
  }
  curvatureCache.set(track.def.id, c);
  return c;
}

export interface BotOptions { skill: number; laneOffset: number; seed?: number }

export class BotDriver {
  readonly track: Track;
  skill: number;
  laneOffset: number;
  private hint = -1;
  private stuckT = 0;
  private reverseT = 0;
  targetSpeed = 0;
  lastS = 0;

  constructor(track: Track, opts: BotOptions) {
    this.track = track;
    this.skill = clamp(opts.skill, 0, 1);
    this.laneOffset = opts.laneOffset;
  }

  update(view: BotView, dt: number): VehicleInput {
    const t = this.track;
    const proj = t.project(view.position, this.hint >= 0 ? this.hint : view.trackHint);
    this.hint = proj.idx;
    this.lastS = proj.s;
    const speed = view.speed;
    const look = BOT.lookAheadBase + speed * BOT.lookAheadPerSpeed;
    const curv = curvatureOf(t);
    // racing line: drift toward the inside of upcoming curves
    const aheadIdx = this.idxAt(proj.s + look * 1.5);
    const f0 = t.frameAt(proj.s + look);
    const f1 = t.frameAt(proj.s + look + 10);
    const turn = wrapAngle(Math.atan2(f1.t.x, f1.t.z) - Math.atan2(f0.t.x, f0.t.z)); // + = turning left
    const inside = clamp(turn * BOT.insideBias, -1, 1) * f0.w * 0.45;
    const lane = clamp(this.laneOffset * (1 - Math.min(1, curv[aheadIdx] * 40)), -f0.w * 0.6, f0.w * 0.6);
    // right vector points right; inside of a left turn is -right
    const off = -inside + lane;
    const target = { x: f0.p.x + f0.r.x * off, y: f0.p.y, z: f0.p.z + f0.r.z * off };
    const to = sub(target, view.position);
    const fwd = view.forward;
    const right = norm(cross(fwd, v3(0, 1, 0)));
    const ang = Math.atan2(dot(to, right), dot(to, fwd));
    let steer = clamp((ang / Math.max(0.05, view.steerMax)) * BOT.steerGain, -1, 1);

    // speed planning from curvature ahead
    const latAcc = BOT.lateralAccel * (0.82 + 0.18 * this.skill);
    const brakeDist = (speed * speed) / (2 * BOT.brakeDecel) + 30;
    let vMax = 200;
    for (let d = 0; d < brakeDist; d += 4) {
      const i = this.idxAt(proj.s + d);
      const k = Math.max(curv[i], 1e-4);
      const vCorner = Math.sqrt(latAcc / k);
      const vNow = Math.sqrt(vCorner * vCorner + 2 * BOT.brakeDecel * Math.max(0, d - 6));
      if (vNow < vMax) vMax = vNow;
    }
    this.targetSpeed = vMax;
    let throttle = 0, brake = 0;
    if (speed < vMax * 0.98) throttle = clamp((vMax - speed) / 4 + 0.4, 0, 1);
    else if (speed > vMax * 1.04) brake = clamp((speed - vMax) / 6, 0.2, 1);
    else throttle = 0.3;
    // straighten the car when far off the line or pointing the wrong way
    const headingErr = wrapAngle(Math.atan2(proj.idx >= 0 ? t.samples[proj.idx].t.x : 0, t.samples[proj.idx].t.z) - Math.atan2(fwd.x, fwd.z));
    if (Math.abs(headingErr) > 1.6 && speed < 8) steer = clamp(-headingErr, -1, 1);

    // stuck recovery: reverse briefly
    if (this.reverseT > 0) {
      this.reverseT -= dt;
      return { throttle: 0, brake: 1, steer: -steer, handbrake: false, nitro: false };
    }
    if (throttle > 0.5 && speed < 1.2) this.stuckT += dt; else this.stuckT = 0;
    if (this.stuckT > BOT.stuckTime) { this.stuckT = 0; this.reverseT = BOT.reverseTime; }

    const straight = curv[aheadIdx] < BOT.nitroCurvature && Math.abs(steer) < 0.15;
    return { throttle, brake, steer, handbrake: false, nitro: straight && this.skill > 0.3 && speed > 25 };
  }

  private idxAt(s: number): number {
    const t = this.track;
    const n = t.samples.length;
    const step = t.length / (t.closed ? n : n - 1);
    let i = Math.round(s / step);
    if (t.closed) i = ((i % n) + n) % n; else i = clamp(i, 0, n - 1);
    return i;
  }
}
