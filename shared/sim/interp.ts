// Snapshot interpolation for remote cars: buffered playback clock, Hermite position, slerp rotation,
// bounded extrapolation and visual error smoothing. Pure math, shared by client and tests.
import { NET } from '../config';
import { clamp, dist, Q4, slerp, V3 } from '../math';
import { CarSnap, SNAP_FLAGS } from './protocol';

export interface Pose { p: V3; q: Q4; v: V3 }

function hermite(p0: number, v0: number, p1: number, v1: number, t: number, dt: number): number {
  const t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * p0 + (t3 - 2 * t2 + t) * dt * v0 + (-2 * t3 + 3 * t2) * p1 + (t3 - t2) * dt * v1;
}
function hermiteD(p0: number, v0: number, p1: number, v1: number, t: number, dt: number): number {
  const t2 = t * t;
  return ((6 * t2 - 6 * t) * p0 + (3 * t2 - 4 * t + 1) * dt * v0 + (-6 * t2 + 6 * t) * p1 + (3 * t2 - 2 * t) * dt * v1) / dt;
}

export class SnapshotBuffer {
  readonly snaps: CarSnap[] = [];
  transit: number | null = null; // ms, smoothed (arrival - send time)
  jitter = 0;
  playT: number | null = null; // playback time in the sender clock
  private lastNow = 0;
  latest: CarSnap | null = null;

  /** Add a snapshot that arrived at `arrival` (server clock, ms). */
  push(s: CarSnap, arrival: number): void {
    const tr = arrival - s.t;
    if (this.transit === null) this.transit = tr;
    else {
      const dev = tr - this.transit;
      this.transit += dev * (dev < 0 ? NET.transitDropSmoothing : NET.transitSmoothing);
      this.jitter += (Math.min(Math.abs(dev), NET.maxJitterDelayMs) - this.jitter) * NET.jitterSmoothing;
    }
    const arr = this.snaps;
    if (arr.length && s.t <= arr[arr.length - 1].t) {
      if (arr.some((x) => x.t === s.t)) return; // duplicate
      let i = arr.length - 1;
      while (i > 0 && arr[i - 1].t > s.t) i--;
      if (i === 0 && arr[0].t > s.t && arr.length >= NET.snapBufferSize) return; // too old
      arr.splice(i, 0, s);
    } else arr.push(s);
    if (!this.latest || s.t >= this.latest.t) this.latest = s;
    while (arr.length > NET.snapBufferSize) arr.shift();
  }

  /** Target delay behind the sender: transit + base buffer + jitter allowance. */
  get delay(): number {
    return (this.transit ?? 0) + NET.interpDelayMs + Math.min(NET.maxJitterDelayMs, this.jitter * NET.jitterDelayMul);
  }

  /** Advance the playback clock towards (now - delay) without sudden jumps. Returns playback time. */
  advance(now: number): number {
    const target = now - this.delay;
    if (this.playT === null || Math.abs(target - this.playT) > NET.playbackSnapMs) {
      this.playT = target;
    } else {
      const dt = Math.max(0, now - this.lastNow);
      const rate = 1 + clamp((target - this.playT) * NET.playbackGain, -NET.playbackRateLimit, NET.playbackRateLimit);
      this.playT += dt * rate;
    }
    this.lastNow = now;
    return this.playT;
  }

  /** Pose at playback time t (sender clock). Returns null when no data. */
  sample(t: number, out: Pose): CarSnap | null {
    const a = this.snaps;
    if (!a.length) return null;
    if (t <= a[0].t || a.length === 1) { copyPose(a[0], out); return a[0]; }
    let i = a.length - 1;
    while (i > 0 && a[i - 1].t > t) i--;
    if (t >= a[a.length - 1].t) {
      const s = a[a.length - 1];
      const ex = Math.min(t - s.t, NET.maxExtrapolateMs) / 1000;
      out.p.x = s.p.x + s.v.x * ex; out.p.y = s.p.y + s.v.y * ex; out.p.z = s.p.z + s.v.z * ex;
      out.q = s.q; out.v = s.v;
      return s;
    }
    const s0 = a[i - 1], s1 = a[i];
    const span = s1.t - s0.t;
    const u = clamp((t - s0.t) / span, 0, 1);
    if (s1.flags & SNAP_FLAGS.reset && dist(s0.p, s1.p) > NET.remoteSnapDistance) { copyPose(u < 1 ? s0 : s1, out); return s0; }
    const dt = span / 1000;
    if (span > NET.hermiteMaxGapMs) {
      out.p.x = s0.p.x + (s1.p.x - s0.p.x) * u; out.p.y = s0.p.y + (s1.p.y - s0.p.y) * u; out.p.z = s0.p.z + (s1.p.z - s0.p.z) * u;
      out.v = s1.v;
    } else {
      out.p.x = hermite(s0.p.x, s0.v.x, s1.p.x, s1.v.x, u, dt);
      out.p.y = hermite(s0.p.y, s0.v.y, s1.p.y, s1.v.y, u, dt);
      out.p.z = hermite(s0.p.z, s0.v.z, s1.p.z, s1.v.z, u, dt);
      out.v = {
        x: hermiteD(s0.p.x, s0.v.x, s1.p.x, s1.v.x, u, dt),
        y: hermiteD(s0.p.y, s0.v.y, s1.p.y, s1.v.y, u, dt),
        z: hermiteD(s0.p.z, s0.v.z, s1.p.z, s1.v.z, u, dt),
      };
    }
    out.q = slerp(s0.q, s1.q, u);
    return u < 0.5 ? s0 : s1;
  }

  clear(): void { this.snaps.length = 0; this.latest = null; this.playT = null; }
}

function copyPose(s: CarSnap, out: Pose): void {
  out.p.x = s.p.x; out.p.y = s.p.y; out.p.z = s.p.z; out.q = s.q; out.v = s.v;
}

/**
 * Remote car playback: buffer + error smoothing. When the interpolated target suddenly moves (late data
 * replacing an extrapolation), the rendered pose eases into it instead of popping.
 */
export class RemoteTrack {
  readonly buf = new SnapshotBuffer();
  readonly pose: Pose = { p: { x: 0, y: 0, z: 0 }, q: { x: 0, y: 0, z: 0, w: 1 }, v: { x: 0, y: 0, z: 0 } };
  private target: Pose = { p: { x: 0, y: 0, z: 0 }, q: { x: 0, y: 0, z: 0, w: 1 }, v: { x: 0, y: 0, z: 0 } };
  private err: V3 = { x: 0, y: 0, z: 0 };
  private prevTarget: V3 | null = null;
  private lastNow = 0;
  current: CarSnap | null = null;

  /** Update for render time `now` (server clock ms). Returns false when there is no data yet. */
  update(now: number): boolean {
    const t = this.buf.advance(now);
    const prevT = this.prevTarget ? { ...this.target.p } : null;
    const s = this.buf.sample(t, this.target);
    if (!s) return false;
    this.current = s;
    const dtS = this.lastNow ? clamp((now - this.lastNow) / 1000, 0, 0.1) : 0;
    this.lastNow = now;
    if (prevT && dtS > 0) {
      // Expected motion this frame is v*dt; any extra displacement of the target is a correction.
      const ex = this.target.p.x - prevT.x - this.target.v.x * dtS;
      const ey = this.target.p.y - prevT.y - this.target.v.y * dtS;
      const ez = this.target.p.z - prevT.z - this.target.v.z * dtS;
      const big = Math.hypot(ex, ey, ez) > NET.remoteSnapDistance;
      if (big) this.err = { x: 0, y: 0, z: 0 };
      else { this.err.x -= ex; this.err.y -= ey; this.err.z -= ez; }
      const k = Math.exp(-NET.smoothCorrectionRate * dtS);
      this.err.x *= k; this.err.y *= k; this.err.z *= k;
    }
    this.prevTarget = this.target.p;
    this.pose.p.x = this.target.p.x + this.err.x;
    this.pose.p.y = this.target.p.y + this.err.y;
    this.pose.p.z = this.target.p.z + this.err.z;
    this.pose.q = this.target.q;
    this.pose.v = this.target.v;
    return true;
  }
}
