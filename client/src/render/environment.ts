// Sky dome, lights, fog, ground and image-based lighting for a theme.
import * as THREE from 'three';
import { Track } from '../../../shared/tracks/track';
import { QualityPreset } from '../../../shared/config';
import { ThemeStyle } from './themes';
import { noiseTexture } from './textures';

export interface EnvHandles {
  group: THREE.Group;
  sun: THREE.DirectionalLight;
  envMap: THREE.Texture;
  sunDir: THREE.Vector3;
  update(focus: THREE.Vector3): void;
  dispose(): void;
}

function skyMaterial(style: ThemeStyle, sunDir: THREE.Vector3): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      top: { value: new THREE.Color(style.skyTop) },
      horizon: { value: new THREE.Color(style.skyHorizon) },
      bottom: { value: new THREE.Color(style.skyBottom) },
      sunDir: { value: sunDir.clone() },
      sunColor: { value: new THREE.Color(style.sunColor) },
      sunGlow: { value: style.sunGlow },
      stars: { value: style.stars ? 1 : 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position = p.xyww;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 top; uniform vec3 horizon; uniform vec3 bottom; uniform vec3 sunDir; uniform vec3 sunColor;
      uniform float sunGlow; uniform float stars;
      varying vec3 vDir;
      float hash(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 45.164))) * 43758.5453); }
      void main() {
        vec3 d = normalize(vDir);
        float h = d.y;
        vec3 col = h > 0.0 ? mix(horizon, top, pow(clamp(h, 0.0, 1.0), 0.55)) : mix(horizon, bottom, pow(clamp(-h * 4.0, 0.0, 1.0), 0.6));
        float s = max(dot(d, sunDir), 0.0);
        col += sunColor * (pow(s, 600.0) * 18.0 + pow(s, 12.0) * 0.45 * sunGlow + pow(s, 3.0) * 0.12 * sunGlow);
        if (stars > 0.5 && h > 0.05) {
          vec3 q = floor(d * 380.0);
          float st = step(0.9975, hash(q));
          col += vec3(st) * smoothstep(0.05, 0.4, h) * 0.9;
        }
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
}

export function buildEnvironment(renderer: THREE.WebGLRenderer, scene: THREE.Scene, style: ThemeStyle, track: Track | null, q: QualityPreset): EnvHandles {
  const group = new THREE.Group();
  group.name = 'environment';
  const sunDir = new THREE.Vector3(
    Math.cos(style.sunElevation) * Math.sin(style.sunAzimuth), Math.sin(style.sunElevation), Math.cos(style.sunElevation) * Math.cos(style.sunAzimuth),
  ).normalize();

  const sky = new THREE.Mesh(new THREE.SphereGeometry(3000, 32, 16), skyMaterial(style, sunDir));
  sky.frustumCulled = false;
  sky.renderOrder = -1;
  group.add(sky);

  // image based lighting: sky + coloured light panels rendered into a PMREM
  const envScene = new THREE.Scene();
  envScene.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), skyMaterial(style, sunDir)));
  style.envPanels.forEach((p, i) => {
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(30, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(p.color).multiplyScalar(p.intensity), side: THREE.DoubleSide }));
    const a = (i / style.envPanels.length) * Math.PI * 2 + 0.5;
    panel.position.set(Math.sin(a) * 35, 18 + i * 4, Math.cos(a) * 35);
    panel.lookAt(0, 0, 0);
    envScene.add(panel);
  });
  const ground = new THREE.Mesh(new THREE.CircleGeometry(48, 24), new THREE.MeshBasicMaterial({ color: new THREE.Color(style.ground).multiplyScalar(0.6) }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -2;
  envScene.add(ground);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envRT = pmrem.fromScene(envScene, 0.02);
  pmrem.dispose();
  envScene.traverse((o) => { const m = o as THREE.Mesh; if (m.geometry) m.geometry.dispose(); });
  scene.environment = envRT.texture;
  scene.environmentIntensity = style.night ? 0.8 : 1.0;
  scene.background = null;

  scene.fog = new THREE.FogExp2(new THREE.Color(style.fog), style.fogDensity * (1600 / q.drawDistance) ** 0.5);

  const hemi = new THREE.HemisphereLight(style.hemiSky, style.hemiGround, style.hemiIntensity);
  group.add(hemi);
  const sun = new THREE.DirectionalLight(style.sunColor, style.sunIntensity);
  sun.castShadow = q.shadows;
  sun.shadow.mapSize.set(q.shadowMapSize, q.shadowMapSize);
  const S = 60;
  sun.shadow.camera.left = -S; sun.shadow.camera.right = S; sun.shadow.camera.top = S; sun.shadow.camera.bottom = -S;
  sun.shadow.camera.near = 1; sun.shadow.camera.far = 400;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.04;
  group.add(sun);
  group.add(sun.target);

  // ground plane under everything
  if (track) {
    const b = track.bounds;
    const size = Math.max(b.maxX - b.minX, b.maxZ - b.minZ) + 3000;
    const gTex = noiseTexture(3, 256, 110, 150);
    gTex.repeat.set(size / 40, size / 40);
    const g = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshStandardMaterial({ color: style.ground, map: gTex, roughness: 1 }));
    g.rotation.x = -Math.PI / 2;
    g.position.set((b.minX + b.maxX) / 2, track.minY - (track.maxY - track.minY > 1.5 ? 30 : 0.06), (b.minZ + b.maxZ) / 2);
    g.receiveShadow = true;
    g.name = 'ground';
    group.add(g);
  }
  scene.add(group);

  return {
    group, sun, envMap: envRT.texture, sunDir,
    update(focus: THREE.Vector3) {
      sun.position.copy(focus).addScaledVector(sunDir, 150);
      sun.target.position.copy(focus);
      sky.position.copy(focus);
    },
    dispose() {
      scene.remove(group);
      group.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.geometry) m.geometry.dispose();
        const mat = m.material as THREE.Material | undefined;
        if (mat) mat.dispose();
      });
      envRT.dispose();
      scene.environment = null;
      scene.fog = null;
    },
  };
}
