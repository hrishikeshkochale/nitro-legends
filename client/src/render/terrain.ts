// Terrain helpers: ribbons that run from the barrier outward (cliffs, slopes, verges) and an interior fill.
import * as THREE from 'three';
import { SCENERY } from '../../../shared/config';
import { Track } from '../../../shared/tracks/track';

/** +1 if the track's right vector points into the loop interior, -1 otherwise (open tracks: +1). */
export function insideSide(track: Track): number {
  if (!track.closed) return 1;
  const s0 = track.samples[0];
  const probe = { x: s0.p.x + s0.r.x * (s0.w + 5), z: s0.p.z + s0.r.z * (s0.w + 5) };
  return pointInPoly(probe, track.samples.map((s) => s.p)) ? 1 : -1;
}

function pointInPoly(p: { x: number; z: number }, poly: { x: number; z: number }[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a.z > p.z) !== (b.z > p.z) && p.x < ((b.x - a.x) * (p.z - a.z)) / (b.z - a.z) + a.x) inside = !inside;
  }
  return inside;
}

/** Deterministic value noise in [0, 1). */
export function hashNoise(x: number, z: number): number {
  const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453;
  return s - Math.floor(s);
}

/**
 * Ribbon beside the road on one side. `profile` lists [offset beyond the barrier, height relative to road]
 * pairs; `rough` adds noise to the outer vertices; `lastAbsY` pins the last column to an absolute height
 * (a skirt down to the sea or the valley floor). Returns geometry with per-vertex normals.
 */
export function terrainRibbon(track: Track, side: number, profile: [number, number][], rough = 0, seed = 1, lastAbsY: number | null = null): THREE.BufferGeometry {
  const S = track.samples;
  const step = SCENERY.terrainStep;
  const rowsIdx: number[] = [];
  for (let i = 0; i < S.length; i += step) rowsIdx.push(i);
  if (track.closed) rowsIdx.push(0); else if (rowsIdx[rowsIdx.length - 1] !== S.length - 1) rowsIdx.push(S.length - 1);
  const cols = profile.length;
  const pos = new Float32Array(rowsIdx.length * cols * 3);
  const uv = new Float32Array(rowsIdx.length * cols * 2);
  rowsIdx.forEach((si, r) => {
    const s = S[si];
    const base = s.w + track.def.shoulder + 0.5;
    profile.forEach(([off, dy], k) => {
      const o = base + off;
      const x = s.p.x + s.r.x * o * side, z = s.p.z + s.r.z * o * side;
      const n = k === 0 ? 0 : (hashNoise(x * 0.05 + seed, z * 0.05) - 0.5) * rough * (k / (cols - 1));
      const i3 = (r * cols + k) * 3;
      pos[i3] = x; pos[i3 + 1] = lastAbsY !== null && k === cols - 1 ? lastAbsY : s.p.y + dy + n; pos[i3 + 2] = z;
      uv[(r * cols + k) * 2] = o / 20;
      uv[(r * cols + k) * 2 + 1] = s.s / 20;
    });
  });
  const idx: number[] = [];
  for (let r = 0; r < rowsIdx.length - 1; r++) for (let k = 0; k < cols - 1; k++) {
    const a = r * cols + k, b = a + 1, c = a + cols, d = c + 1;
    if (side > 0) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Height of a ribbon profile at a given offset beyond the barrier (linear between keys). */
export function profileHeight(profile: [number, number][], off: number): number {
  if (off <= profile[0][0]) return profile[0][1];
  for (let i = 0; i < profile.length - 1; i++) {
    const [o0, h0] = profile[i], [o1, h1] = profile[i + 1];
    if (off <= o1) return h0 + ((h1 - h0) * (off - o0)) / (o1 - o0);
  }
  return profile[profile.length - 1][1];
}

/** Flat polygon filling the loop interior (closed tracks) at height y. */
export function interiorFill(track: Track, y: number, inset: number): THREE.BufferGeometry {
  const side = insideSide(track);
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i < track.samples.length; i += SCENERY.terrainStep) {
    const s = track.samples[i];
    const o = (s.w + track.def.shoulder + inset) * side;
    pts.push(new THREE.Vector2(s.p.x + s.r.x * o, -(s.p.z + s.r.z * o)));
  }
  const g = new THREE.ShapeGeometry(new THREE.Shape(pts), 1);
  g.rotateX(-Math.PI / 2);
  g.translate(0, y, 0);
  return g;
}
