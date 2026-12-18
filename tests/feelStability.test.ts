// DRIVING FEEL CHECK: normal driving stays on grip. A human-like keyboard driver (digital steering, 0.18 s reaction
// delay, full throttle except when braking late, never the handbrake) must not drop into drift mode by accident,
// must not slide past 20 degrees in corners, and must not be smoking its tyres most of the time.
import { describe, it, expect } from 'vitest';
import { BotDriver } from '../shared/sim/botDriver';
import type { VehicleInput } from '../shared/sim/vehicle';
import { DT, setup, step } from './simHelpers';

const DELAY_STEPS = Math.round(0.18 / DT);

async function drive(track: string, car: string, seconds: number): Promise<{ drift: number; maxDeg: number; smoke: number }> {
  const { pw, v } = await setup(track, car);
  const bot = new BotDriver(pw.track, { skill: 1, laneOffset: 0 });
  const queue: VehicleInput[] = [];
  let drift = 0, maxDeg = 0, smoke = 0, sinceWall = 99;
  for (let t = 0; t < seconds; t += DT) {
    const b = bot.update(v.botView(), DT);
    const late = b.brake > 0.5;
    queue.push({ ...b, steer: Math.abs(b.steer) > 0.3 ? Math.sign(b.steer) : 0, throttle: late ? 0 : 1, brake: late ? 1 : 0, handbrake: false });
    step(pw, v, queue.length > DELAY_STEPS ? queue.shift()! : { ...b, steer: 0 });
    sinceWall = v.lastImpact > 0 ? 0 : sinceWall + DT;
    if (v.drift.active) drift += DT;
    if (sinceWall > 1 && v.speed > 8) maxDeg = Math.max(maxDeg, Math.abs(v.drift.angle) * 57.2958);
    if (v.speed > 8 && v.wheels.some((w) => w.contact && w.skid >= 0.22)) smoke += DT;
  }
  pw.dispose();
  return { drift, maxDeg, smoke: smoke / seconds };
}

describe('driving feel: stability', () => {
  it('human-like keyboard driving corners on grip: no accidental drifts, small slides, little tyre smoke', async () => {
    for (const track of ['night_city', 'coastal_highway', 'mountain_pass']) {
      for (const car of ['huayra', 'chiron']) {
        const r = await drive(track, car, 40);
        console.log(`[feel] ${track} ${car}: accidental drift ${r.drift.toFixed(1)} s, max slide ${r.maxDeg.toFixed(0)} deg, tyre smoke ${(r.smoke * 100).toFixed(0)}% of the time`);
        expect(r.drift).toBe(0);
        expect(r.maxDeg).toBeLessThan(20);
        expect(r.smoke).toBeLessThan(0.3);
      }
    }
  }, 180000);
});
