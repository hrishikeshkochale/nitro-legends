// Portrait thumbnails of driver avatars (lobby rows, name tags, HUD bubbles), rendered once per look with a
// small dedicated WebGL renderer and cached as data URLs.
import * as THREE from 'three';
import { DriverLook } from '../../../shared/drivers';
import { Avatar } from './avatar';

const SIZE = 128;
let renderer: THREE.WebGLRenderer | null = null;
let failed = false;
const cache = new Map<string, string>();
let scene: THREE.Scene;
let camera: THREE.PerspectiveCamera;

function init(): boolean {
  if (renderer) return true;
  if (failed) return false;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = SIZE;
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true });
    renderer.setSize(SIZE, SIZE, false);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    scene = new THREE.Scene();
    scene.add(new THREE.HemisphereLight('#dfe8ff', '#3a2a50', 2.2));
    const key = new THREE.DirectionalLight('#ffffff', 2.6);
    key.position.set(1.2, 2, 3);
    scene.add(key);
    camera = new THREE.PerspectiveCamera(30, 1, 0.1, 20);
    camera.position.set(0.35, 1.2, 2.2);
    camera.lookAt(0, 1.02, 0);
    return true;
  } catch {
    failed = true;
    return false;
  }
}

/** Data URL portrait for a look ('' if WebGL is unavailable). */
export function avatarThumb(look: DriverLook): string {
  const key = JSON.stringify(look);
  const hit = cache.get(key);
  if (hit !== undefined) return hit;
  if (!init() || !renderer) return '';
  const a = new Avatar(look);
  a.anim = 'idle';
  a.update(0);
  const s = look.scale ?? 1;
  a.root.position.y = (1 - s) * 1.05; // keep heads framed for small drivers
  scene.add(a.root);
  renderer.render(scene, camera);
  const url = renderer.domElement.toDataURL('image/png');
  a.dispose();
  cache.set(key, url);
  return url;
}
