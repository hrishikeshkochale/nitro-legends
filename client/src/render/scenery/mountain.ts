// Mountain Pass: rock walls on the uphill side, a grassy drop on the valley side, pines and a far range.
import * as THREE from 'three';
import { SCENERY } from '../../../../shared/config';
import { rng } from '../../../../shared/math';
import { SceneryBuilder, instanced, mat4, placeAlong, trees } from '../scenery';
import { rockTexture } from '../sceneryTextures';
import { insideSide, profileHeight, terrainRibbon } from '../terrain';
import { mountainRange } from './distant';

const K = SCENERY.mountain;

export const mountainScenery: SceneryBuilder = (track, style, q) => {
  const group = new THREE.Group();
  const r = rng(91);
  const up = insideSide(track);
  const valleyY = track.minY - 30; // matches the environment ground slab
  const wall: [number, number][] = [[0, -0.2], [2.5, 1.5], [7, 9], [16, K.wallRise * 0.7], [K.wallWidth, K.wallRise]];
  const drop: [number, number][] = [[0, -0.3], [5, -1.5], [K.dropWidth * 0.5, -K.drop * 0.5], [K.dropWidth, 0]];
  const rockTex = rockTexture('#77736c');
  const rock = new THREE.MeshStandardMaterial({ color: '#b8b2a8', map: rockTex, roughness: 0.95, flatShading: true });
  const grass = new THREE.MeshStandardMaterial({ color: style.ground, roughness: 1, flatShading: true });
  const walls = new THREE.Mesh(terrainRibbon(track, up, wall, 7, 2), rock);
  const slope = new THREE.Mesh(terrainRibbon(track, -up, drop, 5, 4, valleyY), grass);
  walls.receiveShadow = slope.receiveShadow = true;
  group.add(walls, slope);

  // pines on the slope and on top of the walls
  const height = (prof: [number, number][], p: { x: number; z: number; s: number }) => {
    const f = track.frameAt(p.s);
    return f.p.y + profileHeight(prof, Math.hypot(p.x - f.p.x, p.z - f.p.z) - (f.w + track.def.shoulder + 0.5));
  };
  const low = placeAlong(track, { spacing: K.pineSpacing / q.sceneryDensity, minOff: 4, maxOff: K.dropWidth - 4, seed: 61, sides: [-up], clearance: 3 });
  const high = placeAlong(track, { spacing: K.pineSpacing * 1.6 / q.sceneryDensity, minOff: K.wallWidth - 8, maxOff: K.wallWidth - 1, seed: 62, sides: [up], clearance: 6 });
  const pines = [...low.map((p) => ({ ...p, y: height(drop, p) - 0.4 })), ...high.map((p) => ({ ...p, y: height(wall, p) - 0.4 }))];
  group.add(trees(pines, 8, ['#24462a', '#2e5533', '#1f3d25', '#35603a'], 1.1));

  // boulders at the foot of the walls
  const rocks = placeAlong(track, { spacing: 20 / q.sceneryDensity, minOff: 0.5, maxOff: 2.5, seed: 63, sides: [up], clearance: 0.5 });
  group.add(instanced(new THREE.DodecahedronGeometry(1, 0), rock, rocks.map((p) => {
    const s = 0.6 + r() * 1.6;
    return { m: mat4(p.x, height(wall, p), p.z, r() * 6, s, s * 0.8, s) };
  }), true));

  // far range that follows the camera
  const range = mountainRange({
    count: K.peakCount, radius: [Math.min(K.peakRadius[0], q.drawDistance * 0.8), Math.min(K.peakRadius[1], q.drawDistance * 1.3)], seed: 3,
    height: K.peakHeight, rock: '#5d6878', snow: '#f4f7fb', haze: style.skyHorizon, hazeMix: 0.45,
  });
  group.add(range);
  return { group, update: (_t, focus) => { range.position.set(focus.x, 0, focus.z); } };
};
