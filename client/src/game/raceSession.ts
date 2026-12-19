// Runs a race on the client: physics world, local car, cameras, HUD, effects.
import * as THREE from 'three';
import { PHYSICS } from '../../../shared/config';
import { getCar } from '../../../shared/cars';
import { ModeId } from '../../../shared/tracks/defs';
import { PhysicsWorld } from '../../../shared/sim/world';
import { Vehicle, VehicleInput } from '../../../shared/sim/vehicle';
import { BotDriver } from '../../../shared/sim/botDriver';
import { DriftScript } from '../../../shared/sim/driftScript';
import { KeySteer } from '../../../shared/sim/keySteer';
import { toKmh } from '../../../shared/math';
import { Gfx } from '../render/gfx';
import { CameraRig } from '../render/cameraRig';
import { PaintFinish } from '../render/paint';
import { Input } from '../input/input';
import { Hud, MinimapDot } from '../ui/hud';
import { CarEntity } from './carEntity';
import { TrackScene } from './trackScene';
import { CarFx } from './carFx';
import { SessionAudio } from './sessionAudio';
import { DriftScorer, DriftEvent } from '../../../shared/drift';
import { Podium, PodiumEntry } from '../render/podium';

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
  readonly audio: SessionAudio;
  readonly others: CarEntity[] = [];
  readonly drift = new DriftScorer();
  tandem = false;
  onDriftEvent: ((e: DriftEvent) => void)[] = [];
  private acc = 0;
  time = 0;
  private autopilot: BotDriver | null = null;
  private autoDrift: DriftScript | null = null;
  controlsEnabled = true;
  frozen = false;
  lastInput: VehicleInput = { throttle: 0, brake: 0, steer: 0, handbrake: false, nitro: false };
  /** Hooks for mode/net layers */
  onFixedStep: ((dt: number) => void)[] = [];
  onFrame: ((dt: number) => void)[] = [];
  inputFilter: ((inp: VehicleInput) => VehicleInput) | null = null;
  /** Per fixed step input filter (mode rules) and post-step hooks. */
  stepFilter: ((inp: VehicleInput, dt: number) => VehicleInput) | null = null;
  onPostStep: ((dt: number) => void)[] = [];
  podium: Podium | null = null;
  /** Spectator mode: no local car; the camera follows `spectate`, steering left/right asks for the next car. */
  spectating = false;
  spectate: CarEntity | null = null;
  onSpectateSwitch: ((dir: number) => void) | null = null;
  /** Esc / Start pressed. */
  onPause: (() => void) | null = null;
  private lastSteerDir = 0;
  /** arrow keys are on/off: this ramps them into progressive steering (taps = small corrections) */
  private readonly keySteer = new KeySteer();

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
    this.audio = new SessionAudio(this.vehicle, input);
    if (cfg.autopilot) this.enableAutopilot(true);
    // settle suspension before the first frame
    for (let i = 0; i < 60; i++) this.fixedStep({ throttle: 0, brake: 0, steer: 0, handbrake: false, nitro: false }, PHYSICS.fixedDt);
    this.local.capture();
    this.local.capture();
  }

  get autopilotOn(): boolean { return this.autopilot !== null; }

  enableAutopilot(on = true): void {
    this.autopilot = on ? new BotDriver(this.scene.track, { skill: 0.9, laneOffset: 0 }) : null;
    // in drift mode the autopilot slides through corners like the drift bots
    this.autoDrift = this.autopilot && this.cfg.mode === 'drift' ? new DriftScript(this.autopilot) : null;
  }

  private fixedStep(inp: VehicleInput, dt: number): void {
    if (this.stepFilter) inp = this.stepFilter(inp, dt);
    this.vehicle.step(inp, dt);
    for (const h of this.onFixedStep) h(dt);
    this.pw.step();
    this.vehicle.postStep(dt);
    for (const h of this.onPostStep) h(dt);
    this.local.capture();
    const v = this.vehicle;
    const ev = this.drift.update(dt, { drifting: v.drift.active, angleRad: v.drift.angle, speedMs: v.speed, wallHit: v.timeSinceWall === 0 && v.lastImpact > 0, tandem: this.tandem });
    for (const e of ev) {
      for (const h of this.onDriftEvent) h(e);
      if (e.type === 'bank') this.hud.popup(`DRIFT +${e.points.toLocaleString()}${e.combo > 1 ? `  x${e.combo.toFixed(1)}` : ''}`, 'pink');
      else if (e.type === 'chain') this.hud.popup(`COMBO x${e.combo.toFixed(1)}`, 'blue');
      else if (e.type === 'crash') this.hud.popup('COMBO LOST', 'red');
      else if (e.type === 'tandem') this.hud.popup('TANDEM!', 'green');
    }
  }

  /** Switch the view to the results podium (race keeps simulating hidden). */
  showPodium(entries: PodiumEntry[], loserDriver: string | null = null): void {
    if (this.podium) return;
    const g = this.scene.track.gridSlot(0);
    this.podium = new Podium(this.gfx.scene, this.scene.env.envMap, new THREE.Vector3(g.p.x, g.p.y, g.p.z), entries, loserDriver);
    this.scene.group.visible = false;
    this.local.model.root.visible = false;
    for (const o of this.others) o.model.root.visible = false;
    this.fx.setVisible(false);
    this.hud.show(false);
    this.audio.muted = true;
    this.gfx.speedFx.set(0, 0, 0, this.time);
    this.gfx.camera.fov = 50;
    this.gfx.camera.updateProjectionMatrix();
  }

  private updatePodium(dt: number): void {
    this.time += dt;
    this.podium!.update(dt, this.gfx.camera);
    for (const o of this.others) o.model.root.visible = false;
    this.scene.update(this.time, this.podium!.focus);
    this.audio.update(dt, this.gfx.camera, 0, false, []);
  }

  update(dt: number): void {
    if (this.podium) { this.updatePodium(dt); return; }
    if (this.spectating) { this.updateSpectator(dt); return; }
    const c = this.input.poll();
    if (c.pause) this.onPause?.();
    if (c.camera) this.cam.cycle();
    this.cam.lookBack = c.lookBack;
    if (c.reset && !this.frozen) this.vehicle.resetToTrack();
    let inp: VehicleInput = c;
    if (c.keySteer) inp = { ...c, steer: this.keySteer.update(c.steer, this.vehicle.speed, Math.min(dt, 0.1)) };
    else this.keySteer.reset(c.steer);
    // the autopilot only drives once controls are live, so its stuck timer can't fire during the countdown
    if (this.autopilot && this.controlsEnabled) {
      let a = this.autopilot.update(this.vehicle.botView(), dt);
      if (this.autoDrift) a = this.autoDrift.input(this.vehicle, a, dt);
      inp = { ...a, shiftUp: c.shiftUp, shiftDown: c.shiftDown };
    }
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
    this.audio.update(dt, this.gfx.camera, this.fx.localImpact, this.fx.localScrape, this.others);
    const blur = Math.max(0, speedFrac - 0.45) / 0.55;
    this.gfx.speedFx.set(blur * 0.035 + (v.nitroActive ? 0.03 : 0), Math.max(0, speedFrac - 0.6) * 2.5 + (v.nitroActive ? 0.6 : 0), v.nitroActive ? 1 : 0, this.time);
  }

  private updateSpectator(dt: number): void {
    const c = this.input.poll();
    if (c.pause) this.onPause?.();
    if (c.camera) this.cam.cycle();
    this.cam.lookBack = c.lookBack;
    const dir = Math.abs(c.steer) > 0.5 ? Math.sign(c.steer) : 0;
    if (dir && dir !== this.lastSteerDir) this.onSpectateSwitch?.(dir);
    this.lastSteerDir = dir;
    this.time += dt;
    this.local.model.root.visible = false;
    this.audio.localOff = true;
    for (const o of this.others) o.render(1, dt);
    for (const h of this.onFrame) h(dt);
    const t = this.spectate ?? this.others[0] ?? null;
    if (t) {
      const speedFrac = Math.min(1.2, t.vis.speed / 90);
      this.cam.update({ position: t.position, quaternion: t.quaternion, velocity: t.velocity, speedFrac, nitro: t.vis.nitro }, dt);
      this.scene.update(this.time, t.position);
      this.fx.update(dt, this.others, t, this.cam);
    } else this.scene.update(this.time, this.local.position);
    this.audio.update(dt, this.gfx.camera, 0, false, this.others);
    this.gfx.speedFx.set(0, 0, 0, this.time);
  }

  hudBase(): { speedKmh: number; rpmNorm: number; gear: number; nitro: number; nitroActive: boolean } {
    const v = this.vehicle;
    return { speedKmh: toKmh(Math.abs(v.forwardSpeed)), rpmNorm: v.gearbox.rpmNorm, gear: v.gearbox.reverse ? -1 : v.gearbox.gear, nitro: v.nitro, nitroActive: v.nitroActive };
  }

  minimapDots(): MinimapDot[] {
    const dots: MinimapDot[] = this.others.map((o) => ({ x: o.position.x, z: o.position.z, color: '#' + (o.model.paint.color as THREE.Color).getHexString(), self: this.spectating && o === this.spectate }));
    if (!this.spectating) dots.push({ x: this.local.position.x, z: this.local.position.z, color: '#22e6ff', self: true });
    return dots;
  }

  dispose(): void {
    this.podium?.dispose();
    this.fx.dispose();
    this.audio.dispose();
    this.hud.dispose();
    for (const o of this.others) o.dispose();
    this.local.dispose();
    this.vehicle.dispose();
    this.pw.dispose();
    this.scene.dispose();
  }
}
