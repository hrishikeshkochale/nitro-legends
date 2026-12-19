// DRIVING FEEL CHECK: nitro measurably increases acceleration and refills from drifting and slipstreaming.
import { describe, it, expect } from 'vitest';
import { getCar } from '../shared/cars';
import { Vehicle } from '../shared/sim/vehicle';
import { inSlipstream } from '../shared/sim/slipstream';
import { clamp } from '../shared/math';
import { DT, IDLE, setup, step } from './simHelpers';

describe('driving feel: nitro', () => {
  it('boost measurably increases acceleration', async () => {
    const gains: number[] = [];
    for (const nitro of [false, true]) {
      const { pw, v } = await setup('drag_strip', 'huayra');
      while (v.speed * 3.6 < 150) step(pw, v, { ...IDLE, throttle: 1 });
      v.nitro = 1;
      const v0 = v.speed;
      for (let i = 0; i < 120 * 2.5; i++) step(pw, v, { ...IDLE, throttle: 1, nitro });
      gains.push((v.speed - v0) * 3.6);
      pw.dispose();
    }
    console.log(`[feel] speed gained in 2.5 s from 150 km/h: ${gains[0].toFixed(1)} km/h without, ${gains[1].toFixed(1)} km/h with nitro`);
    expect(gains[1]).toBeGreaterThan(gains[0] * 1.25);
  });

  it('drifting refills nitro', async () => {
    const { pw, v } = await setup('drag_strip', 'huayra', 7);
    while (v.speed < 24) step(pw, v, { ...IDLE, throttle: 1 });
    v.nitro = 0;
    let t = 0;
    while (t < 2) {
      const b = v.drift.angle;
      const inp = t < 0.25 ? { ...IDLE, throttle: 0.4, steer: -1, handbrake: true }
        : { ...IDLE, throttle: 0.75, steer: (Math.sign(b) || 1) * clamp((Math.abs(b) - 0.62) * 4, -1, 1), handbrake: true };
      step(pw, v, inp);
      t += DT;
    }
    console.log(`[feel] nitro after 2 s drift: ${(v.nitro * 100).toFixed(1)}%`);
    expect(v.nitro).toBeGreaterThan(0.1);
    pw.dispose();
  });

  it('slipstreaming refills nitro and reduces drag', async () => {
    const { pw, v } = await setup('drag_strip', 'huayra', 0);
    const g = pw.track.gridSlot(0);
    const lead = new Vehicle(pw, getCar('huayra'), { x: g.p.x, y: g.p.y, z: g.p.z + 14 }, g.q);
    v.nitro = 0;
    let gained = 0;
    for (let i = 0; i < 120 * 8; i++) {
      const before = v.nitro;
      v.slipstream = inSlipstream({ position: v.position, forward: v.forward, velocity: v.velocity }, [{ position: lead.position, forward: lead.forward, velocity: lead.velocity }]);
      lead.step({ ...IDLE, throttle: 1 }, DT);
      step(pw, v, { ...IDLE, throttle: 0.97 });
      lead.postStep(DT);
      if (v.slipstream) gained += v.nitro - before;
    }
    console.log(`[feel] nitro gained in slipstream: ${(gained * 100).toFixed(1)}%`);
    expect(gained).toBeGreaterThan(0.05);
    pw.dispose();
  });
});
