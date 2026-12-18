// Chase / far / hood / bumper / look-back cameras with speed FOV, nitro kick and shake.
import * as THREE from 'three';
import { CAMERA } from '../../../shared/config';

export type CamMode = 'chase' | 'far' | 'hood' | 'bumper';
export const CAM_MODES: CamMode[] = ['chase', 'far', 'hood', 'bumper'];

export interface CamTarget {
  position: THREE.Vector3;
  quaternion: THREE.Quaternion;
  velocity: THREE.Vector3;
  speedFrac: number; // speed / top speed
  nitro: boolean;
}

export class CameraRig {
  mode: CamMode = 'chase';
  lookBack = false;
  private yaw = 0;
  private pos = new THREE.Vector3();
  private initialized = false;
  private shake = 0;
  private fov: number = CAMERA.fov;
  private tmp = new THREE.Vector3();
  private time = 0;

  constructor(readonly camera: THREE.PerspectiveCamera) {}

  cycle(): CamMode {
    this.mode = CAM_MODES[(CAM_MODES.indexOf(this.mode) + 1) % CAM_MODES.length];
    return this.mode;
  }

  addShake(a: number): void { this.shake = Math.min(1, this.shake + a); }
  snap(): void { this.initialized = false; }

  update(t: CamTarget, dt: number): void {
    this.time += dt;
    const cam = this.camera;
    const fwd = this.tmp.set(0, 0, 1).applyQuaternion(t.quaternion);
    const carYaw = Math.atan2(fwd.x, fwd.z);
    const vel = t.velocity;
    const sp = Math.hypot(vel.x, vel.z);
    let targetYaw = carYaw;
    if (sp > 5) {
      const velYaw = Math.atan2(vel.x, vel.z);
      let d = velYaw - carYaw;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      if (Math.abs(d) < 1.6) targetYaw = carYaw + d * CAMERA.driftSwing;
    }
    if (!this.initialized) { this.yaw = targetYaw; }
    let dy = targetYaw - this.yaw;
    dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    this.yaw += dy * Math.min(1, CAMERA.yawStiffness * dt);

    const back = this.lookBack ? -1 : 1;
    if (this.mode === 'chase' || this.mode === 'far') {
      const c = this.mode === 'chase' ? CAMERA.chase : CAMERA.farChase;
      const dist = c.distance + CAMERA.speedPullback * t.speedFrac;
      const yaw = this.yaw + (this.lookBack ? Math.PI : 0);
      const desired = new THREE.Vector3(
        t.position.x - Math.sin(yaw) * dist, t.position.y + c.height, t.position.z - Math.cos(yaw) * dist,
      );
      if (!this.initialized || this.lookBack) this.pos.copy(desired);
      else {
        const k = Math.min(1, CAMERA.followStiffness * dt);
        this.pos.x += (desired.x - this.pos.x) * Math.min(1, k * 2.5);
        this.pos.z += (desired.z - this.pos.z) * Math.min(1, k * 2.5);
        this.pos.y += (desired.y - this.pos.y) * k;
      }
      cam.position.copy(this.pos);
      const look = new THREE.Vector3(
        t.position.x + Math.sin(yaw) * c.lookAhead, t.position.y + c.lookHeight, t.position.z + Math.cos(yaw) * c.lookAhead,
      );
      cam.lookAt(look);
    } else {
      const c = this.mode === 'hood' ? CAMERA.hood : CAMERA.bumper;
      const off = new THREE.Vector3(0, c.height, c.forward).applyQuaternion(t.quaternion);
      cam.position.copy(t.position).add(off);
      const fw = new THREE.Vector3(0, 0, back * 10).applyQuaternion(t.quaternion);
      cam.lookAt(cam.position.clone().add(fw).add(new THREE.Vector3(0, -0.2, 0)));
      this.pos.copy(cam.position);
    }
    this.initialized = true;

    // FOV + shake
    const targetFov = CAMERA.fov + CAMERA.fovSpeedGain * t.speedFrac + (t.nitro ? CAMERA.fovNitroKick : 0);
    this.fov += (targetFov - this.fov) * Math.min(1, CAMERA.fovLerp * dt);
    cam.fov = this.fov;
    cam.updateProjectionMatrix();
    const sh = this.shake + (t.nitro ? CAMERA.shakeNitro : 0) * Math.min(1, t.speedFrac * 1.5);
    if (sh > 0.001) {
      const tt = this.time * 40;
      cam.position.x += Math.sin(tt * 1.3) * sh * 0.08;
      cam.position.y += Math.sin(tt * 1.7 + 1) * sh * 0.06;
      cam.rotation.z += Math.sin(tt) * sh * 0.01;
    }
    this.shake = Math.max(0, this.shake - CAMERA.shakeDecay * dt * this.shake - dt * 0.2);
  }
}
