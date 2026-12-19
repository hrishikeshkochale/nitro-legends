// DRIVING FEEL CHECK: touching a wall must never stop the car dead or throw it sideways.
// The walls used to be a row of overlapping boxes. A car sliding along them caught the hidden end face of the next
// box: 244 km/h to a standstill in one step and the car flung sideways at 100+ degrees, on roughly every other
// wall touch. Walls are now one continuous surface per side; these checks fail on the box walls.
import { describe, it, expect } from 'vitest';
import { wrapAngle } from '../shared/math';
import { BotDriver } from '../shared/sim/botDriver';
import { getTrack } from '../shared/tracks/track';
import { DT, setup, step } from './simHelpers';

const GO = { throttle: 1, brake: 0, steer: 0, handbrake: false, nitro: false };

/** Hit the drag-strip wall at `deg` degrees doing `kmh`, hands off the steering, and watch the next 3 seconds. */
async function glance(kmh: number, deg: number): Promise<{ kept: number; slide: number; heading: number; lateral: number; edge: number }> {
  const { pw, v } = await setup('drag_strip', 'huayra');
  for (let n = 0; v.speed * 3.6 < kmh && n < 120 * 40; n++) step(pw, v, GO);
  const yaw = v.yaw + deg / 57.2958, sp = v.speed, p = v.position;
  v.teleport(p, { x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }, { x: Math.sin(yaw) * sp, y: 0, z: Math.cos(yaw) * sp });
  let hit = -1, kept = 1, slide = 0, lateral = 0, prev = v.speed;
  for (let i = 0; i < 8 / DT && (hit < 0 || i - hit < 3 / DT); i++) {
    step(pw, v, GO);
    if (hit < 0 && v.lastImpact > 0) hit = i;
    if (hit >= 0) {
      kept = Math.min(kept, v.speed / prev); // worst single-step speed loss after first touching the wall
      if (i - hit > 0.3 / DT) slide = Math.max(slide, Math.abs(v.drift.angle));
    }
    prev = Math.max(v.speed, 1);
    lateral = Math.max(lateral, Math.abs(v.lateral));
  }
  const out = { kept, slide: slide * 57.2958, heading: Math.abs(wrapAngle(v.yaw)) * 57.2958, lateral, edge: pw.track.def.halfWidth + pw.track.def.shoulder };
  pw.dispose();
  return out;
}

/**
 * Lean on one wall for `seconds` at up to `cap` m/s, slowing for corners like a sensible driver (so a sudden stop
 * is the wall catching the car, not a crash); count sudden stops (40% of the speed gone within 4 steps).
 */
async function scrape(track: string, side: number, cap: number, seconds: number): Promise<{ snags: number; onWall: number }> {
  const { pw, v } = await setup(track, 'huayra');
  const pace = new BotDriver(pw.track, { skill: 1, laneOffset: 0 });
  let snags = 0, onWall = 0, cool = 0;
  const hist: number[] = [];
  for (let i = 0; i < seconds / DT; i++) {
    pace.update(v.botView(), DT);
    const lim = Math.min(cap, pace.targetSpeed);
    const edge = pw.track.samples[Math.max(0, v.trackHint)].w + pw.track.def.shoulder;
    const he = v.headingError(pw.track.frameAt(v.lastProjS + 8).t);
    const lean = side * v.lateral < edge - 1.6 ? side * 0.25 : side * 0.06;
    step(pw, v, { ...GO, throttle: v.speed < lim ? 1 : 0, brake: v.speed > lim * 1.15 ? 0.6 : 0, steer: Math.max(-1, Math.min(1, -he * 3 + lean)) });
    hist.push(v.forwardSpeed);
    if (hist.length > 4) hist.shift();
    if (v.timeSinceWall < 0.2) onWall += DT;
    cool -= DT;
    if (cool <= 0 && hist[0] > 12 && v.forwardSpeed < hist[0] * 0.6) { snags++; cool = 2; }
  }
  pw.dispose();
  return { snags, onWall };
}

describe('driving feel: walls', () => {
  it('a glancing wall hit scrapes and carries on: no dead stop, no spin, back to straight', async () => {
    for (const kmh of [80, 150, 250]) {
      for (const deg of [5, 12, 25]) {
        const r = await glance(kmh, deg);
        console.log(`[feel] wall at ${kmh} km/h, ${deg} deg: worst step keeps ${(r.kept * 100).toFixed(0)}% of speed, slide after ${r.slide.toFixed(0)} deg, heading 3 s later ${r.heading.toFixed(1)} deg`);
        expect(r.kept).toBeGreaterThan(0.7);
        expect(r.slide).toBeLessThan(20);
        expect(r.heading).toBeLessThan(5);
        expect(r.lateral).toBeLessThan(r.edge); // and the car stays inside the wall
      }
    }
  }, 120000);

  it('a head-on hit at 400 km/h does not go through the wall', async () => {
    const r = await glance(400, 90);
    expect(r.lateral).toBeLessThan(r.edge);
  }, 60000);

  it('leaning on the wall for half a minute never snags, on every track and both sides', async () => {
    for (const track of ['drag_strip', 'proving_grounds', 'night_city', 'coastal_highway', 'mountain_pass']) {
      for (const side of [-1, 1]) {
        const r = await scrape(track, side, 40, 30);
        console.log(`[feel] ${track} ${side < 0 ? 'left' : 'right'} wall: ${r.snags} snags in ${r.onWall.toFixed(0)} s of contact`);
        expect(r.onWall).toBeGreaterThan(2);
        expect(r.snags).toBe(0);
      }
    }
  }, 240000);

  it('the wall line never doubles back, even inside the tightest hairpin', () => {
    for (const id of ['proving_grounds', 'night_city', 'coastal_highway', 'mountain_pass', 'drag_strip']) {
      const t = getTrack(id);
      for (const side of [-1, 1]) {
        const line = t.wallLine(side);
        for (let i = 1; i < line.length; i++) {
          const d = { x: line[i].x - line[i - 1].x, z: line[i].z - line[i - 1].z };
          const tan = t.samples[i].t;
          expect(d.x * tan.x + d.z * tan.z).toBeGreaterThanOrEqual(-1e-9);
        }
      }
    }
  });
});
