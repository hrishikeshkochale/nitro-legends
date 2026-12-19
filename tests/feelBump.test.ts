// DRIVING FEEL CHECK: a bump from another car must not turn the player's car around.
// Other cars are kinematic stand-ins on the player's machine (remote players and server bots). As solid bodies they
// hit like unstoppable objects: a faster car clipping the rear corner spun the player's car right around. The game
// now makes them non-solid and shoves the player's car with softBump() instead; `solid` below is the old set-up.
import { describe, it, expect } from 'vitest';
import { getCar } from '../shared/cars';
import { wrapAngle } from '../shared/math';
import { getTrack } from '../shared/tracks/track';
import { GHOST_PROXY_GROUPS, PhysicsWorld, PROXY_GROUPS, RAPIER, initPhysics } from '../shared/sim/world';
import { softBump } from '../shared/sim/softBump';
import { Vehicle, chassisHalf } from '../shared/sim/vehicle';
import { DT } from './simHelpers';

const GO = { throttle: 1, brake: 0, steer: 0, handbrake: false, nitro: false };

/** The player drives straight down the drag strip; another car arrives from behind, offset sideways, `closing` m/s faster. */
async function rearCornerHit(solid: boolean, closing: number, offset: number): Promise<{ turned: number; maxYawRate: number; shove: number; hit: boolean }> {
  await initPhysics();
  const pw = new PhysicsWorld(getTrack('drag_strip'));
  const g = pw.track.gridSlot(0);
  const v = new Vehicle(pw, getCar('huayra'), g.p, g.q, {});
  const step = (): void => { v.step(GO, DT); pw.step(); v.postStep(DT); };
  for (let i = 0; i < 90; i++) { v.step({ ...GO, throttle: 0 }, DT); pw.step(); v.postStep(DT); }
  while (v.speed < 40) step();
  // the stand-in is built the way client/src/game/remoteCars.ts builds one (solid = how it used to)
  const p0 = v.position;
  const proxy = pw.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(p0.x + offset, p0.y, p0.z - 14));
  const h = chassisHalf(getCar('chiron'));
  const col = pw.world.createCollider(RAPIER.ColliderDesc.cuboid(h.x, h.y, h.z).setCollisionGroups(solid ? PROXY_GROUPS : GHOST_PROXY_GROUPS).setFriction(0.3).setRestitution(0.1), proxy);
  if (solid) pw.carColliders.set(col.handle, proxy.handle);
  const yaw0 = v.yaw;
  let z = p0.z - 14, maxYawRate = 0, shove = 0, hit = false, turned = 0;
  for (let i = 0; i < 2.5 / DT; i++) {
    z += (v.forwardSpeed + closing) * DT; // always `closing` m/s faster than the player
    proxy.setNextKinematicTranslation({ x: p0.x + offset, y: p0.y, z });
    const before = v.speed;
    v.step(GO, DT);
    if (!solid) softBump(v, [{ body: proxy, velocity: { x: 0, y: 0, z: v.forwardSpeed + closing } }], DT);
    pw.step();
    v.postStep(DT);
    if (v.lastImpactCar) { hit = true; shove = Math.max(shove, Math.abs(v.speed - before)); }
    maxYawRate = Math.max(maxYawRate, Math.abs(v.body.angvel().y));
    turned = Math.max(turned, Math.abs(wrapAngle(v.yaw - yaw0)));
  }
  pw.dispose();
  return { turned: turned * 57.2958, maxYawRate, shove, hit };
}

describe('driving feel: bumps from other cars', () => {
  it('a faster car clipping the rear corner nudges the player instead of spinning or launching the car', async () => {
    for (const [closing, offset] of [[8, 1.3], [15, 1.0], [30, 0.6]] as const) {
      const raw = await rearCornerHit(true, closing, offset);
      const soft = await rearCornerHit(false, closing, offset);
      console.log(`[feel] rear-corner hit, +${closing} m/s closing, ${offset} m offset: solid stand-in: turned ${raw.turned.toFixed(1)} deg (yaw rate ${raw.maxYawRate.toFixed(2)} rad/s, shove ${raw.shove.toFixed(1)} m/s per step) | soft bump: turned ${soft.turned.toFixed(1)} deg (yaw rate ${soft.maxYawRate.toFixed(2)} rad/s, shove ${soft.shove.toFixed(1)} m/s per step)`);
      expect(soft.hit).toBe(true); // the bump is felt...
      expect(soft.turned).toBeLessThan(2); // ...but it does not turn the car
      expect(soft.maxYawRate).toBeLessThan(0.2);
      expect(soft.shove).toBeLessThan(0.5); // and never adds more than a shove per step (m/s)
    }
  }, 120000);
});
