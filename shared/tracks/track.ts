// Built track: sampled centreline, grid, checkpoints and projection helpers.
import { MODES, PHYSICS } from '../config';
import { Q4, V3, add, dot, scale, sub, quatFromYaw } from '../math';
import { TrackDef, getTrackDef } from './defs';
import { Projection, TrackSample, buildSamples, frameAt, projectOnSamples } from './spline';

export const SAMPLE_SPACING = 2;

export interface GridSlot { p: V3; q: Q4; yaw: number; s: number }

export class Track {
  readonly def: TrackDef;
  readonly samples: TrackSample[];
  readonly length: number;
  readonly closed: boolean;
  readonly minY: number;
  readonly maxY: number;
  readonly bounds: { minX: number; maxX: number; minZ: number; maxZ: number };

  constructor(def: TrackDef) {
    this.def = def;
    this.closed = def.closed;
    this.samples = buildSamples({
      points: def.points, closed: def.closed, halfWidth: def.halfWidth,
      widths: def.widths, banks: def.banks, spacing: SAMPLE_SPACING,
    });
    const last = this.samples[this.samples.length - 1];
    this.length = def.closed ? last.s + SAMPLE_SPACING * 0 + this.stepGuess() : last.s;
    let minY = Infinity, maxY = -Infinity;
    const b = { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity };
    for (const s of this.samples) {
      minY = Math.min(minY, s.p.y); maxY = Math.max(maxY, s.p.y);
      b.minX = Math.min(b.minX, s.p.x); b.maxX = Math.max(b.maxX, s.p.x);
      b.minZ = Math.min(b.minZ, s.p.z); b.maxZ = Math.max(b.maxZ, s.p.z);
    }
    this.minY = minY; this.maxY = maxY; this.bounds = b;
  }

  private stepGuess(): number {
    const s = this.samples;
    return s.length > 1 ? s[1].s - s[0].s : SAMPLE_SPACING;
  }

  project(p: V3, hint = -1): Projection {
    return projectOnSamples(this.samples, this.closed, this.length, p, hint);
  }

  frameAt(s: number): TrackSample {
    return frameAt(this.samples, this.closed, this.length, s);
  }

  /**
   * Foot of the wall on one side (-1 left, 1 right), `extra` m further out, one point per sample. Inside a hairpin
   * tighter than the road is wide the plain offset line doubles back on itself; those points are held at the corner
   * tip, so the wall is a clean pointed corner instead of a loop that faces oncoming cars, and the road surface
   * built to the same line does not overlap itself at two heights (an invisible ledge on a climbing hairpin).
   */
  wallLine(side: number, extra = 0): V3[] {
    const out: V3[] = [];
    const tips: { at: number; rise: number }[] = []; // index of a held corner tip, and the height the fold skipped
    let last: V3 | null = null, lastAt = 0, held = false;
    this.samples.forEach((s, i) => {
      const c = add(s.p, scale(s.r, side * (s.w + this.def.shoulder + extra)));
      if (last && dot(sub(c, last), s.t) < PHYSICS.wallMinStep) { held = true; out.push(last); return; }
      if (held && last) tips.push({ at: lastAt, rise: c.y - last.y });
      held = false; last = c; lastAt = i;
      out.push(c);
    });
    // a climbing hairpin leaves a step at the tip (the road rose while the wall stood still): spread it over the
    // wall points either side so the inside of the corner is a gentle ramp, not a kerb that launches the car
    const n = out.length, span = PHYSICS.wallTipBlend;
    for (const tip of tips) {
      const tipPoint = out[tip.at];
      let after = tip.at;
      while (out[(after + 1) % n] === tipPoint) after++;
      for (let k = 1; k <= span; k++) {
        const f = 1 - k / (span + 1);
        const a = out[((tip.at - k) % n + n) % n], b = out[(after + k) % n];
        if (a !== tipPoint) a.y += (tip.rise / 2) * f;
        if (b !== tipPoint) b.y -= (tip.rise / 2) * f;
      }
      tipPoint.y += tip.rise / 2;
    }
    return out;
  }

  /** Distance along the race from the start line, unwrapped for closed tracks into [-L/2, L/2) near start. */
  relS(s: number): number {
    const d = s - this.def.startS;
    if (!this.closed) return d;
    return ((d % this.length) + this.length) % this.length;
  }

  /** Grid slot transform. Slot 0 is pole position. */
  gridSlot(i: number): GridSlot {
    const def = this.def;
    let s: number, lateral: number;
    if (def.grid === 'lanes') {
      const lanes = 8;
      const laneW = (def.halfWidth * 2 - 2) / lanes;
      s = def.startS - 3;
      const order = [3, 4, 2, 5, 1, 6, 0, 7][i % lanes];
      lateral = -def.halfWidth + 1 + laneW * (order + 0.5);
    } else {
      const row = Math.floor(i / 2);
      s = def.startS - 8 - row * 9 - (i % 2) * 4.5;
      lateral = (i % 2 === 0 ? -1 : 1) * def.halfWidth * 0.42;
    }
    const f = this.frameAt(s);
    const p = add(add(f.p, scale(f.r, lateral)), scale(f.u, 0.05));
    const yaw = Math.atan2(f.t.x, f.t.z);
    return { p, q: quatFromYaw(yaw), yaw, s };
  }

  /** Number of checkpoints per lap (last one is the finish line). */
  checkpointsPerLap(raceDistance?: number): number {
    const L = raceDistance ?? this.length;
    return Math.max(2, Math.round(L / MODES.checkpointSpacing));
  }
}

const cache = new Map<string, Track>();
export function getTrack(id: string): Track {
  let t = cache.get(id);
  if (!t) { t = new Track(getTrackDef(id)); cache.set(id, t); }
  return t;
}
