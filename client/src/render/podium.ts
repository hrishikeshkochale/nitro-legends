// Results podium: stage with three steps, the top-3 cars, name labels, confetti and an orbiting camera.
import * as THREE from 'three';
import { getCar } from '../../../shared/cars';
import { CarModel } from './carModel';
import { PaintFinish } from './paint';
import { labelTexture } from './textures';
import { GROUND_Y } from './carBody';
import { Avatar, AvatarAnim } from './avatar';
import { parseDriver } from '../../../shared/drivers';

export interface PodiumEntry { place: number; name: string; carId: string; paint: string; finish: string; line: string; driver: string }

/** Where the avatars stand: beside their car on the step; a local loser stands on the stage floor. */
const AVATAR_OFF = { x: 1.35, z: 3.6, loser: [7.6, 4.2] as const, scale: 1.2 };

const STEP = [
  { x: 0, h: 1.3, color: '#ffcc33' },
  { x: -4.3, h: 0.85, color: '#cfd6e6' },
  { x: 4.3, h: 0.5, color: '#d68a4a' },
];
const CONFETTI = 260;

export class Podium {
  readonly group = new THREE.Group();
  readonly focus = new THREE.Vector3();
  private models: CarModel[] = [];
  private avatars: Avatar[] = [];
  private disposables: { dispose(): void }[] = [];
  private confetti: THREE.InstancedMesh;
  private conf: { p: THREE.Vector3; v: number; r: THREE.Euler; w: number }[] = [];
  private t = 0;
  private readonly m4 = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly look = new THREE.Vector3();

  constructor(readonly scene: THREE.Scene, envMap: THREE.Texture | null, at: THREE.Vector3, entries: PodiumEntry[], loserDriver: string | null = null) {
    this.group.position.copy(at);
    this.focus.copy(at).add(new THREE.Vector3(0, 2.1, 0));
    const own = <T extends { dispose(): void }>(x: T): T => { this.disposables.push(x); return x; };
    const stageMat = own(new THREE.MeshStandardMaterial({ color: '#141828', metalness: 0.4, roughness: 0.6, envMap }));
    const stage = new THREE.Mesh(own(new THREE.CylinderGeometry(17, 17.5, 0.5, 64)), stageMat);
    stage.position.y = 0.25;
    stage.receiveShadow = true;
    const ring = new THREE.Mesh(own(new THREE.TorusGeometry(17.1, 0.12, 8, 96)), own(new THREE.MeshBasicMaterial({ color: '#22e6ff' })));
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.5;
    this.group.add(stage, ring);
    STEP.forEach((s, i) => {
      const mat = own(new THREE.MeshStandardMaterial({ color: '#1d2236', metalness: 0.3, roughness: 0.5, envMap }));
      const box = new THREE.Mesh(own(new THREE.BoxGeometry(3.9, s.h, 5.6)), mat);
      box.position.set(s.x, 0.5 + s.h / 2, 0);
      box.castShadow = box.receiveShadow = true;
      const trim = new THREE.Mesh(own(new THREE.BoxGeometry(3.96, 0.1, 5.66)), own(new THREE.MeshBasicMaterial({ color: s.color })));
      trim.position.set(s.x, 0.5 + s.h - 0.07, 0);
      const num = own(labelTexture(String(i + 1), { fg: s.color, w: 128, h: 128, font: 'italic 900 100px system-ui, sans-serif' }));
      const plate = new THREE.Mesh(own(new THREE.PlaneGeometry(Math.min(1.2, s.h * 1.1), Math.min(1.2, s.h * 1.1))), own(new THREE.MeshBasicMaterial({ map: num, transparent: true })));
      plate.position.set(s.x, 0.5 + (s.h - 0.12) / 2, 2.81);
      this.group.add(box, trim, plate);
    });
    for (const e of entries) {
      const s = STEP[e.place - 1];
      if (!s) continue;
      const model = new CarModel(getCar(e.carId), e.paint, e.finish as PaintFinish, envMap);
      model.root.position.set(s.x, 0.5 + s.h - GROUND_Y, 0);
      model.root.rotation.y = e.place === 1 ? 0.35 : e.place === 2 ? 0.55 : 0.15;
      model.update({ steer: 0.25, wheelSpin: [0, 0, 0, 0], compression: [0.15, 0.15, 0.15, 0.15], brake: 0, reversing: false, nitro: false, speed: 0 }, 0.016);
      this.models.push(model);
      this.group.add(model.root);
      const tex = own(labelTexture(`${e.name}  ·  ${e.line}`, { bg: 'rgba(8,10,22,0.78)', fg: '#ffffff', w: 512, h: 80 }));
      const spr = new THREE.Sprite(own(new THREE.SpriteMaterial({ map: tex, depthWrite: false })));
      spr.scale.set(5.2, 0.81, 1);
      spr.position.set(s.x, 0.5 + s.h + 2.6, 0);
      this.group.add(spr);
      this.addAvatar(e.driver, e.place === 1 ? 'victory' : 'cheer', s.x + AVATAR_OFF.x, 0.5, AVATAR_OFF.z);
    }
    if (loserDriver !== null) this.addAvatar(loserDriver, 'defeat', AVATAR_OFF.loser[0], 0.5, AVATAR_OFF.loser[1]);
    const key = new THREE.SpotLight('#ffffff', 900, 40, 0.75, 0.5, 1.5);
    key.position.set(2, 14, 12);
    key.target.position.set(0, 1.5, 0);
    const fill = new THREE.PointLight('#bcd4ff', 250, 40, 1.5);
    fill.position.set(-6, 6, 10);
    const rim = new THREE.PointLight('#ff2fd6', 110, 30, 1.6);
    rim.position.set(-7, 11, -8);
    const rim2 = new THREE.PointLight('#22e6ff', 110, 30, 1.6);
    rim2.position.set(7, 11, -8);
    this.group.add(key, key.target, fill, rim, rim2);
    // confetti
    const cg = own(new THREE.PlaneGeometry(0.16, 0.26));
    const cm = own(new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
    this.confetti = new THREE.InstancedMesh(cg, cm, CONFETTI);
    const palette = ['#ffcc33', '#22e6ff', '#ff2fd6', '#3dff6e', '#ffffff'].map((c) => new THREE.Color(c));
    for (let i = 0; i < CONFETTI; i++) {
      this.conf.push({ p: new THREE.Vector3((Math.random() - 0.5) * 18, 4 + Math.random() * 12, (Math.random() - 0.5) * 10), v: 1 + Math.random() * 1.5, r: new THREE.Euler(Math.random() * 6, Math.random() * 6, 0), w: 2 + Math.random() * 4 });
      this.confetti.setColorAt(i, palette[i % palette.length]);
    }
    this.group.add(this.confetti);
    scene.add(this.group);
  }

  private addAvatar(driver: string, anim: AvatarAnim, x: number, y: number, z: number): void {
    const av = new Avatar(parseDriver(driver).look);
    av.anim = anim;
    av.root.position.set(x, y, z);
    av.root.scale.multiplyScalar(AVATAR_OFF.scale);
    av.root.rotation.y = -x * 0.04;
    av.root.traverse((o) => { if ((o as THREE.Mesh).isMesh) o.castShadow = true; });
    this.avatars.push(av);
    this.group.add(av.root);
  }

  update(dt: number, cam: THREE.PerspectiveCamera): void {
    this.t += dt;
    for (const a of this.avatars) a.update(dt);
    const a = Math.sin(this.t * 0.18) * 0.3;
    const r = 17;
    const c = this.group.position;
    cam.position.set(c.x + Math.sin(a) * r, c.y + 4.8, c.z + Math.cos(a) * r);
    // aim left of the podium so it sits in the right part of the screen, beside the results panel
    this.look.set(-Math.cos(a), 0, Math.sin(a)).multiplyScalar(6.6).add(this.focus);
    cam.lookAt(this.look);
    for (let i = 0; i < this.conf.length; i++) {
      const k = this.conf[i];
      k.p.y -= k.v * dt;
      k.p.x += Math.sin(this.t * 1.3 + i) * dt * 0.6;
      if (k.p.y < 0.6) k.p.y += 14;
      k.r.x += k.w * dt; k.r.y += k.w * 0.7 * dt;
      this.q.setFromEuler(k.r);
      this.m4.compose(k.p, this.q, new THREE.Vector3(1, 1, 1));
      this.confetti.setMatrixAt(i, this.m4);
    }
    this.confetti.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.scene.remove(this.group);
    for (const m of this.models) m.dispose();
    for (const a of this.avatars) a.dispose();
    for (const d of this.disposables) d.dispose();
    this.confetti.dispose();
  }
}
