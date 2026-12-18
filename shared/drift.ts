// Drift scoring: points = angle x speed x duration, combo multiplier for chained drifts,
// combo lost on wall contact or when the car straightens for too long, tandem bonus near another drifter.
import { MODES } from './config';

export interface DriftSample {
  drifting: boolean;
  angleRad: number;
  speedMs: number;
  wallHit: boolean;
  tandem: boolean;
}

export type DriftEvent =
  | { type: 'start'; combo: number }
  | { type: 'chain'; combo: number }
  | { type: 'bank'; points: number; combo: number }
  | { type: 'crash'; lost: number }
  | { type: 'tandem' };

export class DriftScorer {
  total = 0;
  combo = 1;
  current = 0; // unbanked raw points of the running chain
  private chainTimer = 0;
  private wasDrifting = false;
  private inChain = false;
  private tandemShown = false;
  bestChain = 0;

  /** Live value of the running chain (what would be banked now). */
  get live(): number { return this.current * this.combo; }

  update(dt: number, s: DriftSample): DriftEvent[] {
    const cfg = MODES.drift;
    const ev: DriftEvent[] = [];
    const deg = Math.abs(s.angleRad) * (180 / Math.PI);
    const active = s.drifting && deg >= cfg.minAngleDeg;
    if (s.wallHit && (this.inChain || active)) {
      if (this.current > 0) ev.push({ type: 'crash', lost: Math.round(this.current * this.combo) });
      this.current = 0;
      this.combo = 1;
      this.inChain = false;
      this.chainTimer = 0;
      this.wasDrifting = active;
      return ev;
    }
    if (active) {
      if (!this.wasDrifting) {
        if (this.inChain) {
          this.combo = Math.min(cfg.comboMax, this.combo + cfg.comboStep);
          ev.push({ type: 'chain', combo: this.combo });
        } else {
          this.inChain = true;
          this.combo = 1;
          ev.push({ type: 'start', combo: this.combo });
        }
      }
      const kmh = s.speedMs * 3.6;
      this.current += deg * kmh * dt * cfg.pointsPerUnit * (s.tandem ? cfg.tandemMul : 1);
      if (s.tandem && !this.tandemShown) { ev.push({ type: 'tandem' }); this.tandemShown = true; }
      this.chainTimer = 0;
    } else if (this.inChain) {
      this.chainTimer += dt;
      if (this.chainTimer > cfg.chainWindowSec) ev.push(...this.bank());
    }
    if (!s.tandem) this.tandemShown = false;
    this.wasDrifting = active;
    return ev;
  }

  /** Bank the running chain (also called when time runs out). */
  bank(): DriftEvent[] {
    const ev: DriftEvent[] = [];
    if (this.inChain && this.current > 0) {
      const pts = Math.round(this.current * this.combo);
      if (pts >= MODES.drift.bankMinScore) {
        this.total += pts;
        this.bestChain = Math.max(this.bestChain, pts);
        ev.push({ type: 'bank', points: pts, combo: this.combo });
      }
    }
    this.current = 0;
    this.combo = 1;
    this.inChain = false;
    this.chainTimer = 0;
    return ev;
  }
}
