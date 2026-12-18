// Studio scene behind the menu, lobby and garage: turntable car, driver avatar, glossy floor, orbit camera.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { CAMERA } from '../../../shared/config';
import { getCar } from '../../../shared/cars';
import { DriverLook } from '../../../shared/drivers';
import { Avatar } from './avatar';
import { CarModel } from './carModel';
import { GROUND_Y } from './carBody';
import { Gfx } from './gfx';
import { PaintFinish } from './paint';

export type ShowroomView = 'menu' | 'garage' | 'lobby';

const TURN_RATE = 0.25; // rad/s
const AVATAR_SPOT: Record<ShowroomView, [number, number, number]> = { // x, z, facing yaw
  menu: [-3.1, 2.6, 0.5],
  lobby: [3.1, 2.4, 0.1],
  garage: [-3.3, 2.2, 0.7],
};
const AVATAR_FOCUS = { dist: 3.4, height: 0.9, shift: -0.75, look: 0.85, rate: 4 };
const FRAMING: Record<ShowroomView, { dist: number; height: number; shift: number; yaw: number }> = {
  menu: { dist: 8.2, height: 1.9, shift: -2.3, yaw: 0.6 },
  lobby: { dist: 9.5, height: 2.4, shift: 0, yaw: 0.5 },
  garage: { dist: 6.8, height: 1.6, shift: -1.4, yaw: 0.75 },
};

export class Showroom {
  readonly group = new THREE.Group();
  private readonly turntable = new THREE.Group();
  private car: CarModel | null = null;
  private carKey = '';
  private avatar: Avatar | null = null;
  private avatarKey = '';
  private envRT: THREE.WebGLRenderTarget;
  private disposables: { dispose(): void }[] = [];
  private active = false;
  view: ShowroomView = 'menu';
  autoRotate = true;
  private yaw = 0.6;
  private pitch = 0.2;
  private dist = 8;
  private drag: { x: number; y: number } | null = null;
  private idle = 0;
  private focus = 0;
  focusAvatar = false;

  constructor(readonly gfx: Gfx) {
    const pmrem = new THREE.PMREMGenerator(gfx.renderer);
    const room = new RoomEnvironment();
    this.envRT = pmrem.fromScene(room, 0.04);
    pmrem.dispose();
    room.traverse((o) => { const m = o as THREE.Mesh; if (m.geometry) m.geometry.dispose(); });
    const own = <T extends { dispose(): void }>(x: T): T => { this.disposables.push(x); return x; };
    const floorTex = own(radialTexture(['#2a2f4a', '#121524', '#05060c']));
    const floor = new THREE.Mesh(own(new THREE.CircleGeometry(60, 64)), own(new THREE.MeshStandardMaterial({ color: '#ffffff', map: floorTex, roughness: 0.5, metalness: 0.1, envMapIntensity: 0.12 })));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    const disc = new THREE.Mesh(own(new THREE.CylinderGeometry(3.4, 3.5, 0.14, 64)), own(new THREE.MeshStandardMaterial({ color: '#1a1e30', roughness: 0.5, metalness: 0.5 })));
    disc.position.y = 0.07;
    disc.receiveShadow = true;
    const ring = new THREE.Mesh(own(new THREE.TorusGeometry(3.45, 0.035, 8, 120)), own(new THREE.MeshBasicMaterial({ color: '#22e6ff' })));
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.14;
    this.turntable.add(disc);
    const key = new THREE.SpotLight('#ffffff', 700, 40, 0.6, 0.6, 1.4);
    key.position.set(4, 11, 6);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.bias = -0.0004;
    const rimA = new THREE.PointLight('#ff2fd6', 90, 25, 1.5);
    rimA.position.set(-6, 6, -5);
    const rimB = new THREE.PointLight('#22e6ff', 90, 25, 1.5);
    rimB.position.set(6, 6, -5);
    const hemi = new THREE.HemisphereLight('#b9c6ff', '#20142e', 0.4);
    this.group.add(floor, this.turntable, ring, key, key.target, rimA, rimB, hemi);
    const el = gfx.renderer.domElement;
    el.addEventListener('pointerdown', (e) => { if (this.active && this.view === 'garage') { this.drag = { x: e.clientX, y: e.clientY }; el.setPointerCapture(e.pointerId); } });
    el.addEventListener('pointermove', (e) => {
      if (!this.drag) return;
      this.yaw -= (e.clientX - this.drag.x) * 0.008;
      this.pitch = Math.min(0.9, Math.max(0.02, this.pitch + (e.clientY - this.drag.y) * 0.005));
      this.drag = { x: e.clientX, y: e.clientY };
      this.idle = 0;
    });
    const end = () => { this.drag = null; };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('wheel', (e) => { if (this.active && this.view === 'garage') this.dist = Math.min(11, Math.max(4.5, this.dist + e.deltaY * 0.004)); }, { passive: true });
  }

  setCar(carId: string, paint: string, finish: PaintFinish): void {
    const key = `${carId}|${paint}|${finish}`;
    if (key === this.carKey) return;
    this.carKey = key;
    this.car?.dispose();
    this.car?.root.removeFromParent();
    const m = new CarModel(getCar(carId), paint, finish, this.envRT.texture);
    m.root.position.y = 0.14 - GROUND_Y;
    m.root.traverse((o) => { const mesh = o as THREE.Mesh; if (mesh.isMesh) mesh.castShadow = true; });
    m.update({ steer: 0.18, wheelSpin: [0, 0, 0, 0], compression: [0.12, 0.12, 0.12, 0.12], brake: 0, reversing: false, nitro: false, speed: 0 }, 0.016);
    this.turntable.add(m.root);
    this.car = m;
  }

  setDriver(look: DriverLook): void {
    const key = JSON.stringify(look);
    if (key === this.avatarKey) return;
    this.avatarKey = key;
    this.avatar?.dispose();
    this.avatar = new Avatar(look);
    this.placeAvatar();
    this.avatar.root.traverse((o) => { const mesh = o as THREE.Mesh; if (mesh.isMesh) mesh.castShadow = true; });
    this.group.add(this.avatar.root);
  }

  setAvatarAnim(a: 'idle' | 'victory' | 'cheer' | 'defeat'): void { if (this.avatar) this.avatar.anim = a; }

  private placeAvatar(): void {
    if (!this.avatar) return;
    const [x, z, ry] = AVATAR_SPOT[this.view];
    this.avatar.root.position.set(x, 0, z);
    this.avatar.root.rotation.y = ry;
  }

  setView(v: ShowroomView): void {
    if (v !== 'garage') this.focusAvatar = false;
    if (v === this.view) return;
    this.view = v;
    this.placeAvatar();
    const f = FRAMING[v];
    this.dist = f.dist;
    this.yaw = f.yaw;
  }

  show(): void {
    if (this.active) return;
    this.active = true;
    const s = this.gfx.scene;
    s.add(this.group);
    s.background = new THREE.Color('#05060c');
    s.environment = this.envRT.texture;
    s.environmentIntensity = 0.55;
    s.fog = new THREE.Fog('#05060c', 7, 24);
    this.gfx.camera.fov = CAMERA.fov;
    this.gfx.camera.updateProjectionMatrix();
  }

  hide(): void {
    if (!this.active) return;
    this.active = false;
    const s = this.gfx.scene;
    s.remove(this.group);
    s.background = null;
    s.environment = null;
    s.fog = null;
    this.drag = null;
  }

  get isActive(): boolean { return this.active; }

  update(dt: number): void {
    if (!this.active) return;
    this.idle += dt;
    if (this.autoRotate && (this.view !== 'garage' || this.idle > 4)) this.turntable.rotation.y += TURN_RATE * dt;
    this.avatar?.update(dt);
    const f = FRAMING[this.view];
    const k = 1 - Math.exp(-AVATAR_FOCUS.rate * dt);
    this.focus += ((this.focusAvatar && this.avatar ? 1 : 0) - this.focus) * k;
    const a = this.focus;
    const ap = this.avatar?.root.position ?? new THREE.Vector3();
    const cx = ap.x * a, cz = ap.z * a;
    const dist = this.dist + (AVATAR_FOCUS.dist - this.dist) * a;
    const cam = this.gfx.camera;
    const h = f.height + (AVATAR_FOCUS.height - f.height) * a + Math.sin(this.pitch) * dist * 0.5;
    cam.position.set(cx + Math.sin(this.yaw) * dist, h, cz + Math.cos(this.yaw) * dist);
    // look slightly beside the subject so it sits off-centre next to the UI panels
    const shift = f.shift + (AVATAR_FOCUS.shift - f.shift) * a;
    const side = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw)).multiplyScalar(shift);
    cam.lookAt(cx + side.x, 0.75 + (AVATAR_FOCUS.look - 0.75) * a, cz + side.z);
  }
}

/** Radial floor gradient (centre → edge) for the circular showroom floor. */
function radialTexture(stops: string[]): THREE.CanvasTexture {
  const n = 256;
  const c = document.createElement('canvas');
  c.width = c.height = n;
  const g = c.getContext('2d')!;
  const grd = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
  stops.forEach((col, i) => grd.addColorStop(i / (stops.length - 1) * (i === 1 ? 0.25 : 1), col));
  g.fillStyle = grd;
  g.fillRect(0, 0, n, n);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
