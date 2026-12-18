import { describe, it, expect } from 'vitest';
import { setup, step, IDLE, DT } from './simHelpers';
import { DragControl, ShiftRating } from '../shared/sim/dragControl';
import { MODES } from '../shared/config';
import { VehicleInput } from '../shared/sim/vehicle';
import { rng } from '../shared/math';

type Style = 'pro' | 'sloppy';

async function run(carId: string, style: Style) {
  const { pw, v } = await setup('drag_strip', carId, 0, { manualGears: true });
  const dc = new DragControl(v, pw.track, MODES.drag.distances.quarter);
  const ratings: ShiftRating[] = [];
  const rand = rng(7);
  let launch = '';
  // 3 s staged
  for (let i = 0; i < 3 / DT; i++) {
    const want: VehicleInput = style === 'pro' ? dc.autoInput(false) : { ...IDLE, throttle: 1 };
    const { inp } = dc.input(want, false, DT);
    step(pw, v, inp); dc.post();
  }
  for (let i = 0; i < 20 / DT && !dc.finished; i++) {
    let want: VehicleInput = dc.autoInput(true);
    if (style === 'sloppy') want = { ...want, shiftUp: v.gearbox.rpmNorm > 0.99 && rand() < 0.02, nitro: v.gearbox.gear >= 5 };
    // keep straight
    const { inp, events } = dc.input(want, true, DT);
    for (const e of events) { if (e.type === 'shift') ratings.push(e.rating); if (e.type === 'launch') launch = e.rating; }
    step(pw, v, inp);
    dc.post();
  }
  pw.dispose();
  return { stats: dc.stats, ratings, launch, finished: dc.finished };
}

describe('drag mode', () => {
  it('perfect launch + perfect shifts produce a clean, fast run with sane stats', async () => {
    const r = await run('chiron', 'pro');
    console.log('pro', JSON.stringify(r.stats), r.ratings.join(','));
    expect(r.finished).toBe(true);
    expect(r.launch).toBe('perfect');
    expect(r.ratings.every((x) => x === 'perfect')).toBe(true);
    expect(r.stats.reactionMs).toBeLessThan(250);
    expect(r.stats.zeroTo100Ms).toBeGreaterThan(1500);
    expect(r.stats.zeroTo100Ms).toBeLessThan(3500);
    expect(r.stats.trapKmh).toBeGreaterThan(200);
    expect(r.stats.etMs).toBeGreaterThan(7000);
    expect(r.stats.etMs).toBeLessThan(11500);
  });

  it('a sloppy run (over-revved launch, late shifts) is clearly slower', async () => {
    const pro = await run('chiron', 'pro');
    const sloppy = await run('chiron', 'sloppy');
    console.log('sloppy', JSON.stringify(sloppy.stats), sloppy.ratings.join(','));
    expect(sloppy.launch).toBe('wheelspin');
    expect(sloppy.ratings).toContain('late');
    expect(sloppy.stats.etMs).toBeGreaterThan(pro.stats.etMs + 300);
  });
});
