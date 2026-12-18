// GPU-instanced billboard particles (tyre smoke, dust) and additive spark points.
import * as THREE from 'three';
import { softDotTexture } from './textures';

export interface ParticleOpts { max: number; additive?: boolean; color: string; life: number; size: number; growth: number; rise: number; drag: number; opacity: number }

export class BillboardParticles {
  readonly mesh: THREE.Mesh;
  private pos: Float32Array;
  private data: Float32Array; // size, alpha
  private vel: Float32Array;
  private age: Float32Array;
  private life: Float32Array;
  private size0: Float32Array;
  private next = 0;
  private alive = 0;
  private geo: THREE.InstancedBufferGeometry;

  constructor(readonly o: ParticleOpts) {
    const N = o.max;
    this.pos = new Float32Array(N * 3);
    this.data = new Float32Array(N * 2);
    this.vel = new Float32Array(N * 3);
    this.age = new Float32Array(N).fill(1e9);
    this.life = new Float32Array(N).fill(1);
    this.size0 = new Float32Array(N);
    const base = new THREE.PlaneGeometry(1, 1);
    const g = new THREE.InstancedBufferGeometry();
    g.index = base.index;
    g.setAttribute('position', base.getAttribute('position'));
    g.setAttribute('uv', base.getAttribute('uv'));
    g.setAttribute('iPos', new THREE.InstancedBufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('iData', new THREE.InstancedBufferAttribute(this.data, 2).setUsage(THREE.DynamicDrawUsage));
    g.instanceCount = 0;
    this.geo = g;
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      blending: o.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: { map: { value: softDotTexture() }, color: { value: new THREE.Color(o.color) }, opacity: { value: o.opacity } },
      vertexShader: /* glsl */ `
        attribute vec3 iPos; attribute vec2 iData; varying vec2 vUv; varying float vA;
        void main() {
          vUv = uv; vA = iData.y;
          vec4 mv = modelViewMatrix * vec4(iPos, 1.0);
          mv.xy += position.xy * iData.x;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D map; uniform vec3 color; uniform float opacity; varying vec2 vUv; varying float vA;
        void main() {
          float a = texture2D(map, vUv).a * vA * opacity;
          if (a < 0.01) discard;
          gl_FragColor = vec4(color, a);
        }`,
    });
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
  }

  emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, sizeMul = 1): void {
    const i = this.next;
    this.next = (this.next + 1) % this.o.max;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
    this.age[i] = 0;
    this.life[i] = this.o.life * (0.7 + Math.random() * 0.6);
    this.size0[i] = this.o.size * sizeMul * (0.7 + Math.random() * 0.6);
  }

  update(dt: number): void {
    const N = this.o.max;
    let maxIdx = 0;
    this.alive = 0;
    const drag = Math.max(0, 1 - this.o.drag * dt);
    for (let i = 0; i < N; i++) {
      const a = this.age[i] + dt;
      this.age[i] = a;
      const L = this.life[i];
      if (a >= L) { this.data[i * 2 + 1] = 0; continue; }
      this.alive++;
      maxIdx = i + 1;
      this.vel[i * 3] *= drag; this.vel[i * 3 + 2] *= drag;
      this.vel[i * 3 + 1] = this.vel[i * 3 + 1] * drag + this.o.rise * dt;
      this.pos[i * 3] += this.vel[i * 3] * dt;
      this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
      this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      const f = a / L;
      this.data[i * 2] = this.size0[i] * (1 + this.o.growth * f);
      this.data[i * 2 + 1] = Math.min(1, f * 8) * (1 - f) * (1 - f);
    }
    this.geo.instanceCount = maxIdx;
    (this.geo.getAttribute('iPos') as THREE.InstancedBufferAttribute).needsUpdate = true;
    (this.geo.getAttribute('iData') as THREE.InstancedBufferAttribute).needsUpdate = true;
  }

  get count(): number { return this.alive; }

  dispose(): void {
    this.geo.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}
