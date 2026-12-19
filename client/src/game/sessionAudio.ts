// Connects the local car (and remote cars) to engine synths and sound effects.
import * as THREE from 'three';
import { audio } from '../audio/audioCore';
import { EngineSound } from '../audio/engineSound';
import { LoopSfx, sfx } from '../audio/sfx';
import { Vehicle } from '../../../shared/sim/vehicle';
import { AUDIO, FX } from '../../../shared/config';
import { Input } from '../input/input';
import { CarEntity } from './carEntity';

export class SessionAudio {
  private engine: EngineSound;
  private loops = new LoopSfx();
  private wasNitro = false;
  private remotes = new Map<CarEntity, EngineSound>();
  private scrapeCd = 0;
  private impactCd = 0;
  muted = false;
  /** Spectating: silence the (parked) local car but keep remote engines. */
  localOff = false;

  constructor(readonly vehicle: Vehicle, readonly input: Input) {
    this.engine = new EngineSound(vehicle.car.real.engine, vehicle.phys.redline);
    this.engine.onBlowOff = () => sfx.bov();
  }

  update(dt: number, cam: THREE.Camera, impact: number, scrape: boolean, others: CarEntity[]): void {
    const v = this.vehicle;
    const vol = this.muted || this.localOff ? 0 : 1;
    const load = Math.max(v.input.throttle, v.nitroActive ? 1 : 0);
    this.engine.update(v.gearbox.rpmNorm, load, vol);
    let slip = 0;
    for (const w of v.wheels) if (w.contact) slip = Math.max(slip, w.skid);
    if (slip < FX.skidMinSlip) slip = 0; // screech only where smoke and skid marks show too
    const quiet = this.muted || this.localOff;
    this.loops.update(quiet ? 0 : slip, v.nitroActive && !quiet);
    if (v.nitroActive && !this.wasNitro) { sfx.nitroStart(); this.input.rumble(0.3, 0.6, 250); }
    this.wasNitro = v.nitroActive;
    if (v.gearbox.shifted !== 0) sfx.shift();
    this.impactCd -= dt; this.scrapeCd -= dt;
    if (impact > AUDIO.impactMinSpeed && this.impactCd <= 0) {
      sfx.impact(Math.min(1, impact / 40));
      this.input.rumble(Math.min(1, impact / 30), 0.4, 220);
      this.impactCd = 0.25;
    }
    if (scrape && this.scrapeCd <= 0) { sfx.scrape(); this.input.rumble(0.1, 0.5, 80); this.scrapeCd = 0.1; }
    // listener follows the camera; remote engines are spatialised
    const ctx = audio.ctx;
    if (ctx) {
      const l = ctx.listener;
      const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion);
      if (l.positionX) {
        l.positionX.value = cam.position.x; l.positionY.value = cam.position.y; l.positionZ.value = cam.position.z;
        l.forwardX.value = fwd.x; l.forwardY.value = fwd.y; l.forwardZ.value = fwd.z;
        l.upX.value = 0; l.upY.value = 1; l.upZ.value = 0;
      }
    }
    for (const o of others) {
      let e = this.remotes.get(o);
      if (!e) { e = new EngineSound(o.car.real.engine, 8500, true); this.remotes.set(o, e); }
      const d = o.position.distanceTo(cam.position);
      e.setPosition(o.position.x, o.position.y, o.position.z);
      e.update(o.rpmNorm, 0.7, this.muted || d > AUDIO.remoteEngineMaxDist ? 0 : 0.8);
    }
    for (const [o, e] of this.remotes) if (!others.includes(o)) { e.dispose(); this.remotes.delete(o); }
  }

  dispose(): void {
    this.engine.dispose();
    this.loops.dispose();
    for (const e of this.remotes.values()) e.dispose();
  }
}
