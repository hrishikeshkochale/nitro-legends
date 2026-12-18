// Centripetal Catmull-Rom spline -> uniformly sampled track centreline with frames.
import { V3, add, cross, dist, dot, norm, scale, sub, v3, clamp } from '../math';

export interface TrackSample {
  p: V3; // centre point (road surface)
  t: V3; // unit tangent (direction of travel)
  r: V3; // unit right vector (in road plane)
  u: V3; // unit surface normal
  w: number; // half width
  s: number; // arc length from start
}

function catmull(p0: V3, p1: V3, p2: V3, p3: V3, t: number): V3 {
  // centripetal parameterisation
  const a = 0.5;
  const t0 = 0;
  const t1 = t0 + Math.pow(dist(p0, p1) || 1e-3, a);
  const t2 = t1 + Math.pow(dist(p1, p2) || 1e-3, a);
  const t3 = t2 + Math.pow(dist(p2, p3) || 1e-3, a);
  const tt = t1 + (t2 - t1) * t;
  const A1 = add(scale(p0, (t1 - tt) / (t1 - t0)), scale(p1, (tt - t0) / (t1 - t0)));
  const A2 = add(scale(p1, (t2 - tt) / (t2 - t1)), scale(p2, (tt - t1) / (t2 - t1)));
  const A3 = add(scale(p2, (t3 - tt) / (t3 - t2)), scale(p3, (tt - t2) / (t3 - t2)));
  const B1 = add(scale(A1, (t2 - tt) / (t2 - t0)), scale(A2, (tt - t0) / (t2 - t0)));
  const B2 = add(scale(A2, (t3 - tt) / (t3 - t1)), scale(A3, (tt - t1) / (t3 - t1)));
  return add(scale(B1, (t2 - tt) / (t2 - t1)), scale(B2, (tt - t1) / (t2 - t1)));
}

export interface SplineInput {
  points: [number, number, number][];
  closed: boolean;
  halfWidth: number;
  /** optional per-control-point half width */
  widths?: number[];
  /** optional per-control-point bank angle (rad, positive tilts right side down) */
  banks?: number[];
  spacing: number;
}

export function buildSamples(input: SplineInput): TrackSample[] {
  const P = input.points.map(([x, y, z]) => v3(x, y, z));
  const n = P.length;
  const get = (i: number): V3 => {
    if (input.closed) return P[((i % n) + n) % n];
    if (i < 0) return sub(scale(P[0], 2), P[1]);
    if (i >= n) return sub(scale(P[n - 1], 2), P[n - 2]);
    return P[i];
  };
  const getW = (i: number): number => {
    const arr = input.widths;
    if (!arr) return input.halfWidth;
    const k = input.closed ? ((i % n) + n) % n : clamp(i, 0, n - 1);
    return arr[k] ?? input.halfWidth;
  };
  const getB = (i: number): number => {
    const arr = input.banks;
    if (!arr) return 0;
    const k = input.closed ? ((i % n) + n) % n : clamp(i, 0, n - 1);
    return arr[k] ?? 0;
  };
  // dense sampling
  const segs = input.closed ? n : n - 1;
  const dense: { p: V3; w: number; b: number }[] = [];
  const perSeg = 40;
  for (let i = 0; i < segs; i++) {
    for (let k = 0; k < perSeg; k++) {
      const t = k / perSeg;
      const sm = t * t * (3 - 2 * t);
      dense.push({
        p: catmull(get(i - 1), get(i), get(i + 1), get(i + 2), t),
        w: getW(i) + (getW(i + 1) - getW(i)) * sm,
        b: getB(i) + (getB(i + 1) - getB(i)) * sm,
      });
    }
  }
  if (!input.closed) dense.push({ p: get(n - 1), w: getW(n - 1), b: getB(n - 1) });
  else dense.push({ ...dense[0] });
  // cumulative arc length
  const cum = [0];
  for (let i = 1; i < dense.length; i++) cum.push(cum[i - 1] + dist(dense[i - 1].p, dense[i].p));
  const total = cum[cum.length - 1];
  const count = Math.max(4, Math.round(total / input.spacing));
  const step = total / count;
  const out: TrackSample[] = [];
  let j = 0;
  const last = input.closed ? count : count + 1;
  for (let i = 0; i < last; i++) {
    const s = i * step;
    while (j < cum.length - 2 && cum[j + 1] < s) j++;
    const f = clamp((s - cum[j]) / ((cum[j + 1] - cum[j]) || 1), 0, 1);
    const a = dense[j], b = dense[j + 1];
    out.push({
      p: add(a.p, scale(sub(b.p, a.p), f)),
      t: v3(), r: v3(), u: v3(),
      w: a.w + (b.w - a.w) * f,
      s,
      // bank is stored temporarily in u.x; resolved below
    });
    (out[out.length - 1] as TrackSample & { bank?: number }).bank = a.b + (b.b - a.b) * f;
  }
  // frames
  const m = out.length;
  for (let i = 0; i < m; i++) {
    const prev = input.closed ? out[(i - 1 + m) % m] : out[Math.max(0, i - 1)];
    const next = input.closed ? out[(i + 1) % m] : out[Math.min(m - 1, i + 1)];
    const t = norm(sub(next.p, prev.p));
    let r = norm(cross(t, v3(0, 1, 0)));
    let u = norm(cross(r, t));
    const bank = (out[i] as TrackSample & { bank?: number }).bank ?? 0;
    if (bank !== 0) {
      const c = Math.cos(bank), sn = Math.sin(bank);
      const r2 = norm(add(scale(r, c), scale(u, -sn)));
      u = norm(cross(r2, t));
      r = r2;
    }
    out[i].t = t;
    out[i].r = r;
    out[i].u = u;
    delete (out[i] as TrackSample & { bank?: number }).bank;
  }
  return out;
}

export interface Projection {
  idx: number; // sample index of segment start
  s: number; // arc length of projected point
  lateral: number; // signed offset along right vector
  height: number; // offset along surface normal
  distance: number; // planar distance from centreline
}

/** Project a point onto the sampled centreline, searching near `hint` first. */
export function projectOnSamples(samples: TrackSample[], closed: boolean, length: number, p: V3, hint = -1, window = 40): Projection {
  const m = samples.length;
  const segCount = closed ? m : m - 1;
  let best = -1;
  let bestD = Infinity;
  const test = (i: number): void => {
    const a = samples[i].p;
    const d = (a.x - p.x) ** 2 + (a.y - p.y) ** 2 * 0.25 + (a.z - p.z) ** 2;
    if (d < bestD) { bestD = d; best = i; }
  };
  if (hint >= 0) {
    for (let k = -window; k <= window; k++) {
      let i = hint + k;
      if (closed) i = ((i % m) + m) % m; else if (i < 0 || i >= m) continue;
      test(i);
    }
    if (Math.sqrt(bestD) > samples[best].w * 3 + 30) { bestD = Infinity; best = -1; }
  }
  if (best < 0) for (let i = 0; i < m; i++) test(i);
  // choose the segment (best-1,best) or (best,best+1) that contains the projection
  const segFor = (i: number): { i: number; f: number; d: number } | null => {
    if (!closed && (i < 0 || i >= segCount)) return null;
    const ii = closed ? ((i % m) + m) % m : i;
    const a = samples[ii].p, b = samples[(ii + 1) % m].p;
    const ab = sub(b, a);
    const l2 = dot(ab, ab) || 1;
    const f = clamp(dot(sub(p, a), ab) / l2, 0, 1);
    const q = add(a, scale(ab, f));
    return { i: ii, f, d: dist(p, q) };
  };
  const c1 = segFor(best - 1), c2 = segFor(best);
  const c = !c1 ? c2! : !c2 ? c1 : c1.d < c2.d ? c1 : c2;
  const a = samples[c.i];
  const b = samples[(c.i + 1) % m];
  let sB = b.s;
  if (closed && c.i === m - 1) sB = length;
  const s = a.s + (sB - a.s) * c.f;
  const centre = add(a.p, scale(sub(b.p, a.p), c.f));
  const rel = sub(p, centre);
  return {
    idx: c.i,
    s,
    lateral: dot(rel, a.r),
    height: dot(rel, a.u),
    distance: Math.abs(dot(rel, a.r)),
  };
}

/** Interpolated frame at arc length s. */
export function frameAt(samples: TrackSample[], closed: boolean, length: number, s: number): TrackSample {
  const m = samples.length;
  let ss = s;
  if (closed) ss = ((s % length) + length) % length; else ss = clamp(s, 0, samples[m - 1].s);
  const step = length / (closed ? m : m - 1);
  let i = Math.floor(ss / step);
  if (!closed) i = clamp(i, 0, m - 2);
  const a = samples[i % m], b = samples[(i + 1) % m];
  const f = clamp((ss - i * step) / step, 0, 1);
  return {
    p: add(a.p, scale(sub(b.p, a.p), f)),
    t: norm(add(scale(a.t, 1 - f), scale(b.t, f))),
    r: norm(add(scale(a.r, 1 - f), scale(b.r, f))),
    u: norm(add(scale(a.u, 1 - f), scale(b.u, f))),
    w: a.w + (b.w - a.w) * f,
    s: ss,
  };
}
