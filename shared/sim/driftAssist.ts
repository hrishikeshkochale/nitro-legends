// Drift state machine and arcade drift-angle controller.
import { DRIFT } from '../config';
import { clamp, wrapAngle } from '../math';
import type { Vehicle, VehicleInput } from './vehicle';

export interface DriftState {
  active: boolean;
  angle: number; // signed slip angle (rad), + = nose left of travel
  rearGripMul: number;
  yawDelta: number; // yaw-rate change to apply this step
  exitTimer: number;
  brakeHeld: number;
  tapWindow: number;
  velHeading: number;
  velRate: number;
  duration: number;
  started: boolean; // true on the step a drift begins
}

export function createDriftState(): DriftState {
  return { active: false, angle: 0, rearGripMul: 1, yawDelta: 0, exitTimer: 0, brakeHeld: 0, tapWindow: 0, velHeading: 0, velRate: 0, duration: 0, started: false };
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
  if (input.brake > 0.5) st.brakeHeld += dt;
  else {
    if (st.brakeHeld > 0 && st.brakeHeld < DRIFT.brakeTapMax) st.tapWindow = 0.4;
    st.brakeHeld = 0;
  }
  st.tapWindow -= dt;

  const canDrift = speed > DRIFT.minSpeed && veh.forwardSpeed > 0 && veh.grounded >= 2;
  if (!st.active && canDrift) {
    let kick = false;
    if (input.handbrake && Math.abs(input.steer) > 0.2) kick = true;
    else if (st.tapWindow > 0 && Math.abs(input.steer) > 0.3 && input.throttle > 0.3) kick = true;
    if (kick || (Math.abs(beta) > DRIFT.enterAngle && input.throttle > 0.2 && Math.abs(input.steer) > 0.1)) {
      st.active = true;
      st.started = true;
      st.duration = 0;
      st.exitTimer = 0;
      st.tapWindow = 0;
      if (kick && Math.abs(beta) < DRIFT.targetAngle * 0.6) st.yawDelta = -Math.sign(input.steer) * DRIFT.entryYawKick;
    }
  }
  if (!st.active) { st.rearGripMul = 1; return; }

  st.duration += dt;
  if (speed < DRIFT.minSpeed * 0.75 || veh.forwardSpeed < 0) { st.active = false; st.rearGripMul = 1; return; }
  if (Math.abs(beta) < DRIFT.exitAngle && !input.handbrake) st.exitTimer += dt; else st.exitTimer = 0;
  if (st.exitTimer > DRIFT.exitHold) { st.active = false; st.rearGripMul = 1; return; }

  const dir = beta !== 0 ? Math.sign(beta) : -Math.sign(input.steer || 1);
  const into = -input.steer * dir; // +1 steering into the drift, -1 full countersteer
  const target = clamp(
    DRIFT.targetAngle + into * DRIFT.steerAngleRange + (input.throttle - 0.5) * DRIFT.throttleAngle,
    DRIFT.minTargetAngle, DRIFT.maxTargetAngle,
  );
  const stat = veh.phys.driftStat - 5;
  const gain = (rwd ? DRIFT.assistGainRWD : DRIFT.assistGainAWD) + stat * DRIFT.assistGainPerStat;
  const desiredBetaRate = gain * (dir * target - beta);
  const targetYaw = st.velRate + desiredBetaRate;
  const yaw = veh.body.angvel().y;
  const maxDw = DRIFT.maxAssistYawAccel * dt * (rwd ? 1 : 0.7);
  st.yawDelta += clamp(targetYaw - yaw, -maxDw, maxDw);
  st.rearGripMul = clamp((rwd ? DRIFT.rearGripRWD : DRIFT.rearGripAWD) - stat * DRIFT.driftStatGripPerPoint, 0.3, 1);
}
