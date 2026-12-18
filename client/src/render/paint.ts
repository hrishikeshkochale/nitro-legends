// Car paint materials: gloss clearcoat with metallic flake, plus unlockable finishes.
import * as THREE from 'three';
import { flakeNormalMap } from './textures';

export type PaintFinish = 'gloss' | 'matte' | 'chrome' | 'pearlescent' | 'chameleon';
export const FINISHES: PaintFinish[] = ['gloss', 'matte', 'pearlescent', 'chrome', 'chameleon'];

export function makePaint(color: string, finish: PaintFinish, envMap: THREE.Texture | null): THREE.MeshPhysicalMaterial {
  const m = new THREE.MeshPhysicalMaterial({
    color, envMap, envMapIntensity: 1.2,
    metalness: 0.55, roughness: 0.32,
    clearcoat: 1, clearcoatRoughness: 0.04,
    normalMap: flakeNormalMap(), normalScale: new THREE.Vector2(0.12, 0.12),
  });
  switch (finish) {
    case 'matte':
      m.metalness = 0.15; m.roughness = 0.62; m.clearcoat = 0; m.normalScale.set(0.03, 0.03);
      break;
    case 'chrome':
      m.metalness = 1; m.roughness = 0.06; m.clearcoat = 0.6; m.envMapIntensity = 1.8; m.normalScale.set(0, 0);
      m.color.lerp(new THREE.Color('#ffffff'), 0.55);
      break;
    case 'pearlescent':
      m.metalness = 0.35; m.roughness = 0.22; m.iridescence = 0.85; m.iridescenceIOR = 1.35;
      m.iridescenceThicknessRange = [180, 420];
      m.sheen = 0.6; m.sheenColor = new THREE.Color('#ffffff');
      break;
    case 'chameleon':
      m.metalness = 0.8; m.roughness = 0.18; m.iridescence = 1; m.iridescenceIOR = 1.9;
      m.iridescenceThicknessRange = [300, 900];
      break;
    default:
      break;
  }
  return m;
}
