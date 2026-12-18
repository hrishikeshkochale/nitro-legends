// Fading skid marks: a ring buffer of road-aligned quads in one draw call.
import * as THREE from 'three';
import { FX } from '../../../shared/config';

export class SkidMarks {
  readonly mesh: THREE.Mesh;
  private pos: Float32Array;
  private birth: Float32Array;
  private geo: THREE.BufferGeometry;
  private next = 0;
  private time = 0;
  private last = new Map<string, THREE.Vector3>();
  private mat: THREE.ShaderMaterial;

  constructor(readonly max: number) {
    this.pos = new Float32Array(max * 4 * 3);
    this.birth = new Float32Array(max * 4).fill(-1e6);
    const idx = new Uint32Array(max * 6);
    for (let i = 0; i < max; i++) {
      const v = i * 4;
      idx.set([v, v + 2, v + 1, v + 1, v + 2, v + 3], i * 6);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('birth', new THREE.BufferAttribute(this.birth, 1).setUsage(THREE.DynamicDrawUsage));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    this.geo = g;
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      uniforms: { time: { value: 0 }, fade: { value: FX.skidFadeSec } },
      vertexShader: /* glsl */ `
        attribute float birth; uniform float time; uniform float fade; varying float vA;
        void main() { vA = clamp(1.0 - (time - birth) / fade, 0.0, 1.0) * 0.55; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        varying float vA;
        void main() { if (vA < 0.01) discard; gl_FragColor = vec4(0.02, 0.02, 0.025, vA); }`,
    });
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
  }

  /** Add a mark from the previous point for this key (car+wheel) to p. Call with null to break the trail. */
  add(key: string, p: THREE.Vector3 | null, side: THREE.Vector3): void {
    if (!p) { this.last.delete(key); return; }
    const prev = this.last.get(key);
    if (!prev) { this.last.set(key, p.clone()); return; }
    const d = prev.distanceTo(p);
    if (d < 0.35) return;
    if (d > 4) { prev.copy(p); return; }
    const w = FX.skidWidth / 2;
    const i = this.next;
    this.next = (this.next + 1) % this.max;
    const o = i * 12;
    const pts = [
      prev.x + side.x * w, prev.y + 0.03, prev.z + side.z * w,
      prev.x - side.x * w, prev.y + 0.03, prev.z - side.z * w,
      p.x + side.x * w, p.y + 0.03, p.z + side.z * w,
      p.x - side.x * w, p.y + 0.03, p.z - side.z * w,
    ];
    this.pos.set(pts, o);
    this.birth.fill(this.time, i * 4, i * 4 + 4);
    const pa = this.geo.getAttribute('position') as THREE.BufferAttribute;
    const ba = this.geo.getAttribute('birth') as THREE.BufferAttribute;
    pa.needsUpdate = true;
    ba.needsUpdate = true;
    prev.copy(p);
  }

  update(dt: number): void {
    this.time += dt;
    this.mat.uniforms.time.value = this.time;
  }

  dispose(): void { this.geo.dispose(); this.mat.dispose(); }
}
