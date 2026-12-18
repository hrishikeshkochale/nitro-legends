// Server bots collide with human players' cars through kinematic proxies built from their snapshots.
import { describe, it, expect } from 'vitest';
import { initPhysics } from '../shared/sim/world';
import { BotRace } from '../server/rooms/botRace';
import { DEFAULT_SETTINGS } from '../shared/lobby';
import { getTrack } from '../shared/tracks/track';

async function runBot(withProxy: boolean): Promise<{ x: number; z: number }> {
  await initPhysics();
  const settings = { ...DEFAULT_SETTINGS, mode: 'sprint' as const, track: 'proving_grounds', collisions: true };
  const br = new BotRace(settings, [{ id: 'bot', carId: 'chiron', slot: 0 }], () => 0.5);
  const track = getTrack(settings.track);
  const g = track.gridSlot(0);
  const t = track.frameAt(track.project(g.p).s).t;
  const ahead = { p: { x: g.p.x + t.x * 30, y: g.p.y + t.y * 30, z: g.p.z + t.z * 30 } };
  let now = 1000;
  for (let i = 0; i < 100; i++) {
    now += 50;
    if (withProxy) br.setPlayer('p1', 'chiron', { t: now, p: { x: ahead.p.x, y: ahead.p.y + 0.6, z: ahead.p.z }, q: { x: 0, y: 0, z: 0, w: 1 }, v: { x: 0, y: 0, z: 0 }, steer: 0, rpm: 0, gear: 0, flags: 0, drift: 0, score: 0, nitro: 0 });
    br.update(now, 1100);
  }
  const p = br.bots.get('bot')!.vehicle.position;
  br.dispose();
  return { x: p.x, z: p.z };
}

describe('bot world player proxies', () => {
  it('a parked player car blocks or deflects a bot', async () => {
    const free = await runBot(false);
    const blocked = await runBot(true);
    expect(Math.hypot(free.x - blocked.x, free.z - blocked.z)).toBeGreaterThan(3);
  }, 60000);
});
