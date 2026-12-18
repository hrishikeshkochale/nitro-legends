// Stylized cartoon driver avatar built from primitives, with idle / victory / cheer / defeat animations.
import * as THREE from 'three';
import { DriverLook } from '../../../shared/drivers';

export type AvatarAnim = 'idle' | 'victory' | 'cheer' | 'defeat';

type Mat = THREE.MeshStandardMaterial;

export class Avatar {
  readonly root = new THREE.Group();
  private readonly rig = new THREE.Group();
  private readonly head = new THREE.Group();
  private readonly armL = new THREE.Group();
  private readonly armR = new THREE.Group();
  private readonly geos: THREE.BufferGeometry[] = [];
  private readonly mats: THREE.Material[] = [];
  anim: AvatarAnim = 'idle';
  private t = Math.random() * 10;

  constructor(readonly look: DriverLook) {
    const L = look;
    const robot = !!L.robot;
    const skin = this.mat(L.skin, robot ? 0.8 : 0, robot ? 0.3 : 0.65);
    const outfit = this.mat(L.outfit, robot ? 0.7 : 0.05, robot ? 0.35 : 0.7);
    const accent = this.mat(L.accent, 0.2, 0.5);
    const dark = this.mat('#1d1f27', 0.1, 0.6);
    const hair = this.mat(L.hairColor, 0, 0.8);
    const white = this.mat('#ffffff', 0, 0.4);
    const black = this.mat('#101010', 0, 0.3);
    const add = (parent: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1): THREE.Mesh => {
      this.geos.push(g);
      const mesh = new THREE.Mesh(g, m);
      mesh.position.set(x, y, z);
      mesh.scale.set(sx, sy, sz);
      mesh.castShadow = true;
      parent.add(mesh);
      return mesh;
    };
    const sph = (r: number, ws = 20, hs = 14) => new THREE.SphereGeometry(r, ws, hs);
    // legs + shoes
    for (const x of [-0.11, 0.11]) {
      add(this.rig, new THREE.CapsuleGeometry(0.07, 0.22, 4, 10), dark, x, 0.2, 0);
      add(this.rig, new THREE.BoxGeometry(0.13, 0.08, 0.22), black, x, 0.04, 0.04);
    }
    // torso
    if (robot) add(this.rig, new THREE.BoxGeometry(0.42, 0.42, 0.3), outfit, 0, 0.56, 0);
    else add(this.rig, new THREE.CapsuleGeometry(0.2, 0.22, 6, 16), outfit, 0, 0.58, 0, 1, 1, 0.8);
    add(this.rig, new THREE.CylinderGeometry(0.205, 0.205, 0.05, 20), accent, 0, 0.42, 0, 1, 1, 0.82); // belt
    // arms (pivot at shoulder)
    for (const [g, x] of [[this.armL, 0.25], [this.armR, -0.25]] as const) {
      g.position.set(x, 0.74, 0);
      add(g, new THREE.CapsuleGeometry(0.06, 0.22, 4, 10), outfit, 0, -0.15, 0);
      add(g, sph(0.065, 12, 10), skin, 0, -0.32, 0);
      this.rig.add(g);
    }
    // head
    this.head.position.set(0, 1.08, 0);
    this.rig.add(this.head);
    if (robot) add(this.head, new THREE.BoxGeometry(0.5, 0.42, 0.42), skin, 0, 0, 0);
    else add(this.head, sph(0.27, 28, 20), skin, 0, 0, 0, 1, 1.02, 0.96);
    if (!robot) for (const x of [-0.26, 0.26]) add(this.head, sph(0.06, 10, 8), skin, x, -0.01, 0, 0.6, 1, 1);
    // face
    const eyeZ = robot ? 0.215 : 0.235;
    if (L.eyewear !== 'visor') {
      for (const x of [-0.09, 0.09]) {
        add(this.head, sph(0.055, 14, 10), white, x, 0.03, eyeZ - 0.02, 1, 1.2, 0.6);
        add(this.head, sph(0.028, 10, 8), black, x, 0.03, eyeZ + 0.008, 1, 1.2, 0.6);
      }
    }
    if (!robot) {
      add(this.head, sph(0.04, 10, 8), skin, 0, -0.04, 0.26);
      const mouth = add(this.head, new THREE.TorusGeometry(0.06, 0.014, 6, 16, Math.PI), black, 0, -0.1, 0.235);
      mouth.rotation.z = Math.PI;
    } else add(this.head, new THREE.BoxGeometry(0.2, 0.03, 0.02), accent, 0, -0.11, 0.215);
    this.buildHair(L, hair, add, sph);
    this.buildEyewear(L, black, accent, add, eyeZ);
    this.buildHeadwear(L, outfit, accent, dark, hair, add, sph);
    this.buildProp(L, accent, add);
    this.root.add(this.rig);
    this.root.scale.setScalar(L.scale ?? 1);
  }

  private mat(c: string, metal: number, rough: number): Mat {
    const m = new THREE.MeshStandardMaterial({ color: c, metalness: metal, roughness: rough });
    this.mats.push(m);
    return m;
  }

  private buildHair(L: DriverLook, hair: Mat, add: AddFn, sph: SphFn): void {
    const h = this.head;
    switch (L.hair) {
      case 'short': add(h, new THREE.SphereGeometry(0.285, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.42), hair, 0, 0.02, -0.02); break;
      case 'long':
        add(h, new THREE.SphereGeometry(0.29, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), hair, 0, 0.02, -0.02);
        add(h, new THREE.CapsuleGeometry(0.2, 0.25, 4, 12), hair, 0, -0.18, -0.12, 1.3, 1, 0.6);
        break;
      case 'wild':
        for (let i = 0; i < 9; i++) {
          const a = (i / 9) * Math.PI * 2;
          add(h, new THREE.ConeGeometry(0.09, 0.26, 8), hair, Math.cos(a) * 0.25, 0.12 + Math.sin(i * 2.1) * 0.05, Math.sin(a) * 0.2 - 0.05).rotation.set(Math.sin(a) * 0.9, 0, -Math.cos(a) * 0.9);
        }
        break;
      case 'bun':
        add(h, new THREE.SphereGeometry(0.285, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.45), hair, 0, 0.02, -0.02);
        add(h, sph(0.12), hair, 0, 0.28, -0.1);
        break;
      case 'mohawk': for (let i = 0; i < 5; i++) add(h, new THREE.BoxGeometry(0.06, 0.16, 0.08), hair, 0, 0.27 - Math.abs(i - 2) * 0.02, 0.16 - i * 0.09); break;
      case 'curly': for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; add(h, sph(0.085, 10, 8), hair, Math.cos(a) * 0.2, 0.17 + (i % 2) * 0.05, Math.sin(a) * 0.17 - 0.04); } break;
      case 'ponytail':
        add(h, new THREE.SphereGeometry(0.285, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.45), hair, 0, 0.02, -0.02);
        add(h, new THREE.CapsuleGeometry(0.06, 0.22, 4, 10), hair, 0, -0.05, -0.3).rotation.x = 0.5;
        break;
      default: break;
    }
  }

  private buildEyewear(L: DriverLook, black: Mat, accent: Mat, add: AddFn, z: number): void {
    const h = this.head;
    const ring = (r: number, t: number) => new THREE.TorusGeometry(r, t, 8, 20);
    switch (L.eyewear) {
      case 'goggles':
        for (const x of [-0.1, 0.1]) add(h, ring(0.075, 0.022), accent, x, 0.04, z + 0.02);
        add(h, new THREE.TorusGeometry(0.28, 0.02, 6, 30), accent, 0, 0.04, 0, 1, 1, 0.97).rotation.x = Math.PI / 2;
        break;
      case 'glasses':
        for (const x of [-0.09, 0.09]) add(h, ring(0.065, 0.01), black, x, 0.03, z + 0.03);
        add(h, new THREE.BoxGeometry(0.06, 0.012, 0.01), black, 0, 0.04, z + 0.03);
        break;
      case 'monocle': add(h, ring(0.07, 0.012), accent, 0.09, 0.03, z + 0.03); add(h, new THREE.CylinderGeometry(0.004, 0.004, 0.3), accent, 0.15, -0.12, z); break;
      case 'shades': for (const x of [-0.09, 0.09]) add(h, new THREE.BoxGeometry(0.13, 0.07, 0.02), black, x, 0.04, z + 0.035); break;
      case 'visor': add(h, new THREE.BoxGeometry(0.42, 0.09, 0.03), accent, 0, 0.04, z + 0.01); accent.emissive.set(L.accent); accent.emissiveIntensity = 1.2; break;
      case 'eyepatch':
        add(h, new THREE.CircleGeometry(0.06, 16), black, 0.09, 0.04, z + 0.03);
        add(h, new THREE.TorusGeometry(0.275, 0.008, 4, 30), black, 0, 0.06, 0).rotation.set(Math.PI / 2, 0.35, 0);
        break;
      default: break;
    }
  }

  private buildHeadwear(L: DriverLook, outfit: Mat, accent: Mat, dark: Mat, hair: Mat, add: AddFn, sph: SphFn): void {
    const h = this.head;
    switch (L.headwear) {
      case 'aviator': {
        const leather = this.mat('#7a4a24', 0, 0.7);
        add(h, new THREE.SphereGeometry(0.295, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), leather, 0, 0.01, -0.01);
        for (const x of [-0.25, 0.25]) add(h, new THREE.BoxGeometry(0.06, 0.2, 0.14), leather, x, -0.1, 0);
        break;
      }
      case 'pirate': {
        const hat = this.mat('#1a1a1a', 0, 0.8);
        add(h, new THREE.CylinderGeometry(0.42, 0.42, 0.04, 3), hat, 0, 0.24, 0).rotation.y = Math.PI / 6;
        add(h, new THREE.CylinderGeometry(0.2, 0.27, 0.2, 16), hat, 0, 0.33, 0);
        add(h, sph(0.04, 8, 6), this.mat('#f5f5f5', 0, 0.5), 0, 0.33, 0.24);
        break;
      }
      case 'headphones':
        add(h, new THREE.TorusGeometry(0.3, 0.035, 8, 24, Math.PI), dark, 0, 0.02, 0);
        for (const x of [-0.29, 0.29]) add(h, new THREE.CylinderGeometry(0.1, 0.1, 0.08, 16), accent, x, 0, 0).rotation.z = Math.PI / 2;
        break;
      case 'tophat': {
        const hat = this.mat('#111111', 0.1, 0.5);
        add(h, new THREE.CylinderGeometry(0.36, 0.36, 0.03, 24), hat, 0, 0.22, 0);
        add(h, new THREE.CylinderGeometry(0.2, 0.2, 0.36, 24), hat, 0, 0.4, 0);
        add(h, new THREE.CylinderGeometry(0.205, 0.205, 0.06, 24), accent, 0, 0.26, 0);
        break;
      }
      case 'cap':
        add(h, new THREE.SphereGeometry(0.29, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.45), outfit, 0, 0.03, 0);
        add(h, new THREE.BoxGeometry(0.3, 0.025, 0.2), outfit, 0, 0.12, 0.3);
        break;
      case 'mask':
        add(h, sph(0.278, 28, 20), outfit, 0, 0, 0, 1, 1.02, 0.96);
        for (const x of [-0.09, 0.09]) add(h, new THREE.TorusGeometry(0.075, 0.018, 6, 16), accent, x, 0.03, 0.235);
        add(h, new THREE.ConeGeometry(0.05, 0.14, 4), accent, 0, 0.2, 0.2).rotation.x = 0.5;
        break;
      case 'antenna':
        add(h, new THREE.CylinderGeometry(0.012, 0.012, 0.22), dark, 0, 0.32, 0);
        { const bulb = this.mat(L.accent, 0, 0.3); bulb.emissive.set(L.accent); bulb.emissiveIntensity = 1.5; add(h, sph(0.045, 10, 8), bulb, 0, 0.45, 0); }
        break;
      case 'bandana':
        add(h, new THREE.TorusGeometry(0.275, 0.035, 6, 30), accent, 0, 0.12, 0, 1, 1, 0.95).rotation.x = Math.PI / 2;
        break;
      default: break;
    }
    void hair;
  }

  private buildProp(L: DriverLook, accent: Mat, add: AddFn): void {
    const r = this.rig;
    switch (L.prop) {
      case 'whistle': add(r, new THREE.CylinderGeometry(0.03, 0.03, 0.08, 10), this.mat('#d8d8d8', 0.9, 0.2), 0, 0.68, 0.19).rotation.z = Math.PI / 2; break;
      case 'airhorn': add(this.armR, new THREE.ConeGeometry(0.06, 0.16, 12, 1, true), accent, 0, -0.38, 0.05).rotation.x = -Math.PI / 2; break;
      case 'scarf': add(r, new THREE.TorusGeometry(0.15, 0.05, 8, 20), accent, 0, 0.82, 0, 1, 1, 0.9).rotation.x = Math.PI / 2; break;
      case 'bowtie': for (const x of [-0.05, 0.05]) add(r, new THREE.ConeGeometry(0.04, 0.08, 4), accent, x, 0.8, 0.17).rotation.z = x > 0 ? Math.PI / 2 : -Math.PI / 2; break;
      case 'cape': add(r, new THREE.PlaneGeometry(0.44, 0.6), accent, 0, 0.55, -0.2).rotation.x = 0.12; (accent as Mat).side = THREE.DoubleSide; break;
      default: break;
    }
  }

  update(dt: number): void {
    this.t += dt;
    const t = this.t;
    const r = this.rig, h = this.head, aL = this.armL, aR = this.armR;
    r.position.set(0, 0, 0); r.rotation.set(0, 0, 0); h.rotation.set(0, 0, 0);
    switch (this.anim) {
      case 'victory': {
        const j = Math.abs(Math.sin(t * 4.2));
        r.position.y = j * 0.32;
        r.rotation.y = Math.sin(t * 1.3) * 0.5;
        aL.rotation.set(0, 0, 2.7 + Math.sin(t * 8) * 0.25);
        aR.rotation.set(0, 0, -2.7 - Math.sin(t * 8) * 0.25);
        h.rotation.x = -0.25;
        break;
      }
      case 'cheer':
        r.position.y = Math.abs(Math.sin(t * 3)) * 0.08;
        aL.rotation.set(0, 0, 2.2 + Math.sin(t * 6) * 0.4);
        aR.rotation.set(0, 0, -0.3 - Math.max(0, Math.sin(t * 6)) * 0.3);
        break;
      case 'defeat':
        r.rotation.x = 0.18;
        h.rotation.x = 0.55 + Math.sin(t * 1.5) * 0.05;
        h.rotation.y = Math.sin(t * 2.4) * 0.35;
        aL.rotation.set(0.1, 0, 0.08);
        aR.rotation.set(0.1, 0, -0.08);
        r.position.y = -0.02;
        break;
      default:
        r.position.y = Math.sin(t * 2) * 0.015;
        h.rotation.y = Math.sin(t * 0.7) * 0.35;
        h.rotation.z = Math.sin(t * 0.9) * 0.05;
        aL.rotation.set(0, 0, 0.18 + Math.sin(t * 2) * 0.04);
        aR.rotation.set(0, 0, -0.18 - Math.sin(t * 2) * 0.04);
    }
  }

  dispose(): void {
    for (const g of this.geos) g.dispose();
    for (const m of this.mats) m.dispose();
    this.root.removeFromParent();
  }
}

type AddFn = (parent: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material, x?: number, y?: number, z?: number, sx?: number, sy?: number, sz?: number) => THREE.Mesh;
type SphFn = (r: number, ws?: number, hs?: number) => THREE.SphereGeometry;
