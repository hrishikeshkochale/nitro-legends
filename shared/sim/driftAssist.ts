// Drift state machine and arcade drift-angle controller.
import { DRIFT, VEHICLE } from '../config';
import { clamp, wrapAngle } from '../math';
import type { Vehicle, VehicleInput } from './vehicle';

export interface DriftState {
  active: boolean;
  angle: number; // signed slip angle (rad), + = nose left of travel
  rearGripMul: number;
  yawDelta: number; // yaw-rate change to apply this step
  exitTimer: number;
  brakeHeld: number;
  tapSteer: number; // most steering held during the current brake press
  tapWindow: number;
  velHeading: number;
  velRate: number;
  duration: number;
  dir: number; // +1 / -1: which way the car is drifting (nose left / right of travel)
  started: boolean; // true on the step a drift begins
}

export function createDriftState(): DriftState {
  return { active: false, angle: 0, rearGripMul: 1, yawDelta: 0, exitTimer: 0, brakeHeld: 0, tapSteer: 0, tapWindow: 0, velHeading: 0, velRate: 0, duration: 0, dir: 0, started: false };
}

export function updateDrift(st: DriftState, veh: Vehicle, input: VehicleInput, beta: number, dt: number): void {
  const speed = veh.speed;
  const rwd = veh.phys.drivetrain === 'RWD';
  st.angle = beta;
  st.yawDelta = 0;
  st.started = false;
  const v = veh.velocity;
  if (speed > 2) {
    const h = Math.atan2(v.x, v.z);
    const rate = wrapAngle(h - st.velHeading) / dt;
    st.velRate += (clamp(rate, -6, 6) - st.velRate) * Math.min(1, dt * 25);
    st.velHeading = h;
  } else {
    st.velRate = 0;
    st.velHeading = Math.atan2(v.x, v.z);
  }
  // brake-tap detection
  // a tap counts only while already turning, so braking in a straight line before a corner never starts a drift
  if (input.brake > 0.5) { st.brakeHeld += dt; st.tapSteer = Math.max(st.tapSteer, Math.abs(input.steer)); }
  else {
    if (st.brakeHeld > 0 && st.brakeHeld < DRIFT.brakeTapMax && st.tapSteer >= DRIFT.tapSteerDuring) st.tapWindow = DRIFT.tapWindow;
    st.brakeHeld = 0;
    st.tapSteer = 0;
  }
  st.tapWindow -= dt;

  const canDrift = speed > DRIFT.minSpeed && veh.forwardSpeed > 0 && veh.grounded >= 2;
  if (!st.active && canDrift) {
    let kick = false;
    if (input.handbrake && Math.abs(input.steer) > 0.2) kick = true;
    else if (DRIFT.brakeTapEntry && st.tapWindow > 0 && speed < DRIFT.tapMaxSpeed && Math.abs(input.steer) > DRIFT.tapMinSteer && input.throttle > DRIFT.tapMinThrottle) kick = true;
    const slide = DRIFT.slipEntry && Math.abs(beta) > DRIFT.enterAngle && input.throttle > 0.2 && Math.abs(input.steer) > 0.1;
    if (kick || slide) {
      st.active = true;
      st.started = true;
      st.duration = 0;
      st.exitTimer = 0;
      st.tapWindow = 0;
      // the drift goes the way the player steers; a tiny opposite slip at the moment of entry must not flip it
      st.dir = input.steer !== 0 ? -Math.sign(input.steer) : Math.sign(beta) || 1;
      if (kick && Math.abs(beta) < DRIFT.targetAngle * 0.6) st.yawDelta = -Math.sign(input.steer) * DRIFT.entryYawKick;
    }
  }
  if (!st.active) {
    st.rearGripMul = 1;
    // stability control: outside drifts, pull a slide beyond stabilityAngle back toward the direction of travel
    const excess = Math.abs(beta) - VEHICLE.stabilityAngle;
    if (excess > 0 && !input.handbrake && speed > DRIFT.minSpeed * 0.5 && veh.grounded >= 2) {
      const targetYaw = st.velRate - Math.sign(beta) * VEHICLE.stabilityGain * excess;
      const maxDw = VEHICLE.stabilityMaxYawAccel * dt;
      st.yawDelta = clamp(targetYaw - veh.body.angvel().y, -maxDw, maxDw);
    }
    return;
  }

  st.duration += dt;
  if (speed < DRIFT.minSpeed * 0.75 || veh.forwardSpeed < 0) { st.active = false; st.rearGripMul = 1; return; }
  if (Math.abs(beta) < DRIFT.exitAngle && !input.handbrake) st.exitTimer += dt; else st.exitTimer = 0;
  if (st.exitTimer > DRIFT.exitHold) { st.active = false; st.rearGripMul = 1; return; }

  // switch sides only when the car is clearly sliding the other way (S-bend transitions)
  if (Math.abs(beta) > DRIFT.dirSwitchAngle && Math.sign(beta) !== st.dir) st.dir = Math.sign(beta);
  const dir = st.dir;
  const into = -input.steer * dir; // +1 steering into the drift, -1 full countersteer
  // letting go of the drift key releases the drift: the controller straightens the car and rear grip comes back
  const lifted = !input.handbrake && (DRIFT.holdToDrift || input.throttle < DRIFT.liftThrottle);
  const steerAdj = into >= 0 ? into * DRIFT.steerAngleRange : into * DRIFT.counterAngleRange;
  const target = lifted ? 0 : clamp(
    DRIFT.targetAngle + steerAdj + (input.throttle - 0.5) * DRIFT.throttleAngle,
    DRIFT.minTargetAngle, DRIFT.maxTargetAngle,
  );
  const stat = veh.phys.driftStat - 5;
  const spinning = Math.abs(beta) > DRIFT.spinGuardAngle;
  const gain = ((rwd ? DRIFT.assistGainRWD : DRIFT.assistGainAWD) + stat * DRIFT.assistGainPerStat) * (spinning ? DRIFT.spinGuardGain : lifted ? DRIFT.releaseGain : 1);
  const desiredBetaRate = gain * (dir * target - beta);
  const targetYaw = st.velRate + desiredBetaRate;
  const yaw = veh.body.angvel().y;
  const maxDw = DRIFT.maxAssistYawAccel * dt * (rwd || spinning ? 1 : 0.7);
  st.yawDelta += clamp(targetYaw - yaw, -maxDw, maxDw);
  const driftGrip = clamp((rwd ? DRIFT.rearGripRWD : DRIFT.rearGripAWD) - stat * DRIFT.driftStatGripPerPoint, 0.3, 1);
  if (lifted || target < DRIFT.exitAngle) st.rearGripMul = Math.min(1, st.rearGripMul + DRIFT.recoverRate * dt);
  else st.rearGripMul = driftGrip;
}
