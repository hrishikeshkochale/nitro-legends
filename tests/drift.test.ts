import { describe, it, expect } from 'vitest';
import { DriftScorer, DriftSample } from '../shared/drift';
import { MODES } from '../shared/config';

const dt = 1 / 60;
const drift = (deg: number, kmh: number, extra: Partial<DriftSample> = {}): DriftSample => ({ drifting: true, angleRad: (deg * Math.PI) / 180, speedMs: kmh / 3.6, wallHit: false, tandem: false, ...extra });
const straight: DriftSample = { drifting: false, angleRad: 0, speedMs: 30, wallHit: false, tandem: false };

function run(sc: DriftScorer, s: DriftSample, seconds: number): void {
  for (let t = 0; t < seconds; t += dt) sc.update(dt, s);
}

describe('drift scoring', () => {
  it('scores angle x speed x duration', () => {
    const a = new DriftScorer(), b = new DriftScorer(), c = new DriftScorer();
    run(a, drift(30, 100), 2); run(a, straight, 2);
    run(b, drift(60, 100), 2); run(b, straight, 2);
    run(c, drift(30, 100), 4); run(c, straight, 2);
    expect(a.total).toBeGreaterThan(0);
    expect(b.total / a.total).toBeCloseTo(2, 1);
    expect(c.total / a.total).toBeCloseTo(2, 1);
    const expected = 30 * 100 * 2 * MODES.drift.pointsPerUnit;
    expect(a.total).toBeGreaterThan(expected * 0.95);
    expect(a.total).toBeLessThan(expected * 1.05);
  });

  it('ignores tiny angles', () => {
    const s = new DriftScorer();
    run(s, drift(MODES.drift.minAngleDeg - 2, 120), 3); run(s, straight, 3);
    expect(s.total).toBe(0);
  });

  it('builds a combo multiplier with chained drifts and banks after straightening too long', () => {
    const s = new DriftScorer();
    run(s, drift(35, 90), 1.5);
    run(s, straight, MODES.drift.chainWindowSec * 0.5);
    run(s, drift(35, 90), 1.5);
    expect(s.combo).toBeCloseTo(1 + MODES.drift.comboStep);
    expect(s.total).toBe(0); // still unbanked
    run(s, straight, MODES.drift.chainWindowSec + 0.2);
    expect(s.combo).toBe(1);
    const single = new DriftScorer();
    run(single, drift(35, 90), 3); run(single, straight, 3);
    expect(s.total).toBeGreaterThan(single.total * 1.3);
  });

  it('caps the combo multiplier', () => {
    const s = new DriftScorer();
    for (let i = 0; i < 30; i++) { run(s, drift(35, 90), 0.5); run(s, straight, 0.3); }
    expect(s.combo).toBeLessThanOrEqual(MODES.drift.comboMax);
  });

  it('wall contact loses the running chain and resets the combo', () => {
    const s = new DriftScorer();
    run(s, drift(35, 90), 2);
    run(s, straight, 0.5);
    run(s, drift(35, 90), 1);
    const ev = s.update(dt, drift(35, 90, { wallHit: true }));
    expect(ev.some((e) => e.type === 'crash')).toBe(true);
    expect(s.combo).toBe(1);
    run(s, straight, 3);
    expect(s.total).toBe(0);
  });

  it('tandem drifting scores a bonus', () => {
    const a = new DriftScorer(), b = new DriftScorer();
    run(a, drift(35, 90), 2); run(a, straight, 3);
    run(b, drift(35, 90, { tandem: true }), 2); run(b, straight, 3);
    expect(b.total / a.total).toBeCloseTo(MODES.drift.tandemMul, 1);
  });
});
