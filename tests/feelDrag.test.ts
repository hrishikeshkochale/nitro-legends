// DRIVING FEEL CHECK: every car reaches >= 95% of top speed on the drag strip, and higher-rated cars beat
// lower-rated cars in simulated drag races.
import { describe, it, expect } from 'vitest';
import { CARS } from '../shared/cars';
import { toKmh } from '../shared/math';
import { MODES } from '../shared/config';
import { DT, IDLE, setup, step } from './simHelpers';

interface DragResult { quarter: number; maxRatio: number }
const results = new Map<string, DragResult>();

async function run(carId: string): Promise<DragResult> {
  const cached = results.get(carId);
  if (cached) return cached;
  const { pw, v } = await setup('drag_strip', carId, 0);
  const z0 = v.position.z;
  let t = 0, quarter = 0, maxV = 0;
  while (t < 80 && v.position.z - z0 < 3900) {
    step(pw, v, { ...IDLE, throttle: 1 });
    t += DT;
    maxV = Math.max(maxV, v.speed);
    if (!quarter && v.position.z - z0 >= MODES.drag.distances.quarter) quarter = t;
  }
  const r = { quarter, maxRatio: maxV / v.phys.topSpeed };
  results.set(carId, r);
  pw.dispose();
  return r;
}

describe('driving feel: drag strip', () => {
  for (const car of CARS) {
    it(`${car.id} reaches at least 95% of its top speed`, async () => {
      const r = await run(car.id);
      console.log(`[feel] ${car.id}: quarter mile ${r.quarter.toFixed(2)} s, top ${(r.maxRatio * 100).toFixed(1)}% of ${toKmh(car.stats.topSpeed ? 0 : 0) || ''}`);
      expect(r.maxRatio).toBeGreaterThanOrEqual(0.95);
    });
  }
  it('higher acceleration-rated cars win quarter-mile drag races', async () => {
    for (const a of CARS) for (const b of CARS) {
      if (a.stats.acceleration - b.stats.acceleration < 1) continue;
      const ra = await run(a.id), rb = await run(b.id);
      expect(ra.quarter, `${a.id} (${a.stats.acceleration}) vs ${b.id} (${b.stats.acceleration})`).toBeLessThan(rb.quarter);
    }
  });
});
