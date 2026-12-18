// Scenery dispatcher: instanced props placed along the track per theme.
import * as THREE from 'three';
import { QualityPreset } from '../../../shared/config';
import { rng } from '../../../shared/math';
import { Track } from '../../../shared/tracks/track';
import { ThemeStyle } from './themes';

export interface Scenery { group: THREE.Group; update?: (t: number, focus: THREE.Vector3) => void }
export type SceneryBuilder = (track: Track, style: ThemeStyle, q: QualityPreset, env: THREE.Texture) => Scenery;

const builders: Partial<Record<string, SceneryBuilder>> = {};
export function registerScenery(theme: string, b: SceneryBuilder): void { builders[theme] = b; }

export function buildScenery(track: Track, style: ThemeStyle, q: QualityPreset, env: THREE.Texture): Scenery {
  const b = builders[track.def.theme] ?? provingScenery;
  return b(track, style, q, env);
}

export interface Placement { x: number; y: number; z: number; yaw: number; side: number; s: number }

/** Points along the track at a lateral distance band beyond the barrier, rejected if near any road. */
export function placeAlong(track: Track, opts: { spacing: number; minOff: number; maxOff: number; seed: number; sides?: number[]; clearance?: number; jitter?: number }): Placement[] {
  const r = rng(opts.seed);
  const out: Placement[] = [];
  const sides = opts.sides ?? [-1, 1];
  const clearance = opts.clearance ?? 4;
  for (let s = 0; s < track.length; s += opts.spacing * (0.6 + r() * 0.8)) {
    const f = track.frameAt(s);
    for (const side of sides) {
      if (r() < 0.25) continue;
      const off = f.w + track.def.shoulder + opts.minOff + r() * (opts.maxOff - opts.minOff);
      const j = opts.jitter ?? 0;
      const x = f.p.x + f.r.x * off * side + (r() - 0.5) * j;
      const z = f.p.z + f.r.z * off * side + (r() - 0.5) * j;
      const pr = track.project({ x, y: f.p.y, z });
      const near = track.samples[pr.idx];
      if (pr.distance < near.w + track.def.shoulder + clearance) continue;
      out.push({ x, y: near.p.y, z, yaw: Math.atan2(f.t.x, f.t.z), side, s });
    }
  }
  return out;
}

export function instanced(geo: THREE.BufferGeometry, mat: THREE.Material, items: { m: THREE.Matrix4; c?: THREE.Color }[], shadow = false): THREE.InstancedMesh {
  const im = new THREE.InstancedMesh(geo, mat, Math.max(1, items.length));
  items.forEach((it, i) => { im.setMatrixAt(i, it.m); if (it.c) im.setColorAt(i, it.c); });
  im.count = items.length;
  im.castShadow = shadow;
  im.receiveShadow = true;
  im.instanceMatrix.needsUpdate = true;
  if (im.instanceColor) im.instanceColor.needsUpdate = true;
  im.computeBoundingSphere();
  return im;
}

export function mat4(x: number, y: number, z: number, yaw = 0, sx = 1, sy = sx, sz = sx): THREE.Matrix4 {
  const m = new THREE.Matrix4();
  m.compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), new THREE.Vector3(sx, sy, sz));
  return m;
}

/** Trees (cone + trunk) built as instanced meshes. */
export function trees(pl: Placement[], seed: number, colors: string[], scale = 1, baseY = 0): THREE.Group {
  const g = new THREE.Group();
  const r = rng(seed);
  const crown = new THREE.ConeGeometry(2.2, 7, 7);
  crown.translate(0, 6, 0);
  const trunk = new THREE.CylinderGeometry(0.25, 0.35, 3, 6);
  trunk.translate(0, 1.5, 0);
  const crowns = pl.map((p) => { const s = (0.7 + r() * 0.8) * scale; return { m: mat4(p.x, p.y + baseY, p.z, r() * 6, s, s * (0.8 + r() * 0.5), s), c: new THREE.Color(colors[Math.floor(r() * colors.length)]) }; });
  g.add(instanced(crown, new THREE.MeshStandardMaterial({ roughness: 0.9, flatShading: true }), crowns, true));
  g.add(instanced(trunk, new THREE.MeshStandardMaterial({ color: '#4a3524', roughness: 1 }), crowns.map((c) => ({ m: c.m })), false));
  return g;
}

const provingScenery: SceneryBuilder = (track, _style, q) => {
  const group = new THREE.Group();
  const pl = placeAlong(track, { spacing: 18 / q.sceneryDensity, minOff: 8, maxOff: 70, seed: 11 });
  group.add(trees(pl, 5, ['#2f5e2a', '#3c7034', '#4d7f3a', '#285224']));
  // traffic cones near corners
  const cones = placeAlong(track, { spacing: 12, minOff: -1.2, maxOff: -0.6, seed: 2, clearance: -10 });
  const cg = new THREE.ConeGeometry(0.25, 0.7, 10);
  cg.translate(0, 0.35, 0);
  group.add(instanced(cg, new THREE.MeshStandardMaterial({ color: '#ff6a00', roughness: 0.6 }), cones.slice(0, 120).map((p) => ({ m: mat4(p.x, p.y, p.z) })), true));
  return { group };
};
