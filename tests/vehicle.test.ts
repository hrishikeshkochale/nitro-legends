import { describe, it, expect } from 'vitest';
import { setup, step, IDLE } from './simHelpers';
import { toKmh } from '../shared/math';

describe('vehicle basics', () => {
  it('settles on its suspension without drifting or sinking', async () => {
    const { pw, v } = await setup('proving_grounds', 'huayra');
    const p0 = v.position;
    for (let i = 0; i < 240; i++) step(pw, v, IDLE);
    expect(v.grounded).toBe(4);
    expect(v.speed).toBeLessThan(0.05);
    expect(Math.abs(v.position.x - p0.x) + Math.abs(v.position.z - p0.z)).toBeLessThan(0.05);
    expect(v.up.y).toBeGreaterThan(0.999);
    pw.dispose();
  });

  it('accelerates 0-100 km/h in a hypercar-like time and brakes hard', async () => {
    const { pw, v } = await setup('drag_strip', 'huayra');
    let t = 0;
    while (toKmh(v.speed) < 100 && t < 10) { step(pw, v, { ...IDLE, throttle: 1 }); t += 1 / 120; }
    expect(t).toBeGreaterThan(2.0);
    expect(t).toBeLessThan(3.6);
    while (toKmh(v.speed) < 200) step(pw, v, { ...IDLE, throttle: 1 });
    let d = 0; const z0 = v.position.z;
    while (v.speed > 1) { step(pw, v, { ...IDLE, brake: 1 }); d = v.position.z - z0; }
    expect(d).toBeLessThan(130); // 200-0 km/h in under 130 m
    expect(Math.abs(v.position.x - 0)).toBeLessThan(15);
    pw.dispose();
  });

  it('turns in the commanded direction (steer right -> heading right)', async () => {
    const { pw, v } = await setup('drag_strip', 'huayra', 3);
    for (let i = 0; i < 240; i++) step(pw, v, { ...IDLE, throttle: 0.6 });
    const yaw0 = v.yaw;
    for (let i = 0; i < 60; i++) step(pw, v, { ...IDLE, throttle: 0.4, steer: 1 });
    expect(v.yaw).toBeLessThan(yaw0 - 0.05); // right turn = negative yaw (forward +Z, left +X)
    pw.dispose();
  });
});
