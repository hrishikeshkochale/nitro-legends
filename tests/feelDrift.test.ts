// DRIVING FEEL CHECK: scripted handbrake + countersteer holds a 25-50 degree drift for 3 s on Mountain Pass,
// and RWD cars hold drifts more easily than AWD cars.
import { describe, it, expect } from 'vitest';
import { clamp, wrapAngle } from '../shared/math';
import { getTrack } from '../shared/tracks/track';
import { BotDriver } from '../shared/sim/botDriver';
import { DT, IDLE, setup, step } from './simHelpers';
import { Vehicle, VehicleInput } from '../shared/sim/vehicle';

interface DriftRun { best: number; total: number }

/** Arc lengths of the tightest corners (hairpins) on a track. */
function hairpins(trackId: string, count: number): number[] {
  const t = getTrack(trackId);
  const n = t.samples.length;
  const k = 8;
  const curv = t.samples.map((_, i) => {
    const a = t.samples[(i - k + n) % n].t, b = t.samples[(i + k) % n].t;
    return Math.abs(wrapAngle(Math.atan2(b.x, b.z) - Math.atan2(a.x, a.z)));
  });
  const picks: number[] = [];
  const order = curv.map((c, i) => [c, i] as const).sort((a, b) => b[0] - a[0]);
  for (const [, i] of order) {
    const s = t.samples[i].s;
    if (picks.every((p) => Math.abs(p - s) > 80)) picks.push(s);
    if (picks.length >= count) break;
  }
  return picks;
}

/** Scripted driver: handbrake flick into the corner, then countersteer feedback holding ~35 degrees. */
function driftScript(v: Vehicle, t: number, turnDir: number, open: boolean): VehicleInput {
  if (t < 0.25) return { ...IDLE, throttle: 0.4, steer: turnDir, handbrake: true };
  const b = v.drift.angle;
  const dir = Math.sign(b) || -turnDir;
  if (open) return { ...IDLE, throttle: 0.7, steer: dir * 0.35, handbrake: true };
  const err = Math.abs(b) - 0.62;
  return { ...IDLE, throttle: 0.75, steer: dir * clamp(err * 4, -1, 1), handbrake: true }; // the drift key stays held
}

async function driftAt(carId: string, apexS: number, open = false): Promise<DriftRun> {
  const { pw, v } = await setup('mountain_pass', carId);
  const t = pw.track;
  // teleport ~120 m before the apex and let the bot bring the car up to speed
  const startS = apexS - 120;
  const f = t.frameAt(startS);
  const yaw = Math.atan2(f.t.x, f.t.z);
  v.teleport({ x: f.p.x, y: f.p.y + 0.8, z: f.p.z }, { x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }, { x: f.t.x * 18, y: 0, z: f.t.z * 18 });
  const bot = new BotDriver(t, { skill: 1, laneOffset: 0 });
  let guard = 0;
  while (guard++ < 120 * 20) {
    const p = t.project(v.position, v.trackHint);
    let d = apexS - p.s; if (d < -t.length / 2) d += t.length;
    if (d < 28) break;
    step(pw, v, bot.update(v.botView(), DT));
  }
  const a = t.frameAt(apexS - 10), b = t.frameAt(apexS + 10);
  const turn = wrapAngle(Math.atan2(b.t.x, b.t.z) - Math.atan2(a.t.x, a.t.z));
  const turnDir = turn > 0 ? -1 : 1; // left turn -> steer left (-1)
  let tt = 0, inBand = 0, best = 0, total = 0;
  while (tt < 6) {
    step(pw, v, driftScript(v, tt, turnDir, open));
    tt += DT;
    const deg = Math.abs(v.drift.angle) * 57.2958;
    if (v.drift.active && deg >= 25 && deg <= 50) { inBand += DT; total += DT; best = Math.max(best, inBand); } else inBand = 0;
  }
  pw.dispose();
  return { best, total };
}

describe('driving feel: drift', () => {
  const corners = hairpins('mountain_pass', 4);

  it('handbrake + countersteer holds 25-50 degrees for at least 3 s on Mountain Pass', async () => {
    let best = 0;
    for (const s of corners) best = Math.max(best, (await driftAt('huayra', s)).best);
    console.log(`[feel] Mountain Pass best continuous drift in band: ${best.toFixed(2)} s`);
    expect(best).toBeGreaterThanOrEqual(3);
  });

  it('RWD cars hold drifts more easily than AWD cars', async () => {
    const pairs: [string, string][] = [['huayra', 'chiron'], ['dbs_superleggera', 'sf90'], ['laferrari', 'revuelto']];
    for (const [rwd, awd] of pairs) {
      let r = 0, a = 0;
      for (const s of corners) {
        r += (await driftAt(rwd, s, true)).total;
        a += (await driftAt(awd, s, true)).total;
      }
      console.log(`[feel] open-loop drift time in band: ${rwd} ${r.toFixed(2)} s vs ${awd} ${a.toFixed(2)} s`);
      expect(r).toBeGreaterThan(a);
    }
  });
});
