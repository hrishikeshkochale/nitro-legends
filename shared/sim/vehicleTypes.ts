// Vehicle input, wheel state and chassis sizing shared by the controller, proxies and bots.
import { VEHICLE } from '../config';
import { CarDef } from '../cars';
import { V3, v3 } from '../math';

export interface VehicleInput {
  throttle: number; // 0..1
  brake: number; // 0..1
  steer: number; // -1 (left) .. 1 (right)
  handbrake: boolean;
  nitro: boolean;
  shiftUp?: boolean;
  shiftDown?: boolean;
}
export const NO_INPUT: VehicleInput = { throttle: 0, brake: 0, steer: 0, handbrake: false, nitro: false };

export interface Wheel {
  local: V3;
  front: boolean;
  left: boolean;
  compression: number;
  prevCompression: number;
  contact: boolean;
  point: V3;
  normal: V3;
  load: number;
  spin: number; // visual rotation angle
  skid: number; // 0..1 slide intensity for smoke/skids
  slipAngle: number;
}

export interface VehicleOptions {
  manualGears?: boolean;
}

/** Chassis collider half extents for a car (also used for remote-car physics proxies). */
export function chassisHalf(car: CarDef): V3 {
  const sx = car.shape.width / 2.05, sz = car.shape.length / 4.6;
  return v3(VEHICLE.chassisHalf.x * sx, VEHICLE.chassisHalf.y, VEHICLE.chassisHalf.z * sz);
}
