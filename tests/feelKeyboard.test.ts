// DRIVING FEEL CHECK: keyboard steering. Arrow keys are all-or-nothing, so the game ramps them (KeySteer) and the car
// sheds rotation the moment the key is let go. These checks drive exactly what the game feeds the car from the keyboard.
// Before: a 0.1 s tap turned the car 3.3-4.3 degrees and a 0.2 s tap 10-15 degrees, with about two thirds of that
// turn happening AFTER the key was released (the car "kept turning on its own"), so small corrections on a straight
// became a weave. A raw key fed straight to the car fails the first two checks.
import { describe, it, expect } from 'vitest';
import { wrapAngle } from '../shared/math';
import { KeySteer } from '../shared/sim/keySteer';
import { DT, setup, step } from './simHelpers';

const GO = { throttle: 1, brake: 0, steer: 0, handbrake: false, nitro: false };
const DEG = 57.2958;

/** On the drag strip at `kmh`, hold the right arrow for `tapMs`, let go, and measure the heading. */
async function tap(car: string, kmh: number, tapMs: number): Promise<{ total: number; atRelease: number; later: number; peakSteer: number }> {
  const { pw, v } = await setup('drag_strip', car);
  for (let n = 0; v.speed * 3.6 < kmh && n < 120 * 40; n++) step(pw, v, GO);
  const keys = new KeySteer();
  const yaw0 = v.yaw;
  let atRelease = 0, settled = 0, peakSteer = 0;
  const hold = Math.round(tapMs / 1000 / DT);
  for (let i = 0; i < hold + 1.4 / DT; i++) {
    const steer = keys.update(i < hold ? 1 : 0, v.speed, DT);
    step(pw, v, { ...GO, throttle: v.speed * 3.6 < kmh ? 1 : 0.3, steer });
    peakSteer = Math.max(peakSteer, Math.abs(v.steerInput));
    if (i === hold - 1) atRelease = Math.abs(wrapAngle(v.yaw - yaw0));
    if (i === hold + Math.round(0.4 / DT)) settled = Math.abs(wrapAngle(v.yaw - yaw0));
  }
  const total = Math.abs(wrapAngle(v.yaw - yaw0));
  pw.dispose();
  return { total: total * DEG, atRelease: atRelease * DEG, later: Math.abs(total - settled) * DEG, peakSteer };
}

describe('driving feel: keyboard steering', () => {
  it('the key shaper: a tap is a small input, a held key reaches full lock, letting go re-centres at once', () => {
    for (const speed of [10, 40, 80]) {
      const k = new KeySteer();
      let t = 0;
      for (; t < 0.1; t += DT) k.update(1, speed, DT);
      expect(k.value).toBeLessThan(0.25); // 0.1 s tap
      for (; t < 0.5; t += DT) k.update(1, speed, DT);
      expect(k.value).toBe(1); // held: full steering within half a second at any speed
      for (let r = 0; r < 0.08; r += DT) k.update(0, speed, DT);
      expect(k.value).toBe(0); // released: centred in under 0.1 s
      for (let r = 0; r < 0.5; r += DT) k.update(-1, speed, DT);
      for (let r = 0; r < 0.1; r += DT) k.update(1, speed, DT);
      expect(k.value).toBeGreaterThan(0); // opposite key: through the centre within 0.1 s
    }
  });

  it('a tap makes a small correction and the car stops turning when the key is released', async () => {
    for (const car of ['huayra', 'chiron']) {
      for (const kmh of [60, 120, 180, 250]) {
        const short = await tap(car, kmh, 100);
        const long = await tap(car, kmh, 200);
        console.log(`[feel] ${car} ${kmh} km/h: 0.1 s tap turns ${short.total.toFixed(2)} deg, 0.2 s tap ${long.total.toFixed(2)} deg (${(long.total - long.atRelease).toFixed(2)} deg of it after release), drift 0.4-1.4 s after release ${long.later.toFixed(2)} deg`);
        expect(short.total).toBeLessThan(1.5);
        expect(long.total).toBeLessThan(8);
        expect(long.total - long.atRelease).toBeLessThan(3); // carry-on after letting go
        expect(long.later).toBeLessThan(0.3); // and then the heading stays put
      }
    }
  }, 120000);

  it('a held key still gives full steering quickly, so corners are not blunted', async () => {
    for (const kmh of [60, 180]) {
      const r = await tap('huayra', kmh, 500);
      expect(r.peakSteer).toBeGreaterThan(0.95);
    }
  }, 60000);

  it('hands off the steering, the car runs dead straight from the grid on every track (slopes and banking included)', async () => {
    for (const track of ['proving_grounds', 'night_city', 'coastal_highway', 'mountain_pass', 'drag_strip']) {
      for (const slot of [0, 1, 3]) {
        const { pw, v } = await setup(track, 'huayra', slot);
        const yaw0 = v.yaw;
        let maxYawRate = 0, maxSlide = 0;
        for (let i = 0; i < 3 / DT; i++) {
          step(pw, v, GO);
          maxYawRate = Math.max(maxYawRate, Math.abs(v.body.angvel().y));
          if (v.speed > 3) maxSlide = Math.max(maxSlide, Math.abs(v.drift.angle));
        }
        expect(Math.abs(wrapAngle(v.yaw - yaw0)) * DEG).toBeLessThan(0.2);
        expect(maxYawRate).toBeLessThan(0.02);
        expect(maxSlide * DEG).toBeLessThan(0.5);
        pw.dispose();
      }
    }
  }, 120000);

  it('drift only while the drift key (X) is held: full steering alone never slides, and letting go of X ends the drift', async () => {
    for (const car of ['huayra', 'chiron']) {
      for (const kmh of [120, 200]) {
        for (const x of [false, true]) {
          const { pw, v } = await setup('drag_strip', car);
          for (let n = 0; v.speed * 3.6 < kmh && n < 120 * 40; n++) step(pw, v, GO);
          const keys = new KeySteer();
          const hold = 0.6;
          let slideHeld = 0, driftHeld = 0, driftLate = 0, slideLate = 0;
          for (let i = 0; i < 1.4 / DT; i++) {
            const t = i * DT;
            step(pw, v, { ...GO, steer: keys.update(t < hold ? 1 : 0, v.speed, DT), handbrake: x && t < hold });
            expect(v.lastImpact, 'the check must finish before the car reaches a wall').toBe(0);
            if (t < hold) { slideHeld = Math.max(slideHeld, Math.abs(v.drift.angle)); if (v.drift.active) driftHeld += DT; }
            else if (t > hold + 0.9) { slideLate = Math.max(slideLate, Math.abs(v.drift.angle)); if (v.drift.active) driftLate += DT; }
          }
          console.log(`[feel] ${car} ${kmh} km/h ${x ? 'X + steer' : 'steer only'}: slide ${(slideHeld * DEG).toFixed(1)} deg, drifting ${driftHeld.toFixed(2)} s; from 0.9 s after release: slide ${(slideLate * DEG).toFixed(1)} deg, drifting ${driftLate.toFixed(2)} s`);
          if (x) { expect(driftHeld).toBeGreaterThan(0.3); expect(slideHeld * DEG).toBeGreaterThan(20); } // X does drift
          else { expect(driftHeld).toBe(0); expect(slideHeld * DEG).toBeLessThan(5); } // no X, no slide
          expect(driftLate).toBe(0); // released: the drift is over
          expect(slideLate * DEG).toBeLessThan(5);
          pw.dispose();
        }
      }
    }
  }, 120000);
});
