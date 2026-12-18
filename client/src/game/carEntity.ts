// A car in the 3D scene: procedural model + transform interpolation + visual state.
import * as THREE from 'three';
import { CarDef } from '../../../shared/cars';
import { Vehicle } from '../../../shared/sim/vehicle';
import { CarModel, CarVisualState } from '../render/carModel';
import { PaintFinish } from '../render/paint';
import { loadCarGlb } from '../render/glbCars';

export class CarEntity {
  readonly model: CarModel;
  readonly prevPos = new THREE.Vector3();
  readonly currPos = new THREE.Vector3();
  readonly prevQuat = new THREE.Quaternion();
  readonly currQuat = new THREE.Quaternion();
  readonly velocity = new THREE.Vector3();
  readonly vis: CarVisualState = { steer: 0, wheelSpin: [0, 0, 0, 0], compression: [0.1, 0.1, 0.1, 0.1], brake: 0, reversing: false, nitro: false, speed: 0 };
  drifting = false;
  driftAngle = 0;
  rpmNorm = 0;
  gear = 0;
  skid = [0, 0, 0, 0];
  wheelContact = [true, true, true, true];

  constructor(readonly scene: THREE.Scene, readonly car: CarDef, color: string, finish: PaintFinish, env: THREE.Texture | null, public vehicle: Vehicle | null = null) {
    this.model = new CarModel(car, color, finish, env);
    scene.add(this.model.root);
    void loadCarGlb(car.id).then((glb) => {
      if (!glb) return;
      this.model.body.children.forEach((c) => { if (!this.model.wheels.some((w) => w.steer === c)) c.visible = false; });
      this.model.body.add(glb);
    });
    if (vehicle) { this.capture(); this.capture(); }
  }

  /** Copy the physics state after a fixed step (local / simulated cars). */
  capture(): void {
    const v = this.vehicle;
    if (!v) return;
    this.prevPos.copy(this.currPos);
    this.prevQuat.copy(this.currQuat);
    const t = v.body.translation(), r = v.body.rotation(), lv = v.body.linvel();
    this.currPos.set(t.x, t.y, t.z);
    this.currQuat.set(r.x, r.y, r.z, r.w);
    this.velocity.set(lv.x, lv.y, lv.z);
    const vs = this.vis;
    vs.steer = v.steerAngle;
    for (let i = 0; i < 4; i++) {
      vs.wheelSpin[i] = v.wheels[i].spin;
      vs.compression[i] = v.wheels[i].contact ? v.wheels[i].compression : 0;
      this.skid[i] = v.wheels[i].skid;
      this.wheelContact[i] = v.wheels[i].contact;
    }
    vs.brake = Math.max(v.input.brake * (v.gearbox.reverse ? 0 : 1), v.input.handbrake ? 0.6 : 0);
    vs.reversing = v.gearbox.reverse;
    vs.nitro = v.nitroActive;
    vs.speed = v.speed;
    this.drifting = v.drift.active;
    this.driftAngle = v.drift.angle;
    this.rpmNorm = v.gearbox.rpmNorm;
    this.gear = v.gearbox.gear;
  }

  /** Set the transform directly (remote cars, already interpolated). */
  setPose(p: THREE.Vector3, q: THREE.Quaternion): void {
    this.prevPos.copy(p); this.currPos.copy(p);
    this.prevQuat.copy(q); this.currQuat.copy(q);
  }

  render(alpha: number, dt: number): void {
    const root = this.model.root;
    root.position.lerpVectors(this.prevPos, this.currPos, alpha);
    root.quaternion.slerpQuaternions(this.prevQuat, this.currQuat, alpha);
    this.model.update(this.vis, dt);
  }

  get position(): THREE.Vector3 { return this.model.root.position; }
  get quaternion(): THREE.Quaternion { return this.model.root.quaternion; }

  dispose(): void {
    this.scene.remove(this.model.root);
    this.model.dispose();
  }
}
