// Coastal Highway at sunset: rolling hills inland, cliffs down to an animated ocean, palms and rocks.
import * as THREE from 'three';
import { SCENERY } from '../../../../shared/config';
import { rng } from '../../../../shared/math';
import { SceneryBuilder, instanced, mat4, placeAlong } from '../scenery';
import { rippleNormalTexture, rockTexture } from '../sceneryTextures';
import { insideSide, interiorFill, profileHeight, terrainRibbon } from '../terrain';

const K = SCENERY.coast;

/** Palm trunk with its lean baked in, and a crown of drooping fronds at the top. */
function palmGeometries(): { trunk: THREE.BufferGeometry; crown: THREE.BufferGeometry } {
  const H = 10, LEAN = 1.6;
  const trunk = new THREE.CylinderGeometry(0.18, 0.32, H, 7, 6);
  trunk.translate(0, H / 2, 0);
  const p = trunk.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i) / H; p.setX(i, p.getX(i) + y * y * LEAN); }
  trunk.computeVertexNormals();
  const fronds: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 8; i++) {
    const f = new THREE.PlaneGeometry(0.9, 4.2, 1, 4);
    f.translate(0, 2.1, 0);
    const fp = f.attributes.position as THREE.BufferAttribute;
    for (let k = 0; k < fp.count; k++) { const y = fp.getY(k); fp.setZ(k, -0.09 * y * y); } // droop
    f.rotateX(-Math.PI / 2 + 0.5);
    f.rotateY((i / 8) * Math.PI * 2);
    f.translate(LEAN, H, 0);
    fronds.push(f);
  }
  const crown = mergeAll(fronds);
  crown.computeVertexNormals();
  return { trunk, crown };
}

function mergeAll(gs: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const pos: number[] = [], idx: number[] = [];
  for (const g of gs) {
    const base = pos.length / 3;
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) pos.push(p.getX(i), p.getY(i), p.getZ(i));
    const ix = g.index!;
    for (let i = 0; i < ix.count; i++) idx.push(base + ix.getX(i));
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setIndex(idx);
  return out;
}

export const coastScenery: SceneryBuilder = (track, style, q) => {
  const group = new THREE.Group();
  const r = rng(77);
  const inside = insideSide(track);
  const seaY = track.minY - K.seaBelow;
  const fillY = track.minY - 2;
  // inland hills (inside the loop) with a skirt down to the interior fill
  const inland: [number, number][] = [[0, -0.25], [6, 0.4], [22, K.inlandRise * 0.4], [K.inlandWidth, K.inlandRise], [K.inlandWidth + 4, 0]];
  const grass = new THREE.MeshStandardMaterial({ color: '#8c8a52', roughness: 1, flatShading: true });
  const hill = new THREE.Mesh(terrainRibbon(track, inside, inland, 6, 3, fillY), grass);
  hill.receiveShadow = true;
  const fill = new THREE.Mesh(interiorFill(track, fillY, K.inlandWidth), grass);
  // seaward cliffs
  const cliff: [number, number][] = [[0, -0.3], [3, -0.8], [8, -5], [K.cliffWidth * 0.6, -K.cliffDrop * 0.6], [K.cliffWidth, 0]];
  const rockTex = rockTexture('#8a6f5e');
  rockTex.repeat.set(1, 1);
  const rock = new THREE.MeshStandardMaterial({ color: '#c79a82', map: rockTex, roughness: 0.95, flatShading: true });
  const cliffs = new THREE.Mesh(terrainRibbon(track, -inside, cliff, 8, 5, seaY - 6), rock);
  cliffs.receiveShadow = true;
  group.add(hill, fill, cliffs);

  // ocean: large reflective plane with scrolling ripples
  const b = track.bounds;
  const size = Math.max(b.maxX - b.minX, b.maxZ - b.minZ) + 7000;
  const ripples = rippleNormalTexture().clone();
  ripples.wrapS = ripples.wrapT = THREE.RepeatWrapping;
  ripples.repeat.set(size / 30, size / 30);
  ripples.needsUpdate = true;
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshStandardMaterial({
    color: '#1d4a6e', roughness: 0.12, metalness: 0.55, normalMap: ripples, normalScale: new THREE.Vector2(0.45, 0.45),
  }));
  sea.rotation.x = -Math.PI / 2;
  sea.position.set((b.minX + b.maxX) / 2, seaY, (b.minZ + b.maxZ) / 2);
  group.add(sea);

  // palms along the inland verge, a few on the cliff edge
  const { trunk, crown } = palmGeometries();
  const palms = placeAlong(track, { spacing: K.palmSpacing / q.sceneryDensity, minOff: 3, maxOff: 34, seed: 21, sides: [inside], clearance: 3 });
  const edge = placeAlong(track, { spacing: K.palmSpacing * 3 / q.sceneryDensity, minOff: 1.5, maxOff: 3, seed: 22, sides: [-inside], clearance: 1 });
  const items: { m: THREE.Matrix4; c: THREE.Color }[] = [];
  for (const p of [...palms, ...edge]) {
    const f = track.frameAt(p.s);
    const off = Math.hypot(p.x - f.p.x, p.z - f.p.z) - (f.w + track.def.shoulder + 0.5);
    const y = f.p.y + profileHeight(p.side === inside ? inland : cliff, off) - 0.3;
    const s = 0.8 + r() * 0.5;
    items.push({ m: mat4(p.x, y, p.z, r() * 6.28, s), c: new THREE.Color().setHSL(0.27 + r() * 0.06, 0.55, 0.28 + r() * 0.1) });
  }
  group.add(instanced(trunk, new THREE.MeshStandardMaterial({ color: '#6e5238', roughness: 0.9 }), items.map((i) => ({ m: i.m })), true));
  group.add(instanced(crown, new THREE.MeshStandardMaterial({ roughness: 0.8, side: THREE.DoubleSide }), items, true));

  // boulders on the cliff tops
  const rocks = placeAlong(track, { spacing: K.rockSpacing / q.sceneryDensity, minOff: 1, maxOff: 10, seed: 23, sides: [-inside], clearance: 1 });
  const boulder = new THREE.DodecahedronGeometry(1, 0);
  group.add(instanced(boulder, rock, rocks.map((p) => {
    const f = track.frameAt(p.s);
    const off = Math.hypot(p.x - f.p.x, p.z - f.p.z) - (f.w + track.def.shoulder + 0.5);
    const s = 0.8 + r() * 2.2;
    return { m: mat4(p.x, f.p.y + profileHeight(cliff, off), p.z, r() * 6, s, s * 0.7, s) };
  }), true));

  void style;
  return { group, update: (t) => { ripples.offset.set(t * K.waveSpeed, t * K.waveSpeed * 0.6); } };
};
