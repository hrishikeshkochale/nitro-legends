// Procedural hypercar: paint, glass, lights, aero parts, animated wheels and brake glow.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { CarDef } from '../../../shared/cars';
import { FX, VEHICLE } from '../../../shared/config';
import { BodyProfile, GROUND_Y, WHEEL_REST_Y, bodyGeometry, bodyProfile, cabinGeometry } from './carBody';
import { PaintFinish, makePaint } from './paint';

export interface WheelVisual { steer: THREE.Group; spin: THREE.Group; disc: THREE.MeshStandardMaterial }

export interface CarVisualState {
  steer: number;
  wheelSpin: number[];
  compression: number[];
  brake: number;
  reversing: boolean;
  nitro: boolean;
  speed: number;
}

const box = (w: number, h: number, d: number, x: number, y: number, z: number, rx = 0): THREE.BufferGeometry => {
  const g = new THREE.BoxGeometry(w, h, d);
  if (rx) g.rotateX(rx);
  g.translate(x, y, z);
  return g;
};

export class CarModel {
  readonly root = new THREE.Group();
  readonly body = new THREE.Group();
  readonly wheels: WheelVisual[] = [];
  readonly paint: THREE.MeshPhysicalMaterial;
  readonly exhausts: THREE.Vector3[] = [];
  private tail: THREE.MeshStandardMaterial;
  private flames: THREE.Mesh[] = [];
  private head: THREE.MeshStandardMaterial;
  readonly profile: BodyProfile;
  readonly car: CarDef;

  constructor(car: CarDef, color: string, finish: PaintFinish = 'gloss', envMap: THREE.Texture | null = null) {
    this.car = car;
    const s = car.shape;
    const P = bodyProfile(s);
    this.profile = P;
    this.paint = makePaint(color, finish, envMap);
    const glass = new THREE.MeshPhysicalMaterial({ color: '#04070d', metalness: 0.1, roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.03, envMap, envMapIntensity: 0.7 });
    const dark = new THREE.MeshStandardMaterial({ color: '#0d0e11', roughness: 0.55, metalness: 0.2, envMap });
    const carbon = new THREE.MeshPhysicalMaterial({ color: s.accent, roughness: 0.35, metalness: 0.4, clearcoat: 0.8, envMap });
    const chrome = new THREE.MeshStandardMaterial({ color: '#e8e8ea', metalness: 1, roughness: 0.12, envMap, envMapIntensity: 1.4 });
    this.head = new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#e8f2ff', emissiveIntensity: 2.6, roughness: 0.2 });
    this.tail = new THREE.MeshStandardMaterial({ color: '#400000', emissive: '#ff1020', emissiveIntensity: 1.4, roughness: 0.3 });

    const shell = new THREE.Mesh(bodyGeometry(s, P), this.paint);
    shell.castShadow = true;
    shell.receiveShadow = true;
    this.body.add(shell);
    const cabin = new THREE.Mesh(cabinGeometry(s, P), glass);
    cabin.castShadow = true;
    this.body.add(cabin);

    const L = P.halfLen, W = s.width / 2;
    const zAt = (u: number): number => -L + u * L * 2;
    const darkParts: THREE.BufferGeometry[] = [];
    const accentParts: THREE.BufferGeometry[] = [];
    const chromeParts: THREE.BufferGeometry[] = [];
    const base = GROUND_Y + 0.11;
    // splitter, diffuser, grille
    darkParts.push(box(s.width * 0.86, 0.04, 0.35, 0, base + 0.02, L - 0.12));
    darkParts.push(box(s.width * 0.7, 0.16, 0.08, 0, base + 0.12, L - 0.05));
    darkParts.push(box(s.width * 0.8, 0.12, 0.45, 0, base + 0.08, -L + 0.2));
    for (let i = -3; i <= 3; i++) darkParts.push(box(0.02, 0.14, 0.45, i * 0.2, base + 0.12, -L + 0.22));
    // side sills between the wheels (visually lowers the body)
    {
      const [zf, zr] = P.wheelZ;
      const R = VEHICLE.wheelRadius;
      const len = zf - zr - 2 * (R + 0.12);
      for (const sx of [-1, 1]) darkParts.push(box(0.05, 0.13, len, sx * (P.halfWidth(0.5) - 0.005), base + 0.08, (zf + zr) / 2));
    }
    // side intakes
    const uI = P.cabin.u0 - 0.02;
    for (const sx of [-1, 1]) {
      const hw = P.halfWidth(uI);
      const g = box(0.06, 0.2, 0.55, sx * (hw - 0.02), base + 0.32, zAt(uI));
      darkParts.push(g);
      // mirrors
      darkParts.push(box(0.16, 0.07, 0.12, sx * (P.halfWidth(P.cabin.u1) * 0.85 + 0.1), P.top(P.cabin.u1) + 0.12, zAt(P.cabin.u1 - 0.02)));
    }
    if (s.intakes !== 'side') darkParts.push(box(0.36, 0.14, 0.5, 0, P.cabin.roof + 0.05, zAt(P.cabin.u0 + 0.06)));
    // spoilers
    const deckU = 0.05;
    const deckY = P.top(deckU);
    if (s.spoiler === 'wing' || s.spoiler === 'swan') {
      const h = s.spoiler === 'swan' ? 0.42 : 0.3;
      accentParts.push(box(s.width * 0.92, 0.05, 0.36, 0, deckY + h, zAt(deckU) + 0.05, -0.12));
      for (const sx of [-1, 1]) {
        accentParts.push(box(0.04, 0.24, 0.42, sx * s.width * 0.46, deckY + h + 0.08, zAt(deckU) + 0.05));
        darkParts.push(box(0.04, h, 0.12, sx * 0.4, deckY + h / 2, zAt(deckU) + 0.08));
      }
    } else if (s.spoiler === 'lip') {
      accentParts.push(box(s.width * 0.8, 0.04, 0.16, 0, deckY + 0.04, zAt(0.02), 0.25));
    } else if (s.spoiler === 'active') {
      accentParts.push(box(s.width * 0.78, 0.035, 0.38, 0, deckY + 0.06, zAt(0.07), -0.08));
    }
    if (s.tail === 'fin') accentParts.push(box(0.03, 0.22, L * 0.6, 0, P.top(0.25) + 0.1, zAt(0.22)));
    // exhausts
    const pipes = this.car.real.engine === 'W16' ? 4 : 2;
    for (let i = 0; i < pipes; i++) {
      const x = (i - (pipes - 1) / 2) * 0.16;
      const g = new THREE.CylinderGeometry(0.055, 0.055, 0.18, 14, 1, true);
      g.rotateX(Math.PI / 2);
      g.translate(x, base + 0.2, -L - 0.02);
      chromeParts.push(g);
      this.exhausts.push(new THREE.Vector3(x, base + 0.2, -L - 0.1));
    }
    const flameOuter = new THREE.MeshBasicMaterial({ color: new THREE.Color('#3a7bff').multiplyScalar(3), transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    const flameInner = new THREE.MeshBasicMaterial({ color: new THREE.Color('#d8f0ff').multiplyScalar(4), transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    for (const e of this.exhausts) {
      for (const [mat, r, l] of [[flameOuter, 0.09, FX.flameLength], [flameInner, 0.045, FX.flameLength * 0.6]] as const) {
        const cg = new THREE.ConeGeometry(r, l, 10, 1, true);
        cg.rotateX(-Math.PI / 2);
        cg.translate(0, 0, -l / 2);
        const f = new THREE.Mesh(cg, mat);
        f.position.copy(e);
        f.visible = false;
        f.renderOrder = 6;
        this.body.add(f);
        this.flames.push(f);
      }
    }
    const merged = (parts: THREE.BufferGeometry[], mat: THREE.Material): void => {
      if (!parts.length) return;
      const m = new THREE.Mesh(mergeGeometries(parts), mat);
      m.castShadow = true;
      this.body.add(m);
      parts.forEach((p) => p.dispose());
    };
    merged(darkParts, dark);
    merged(accentParts, carbon);
    merged(chromeParts, chrome);

    // lights
    const headParts: THREE.BufferGeometry[] = [];
    for (const sx of [-1, 1]) {
      const u = 0.9;
      const g = box(0.34, 0.05, 0.2, sx * (P.halfWidth(u) - 0.24), P.top(u) - 0.02, zAt(u), -0.25);
      g.rotateY(0);
      headParts.push(g);
    }
    this.body.add(new THREE.Mesh(mergeGeometries(headParts), this.head));
    const tailY = P.top(0.02) - 0.1;
    const tail = new THREE.Mesh(box(s.width * 0.82, 0.045, 0.04, 0, tailY, -L + 0.01), this.tail);
    this.body.add(tail);
    for (const sx of [-1, 1]) {
      const t2 = new THREE.Mesh(box(0.22, 0.09, 0.04, sx * (W - 0.24), tailY, -L + 0.0), this.tail);
      this.body.add(t2);
    }

    // wheels
    for (const [front, left] of [[true, true], [true, false], [false, true], [false, false]] as const) {
      const w = this.makeWheel(left, chrome, dark, carbon);
      const z = front ? P.wheelZ[0] : P.wheelZ[1];
      w.steer.position.set(left ? P.trackHalf : -P.trackHalf, WHEEL_REST_Y, z);
      this.body.add(w.steer);
      this.wheels.push(w);
    }
    this.root.add(this.body);
  }

  private makeWheel(left: boolean, chrome: THREE.Material, dark: THREE.Material, accent: THREE.Material): WheelVisual {
    const R = VEHICLE.wheelRadius, Wd = VEHICLE.wheelWidth;
    const steer = new THREE.Group();
    const spin = new THREE.Group();
    steer.add(spin);
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(R, R, Wd, 28, 1), new THREE.MeshStandardMaterial({ color: '#141414', roughness: 0.9 }));
    tire.rotation.z = Math.PI / 2;
    tire.castShadow = true;
    spin.add(tire);
    const side = left ? 1 : -1;
    const rimParts: THREE.BufferGeometry[] = [];
    const rim = new THREE.CylinderGeometry(R * 0.74, R * 0.74, 0.04, 28);
    rim.rotateZ(Math.PI / 2);
    rim.translate(side * (Wd / 2 - 0.01), 0, 0);
    rimParts.push(rim);
    for (let i = 0; i < 10; i++) {
      const sp = new THREE.BoxGeometry(0.03, R * 0.62, 0.05);
      sp.translate(0, R * 0.36, 0);
      sp.rotateX((i / 10) * Math.PI * 2);
      sp.translate(side * (Wd / 2 + 0.005), 0, 0);
      rimParts.push(sp);
    }
    const ring = new THREE.TorusGeometry(R * 0.74, 0.02, 6, 28);
    ring.rotateY(Math.PI / 2);
    ring.translate(side * (Wd / 2 + 0.01), 0, 0);
    rimParts.push(ring);
    const rimMesh = new THREE.Mesh(mergeGeometries(rimParts), chrome);
    spin.add(rimMesh);
    rimParts.forEach((p) => p.dispose());
    const hubBg = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.72, R * 0.72, 0.02, 20), dark);
    hubBg.rotation.z = Math.PI / 2;
    hubBg.position.x = side * (Wd / 2 - 0.04);
    spin.add(hubBg);
    const discMat = new THREE.MeshStandardMaterial({ color: '#5a5a5a', metalness: 0.8, roughness: 0.35, emissive: '#ff5a10', emissiveIntensity: 0 });
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.6, R * 0.6, 0.03, 24), discMat);
    disc.rotation.z = Math.PI / 2;
    disc.position.x = side * (Wd / 2 - 0.07);
    steer.add(disc);
    const caliper = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 0.12), accent);
    caliper.position.set(side * (Wd / 2 - 0.05), R * 0.42, -0.05);
    steer.add(caliper);
    return { steer, spin, disc: discMat };
  }

  update(st: CarVisualState, dt: number): void {
    for (let i = 0; i < 4; i++) {
      const w = this.wheels[i];
      const front = i < 2;
      w.steer.rotation.y = front ? -st.steer : 0;
      w.spin.rotation.x = st.wheelSpin[i];
      w.steer.position.y = VEHICLE.wheelAttachY - (VEHICLE.suspensionRest - st.compression[i]);
      const heat = st.brake * Math.min(1, st.speed / 25);
      w.disc.emissiveIntensity += ((heat > 0.2 ? 3.5 * heat : 0) - w.disc.emissiveIntensity) * Math.min(1, dt * (heat > 0.2 ? 3 : 0.8));
    }
    this.tail.emissiveIntensity = st.brake > 0.1 ? 4.5 : 1.4;
    this.tail.emissive.set(st.reversing ? '#ffffff' : '#ff1020');
  }

  setNitro(on: boolean, t: number): void {
    for (let i = 0; i < this.flames.length; i++) {
      const f = this.flames[i];
      f.visible = on;
      if (on) {
        const k = 0.75 + 0.35 * Math.sin(t * 60 + i * 1.7) + 0.15 * Math.sin(t * 23 + i);
        f.scale.set(1 + 0.15 * Math.sin(t * 40 + i), 1 + 0.15 * Math.cos(t * 37 + i), k);
      }
    }
  }

  setPaint(color: string, finish: PaintFinish): void {
    const fresh = makePaint(color, finish, this.paint.envMap);
    this.paint.copy(fresh);
    this.paint.needsUpdate = true;
    fresh.dispose();
  }

  dispose(): void {
    this.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
      const mat = m.material as THREE.Material | undefined;
      if (mat && !Array.isArray(mat)) mat.dispose();
    });
  }
}
