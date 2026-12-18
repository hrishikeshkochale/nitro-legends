// Drag Strip: floodlight towers with beams and light pools, grandstands with a crowd, distance boards
// and a working staging tree driven by the race countdown.
import * as THREE from 'three';
import { MODES, SCENERY } from '../../../../shared/config';
import { rng } from '../../../../shared/math';
import { SceneryBuilder, instanced, mat4 } from '../scenery';
import { beamTexture } from '../sceneryTextures';
import { labelTexture, softDotTexture } from '../textures';

const K = SCENERY.drag;
type Bulb = { mat: THREE.MeshBasicMaterial; on: THREE.Color; off: THREE.Color };

function bulb(color: string): Bulb {
  const on = new THREE.Color(color).multiplyScalar(2.6);
  const off = new THREE.Color(color).multiplyScalar(0.08);
  return { mat: new THREE.MeshBasicMaterial({ color: off.clone(), toneMapped: false }), on, off };
}

export const dragScenery: SceneryBuilder = (track, _style, q) => {
  const group = new THREE.Group();
  const r = rng(5);
  const start = track.frameAt(track.def.startS);
  const edge = start.w + track.def.shoulder + 0.6;
  const at = (s: number, lateral: number, y = 0) => {
    const f = track.frameAt(s);
    return new THREE.Vector3(f.p.x + f.r.x * lateral, f.p.y + y, f.p.z + f.r.z * lateral);
  };
  const yawTo = (side: number) => Math.atan2(start.r.x * side, start.r.z * side); // local -z faces the strip

  // --- floodlight towers
  const H = K.towerHeight;
  const pole = new THREE.CylinderGeometry(0.3, 0.45, H, 8); pole.translate(0, H / 2, 0);
  const bank = new THREE.BoxGeometry(6, 2.6, 0.5); bank.rotateX(-0.5); bank.translate(0, H + 0.6, -0.6);
  const face = new THREE.PlaneGeometry(5.6, 2.2); face.rotateY(Math.PI); face.rotateX(-0.5); face.translate(0, H + 0.6, -0.88);
  const beam = new THREE.CylinderGeometry(1.0, 7, H, 16, 1, true); beam.rotateX(0.55); beam.translate(0, H / 2 + 0.8, -K.towerOff * 0.7);
  const pool = new THREE.PlaneGeometry(1, 1); pool.rotateX(-Math.PI / 2);
  const towers: { m: THREE.Matrix4 }[] = [], pools: { m: THREE.Matrix4 }[] = [];
  for (let s = track.def.startS - 80; s < track.length - 20; s += K.towerSpacing) {
    for (const side of [-1, 1]) {
      const p = at(s, side * (edge + K.towerOff));
      towers.push({ m: mat4(p.x, p.y, p.z, yawTo(side)) });
      const c = at(s, side * start.w * 0.45, 0.05);
      pools.push({ m: mat4(c.x, c.y, c.z, 0, 34, 1, 40) });
    }
  }
  const steel = new THREE.MeshStandardMaterial({ color: '#5a606c', roughness: 0.5, metalness: 0.7 });
  group.add(instanced(pole, steel, towers, true), instanced(bank, steel, towers));
  group.add(instanced(face, new THREE.MeshBasicMaterial({ color: new THREE.Color('#f2f6ff').multiplyScalar(4), toneMapped: false }), towers));
  const beams = instanced(beam, new THREE.MeshBasicMaterial({ map: beamTexture(), color: '#cfe0ff', transparent: true, opacity: 0.05, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }), towers);
  beams.renderOrder = 2;
  const poolMesh = instanced(pool, new THREE.MeshBasicMaterial({ map: softDotTexture(), color: '#9fb2d6', transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), pools);
  poolMesh.renderOrder = 1;
  group.add(beams, poolMesh);

  // --- grandstands with a crowd along the first stretch
  const rows = K.standRows;
  const step = new THREE.BoxGeometry(1, 1, 1);
  const standItems: { m: THREE.Matrix4 }[] = [], crowd: { m: THREE.Matrix4; c: THREE.Color }[] = [];
  const s0 = track.def.startS - 30, s1 = s0 + K.standLength;
  for (const side of [-1, 1]) {
    const mid = at((s0 + s1) / 2, 0);
    for (let k = 0; k < rows; k++) {
      const lat = side * (edge + 6 + k * 1.1);
      const p = at((s0 + s1) / 2, lat);
      standItems.push({ m: mat4(p.x, mid.y + k * 0.55 / 2 + 0.3, p.z, 0, 1.1, 0.6 + k * 0.55, K.standLength) });
    }
    const roofP = at((s0 + s1) / 2, side * (edge + 6 + rows * 0.55));
    standItems.push({ m: mat4(roofP.x, mid.y + rows * 0.55 + 4.5, roofP.z, 0, rows * 1.2 + 2, 0.3, K.standLength + 4) });
    const perSide = Math.round((K.crowd * q.sceneryDensity) / 2);
    for (let i = 0; i < perSide; i++) {
      const k = Math.floor(r() * rows);
      const s = s0 + 2 + r() * (K.standLength - 4);
      const p = at(s, side * (edge + 6 + k * 1.1));
      crowd.push({ m: mat4(p.x, mid.y + 0.6 + k * 0.55 + 0.35, p.z, 0, 0.45, 0.7 + r() * 0.2, 0.4), c: new THREE.Color().setHSL(r(), 0.6, 0.45) });
    }
  }
  group.add(instanced(step, new THREE.MeshStandardMaterial({ color: '#3a3f4b', roughness: 0.8 }), standItems, true));
  if (crowd.length) group.add(instanced(step, new THREE.MeshStandardMaterial({ roughness: 0.9 }), crowd));

  // --- distance boards at the quarter and half mile
  const dists: [number, string][] = [[MODES.drag.distances.quarter, '1/4 MILE'], [MODES.drag.distances.half, '1/2 MILE']];
  for (const [d, text] of dists) {
    for (const side of [-1, 1]) {
      const p = at(track.def.startS + d, side * (edge + 1.5));
      const board = new THREE.Mesh(new THREE.PlaneGeometry(9, 2.6), new THREE.MeshBasicMaterial({ map: labelTexture(text, { bg: '#0b0e18', fg: '#ffcc00', w: 512, h: 148 }), toneMapped: false, side: THREE.DoubleSide }));
      board.position.set(p.x, p.y + 6.5, p.z);
      board.rotation.y = Math.atan2(start.t.x, start.t.z) + Math.PI; // faces oncoming cars
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.3, 5.2, 0.3), steel);
      post.position.set(p.x, p.y + 2.6, p.z);
      group.add(board, post);
    }
  }

  // --- staging tree in the median at the line: stage (white), three ambers, green, red
  const tree = new THREE.Group();
  const base = at(track.def.startS + 2.5, 0);
  tree.position.copy(base);
  tree.rotation.y = Math.atan2(start.t.x, start.t.z) + Math.PI;
  const mast = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.6, 0.16), steel);
  mast.position.y = 1.3;
  tree.add(mast);
  const bulbs = { stage: bulb('#ffffff'), a1: bulb('#ffb000'), a2: bulb('#ffb000'), a3: bulb('#ffb000'), green: bulb('#2bff5e'), red: bulb('#ff2020') };
  const ball = new THREE.SphereGeometry(0.085, 10, 8);
  const order: (keyof typeof bulbs)[] = ['stage', 'a1', 'a2', 'a3', 'green', 'red'];
  order.forEach((k, i) => {
    for (const side of [-1, 1]) {
      const m = new THREE.Mesh(ball, bulbs[k].mat);
      m.position.set(side * 0.16, 2.5 - i * 0.27, 0.02);
      tree.add(m);
    }
  });
  group.add(tree);
  const set = (k: keyof typeof bulbs, on: boolean) => bulbs[k].mat.color.copy(on ? bulbs[k].on : bulbs[k].off);
  const signal = (toGo: number | null) => {
    set('stage', true);
    set('red', false);
    const sec = toGo === null ? Infinity : toGo / 1000;
    set('a1', sec <= 3 && sec > 0);
    set('a2', sec <= 2 && sec > 0);
    set('a3', sec <= 1 && sec > 0);
    set('green', sec <= 0);
  };
  signal(0);
  return { group, signal };
};
