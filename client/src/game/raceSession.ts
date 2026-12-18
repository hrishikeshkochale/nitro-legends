// Runs a race on the client: physics world, local car, cameras, HUD, effects.
import * as THREE from 'three';
import { PHYSICS } from '../../../shared/config';
import { getCar } from '../../../shared/cars';
import { ModeId } from '../../../shared/tracks/defs';
import { PhysicsWorld } from '../../../shared/sim/world';
import { Vehicle, VehicleInput } from '../../../shared/sim/vehicle';
import { BotDriver } from '../../../shared/sim/botDriver';
import { toKmh } from '../../../shared/math';
import { Gfx } from '../render/gfx';
import { CameraRig } from '../render/cameraRig';
import { PaintFinish } from '../render/paint';
import { Input } from '../input/input';
import { Hud, MinimapDot } from '../ui/hud';
import { CarEntity } from './carEntity';
import { TrackScene } from './trackScene';
import { CarFx } from './carFx';

export interface SessionConfig {
  trackId: string;
  mode: ModeId;
  laps: number;
  carId: string;
  paint: string;
  finish: PaintFinish;
  autopilot?: boolean;
  gridSlot?: number;
}

export class RaceSession {
  readonly scene: TrackScene;
  readonly pw: PhysicsWorld;
  readonly local: CarEntity;
  readonly vehicle: Vehicle;
  readonly cam: CameraRig;
  readonly hud: Hud;
  readonly fx: CarFx;
  readonly others: CarEntity[] = [];
  private acc = 0;
  time = 0;
  private autopilot: BotDriver | null = null;
  controlsEnabled = true;
  frozen = false;
  lastInput: VehicleInput = { throttle: 0, brake: 0, steer: 0, handbrake: false, nitro: false };
  /** Hooks for mode/net layers */
  onFixedStep: ((dt: number) => void)[] = [];
  onFrame: ((dt: number) => void)[] = [];
  inputFilter: ((inp: VehicleInput) => VehicleInput) | null = null;

  constructor(readonly gfx: Gfx, readonly input: Input, uiRoot: HTMLElement, readonly cfg: SessionConfig) {
    this.scene = new TrackScene(gfx, cfg.trackId);
    this.pw = new PhysicsWorld(this.scene.track);
    const slot = this.scene.track.gridSlot(cfg.gridSlot ?? 0);
    this.vehicle = new Vehicle(this.pw, getCar(cfg.carId), slot.p, slot.q, { manualGears: cfg.mode === 'drag' });
    this.local = new CarEntity(gfx.scene, getCar(cfg.carId), cfg.paint, cfg.finish, this.scene.env.envMap, this.vehicle);
    this.cam = new CameraRig(gfx.camera);
    this.hud = new Hud(uiRoot);
    this.hud.setTrack(this.scene.track);
    this.fx = new CarFx(gfx, this.scene.track, gfx.quality);
    if (cfg.autopilot) this.autopilot = new BotDriver(this.scene.track, { skill: 0.9, laneOffset: 0 });
    // settle suspension before the first frame
    for (let i = 0; i < 60; i++) this.fixedStep({ throttle: 0, brake: 0, steer: 0, handbrake: false, nitro: false }, PHYSICS.fixedDt);
    this.local.capture();
    this.local.capture();
  }

  private fixedStep(inp: VehicleInput, dt: number): void {
    this.vehicle.step(inp, dt);
    for (const h of this.onFixedStep) h(dt);
    this.pw.step();
    this.vehicle.postStep(dt);
    this.local.capture();
  }

  update(dt: number): void {
    const c = this.input.poll();
    if (c.camera) this.cam.cycle();
    this.cam.lookBack = c.lookBack;
    if (c.reset && !this.frozen) this.vehicle.resetToTrack();
    let inp: VehicleInput = c;
    if (this.autopilot) inp = { ...this.autopilot.update(this.vehicle.botView(), dt), shiftUp: c.shiftUp, shiftDown: c.shiftDown };
    if (!this.controlsEnabled) inp = { ...inp, throttle: 0, steer: 0, nitro: false, brake: this.frozen ? 0 : inp.brake, handbrake: false };
    if (this.inputFilter) inp = this.inputFilter(inp);
    this.lastInput = inp;
    const fdt = PHYSICS.fixedDt;
    this.acc += Math.min(dt, 0.1);
    let n = 0;
    while (this.acc >= fdt && n < PHYSICS.maxSubSteps) {
      this.fixedStep(inp, fdt);
      this.acc -= fdt;
      n++;
      // only send edge-triggered shift once
      inp = { ...inp, shiftUp: false, shiftDown: false };
    }
    if (n >= PHYSICS.maxSubSteps) this.acc = 0;
    if (this.vehicle.needsReset && !this.frozen) this.vehicle.resetToTrack();
    this.time += dt;
    const alpha = this.acc / fdt;
    this.local.render(alpha, dt);
    for (const o of this.others) o.render(1, dt);
    for (const h of this.onFrame) h(dt);
    const v = this.vehicle;
    const speedFrac = Math.min(1.2, v.speed / v.phys.topSpeed);
    this.cam.update({ position: this.local.position, quaternion: this.local.quaternion, velocity: this.local.velocity, speedFrac, nitro: v.nitroActive }, dt);
    this.fx.update(dt, [this.local, ...this.others], this.local, this.cam);
    this.scene.update(this.time, this.local.position);
    const blur = Math.max(0, speedFrac - 0.45) / 0.55;
    this.gfx.speedFx.set(blur * 0.035 + (v.nitroActive ? 0.03 : 0), Math.max(0, speedFrac - 0.6) * 2.5 + (v.nitroActive ? 0.6 : 0), v.nitroActive ? 1 : 0, this.time);
  }

  hudBase(): { speedKmh: number; rpmNorm: number; gear: number; nitro: number; nitroActive: boolean } {
    const v = this.vehicle;
    return { speedKmh: toKmh(Math.abs(v.forwardSpeed)), rpmNorm: v.gearbox.rpmNorm, gear: v.gearbox.reverse ? -1 : v.gearbox.gear, nitro: v.nitro, nitroActive: v.nitroActive };
  }

  minimapDots(): MinimapDot[] {
    const dots: MinimapDot[] = this.others.map((o) => ({ x: o.position.x, z: o.position.z, color: '#' + (o.model.paint.color as THREE.Color).getHexString(), self: false }));
    dots.push({ x: this.local.position.x, z: this.local.position.z, color: '#22e6ff', self: true });
    return dots;
  }

  dispose(): void {
    this.fx.dispose();
    this.hud.dispose();
    for (const o of this.others) o.dispose();
    this.local.dispose();
    this.vehicle.dispose();
    this.pw.dispose();
    this.scene.dispose();
  }
}
