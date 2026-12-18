// Shared helpers for physics-based tests.
import { PHYSICS } from '../shared/config';
import { getCar } from '../shared/cars';
import { getTrack } from '../shared/tracks/track';
import { PhysicsWorld, initPhysics } from '../shared/sim/world';
import { Vehicle, VehicleInput } from '../shared/sim/vehicle';

export const DT = PHYSICS.fixedDt;
export const IDLE: VehicleInput = { throttle: 0, brake: 0, steer: 0, handbrake: false, nitro: false };

export async function setup(trackId: string, carId: string, slot = 0, opts: { manualGears?: boolean } = {}): Promise<{ pw: PhysicsWorld; v: Vehicle }> {
  await initPhysics();
  const pw = new PhysicsWorld(getTrack(trackId));
  const g = pw.track.gridSlot(slot);
  const v = new Vehicle(pw, getCar(carId), g.p, g.q, opts);
  for (let i = 0; i < 90; i++) step(pw, v, IDLE);
  return { pw, v };
}

export function step(pw: PhysicsWorld, v: Vehicle, inp: VehicleInput): void {
  v.step(inp, DT);
  pw.step();
  v.postStep(DT);
}

/** Signed distance travelled along the track between two arc lengths (handles wrap). */
export function deltaS(length: number, closed: boolean, a: number, b: number): number {
  let d = b - a;
  if (closed) { if (d > length / 2) d -= length; if (d < -length / 2) d += length; }
  return d;
}
