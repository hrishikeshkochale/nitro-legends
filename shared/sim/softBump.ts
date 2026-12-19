// Soft car-to-car bumps for the local player's car.
// Other cars exist on this machine only as stand-ins that replay network snapshots: they cannot be pushed back.
// As solid bodies they hit like unstoppable objects (a clipped rear corner spun the player's car around and
// launched it). So stand-ins are not solid: where one overlaps the player's car, a capped spring-damper push
// through the centre of mass shoves the car away. A bump moves the car; it never turns it.
import { BUMP } from '../config';
import { V3, clamp } from '../math';
import type { Vehicle } from './vehicle';
import type { RAPIER } from './world';

export interface BumpSource { body: RAPIER.RigidBody; velocity: V3 }

/** Call once per fixed step, before PhysicsWorld.step(). Returns the strongest push applied (m/s^2). */
export function softBump(veh: Vehicle, others: Iterable<BumpSource>, dt: number): number {
  const body = veh.body;
  const chassis = body.collider(0);
  const p = body.translation();
  const v = body.linvel();
  const m = veh.phys.mass;
  let strongest = 0;
  for (const o of others) {
    const q = o.body.translation();
    if (Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z) > BUMP.range) continue;
    const c = chassis.contactCollider(o.body.collider(0), 0);
    if (!c || c.distance >= 0) continue;
    // push straight out of the other car, flat on the road (normal1 points out of our chassis, toward the other car)
    let nx = -c.normal1.x, nz = -c.normal1.z;
    let nl = Math.hypot(nx, nz);
    if (nl < 0.3) { nx = p.x - q.x; nz = p.z - q.z; nl = Math.hypot(nx, nz); } // stacked: slide off sideways
    if (nl < 1e-6) continue;
    nx /= nl; nz /= nl;
    const closing = -((v.x - o.velocity.x) * nx + (v.z - o.velocity.z) * nz); // > 0 while the cars approach
    const accel = clamp(BUMP.stiffness * -c.distance + BUMP.damping * closing, 0, BUMP.maxAccel);
    if (accel <= 0) continue;
    body.applyImpulse({ x: nx * accel * m * dt, y: 0, z: nz * accel * m * dt }, true);
    strongest = Math.max(strongest, accel);
  }
  veh.bumpForce = Math.max(veh.bumpForce, strongest * m);
  return strongest;
}
