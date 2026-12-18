// Per-car visual effects: tyre smoke, skid marks, sparks, nitro flames, camera shake on impacts.
import * as THREE from 'three';
import { FX, QualityPreset, VEHICLE } from '../../../shared/config';
import { Track } from '../../../shared/tracks/track';
import { Gfx } from '../render/gfx';
import { CameraRig } from '../render/cameraRig';
import { BillboardParticles } from '../render/particles';
import { SkidMarks } from '../render/skidMarks';
import { CarEntity } from './carEntity';

const tmp = new THREE.Vector3();
const up = new THREE.Vector3();
const side = new THREE.Vector3();

export class CarFx {
  readonly smoke: BillboardParticles;
  readonly sparks: BillboardParticles;
  readonly skids: SkidMarks;
  private emitAcc = new Map<string, number>();
  private time = 0;
  /** total impact energy this frame for the local car (consumed by audio) */
  localImpact = 0;
  localScrape = false;

  constructor(readonly gfx: Gfx, readonly track: Track, readonly q: QualityPreset) {
    this.smoke = new BillboardParticles({ max: q.smokeMax, color: '#d8d8dc', life: FX.smokeLife, size: FX.smokeSize, growth: FX.smokeGrowth, rise: 0.9, drag: 1.6, opacity: FX.smokeOpacity });
    this.sparks = new BillboardParticles({ max: FX.sparkCount, additive: true, color: '#ffb347', life: FX.sparkLife, size: 0.14, growth: -0.6, rise: -9, drag: 0.6, opacity: 1.6 });
    this.skids = new SkidMarks(q.skidMax);
    gfx.scene.add(this.smoke.mesh, this.sparks.mesh, this.skids.mesh);
  }

  update(dt: number, cars: CarEntity[], local: CarEntity, cam: CameraRig): void {
    this.time += dt;
    this.localImpact = 0;
    this.localScrape = false;
    for (const car of cars) {
      const m = car.model;
      up.set(0, 1, 0).applyQuaternion(m.root.quaternion);
      side.set(1, 0, 0).applyQuaternion(m.root.quaternion);
      for (let i = 0; i < 4; i++) {
        const key = `${m.root.id}:${i}`;
        const skid = car.skid[i];
        if (!car.wheelContact[i] || skid < FX.skidMinSlip) { this.skids.add(key, null, side); continue; }
        m.wheels[i].steer.getWorldPosition(tmp);
        tmp.addScaledVector(up, -VEHICLE.wheelRadius + 0.02);
        this.skids.add(key, tmp.clone(), side);
        const rate = FX.smokeEmitPerSec * skid * (i >= 2 ? 1 : 0.5);
        let acc = (this.emitAcc.get(key) ?? 0) + rate * dt;
        while (acc >= 1) {
          acc -= 1;
          const v = car.velocity;
          this.smoke.emit(tmp.x, tmp.y + 0.45, tmp.z, v.x * 0.25 + (Math.random() - 0.5) * 2, 0.5 + Math.random(), v.z * 0.25 + (Math.random() - 0.5) * 2, 0.8 + skid);
        }
        this.emitAcc.set(key, acc);
      }
      m.setNitro(car.vis.nitro, this.time);
      // sparks from impacts / wall scrapes (simulated cars only)
      const veh = car.vehicle;
      if (veh) {
        const scraping = veh.timeSinceWall < 0.05 && veh.speed > 6;
        const hit = veh.lastImpact > veh.phys.mass * 12;
        if (scraping || hit) {
          const lat = veh.lateral;
          const sgn = lat > 0 ? -1 : 1; // wall on the side we're offset toward
          m.root.getWorldPosition(tmp);
          tmp.addScaledVector(side, sgn * 1.0).addScaledVector(up, -0.3);
          const n = hit ? 26 : 3;
          const v = car.velocity;
          for (let k = 0; k < n; k++) this.sparks.emit(tmp.x, tmp.y, tmp.z, v.x * 0.6 + (Math.random() - 0.5) * 8, 2 + Math.random() * 4, v.z * 0.6 + (Math.random() - 0.5) * 8);
          if (car === local) {
            this.localImpact = Math.max(this.localImpact, hit ? veh.lastImpact / veh.phys.mass : 0);
            this.localScrape = this.localScrape || scraping;
            if (hit) cam.addShake(Math.min(0.8, veh.lastImpact / veh.phys.mass / 60));
          }
        }
      }
    }
    this.smoke.update(dt);
    this.sparks.update(dt);
    this.skids.update(dt);
  }

  setVisible(v: boolean): void {
    this.smoke.mesh.visible = v;
    this.sparks.mesh.visible = v;
    this.skids.mesh.visible = v;
  }

  dispose(): void {
    this.gfx.scene.remove(this.smoke.mesh, this.sparks.mesh, this.skids.mesh);
    this.smoke.dispose();
    this.sparks.dispose();
    this.skids.dispose();
  }
}
