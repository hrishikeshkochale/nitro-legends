import { initPhysics, PhysicsWorld } from '../../shared/sim/world';
import { Vehicle } from '../../shared/sim/vehicle';
import { getTrack } from '../../shared/tracks/track';
import { getCar } from '../../shared/cars';
import { toKmh } from '../../shared/math';
await initPhysics();
const dt = 1/120;
const pw = new PhysicsWorld(getTrack('drag_strip'));
const g = pw.track.gridSlot(0);
const v = new Vehicle(pw, getCar(process.argv[2]??'agera_r'), g.p, g.q);
console.log('grid', g);
for (let i = 0; i < 2400; i++) {
  v.step({ throttle: i>120?1:0, brake: 0, steer: 0, handbrake: false, nitro: false }, dt); pw.step(); v.postStep(dt);
  if (i % 60 === 0) { const p=v.position; console.log(i, p.x.toFixed(2), p.y.toFixed(2), p.z.toFixed(1), 'v', toKmh(v.speed).toFixed(0), 'yaw', v.yaw.toFixed(3), 'gear', v.gearbox.gear, 'rpm', v.gearbox.rpmNorm.toFixed(2), 'gr', v.grounded, 'comp', v.wheels.map(w=>w.compression.toFixed(2)).join(','), 'drift', v.drift.active, v.drift.angle.toFixed(2), 'imp', v.lastImpact.toFixed(0)); }
}
