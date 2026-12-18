// Distant silhouettes that follow the camera like the sky (skyline, mountain range).
import * as THREE from 'three';
import { rng } from '../../../../shared/math';
import { instanced, mat4 } from '../scenery';

export interface RingOpts { count: number; radius: [number, number]; seed: number }

/** Positions on a ring around the origin (the group follows the camera in x/z). */
export function ringPlacements(o: RingOpts): { x: number; z: number; r: () => number }[] {
  const r = rng(o.seed);
  const out: { x: number; z: number; r: () => number }[] = [];
  for (let i = 0; i < o.count; i++) {
    const a = (i / o.count) * Math.PI * 2 + (r() - 0.5) * 0.2;
    const d = o.radius[0] + r() * (o.radius[1] - o.radius[0]);
    out.push({ x: Math.sin(a) * d, z: Math.cos(a) * d, r });
  }
  return out;
}

/** Instanced low-poly peaks with snow caps, tinted toward the horizon colour (no fog). */
export function mountainRange(o: RingOpts & { height: [number, number]; rock: string; snow: string; haze: string; hazeMix: number }): THREE.Group {
  const g = new THREE.Group();
  const cone = new THREE.ConeGeometry(1, 1, 7, 1);
  cone.translate(0, 0.5, 0);
  const cap = new THREE.ConeGeometry(0.34, 0.34, 7, 1);
  cap.translate(0, 0.83, 0);
  const haze = new THREE.Color(o.haze);
  const rock = new THREE.Color(o.rock).lerp(haze, o.hazeMix);
  const snow = new THREE.Color(o.snow).lerp(haze, o.hazeMix * 0.6);
  const items = ringPlacements(o).map(({ x, z, r }) => {
    const h = o.height[0] + r() * (o.height[1] - o.height[0]);
    const w = h * (1.4 + r() * 0.9);
    return { m: mat4(x, -20, z, r() * 6, w, h, w * (0.7 + r() * 0.6)) };
  });
  const mk = (c: THREE.Color) => new THREE.MeshBasicMaterial({ color: c, fog: false });
  g.add(instanced(cone, mk(rock), items), instanced(cap, mk(snow), items));
  return g;
}

/** Instanced dark towers with lit windows for a far-off city skyline (no fog). */
export function skyline(o: RingOpts & { height: [number, number]; body: string; windows: THREE.Texture }): THREE.Group {
  const g = new THREE.Group();
  const box = new THREE.BoxGeometry(1, 1, 1);
  box.translate(0, 0.5, 0);
  const items = ringPlacements(o).map(({ x, z, r }) => {
    const h = o.height[0] + r() * (o.height[1] - o.height[0]);
    const w = 30 + r() * 50;
    return { m: mat4(x, -5, z, Math.atan2(x, z), w, h, w) };
  });
  const tex = o.windows.clone();
  tex.repeat.set(2, 3);
  tex.needsUpdate = true;
  // unlit window texels are black, so the silhouette stays dark and only lit windows show
  g.add(instanced(box, new THREE.MeshBasicMaterial({ map: tex, color: o.body, fog: false }), items));
  return g;
}
