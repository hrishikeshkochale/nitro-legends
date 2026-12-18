import { describe, it, expect } from 'vitest';
import { TRACK_DEFS } from '../shared/tracks/defs';
import { getTrack } from '../shared/tracks/track';
import { dist } from '../shared/math';

describe('track builder', () => {
  for (const def of TRACK_DEFS) {
    it(`${def.id} builds evenly spaced samples with unit frames`, () => {
      const t = getTrack(def.id);
      expect(t.samples.length).toBeGreaterThan(50);
      expect(t.length).toBeGreaterThan(500);
      for (let i = 1; i < t.samples.length; i++) {
        const d = dist(t.samples[i - 1].p, t.samples[i].p);
        expect(d).toBeGreaterThan(1.0);
        expect(d).toBeLessThan(3.0);
      }
      for (const s of t.samples) {
        expect(Math.hypot(s.t.x, s.t.y, s.t.z)).toBeCloseTo(1, 3);
        expect(s.u.y).toBeGreaterThan(0.9);
      }
    });
    it(`${def.id} projects points back onto the right arc length`, () => {
      const t = getTrack(def.id);
      for (const s of [10, t.length * 0.3, t.length * 0.77]) {
        const f = t.frameAt(s);
        const p = { x: f.p.x + f.r.x * 2, y: f.p.y + 1, z: f.p.z + f.r.z * 2 };
        const pr = t.project(p);
        expect(Math.abs(pr.s - s)).toBeLessThan(1.5);
        expect(pr.lateral).toBeCloseTo(2, 0);
      }
    });
    it(`${def.id} has 8 non-overlapping grid slots on the road`, () => {
      const t = getTrack(def.id);
      const slots = Array.from({ length: 8 }, (_, i) => t.gridSlot(i));
      for (let i = 0; i < 8; i++) for (let j = i + 1; j < 8; j++) expect(dist(slots[i].p, slots[j].p)).toBeGreaterThan(3);
      for (const s of slots) expect(t.project(s.p).distance).toBeLessThan(t.def.halfWidth);
    });
  }
});
