// DRIVING FEEL CHECK: normal driving stays under control. A keyboard-style driver (digital steering, full throttle
// except when braking, never the handbrake) must not drop into drift mode by accident, spin, or slide past
// 20 degrees in corners unless it just hit a wall.
import { describe, it, expect } from 'vitest';
import { BotDriver } from '../shared/sim/botDriver';
import { DT, setup, step } from './simHelpers';

async function drive(track: string, car: string, seconds: number): Promise<{ drift: number; spin: number; maxDeg: number }> {
  const { pw, v } = await setup(track, car);
  const bot = new BotDriver(pw.track, { skill: 1, laneOffset: 0 });
  let drift = 0, spin = 0, maxDeg = 0, sinceWall = 99;
  for (let t = 0; t < seconds; t += DT) {
    const b = bot.update(v.botView(), DT);
    step(pw, v, { ...b, steer: Math.abs(b.steer) > 0.25 ? Math.sign(b.steer) : 0, throttle: b.brake > 0.1 ? 0 : 1, handbrake: false });
    sinceWall = v.lastImpact > 0 ? 0 : sinceWall + DT;
    const deg = Math.abs(v.drift.angle) * 57.2958;
    if (v.drift.active) drift += DT;
    if (deg > 57 && sinceWall > 1) spin += DT;
    if (sinceWall > 1) maxDeg = Math.max(maxDeg, deg);
  }
  pw.dispose();
  return { drift, spin, maxDeg };
}

describe('driving feel: stability', () => {
  it('keyboard driving does not start drifts by accident or spin out', async () => {
    for (const track of ['night_city', 'coastal_highway', 'mountain_pass']) {
      for (const car of ['huayra', 'chiron']) {
        const r = await drive(track, car, 40);
        console.log(`[feel] ${track} ${car}: accidental drift ${r.drift.toFixed(1)} s, spin ${r.spin.toFixed(1)} s, max slide ${r.maxDeg.toFixed(0)} deg`);
        expect(r.spin).toBe(0);
        expect(r.maxDeg).toBeLessThan(20); // corners are taken on grip, not sideways
        expect(r.drift).toBeLessThan(track === 'mountain_pass' ? 5 : 1);
      }
    }
  }, 120000);
});
