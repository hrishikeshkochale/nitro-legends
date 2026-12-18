import { describe, it, expect } from 'vitest';
import { CARS, NICHES, carPhysics } from '../shared/cars';

describe('car roster balance', () => {
  it('has 11 cars with stats on the 1-10 scale', () => {
    expect(CARS.length).toBe(11);
    for (const c of CARS) for (const v of Object.values(c.stats)) { expect(v).toBeGreaterThanOrEqual(1); expect(v).toBeLessThanOrEqual(10); }
  });
  it('every car is the strongest pick in its own niche', () => {
    const niches = new Set<string>();
    for (const c of CARS) {
      const f = NICHES[c.bestFor];
      expect(f, `${c.id} niche ${c.bestFor}`).toBeTypeOf('function');
      niches.add(c.bestFor);
      const mine = f(c.stats, c);
      for (const o of CARS) if (o !== c) expect(mine, `${c.id} vs ${o.id} in ${c.bestFor}`).toBeGreaterThan(f(o.stats, o));
    }
    expect(niches.size).toBe(CARS.length);
  });
  it('AWD cars grip harder, RWD cars drift easier', () => {
    const awd = CARS.filter((c) => c.real.drivetrain === 'AWD'), rwd = CARS.filter((c) => c.real.drivetrain === 'RWD');
    const avg = (l: typeof CARS, f: (c: (typeof CARS)[0]) => number) => l.reduce((a, c) => a + f(c), 0) / l.length;
    expect(avg(awd, (c) => carPhysics(c).muLat)).toBeGreaterThan(avg(rwd, (c) => carPhysics(c).muLat));
    expect(avg(rwd, (c) => c.stats.drift)).toBeGreaterThan(avg(awd, (c) => c.stats.drift));
  });
});
