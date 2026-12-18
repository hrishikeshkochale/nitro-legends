// Night City: blocks of lit towers, neon shop fronts, streetlights with light pools, billboards, far skyline.
import * as THREE from 'three';
import { SCENERY } from '../../../../shared/config';
import { rng } from '../../../../shared/math';
import { Placement, SceneryBuilder, instanced, mat4, placeAlong } from '../scenery';
import { beamTexture, facadeTexture, windowsTexture } from '../sceneryTextures';
import { labelTexture, softDotTexture } from '../textures';
import { skyline } from './distant';

const C = SCENERY.city;
const TILE_W = 25.6, TILE_H = 56; // metres covered by one facade texture tile
const FOOTPRINTS: [number, number][] = [[16, 16], [22, 18], [28, 22], [18, 26]];
const HEIGHTS = [24, 42, 66, 95];
const NEON = ['#ff2fd6', '#22e6ff', '#9d4dff', '#ffcf33', '#3dff9e'];
const SIGNS = ['NITRO LEGENDS', 'TURBO COLA', 'NEON NOODLES', 'APEX ARCADE', 'REDLINE RADIO'];

/** Box with facade UVs scaled to its size so windows keep the same pitch on every building. */
function buildingGeometry(w: number, h: number, d: number): THREE.BoxGeometry {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(0, h / 2, 0);
  const uv = g.attributes.uv as THREE.BufferAttribute;
  // face order: +x, -x, +y, -y, +z, -z; 4 vertices each
  for (let f = 0; f < 6; f++) {
    const span = f < 2 ? d : w;
    for (let v = 0; v < 4; v++) {
      const i = f * 4 + v;
      if (f === 2 || f === 3) { uv.setXY(i, 0.005, 0.005); continue; } // roofs: dark seam texel
      uv.setXY(i, uv.getX(i) * (span / TILE_W), uv.getY(i) * (h / TILE_H));
    }
  }
  return g;
}

export const nightScenery: SceneryBuilder = (track, style, q) => {
  const group = new THREE.Group();
  const r = rng(31);
  const facade = facadeTexture();
  // --- buildings in rows, bucketed by footprint × height so each bucket is one instanced draw
  const buckets = new Map<string, { geo: THREE.BufferGeometry; items: { m: THREE.Matrix4 }[] }>();
  const fronts: Placement[] = [];
  for (let row = 0; row < C.rows; row++) {
    const pl = placeAlong(track, {
      spacing: C.blockSpacing / q.sceneryDensity, minOff: C.minOff + row * C.rowGap, maxOff: C.maxOff + row * C.rowGap,
      seed: 40 + row, clearance: C.minOff + 4,
    });
    for (const p of pl) {
      const fi = Math.floor(r() * FOOTPRINTS.length);
      const hi = Math.min(HEIGHTS.length - 1, Math.floor(r() * HEIGHTS.length * (0.55 + row * 0.25)));
      const key = `${fi}:${hi}`;
      let b = buckets.get(key);
      if (!b) { const [w, d] = FOOTPRINTS[fi]; b = { geo: buildingGeometry(w, HEIGHTS[hi], d), items: [] }; buckets.set(key, b); }
      b.items.push({ m: mat4(p.x, p.y, p.z, p.yaw) });
      if (row === 0) fronts.push(p);
    }
  }
  let seed = 0;
  for (const b of buckets.values()) {
    const mat = new THREE.MeshStandardMaterial({
      map: facade, emissiveMap: windowsTexture(1 + (seed++ % 3)), emissive: '#ffffff', emissiveIntensity: 1.5, roughness: 0.6, metalness: 0.2,
    });
    group.add(instanced(b.geo, mat, b.items, false));
  }

  // --- neon shop-front bars on the first row, facing the road
  const bar = new THREE.BoxGeometry(1, 1, 1);
  const neonItems: { m: THREE.Matrix4; c: THREE.Color }[] = [];
  for (const p of fronts) {
    if (r() > C.neonChance) continue;
    const f = track.frameAt(p.s);
    const face = FOOTPRINTS[0][0] / 2 + 0.3; // approx. half depth of the nearest footprint
    const x = p.x - f.r.x * p.side * face, z = p.z - f.r.z * p.side * face;
    const col = new THREE.Color(NEON[Math.floor(r() * NEON.length)]);
    neonItems.push({ m: mat4(x, p.y + 4.2 + r() * 2, z, p.yaw, 0.25, 0.35, 10 + r() * 6), c: col });
    if (r() < 0.5) neonItems.push({ m: mat4(x, p.y + 9 + r() * 14, z, p.yaw, 0.25, 4 + r() * 6, 0.4), c: col });
  }
  const neonMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 1, 1).multiplyScalar(2.6), toneMapped: false });
  if (neonItems.length) group.add(instanced(bar, neonMat, neonItems));

  // --- streetlights: pole, arm, lamp head, light cone and a pool of light on the road
  const lamps = placeAlong(track, { spacing: C.lampSpacing, minOff: -0.2, maxOff: 0, seed: 7, clearance: -50 });
  const H = C.lampHeight;
  const pole = new THREE.CylinderGeometry(0.12, 0.16, H, 6); pole.translate(0, H / 2, 0);
  const arm = new THREE.BoxGeometry(0.12, 0.12, 3); arm.translate(0, H, -1.4);
  const head = new THREE.BoxGeometry(0.5, 0.18, 1.1); head.translate(0, H - 0.12, -2.7);
  const beam = new THREE.CylinderGeometry(0.25, 2.4, H, 12, 1, true); beam.translate(0, H / 2, -2.7);
  const pool = new THREE.PlaneGeometry(1, 1); pool.rotateX(-Math.PI / 2);
  const poleItems: { m: THREE.Matrix4 }[] = [], poolItems: { m: THREE.Matrix4 }[] = [];
  for (const p of lamps) {
    // the lamp's local -z points at the road (road direction from the lamp is -r·side)
    const f = track.frameAt(p.s);
    const yaw = Math.atan2(f.r.x * p.side, f.r.z * p.side);
    poleItems.push({ m: mat4(p.x, p.y, p.z, yaw) });
    poolItems.push({ m: mat4(p.x - f.r.x * p.side * 3.2, p.y + 0.06, p.z - f.r.z * p.side * 3.2, 0, 13, 1, 13) });
  }
  const dark = new THREE.MeshStandardMaterial({ color: '#2a2d36', roughness: 0.5, metalness: 0.6 });
  group.add(instanced(pole, dark, poleItems, true), instanced(arm, dark, poleItems));
  group.add(instanced(head, new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffd6a0').multiplyScalar(3), toneMapped: false }), poleItems));
  const beamTex = beamTexture();
  const beamMat = new THREE.MeshBasicMaterial({ map: beamTex, color: '#ffbf80', transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const beams = instanced(beam, beamMat, poleItems);
  beams.renderOrder = 2;
  const poolMat = new THREE.MeshBasicMaterial({ map: softDotTexture(), color: '#ffb36b', transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  const pools = instanced(pool, poolMat, poolItems);
  pools.renderOrder = 1;
  group.add(beams, pools);

  // --- glowing billboards facing the road
  const boards = placeAlong(track, { spacing: C.signSpacing, minOff: 2, maxOff: 3, seed: 13, clearance: 2 });
  boards.slice(0, 8).forEach((p, i) => {
    const text = SIGNS[i % SIGNS.length];
    const tex = labelTexture(text, { bg: '#07040f', fg: NEON[i % NEON.length], w: 512, h: 128, font: 'italic 900 64px system-ui, sans-serif' });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(14, 3.5), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, color: new THREE.Color(1.6, 1.6, 1.6) }));
    m.position.set(p.x, p.y + 11, p.z);
    const f = track.frameAt(p.s);
    m.rotation.y = Math.atan2(-f.r.x * p.side, -f.r.z * p.side); // plane normal faces the road
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.4, 9.5, 0.4), dark);
    post.position.set(p.x, p.y + 4.75, p.z);
    group.add(m, post);
  });

  // --- far skyline that follows the camera
  const far = skyline({ count: Math.round(70 * q.sceneryDensity) + 20, radius: [Math.min(1300, q.drawDistance * 0.8), Math.min(2000, q.drawDistance * 1.2)], seed: 5, height: [80, 320], body: '#d9c7a0', windows: windowsTexture(9) });
  group.add(far);
  void style;
  return {
    group,
    update: (_t, focus) => { far.position.set(focus.x, 0, focus.z); },
  };
};
