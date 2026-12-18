// Server bots: race bots finish a sprint, drift bots score points, drag bots finish the strip.
import { describe, it, expect } from 'vitest';
import { MODES } from '../shared/config';
import { DEFAULT_TRACK_FOR_MODE } from '../shared/tracks/defs';
import { getTrack } from '../shared/tracks/track';
import { PhysicsWorld, initPhysics } from '../shared/sim/world';
import { BotRacer } from '../shared/sim/botRacer';
import { DT } from './simHelpers';

async function run(mode: 'sprint' | 'drift' | 'drag', seconds: number, carId = 'chiron'): Promise<BotRacer[]> {
  await initPhysics();
  const pw = new PhysicsWorld(getTrack(DEFAULT_TRACK_FOR_MODE[mode]));
  const bots = [0, 1].map((slot) => new BotRacer(pw, carId, slot, { mode, skill: 0.8, laneOffset: slot ? 1.5 : -1.5, dragDistance: MODES.drag.distances.quarter }));
  const hold = 1.5;
  for (let t = 0; t < seconds; t += DT) {
    for (const b of bots) b.step(t > hold, DT);
    pw.step();
    for (const b of bots) b.post(DT);
  }
  return bots;
}

describe('server bots', () => {
  it('drift bots score points without wrecking', async () => {
    const bots = await run('drift', 45);
    for (const b of bots) {
      expect(b.driftTotal).toBeGreaterThan(100);
      expect(b.driver.lastS).toBeGreaterThan(400);
    }
  }, 60000);
  it('drag bots finish the quarter mile', async () => {
    const bots = await run('drag', 25);
    for (const b of bots) expect(b.dragStats?.etMs ?? 0).toBeGreaterThan(5000);
  }, 60000);
  it('race bots hold position on the grid before GO', async () => {
    await initPhysics();
    const pw = new PhysicsWorld(getTrack(DEFAULT_TRACK_FOR_MODE.sprint));
    const b = new BotRacer(pw, 'chiron', 0, { mode: 'sprint', skill: 0.8, laneOffset: 0, dragDistance: 400 });
    const p0 = { ...b.vehicle.position };
    for (let i = 0; i < 600; i++) { b.step(false, DT); pw.step(); b.post(DT); }
    expect(Math.hypot(b.vehicle.position.x - p0.x, b.vehicle.position.z - p0.z)).toBeLessThan(0.5);
  }, 60000);
});
