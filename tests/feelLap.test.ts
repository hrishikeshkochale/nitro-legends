// DRIVING FEEL CHECK: a scripted bot completes a lap of every circuit without flipping, getting stuck,
// or leaving the road for more than 2 seconds.
import { describe, it, expect } from 'vitest';
import { TRACK_DEFS } from '../shared/tracks/defs';
import { BotDriver } from '../shared/sim/botDriver';
import { DT, deltaS, setup, step } from './simHelpers';

describe('driving feel: bot laps', () => {
  for (const def of TRACK_DEFS.filter((d) => d.closed)) {
    for (const carId of ['huayra', 'chiron', 'valkyrie']) {
      it(`${carId} laps ${def.id} cleanly`, async () => {
        const { pw, v } = await setup(def.id, carId);
        const t = pw.track;
        const bot = new BotDriver(t, { skill: 1, laneOffset: 0 });
        let time = 0, dist = 0, lastS = t.project(v.position).s, maxOff = 0, flipped = 0, stuck = 0, offT = 0;
        while (time < 240 && dist < t.length + 5) {
          step(pw, v, bot.update(v.botView(), DT));
          time += DT;
          dist += deltaS(t.length, true, lastS, v.lastProjS);
          lastS = v.lastProjS;
          const pr = t.project(v.position, v.trackHint);
          const sample = t.samples[pr.idx];
          offT = pr.distance > sample.w + t.def.shoulder + 0.5 ? offT + DT : 0;
          maxOff = Math.max(maxOff, offT);
          if (v.up.y < 0.3) flipped++;
          if (v.speed < 1 && time > 3) stuck += DT;
          expect(v.needsReset).toBe(false);
        }
        console.log(`[feel] ${carId} ${def.id}: lap ${time.toFixed(1)} s, max off-road ${maxOff.toFixed(2)} s`);
        expect(dist).toBeGreaterThanOrEqual(t.length);
        expect(flipped).toBe(0);
        expect(stuck).toBeLessThan(1);
        expect(maxOff).toBeLessThan(2);
        pw.dispose();
      });
    }
  }
});
