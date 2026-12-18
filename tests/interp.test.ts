import { describe, it, expect } from 'vitest';
import { RemoteTrack } from '../shared/sim/interp';
import { CarSnap, packSnap, unpackSnap, SNAP_FLAGS, makeRoomCode, normalizeRoomCode, isRoomCode } from '../shared/sim/protocol';
import { getTrack } from '../shared/tracks/track';
import { NET } from '../shared/config';
import { rng, V3, quatFromYaw } from '../shared/math';

const track = getTrack('night_city');

/** Ground-truth motion along the track with varying speed and lateral weave. */
function truth(tMs: number): { p: V3; v: V3 } {
  const at = (ms: number): V3 => {
    const t = ms / 1000;
    const s = 60 * t - 75 * Math.cos(t / 3) + 75; // speed 60 + 25 sin(t/3)
    const f = track.frameAt(track.def.startS + s);
    const lat = 3 * Math.sin(t / 1.7);
    return { x: f.p.x + f.r.x * lat, y: f.p.y + 0.4, z: f.p.z + f.r.z * lat };
  };
  const a = at(tMs - 1), b = at(tMs + 1);
  return { p: at(tMs), v: { x: (b.x - a.x) * 500, y: (b.y - a.y) * 500, z: (b.z - a.z) * 500 } };
}

function snapAt(t: number, flags = 0): CarSnap {
  const { p, v } = truth(t);
  return { t, p, v, q: quatFromYaw(Math.atan2(v.x, v.z)), steer: 0, rpm: 0.5, gear: 4, flags, drift: 0, score: 0, nitro: 0.5 };
}

function run(latencyMs: number, loss: number, jitterMs: number, seed: number) {
  const rand = rng(seed);
  const period = 1000 / NET.snapshotHz;
  const deliveries: { at: number; s: CarSnap }[] = [];
  let lost = 0;
  for (let t = 0; t < 30000; t += period) {
    if (rand() < loss) { lost++; continue; }
    // client -> server latency/2, server batches at 20 Hz, server -> client latency/2, plus jitter
    const atServer = t + latencyMs / 2 + rand() * jitterMs;
    const relay = Math.ceil(atServer / period) * period;
    deliveries.push({ at: relay + latencyMs / 2 + rand() * jitterMs, s: unpackSnap(packSnap(snapAt(t)))! });
  }
  deliveries.sort((a, b) => a.at - b.at);
  const rt = new RemoteTrack();
  const frame = 1000 / 60;
  let di = 0, prev: V3 | null = null, prevDisp: V3 | null = null;
  let maxJump = 0, maxJerk = 0, maxErr = 0;
  for (let now = 0; now < 30000; now += frame) {
    while (di < deliveries.length && deliveries[di].at <= now) { rt.buf.push(deliveries[di].s, deliveries[di].at); di++; }
    if (!rt.update(now)) continue;
    const p = { ...rt.pose.p };
    if (now > 3000) {
      const tr = truth(rt.buf.playT!).p;
      maxErr = Math.max(maxErr, Math.hypot(p.x - tr.x, p.y - tr.y, p.z - tr.z));
      if (prev) {
        const d = { x: p.x - prev.x, y: p.y - prev.y, z: p.z - prev.z };
        maxJump = Math.max(maxJump, Math.hypot(d.x, d.y, d.z));
        if (prevDisp) maxJerk = Math.max(maxJerk, Math.hypot(d.x - prevDisp.x, d.y - prevDisp.y, d.z - prevDisp.z));
        prevDisp = d;
      }
    }
    prev = p;
  }
  return { maxJump, maxJerk, maxErr, lost, delay: rt.buf.delay };
}

describe('remote car interpolation', () => {
  it('stays smooth under 150 ms latency, jitter and 2% packet loss', () => {
    for (const seed of [1, 2, 3]) {
      const r = run(150, 0.02, 25, seed);
      console.log(`seed ${seed}: maxJump ${r.maxJump.toFixed(3)} m, maxJerk ${r.maxJerk.toFixed(3)} m, maxErr ${r.maxErr.toFixed(3)} m, lost ${r.lost}, delay ${r.delay.toFixed(0)} ms`);
      expect(r.lost).toBeGreaterThan(0);
      expect(r.maxJump).toBeLessThan(NET.maxJumpPerFrame);
      expect(r.maxJerk).toBeLessThan(NET.maxFrameJerk);
      expect(r.maxErr).toBeLessThan(0.75);
    }
  });

  it('also copes with heavy loss (10%) without jumps', () => {
    const r = run(150, 0.1, 40, 9);
    expect(r.maxJump).toBeLessThan(NET.maxJumpPerFrame);
    expect(r.maxJerk).toBeLessThan(NET.maxFrameJerk * 2);
  });

  it('snaps instantly across a reset teleport', () => {
    const rt = new RemoteTrack();
    for (let i = 0; i < 10; i++) rt.buf.push(snapAt(i * 50), i * 50 + 100);
    const tele = snapAt(500, SNAP_FLAGS.reset);
    tele.p = { x: tele.p.x + 200, y: tele.p.y, z: tele.p.z };
    rt.buf.push(tele, 600);
    rt.buf.push({ ...tele, t: 550 }, 650);
    for (let now = 0; now < 1200; now += 16) rt.update(now);
    expect(Math.abs(rt.pose.p.x - tele.p.x)).toBeLessThan(25);
  });
});

describe('protocol', () => {
  it('packs and unpacks snapshots', () => {
    const s = snapAt(1234, SNAP_FLAGS.nitro | SNAP_FLAGS.drift);
    const u = unpackSnap(packSnap(s))!;
    expect(u.t).toBe(1234);
    expect(u.p.x).toBeCloseTo(s.p.x, 2);
    expect(u.flags).toBe(SNAP_FLAGS.nitro | SNAP_FLAGS.drift);
    expect(unpackSnap([1, 2, 'x'])).toBeNull();
    expect(unpackSnap(new Array(18).fill(NaN))).toBeNull();
  });
  it('makes valid room codes and normalizes input', () => {
    const r = rng(5);
    for (let i = 0; i < 50; i++) expect(isRoomCode(makeRoomCode(r))).toBe(true);
    expect(normalizeRoomCode(' ab-cd7x ')).toBe('ABCD7');
    expect(isRoomCode('ABCD')).toBe(false);
  });
});
