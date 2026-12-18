// Engine power curve, gearbox and drive force model.
import { VEHICLE } from '../config';
import { CarPhysics } from '../cars';
import { clamp, smoothstep } from '../math';

/** Power fraction (0..1) at a normalised rpm x = rpm/redline within a gear. */
export function powerCurve(x: number, topGear: boolean): number {
  const peak = VEHICLE.powerCurvePeak;
  if (x <= peak) return VEHICLE.powerCurveLow + (1 - VEHICLE.powerCurveLow) * smoothstep(0, peak, x);
  if (x <= 1) return 1 - 0.25 * ((x - peak) / (1 - peak));
  if (topGear) return Math.max(0, 0.75 - (x - 1) * 3);
  return 0; // rev limiter
}

export interface GearboxState {
  gear: number; // 0-based forward gear index
  rpm: number;
  rpmNorm: number;
  shiftTimer: number;
  reverse: boolean;
  revLimiter: boolean;
  /** set true for one step when a shift happened (for audio/HUD) */
  shifted: number; // +1 up, -1 down, 0 none
}

export function createGearbox(): GearboxState {
  return { gear: 0, rpm: VEHICLE.idleRpm, rpmNorm: 0, shiftTimer: 0, reverse: false, revLimiter: false, shifted: 0 };
}

/** Aero drag coefficient: drag force = cd * v^3 / vTop, equal to top-gear power exactly at top speed. */
export function dragCoefficient(p: CarPhysics): number {
  const xTop = p.topSpeed / p.gearTop[p.gearTop.length - 1];
  const pc = powerCurve(xTop, true);
  return (p.power * pc) / Math.pow(p.topSpeed, 3);
}

export interface DriveInput {
  throttle: number;
  manual: boolean;
  shiftUp: boolean;
  shiftDown: boolean;
  nitro: boolean;
  /** extra traction-limit multiplier (drag launch) */
  launchMul: number;
  /** extra power multiplier (drag perfect shift etc.) */
  powerMul: number;
}

/**
 * Advance the gearbox and return the total longitudinal drive force (N) for forward speed vF.
 * Off-throttle the force is zero (engine braking handled by caller).
 */
export function updateDrive(g: GearboxState, p: CarPhysics, vF: number, inp: DriveInput, dt: number, grounded: boolean): number {
  const last = p.gearTop.length - 1;
  g.shifted = 0;
  const absV = Math.abs(vF);
  if (g.shiftTimer > 0) g.shiftTimer -= dt;
  if (inp.manual) {
    if (inp.shiftUp && g.gear < last) { g.gear++; g.shiftTimer = VEHICLE.shiftTime; g.shifted = 1; }
    if (inp.shiftDown && g.gear > 0) { g.gear--; g.shiftTimer = VEHICLE.shiftTime; g.shifted = -1; }
  } else if (g.shiftTimer <= 0) {
    const x = absV / p.gearTop[g.gear];
    if (x > VEHICLE.shiftUpRpm && g.gear < last && inp.throttle > 0.05) {
      g.gear++; g.shiftTimer = VEHICLE.shiftTime; g.shifted = 1;
    } else if (g.gear > 0 && x < VEHICLE.shiftDownRpm && absV / p.gearTop[g.gear - 1] < VEHICLE.shiftUpRpm * 0.92) {
      g.gear--; g.shifted = -1;
    }
  }
  const gearX = absV / p.gearTop[g.gear];
  // when wheels are not loaded (standing launch / air) engine revs freely with throttle
  const freeRev = !grounded || absV < 2;
  let x = gearX;
  if (freeRev) x = Math.max(gearX, inp.throttle * 0.95);
  g.rpmNorm += (clamp(x, 0, 1.02) - g.rpmNorm) * Math.min(1, dt * (freeRev ? 6 : 20));
  g.rpm = VEHICLE.idleRpm + g.rpmNorm * (p.redline - VEHICLE.idleRpm);
  g.revLimiter = gearX > 1 && g.gear < last;
  if (g.shiftTimer > 0 || inp.throttle <= 0) return 0;
  const pc = powerCurve(gearX, g.gear === last);
  const power = p.power * pc * (inp.nitro ? VEHICLE.nitroPowerMul : 1) * inp.powerMul;
  const fPower = power / Math.max(absV, 1);
  const fLaunch = p.launchAccel * p.mass * (inp.nitro ? VEHICLE.nitroLaunchMul : 1) * inp.launchMul;
  return inp.throttle * Math.min(fPower, fLaunch);
}
