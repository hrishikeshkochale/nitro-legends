// Custom raycast-suspension arcade vehicle on a Rapier rigid body.
import { DRIFT, NITRO, PHYSICS, RESET, VEHICLE } from '../config';
import { CarDef, CarPhysics, carPhysics } from '../cars';
import { Q4, V3, add, clamp, cross, dot, len, norm, rotate, scale, sub, v3, wrapAngle } from '../math';
import { GearboxState, createGearbox, dragCoefficient, updateDrive } from './engine';
import { CAR_GROUPS, PhysicsWorld, RAPIER, RAY_GROUPS } from './world';
import { DriftState, createDriftState, updateDrift } from './driftAssist';

import { VehicleInput, Wheel, VehicleOptions } from './vehicleTypes';
export { NO_INPUT, chassisHalf } from './vehicleTypes';
export type { VehicleInput, Wheel, VehicleOptions } from './vehicleTypes';
import { chassisHalf, NO_INPUT } from './vehicleTypes';

export class Vehicle {
  readonly car: CarDef;
  readonly phys: CarPhysics;
  readonly pw: PhysicsWorld;
  readonly body: RAPIER.RigidBody;
  readonly wheels: Wheel[] = [];
  readonly half: V3;
  readonly gearbox: GearboxState = createGearbox();
  readonly drift: DriftState = createDriftState();
  private readonly cd: number;
  private readonly k: number;
  private readonly cBump: number;
  private readonly cRebound: number;
  private readonly staticLoad: number;
  private readonly comY: number;
  private readonly wheelbase: number;
  manualGears: boolean;

  steerInput = 0;
  steerAngle = 0;
  resets = 0; // incremented on every teleport (network reset flag)
  speed = 0;
  forwardSpeed = 0;
  nitro: number = NITRO.startFill; // 0..1
  nitroActive = false;
  grounded = 0; // wheels in contact
  airTime = 0;
  slipstream = false;
  /** traction / power multipliers set by game modes (drag launch etc.) */
  launchMul = 1;
  powerMul = 1;
  wallContact = 0; // seconds since last wall hit (0 = touching now)
  lastImpact = 0; // impact force magnitude this step
  lastImpactCar = false;
  bumpForce = 0; // push from softBump() this step (N)
  timeSinceWall = 99;
  flippedTimer = 0;
  stuckTimer = 0;
  offRoadTimer = 0;
  trackHint = -1;
  lastProjS = 0;
  lateral = 0;
  needsReset = false;
  invuln = 0;
  input: VehicleInput = NO_INPUT;

  constructor(pw: PhysicsWorld, car: CarDef, pos: V3, rot: Q4, opts: VehicleOptions = {}) {
    this.pw = pw;
    this.car = car;
    this.phys = carPhysics(car);
    this.manualGears = !!opts.manualGears;
    const sx = car.shape.width / 2.05, sz = car.shape.length / 4.6;
    this.half = chassisHalf(car);
    const m = this.phys.mass;
    const h = this.half;
    const I = v3(
      (m / 12) * (4 * h.y * h.y + 4 * h.z * h.z) * VEHICLE.inertiaScale.x,
      (m / 12) * (4 * h.x * h.x + 4 * h.z * h.z) * VEHICLE.inertiaScale.y,
      (m / 12) * (4 * h.x * h.x + 4 * h.y * h.y) * VEHICLE.inertiaScale.z,
    );
    this.comY = VEHICLE.comOffsetY;
    const desc = RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(pos.x, pos.y + VEHICLE.suspensionRest + VEHICLE.wheelRadius - 0.05, pos.z)
      .setRotation(rot)
      .setCcdEnabled(true)
      .setAngularDamping(VEHICLE.angularDamping)
      .setLinearDamping(VEHICLE.linearDamping)
      .setAdditionalMassProperties(m, { x: 0, y: this.comY, z: 0 }, I, { x: 0, y: 0, z: 0, w: 1 });
    this.body = pw.world.createRigidBody(desc);
    const col = RAPIER.ColliderDesc.cuboid(h.x, h.y, h.z)
      .setDensity(0)
      .setFriction(PHYSICS.carFriction)
      .setRestitution(PHYSICS.carRestitution)
      .setCollisionGroups(CAR_GROUPS)
      .setActiveEvents(RAPIER.ActiveEvents.CONTACT_FORCE_EVENTS)
      .setContactForceEventThreshold(m * 4);
    const cabin = RAPIER.ColliderDesc.cuboid(h.x * 0.72, 0.22, h.z * 0.42)
      .setTranslation(0, h.y + 0.2, -h.z * 0.05)
      .setDensity(0)
      .setFriction(PHYSICS.carFriction)
      .setCollisionGroups(CAR_GROUPS);
    const c1 = pw.world.createCollider(col, this.body);
    const c2 = pw.world.createCollider(cabin, this.body);
    pw.carColliders.set(c1.handle, this.body.handle);
    pw.carColliders.set(c2.handle, this.body.handle);

    const wb = VEHICLE.wheelbaseHalf * sz, tr = VEHICLE.trackHalf * sx;
    this.wheelbase = wb * 2;
    for (const [front, left] of [[true, true], [true, false], [false, true], [false, false]] as const) {
      this.wheels.push({
        local: v3(left ? tr : -tr, VEHICLE.wheelAttachY, front ? wb : -wb),
        front, left, compression: 0, prevCompression: 0, contact: false,
        point: v3(), normal: v3(0, 1, 0), load: 0, spin: 0, skid: 0, slipAngle: 0,
      });
    }
    const cornerMass = m / 4;
    const w = 2 * Math.PI * VEHICLE.springHz;
    this.k = cornerMass * w * w;
    const crit = 2 * Math.sqrt(this.k * cornerMass);
    this.cBump = crit * VEHICLE.dampingRatioBump;
    this.cRebound = crit * VEHICLE.dampingRatioRebound;
    this.staticLoad = cornerMass * PHYSICS.gravity;
    this.cd = dragCoefficient(this.phys);
  }

  get position(): V3 { const t = this.body.translation(); return { x: t.x, y: t.y, z: t.z }; }
  get rotation(): Q4 { const r = this.body.rotation(); return { x: r.x, y: r.y, z: r.z, w: r.w }; }
  get velocity(): V3 { const v = this.body.linvel(); return { x: v.x, y: v.y, z: v.z }; }
  get forward(): V3 { return rotate(this.rotation, v3(0, 0, 1)); }
  get up(): V3 { return rotate(this.rotation, v3(0, 1, 0)); }
  get rpmNorm(): number { return this.gearbox.rpmNorm; }

  addNitro(f: number): void { this.nitro = clamp(this.nitro + f, 0, 1); }

  /** One fixed simulation step. Call before PhysicsWorld.step(). */
  step(input: VehicleInput, dt: number): void {
    this.input = input;
    const body = this.body;
    const q = this.rotation;
    const pos = this.position;
    const v = this.velocity;
    const wv = body.angvel();
    const w = v3(wv.x, wv.y, wv.z);
    const fwd = rotate(q, v3(0, 0, 1));
    const up = rotate(q, v3(0, 1, 0));
    const right = rotate(q, v3(-1, 0, 0));
    const comW = add(pos, scale(up, this.comY));
    const m = this.phys.mass;
    const vF = dot(v, fwd);
    this.forwardSpeed = vF;
    this.speed = len(v);
    if (this.invuln > 0) this.invuln -= dt;

    // ---- steering (input smoothing + speed sensitivity)
    const target = clamp(input.steer, -1, 1);
    const turnIn = VEHICLE.steerRate + (VEHICLE.steerRateHigh - VEHICLE.steerRate) * clamp(Math.abs(vF) / VEHICLE.steerSpeedRef, 0, 1);
    const rate = Math.abs(target) > Math.abs(this.steerInput) && Math.sign(target) === Math.sign(this.steerInput || target)
      ? turnIn : VEHICLE.steerReturnRate;
    const ds = target - this.steerInput;
    this.steerInput += clamp(ds, -rate * dt, rate * dt);
    const sp = Math.pow(clamp(Math.abs(vF) / VEHICLE.steerSpeedRef, 0, 1), VEHICLE.steerSpeedCurve);
    let maxSteer = VEHICLE.maxSteerLow + (VEHICLE.maxSteerHigh - VEHICLE.maxSteerLow) * sp;
    if (this.drift.active) maxSteer += VEHICLE.driftSteerBonus;
    else maxSteer = Math.min(maxSteer, this.gripSteerLimit(vF));
    this.steerAngle = this.steerInput * maxSteer;

    // ---- nitro
    this.nitroActive = input.nitro && this.nitro > 0.001;
    if (this.nitroActive) this.nitro = Math.max(0, this.nitro - dt / this.phys.nitroCapacity);

    // ---- engine
    const grounded = this.grounded >= 2;
    let reversing = false;
    let driveF = updateDrive(this.gearbox, this.phys, vF, {
      throttle: input.throttle, manual: this.manualGears, shiftUp: !!input.shiftUp, shiftDown: !!input.shiftDown,
      nitro: this.nitroActive, launchMul: this.launchMul, powerMul: this.powerMul,
    }, dt, grounded);
    let brake = input.brake;
    if (input.brake > 0.1 && vF < 1.0 && input.throttle < 0.1) {
      reversing = true;
      brake = 0;
      driveF = vF > -VEHICLE.reverseMaxSpeed ? -input.brake * VEHICLE.reverseAccel * m : 0;
    }
    this.gearbox.reverse = reversing;

    // ---- drift state machine (needs slip angle)
    const vH = sub(v, scale(up, dot(v, up)));
    const beta = Math.abs(vF) > 0.5 || len(vH) > 0.5 ? Math.atan2(dot(v, right), Math.max(Math.abs(vF), 0.01) * Math.sign(vF || 1)) : 0;
    updateDrift(this.drift, this, input, beta, dt);

    // ---- suspension + tyres
    const rayDirW = scale(up, -1);
    const L = VEHICLE.suspensionRest, R = VEHICLE.wheelRadius;
    let groundedCount = 0;
    const rearGripMul = this.drift.rearGripMul;
    // the drift key locks the rear wheels (handbrake) except while it is holding an established drift
    const hbLock = input.handbrake && !(DRIFT.holdToDrift && this.drift.active && this.drift.duration > DRIFT.handbrakeLockTime);
    const driven = this.phys.frontDrive > 0 ? 4 : 2;
    let tireSum = v3();
    const driftDriveShift = this.drift.active ? DRIFT.driveAlongVelocity : 0;
    const axleComp: number[] = [0, 0, 0, 0];
    // high-speed grip assists fade out at a crawl so cars can still pivot free of walls
    const [lo, hi] = VEHICLE.gripAssistSpeed;
    const gripBlend = clamp((this.speed - lo) / (hi - lo), 0, 1);
    for (let i = 0; i < 4; i++) {
      const wh = this.wheels[i];
      const attach = add(pos, rotate(q, wh.local));
      const ray = new RAPIER.Ray(attach, rayDirW);
      const hit = this.pw.world.castRayAndGetNormal(ray, L + R, true, undefined, RAY_GROUPS, undefined, body);
      wh.prevCompression = wh.compression;
      if (!hit) { wh.contact = false; wh.compression = 0; wh.load = 0; wh.skid = 0; continue; }
      groundedCount++;
      wh.contact = true;
      wh.compression = clamp(L + R - hit.timeOfImpact, 0, L);
      wh.point = add(attach, scale(rayDirW, hit.timeOfImpact));
      wh.normal = { x: hit.normal.x, y: hit.normal.y, z: hit.normal.z };
      axleComp[i] = wh.compression;
    }
    // anti-roll
    const ar = VEHICLE.antiRoll * this.k;
    const arF = [(axleComp[0] - axleComp[1]) * ar, (axleComp[2] - axleComp[3]) * ar];
    for (let i = 0; i < 4; i++) {
      const wh = this.wheels[i];
      if (!wh.contact) continue;
      const cv = (wh.compression - wh.prevCompression) / dt;
      let f = this.k * wh.compression + (cv > 0 ? this.cBump : this.cRebound) * cv;
      const axle = wh.front ? 0 : 1;
      f += (wh.left ? 1 : -1) * arF[axle];
      if (wh.compression >= L * 0.98) f += this.staticLoad * 2; // bump stop
      f = clamp(f, 0, this.staticLoad * VEHICLE.maxSuspensionForceMul);
      wh.load = f;
      const attach = add(pos, rotate(q, wh.local));
      body.applyImpulseAtPoint(scale(up, f * dt), attach, true);

      // tyre frame
      const n = wh.normal;
      const sa = wh.front ? this.steerAngle : 0;
      const fwLocal = v3(-Math.sin(sa), 0, Math.cos(sa));
      const fw0 = rotate(q, fwLocal);
      const fw = norm(sub(fw0, scale(n, dot(fw0, n))));
      const rt = norm(cross(fw, n));
      const rel = sub(wh.point, comW);
      const vc = add(v, cross(w, rel));
      const vLong = dot(vc, fw), vLat = dot(vc, rt);
      const cornerMass = m / 4;

      // longitudinal
      let fx = 0;
      const isDriven = wh.front ? this.phys.frontDrive > 0 : true;
      if (isDriven && driveF !== 0) {
        const share = wh.front ? this.phys.frontDrive : 1 - this.phys.frontDrive;
        fx += ((driveF * share) / 2) * (wh.front ? 1 : 1 - driftDriveShift);
      }
      if (input.throttle < 0.05 && !reversing && isDriven) fx -= Math.sign(vLong) * VEHICLE.engineBrake * m / driven;
      const handbrakeRear = hbLock && !wh.front;
      if (brake > 0) fx -= Math.sign(vLong) * VEHICLE.brakeDecel * m * brake * (wh.front ? VEHICLE.brakeFront : 1 - VEHICLE.brakeFront) / 2;
      if (handbrakeRear) fx -= Math.sign(vLong) * DRIFT.handbrakeLongMu * f;
      fx -= Math.sign(vLong) * VEHICLE.rollingResistance * f;
      // never reverse the wheel speed by braking forces within one step
      const maxStop = (Math.abs(vLong) * cornerMass) / dt;
      if (Math.sign(fx) !== Math.sign(driveF) || driveF === 0) fx = clamp(fx, -maxStop, maxStop);
      const muL = this.phys.muLong;
      const maxFx = muL * f;
      let spin = 0;
      if (Math.abs(fx) > maxFx) { spin = (Math.abs(fx) - maxFx) / (maxFx + 1); fx = Math.sign(fx) * maxFx; }

      // lateral (slip-angle curve with saturation)
      const alpha = Math.atan2(vLat, Math.max(Math.abs(vLong), VEHICLE.lowSpeedSlipRef));
      wh.slipAngle = alpha;
      const a = Math.abs(alpha);
      const peak = VEHICLE.slipPeak;
      const shape = a < peak ? Math.sin((Math.PI / 2) * (a / peak)) : 1 - (1 - VEHICLE.slipFalloff) * clamp((a - peak) / (peak * 4), 0, 1);
      let gripMul = wh.front ? 1 : this.drift.active ? rearGripMul : 1 + (VEHICLE.rearGripBias - 1) * gripBlend;
      if (handbrakeRear) gripMul = Math.min(gripMul, DRIFT.handbrakeRearGrip);
      const muLat = this.phys.muLat * gripMul;
      const gripCircle = VEHICLE.frictionCircleDrift + (VEHICLE.frictionCircleGrip - VEHICLE.frictionCircleDrift) * gripBlend;
      const circle = this.drift.active || handbrakeRear ? VEHICLE.frictionCircleDrift : gripCircle;
      const budget = Math.sqrt(Math.max(0, 1 - circle * (fx / (maxFx || 1)) ** 2));
      let fy = -Math.sign(vLat) * muLat * f * shape * budget;
      const maxLatStop = (Math.abs(vLat) * cornerMass) / dt;
      fy = clamp(fy, -maxLatStop, maxLatStop);

      const force = add(scale(fw, fx), scale(rt, fy));
      tireSum = add(tireSum, force);
      const lift = dot(sub(comW, wh.point), n) * VEHICLE.tireForceHeight;
      body.applyImpulseAtPoint(scale(force, dt), add(wh.point, scale(n, lift)), true);

      // visuals
      wh.spin += (vLong / R) * dt * (spin > 0.2 ? 1.6 : 1) * (handbrakeRear ? 0 : 1);
      const slide = clamp((a - peak) / 0.35, 0, 1) * clamp(this.speed / 8, 0, 1) * (wh.front ? VEHICLE.frontSkidVisual : 1);
      const spinVis = spin * 0.8 * (this.speed < VEHICLE.launchSmokeSpeed ? 1 : VEHICLE.wheelspinSkidVisual);
      wh.skid = clamp(Math.max(slide, spinVis, handbrakeRear && Math.abs(vLong) > 3 ? 0.8 : 0), 0, 1);
    }
    this.grounded = groundedCount;

    // drift: part of drive along velocity, keep momentum through the slide
    const vHat = norm(vH);
    if (this.drift.active && len(vH) > 1) {
      if (driveF > 0) body.applyImpulse(scale(vHat, driveF * driftDriveShift * dt), true);
      const along = dot(tireSum, vHat);
      if (along < 0 && brake === 0 && !hbLock) body.applyImpulse(scale(vHat, -along * DRIFT.momentumKeep * dt), true);
    }

    // aero: drag + downforce
    const sp2 = this.speed * this.speed;
    const dragMul = this.slipstream ? 1 - NITRO.slipstreamDragReduction : 1;
    if (this.speed > 0.1) body.applyImpulse(scale(norm(v), -this.cd * sp2 * (this.speed / this.phys.topSpeed) * dragMul * dt), true);
    if (groundedCount > 0) {
      const down = VEHICLE.downforcePerV2 * m * sp2 * dt;
      const fb = VEHICLE.aeroBalanceFront;
      body.applyImpulseAtPoint(scale(up, -down * fb), add(comW, scale(fwd, this.wheelbase / 2)), true);
      body.applyImpulseAtPoint(scale(up, -down * (1 - fb)), add(comW, scale(fwd, -this.wheelbase / 2)), true);
    }

    // arcade assists
    this.applyAssists(input, dt, up, vF, groundedCount);

    // parking brake when idle
    if (groundedCount >= 3 && this.speed < VEHICLE.idleBrakeSpeed && input.throttle < 0.05 && input.brake < 0.05) {
      const k = Math.max(0, 1 - VEHICLE.parkingDamping * dt);
      const lv = body.linvel();
      body.setLinvel({ x: lv.x * k, y: lv.y, z: lv.z * k }, true);
    }

    // air time + nitro fills
    if (groundedCount === 0) this.airTime += dt; else {
      if (this.airTime > NITRO.minAirTime) this.addNitro(this.airTime * NITRO.fillAirPerSec);
      this.airTime = 0;
    }
    if (this.slipstream) this.addNitro(NITRO.fillSlipstreamPerSec * dt);
    if (this.drift.active && !this.nitroActive) this.addNitro(NITRO.fillDriftPerSec * dt * clamp(Math.abs(this.drift.angle) / DRIFT.targetAngle, 0.3, 1.2));
    this.timeSinceWall += dt;
  }

  private applyAssists(input: VehicleInput, dt: number, up: V3, vF: number, groundedCount: number): void {
    const body = this.body;
    const wv = body.angvel();
    const w = v3(wv.x, wv.y, wv.z);
    if (groundedCount === 0) {
      // level out in the air
      const axis = cross(up, v3(0, 1, 0));
      const t = scale(axis, VEHICLE.airUprightTorque * dt);
      const damp = Math.max(0, 1 - VEHICLE.airDampingAng * dt);
      body.setAngvel({ x: w.x * damp + t.x, y: w.y, z: w.z * damp + t.z }, true);
      return;
    }
    if (up.y < 0.7) {
      const axis = cross(up, v3(0, 1, 0));
      const t = scale(axis, VEHICLE.groundUprightTorque * dt);
      body.setAngvel({ x: w.x + t.x, y: w.y, z: w.z + t.z }, true);
    }
    const dw = this.drift.yawDelta; // drift angle controller, or stability control outside drifts
    if (dw !== 0) { w.y += dw; body.setAngvel(w, true); }
    if (this.drift.active) return;
    // grip: blend yaw rate toward bicycle-model target (stability + responsiveness)
    if (Math.abs(vF) > 3 && groundedCount >= 3) {
      const maxYaw = (this.gripAccel(vF) / Math.max(Math.abs(vF), 1)) * VEHICLE.yawGripMargin
        + VEHICLE.lowSpeedYawBoost * clamp(1 - Math.abs(vF) / VEHICLE.lowSpeedYawRef, 0, 1);
      const target = clamp((-vF * Math.tan(this.steerAngle)) / this.wheelbase, -maxYaw, maxYaw);
      const yaw = dot(w, up);
      // turning in follows the steering smoothly (slow gain); rotation the steering no longer asks for, after the
      // key is let go or after a knock, is shed at once (fast gain) so the car never keeps turning by itself
      const keep = yaw * target <= 0 ? 0 : Math.sign(yaw) * Math.min(Math.abs(yaw), Math.abs(target));
      const kIn = 1 - Math.exp(-VEHICLE.steerAssistYaw * 8 * dt), kShed = 1 - Math.exp(-VEHICLE.yawSettleRate * dt);
      const d = ((keep - yaw) * kShed + (target - keep) * kIn) * (input.handbrake ? 0 : 1);
      body.setAngvel(add(w, scale(up, d)), true);
    }
  }

  /** Read impacts from the world after PhysicsWorld.step(). */
  postStep(dt: number): void {
    this.lastImpact = 0;
    this.lastImpactCar = false;
    for (const e of this.pw.impacts) {
      if (e.carHandle !== this.body.handle) continue;
      if (e.force > this.lastImpact) { this.lastImpact = e.force; this.lastImpactCar = e.otherCarHandle !== null; }
      if (e.otherCarHandle === null) this.timeSinceWall = 0;
    }
    // soft bumps (softBump.ts) are not solver contacts: report them like an impact for sparks, shake and sound
    if (this.bumpForce > this.lastImpact) { this.lastImpact = this.bumpForce; this.lastImpactCar = true; }
    this.bumpForce = 0;
    this.updateResetChecks(dt);
  }

  private updateResetChecks(dt: number): void {
    const p = this.position;
    const proj = this.pw.track.project(p, this.trackHint);
    this.trackHint = proj.idx;
    this.lastProjS = proj.s;
    this.lateral = proj.lateral;
    const sample = this.pw.track.samples[proj.idx];
    const off = proj.distance > sample.w + this.pw.track.def.shoulder + RESET.offRoadDistance || proj.height < -6;
    this.offRoadTimer = off ? this.offRoadTimer + dt : 0;
    this.flippedTimer = this.up.y < RESET.flippedUpDot ? this.flippedTimer + dt : 0;
    const stuck = this.input.throttle > 0.5 && this.speed < RESET.stuckSpeed;
    this.stuckTimer = stuck ? this.stuckTimer + dt : 0;
    if (this.offRoadTimer > RESET.offRoadTime || this.flippedTimer > RESET.flippedTime || this.stuckTimer > RESET.stuckTime
      || p.y < this.pw.track.minY - PHYSICS.killPlaneBelowTrack) this.needsReset = true;
  }

  /** Place the car back on the road centre at arc length s (defaults to nearest point). */
  resetToTrack(s?: number, lateralOffset = 0): void {
    const t = this.pw.track;
    const f = t.frameAt(s ?? this.lastProjS);
    const yaw = Math.atan2(f.t.x, f.t.z);
    const p = add(add(f.p, scale(f.r, lateralOffset)), scale(f.u, RESET.resetLift + L0()));
    this.teleport(p, { x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) });
    this.invuln = RESET.invulnTime;
  }

  teleport(p: V3, q: Q4, vel: V3 = v3()): void {
    this.body.setTranslation(p, true);
    this.body.setRotation(q, true);
    this.body.setLinvel(vel, true);
    this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    this.resets++;
    this.needsReset = false;
    this.flippedTimer = this.stuckTimer = this.offRoadTimer = 0;
    this.drift.active = false;
    for (const w of this.wheels) { w.compression = w.prevCompression = 0; }
  }

  /** Lateral acceleration the tyres can hold at this speed (m/s^2), including downforce. */
  private gripAccel(vF: number): number {
    return this.phys.muLat * (PHYSICS.gravity + VEHICLE.downforcePerV2 * vF * vF);
  }

  /** Steering angle that turns the car as tightly as grip allows, plus a little slip (rad). */
  private gripSteerLimit(vF: number): number {
    const v = Math.max(Math.abs(vF), 1);
    return (this.wheelbase * this.gripAccel(vF)) / (v * v) + VEHICLE.slipPeak * VEHICLE.steerSlipMargin;
  }

  /** Signed slip angle between heading and velocity (rad). */
  get slipAngle(): number { return this.drift.angle; }

  dispose(): void {
    for (let i = 0; i < this.body.numColliders(); i++) this.pw.carColliders.delete(this.body.collider(i).handle);
    this.pw.world.removeRigidBody(this.body);
  }

  get steerMax(): number {
    const sp = Math.pow(clamp(Math.abs(this.forwardSpeed) / VEHICLE.steerSpeedRef, 0, 1), VEHICLE.steerSpeedCurve);
    return Math.min(VEHICLE.maxSteerLow + (VEHICLE.maxSteerHigh - VEHICLE.maxSteerLow) * sp, this.gripSteerLimit(this.forwardSpeed));
  }

  botView(): { position: V3; forward: V3; speed: number; forwardSpeed: number; steerMax: number; trackHint: number } {
    return { position: this.position, forward: this.forward, speed: this.speed, forwardSpeed: this.forwardSpeed, steerMax: this.steerMax, trackHint: this.trackHint };
  }

  get yaw(): number { const f = this.forward; return Math.atan2(f.x, f.z); }
  headingError(trackTangent: V3): number {
    return wrapAngle(Math.atan2(trackTangent.x, trackTangent.z) - this.yaw);
  }
}

function L0(): number { return VEHICLE.suspensionRest * 0.5; }
