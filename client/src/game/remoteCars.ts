// Remote players: snapshot buffers -> interpolated CarEntity poses, visual state and physics proxies.
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { VEHICLE } from '../../../shared/config';
import { getCar } from '../../../shared/cars';
import { PlayerView } from '../../../shared/lobby';
import { RemoteTrack } from '../../../shared/sim/interp';
import { CarSnap, SNAP_FLAGS } from '../../../shared/sim/protocol';
import { chassisHalf } from '../../../shared/sim/vehicle';
import { GHOST_PROXY_GROUPS } from '../../../shared/sim/world';
import { BumpSource, softBump } from '../../../shared/sim/softBump';
import { PaintFinish } from '../render/paint';
import { CarEntity } from './carEntity';
import { RaceSession } from './raceSession';

export interface RemoteCar {
  id: string;
  name: string;
  entity: CarEntity;
  track: RemoteTrack;
  proxy: RAPIER.RigidBody | null;
  visible: boolean;
  last: CarSnap | null;
  stepT: number; // seconds since last render pose (for proxy extrapolation)
}

const tmpP = new THREE.Vector3();
const tmpQ = new THREE.Quaternion();

export class RemoteCars {
  readonly cars = new Map<string, RemoteCar>();

  constructor(readonly session: RaceSession, readonly collisions: boolean) {
    session.onFixedStep.push((dt) => this.stepProxies(dt));
  }

  ensure(p: PlayerView): RemoteCar {
    let rc = this.cars.get(p.id);
    if (rc) return rc;
    const s = this.session;
    const car = getCar(p.carId);
    const entity = new CarEntity(s.gfx.scene, car, p.paint, p.finish as PaintFinish, s.scene.env.envMap, null);
    entity.model.root.visible = false;
    let proxy: RAPIER.RigidBody | null = null;
    if (this.collisions) {
      const g = s.scene.track.gridSlot(p.slot);
      proxy = s.pw.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(g.p.x, g.p.y + 1, g.p.z));
      const h = chassisHalf(car);
      // not solid: a stand-in cannot be pushed back, so it shoves the local car through softBump() instead
      s.pw.world.createCollider(RAPIER.ColliderDesc.cuboid(h.x, h.y, h.z).setCollisionGroups(GHOST_PROXY_GROUPS), proxy);
    }
    rc = { id: p.id, name: p.name, entity, track: new RemoteTrack(), proxy, visible: false, last: null, stepT: 0 };
    this.cars.set(p.id, rc);
    s.others.push(entity);
    return rc;
  }

  push(id: string, snap: CarSnap, arrival: number): void {
    this.cars.get(id)?.track.buf.push(snap, arrival);
  }

  remove(id: string): void {
    const rc = this.cars.get(id);
    if (!rc) return;
    const s = this.session;
    const i = s.others.indexOf(rc.entity);
    if (i >= 0) s.others.splice(i, 1);
    if (rc.proxy) s.pw.world.removeRigidBody(rc.proxy);
    rc.entity.dispose();
    this.cars.delete(id);
  }

  /** Per render frame: advance playback, update poses and visual state. */
  update(serverNow: number, dt: number): void {
    for (const rc of this.cars.values()) {
      if (!rc.track.update(serverNow)) continue;
      const pose = rc.track.pose;
      const s = rc.track.current!;
      tmpP.set(pose.p.x, pose.p.y, pose.p.z);
      tmpQ.set(pose.q.x, pose.q.y, pose.q.z, pose.q.w);
      const e = rc.entity;
      e.setPose(tmpP, tmpQ);
      e.velocity.set(pose.v.x, pose.v.y, pose.v.z);
      if (!rc.visible) { rc.visible = true; e.model.root.visible = true; }
      const speed = Math.hypot(pose.v.x, pose.v.y, pose.v.z);
      const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(tmpQ);
      const fwdSpeed = fwd.x * pose.v.x + fwd.y * pose.v.y + fwd.z * pose.v.z;
      const f = s.flags;
      const vs = e.vis;
      vs.steer += (s.steer - vs.steer) * Math.min(1, dt * 12);
      for (let i = 0; i < 4; i++) {
        vs.wheelSpin[i] += (fwdSpeed / VEHICLE.wheelRadius) * dt;
        vs.compression[i] = f & SNAP_FLAGS.air ? 0 : 0.12;
        e.wheelContact[i] = !(f & SNAP_FLAGS.air);
        e.skid[i] = i >= 2 && f & SNAP_FLAGS.drift ? 0.9 : f & SNAP_FLAGS.handbrake && speed > 8 && i >= 2 ? 0.6 : 0;
      }
      vs.brake = f & SNAP_FLAGS.brake ? 1 : f & SNAP_FLAGS.handbrake ? 0.6 : 0;
      vs.reversing = !!(f & SNAP_FLAGS.reverse);
      vs.nitro = !!(f & SNAP_FLAGS.nitro);
      vs.speed = speed;
      e.drifting = !!(f & SNAP_FLAGS.drift);
      e.driftAngle = s.drift;
      e.rpmNorm = s.rpm;
      e.gear = s.gear;
      rc.last = s;
      rc.stepT = 0;
    }
  }

  /** Each physics step: move kinematic proxies along the rendered pose (extrapolated by velocity) and bump the local car. */
  private stepProxies(dt: number): void {
    const near: BumpSource[] = [];
    for (const rc of this.cars.values()) {
      if (!rc.proxy || !rc.visible) continue;
      rc.stepT += dt;
      const p = rc.track.pose;
      rc.proxy.setNextKinematicTranslation({ x: p.p.x + p.v.x * rc.stepT, y: p.p.y + p.v.y * rc.stepT, z: p.p.z + p.v.z * rc.stepT });
      rc.proxy.setNextKinematicRotation(p.q);
      near.push({ body: rc.proxy, velocity: p.v });
    }
    if (!this.session.spectating) softBump(this.session.vehicle, near, dt);
  }

  dispose(): void {
    for (const id of [...this.cars.keys()]) this.remove(id);
  }
}
