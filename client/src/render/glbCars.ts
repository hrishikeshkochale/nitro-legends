// Optional user-supplied car models: /client/public/models/cars/<id>.glb (listed at build time).
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { carModels } from 'virtual:nitro-assets';

const cache = new Map<string, Promise<THREE.Object3D | null>>();

export function hasCarGlb(id: string): boolean { return carModels.includes(`${id}.glb`); }

export function loadCarGlb(id: string): Promise<THREE.Object3D | null> {
  if (!hasCarGlb(id)) return Promise.resolve(null);
  let p = cache.get(id);
  if (!p) {
    p = new GLTFLoader().loadAsync(`${import.meta.env.BASE_URL}models/cars/${id}.glb`).then((g) => {
      const o = g.scene;
      // normalise: fit length to ~4.6 m, sit on the ground plane used by the procedural cars
      const box = new THREE.Box3().setFromObject(o);
      const size = box.getSize(new THREE.Vector3());
      const s = 4.6 / Math.max(size.z, size.x, 0.01);
      o.scale.setScalar(s);
      box.setFromObject(o);
      o.position.y -= box.min.y + 0.69;
      o.traverse((c) => { const m = c as THREE.Mesh; if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
      return o;
    }).catch(() => null);
    cache.set(id, p);
  }
  return p.then((o) => (o ? o.clone() : null));
}
