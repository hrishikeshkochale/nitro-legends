import { initPhysics, PhysicsWorld } from '../../shared/sim/world';
import { Vehicle } from '../../shared/sim/vehicle';
import { getTrack } from '../../shared/tracks/track';
import { getCar } from '../../shared/cars';
import { toKmh, clamp } from '../../shared/math';
await initPhysics();
const dt = 1 / 120;
const carId = process.argv[2] ?? 'huayra';
const mode = process.argv[3] ?? 'feedback';
const pw = new PhysicsWorld(getTrack('drag_strip'));
const g = pw.track.gridSlot(7);
const v = new Vehicle(pw, getCar(carId), g.p, g.q);
const I = { throttle: 0, brake: 0, steer: 0, handbrake: false, nitro: false };
const st = (inp: typeof I) => { v.step(inp, dt); pw.step(); v.postStep(dt); };
for (let i = 0; i < 90; i++) st(I);
while (v.speed < 24) st({ ...I, throttle: 1 });
let t = 0, inBand = 0, best = 0;
for (let i = 0; i < 120 * 7; i++) {
  let inp;
  const b = v.drift.angle;
  if (t < 0.3) inp = { ...I, throttle: 0.5, steer: -1, handbrake: true };
  else if (mode === 'feedback') {
    const dir = Math.sign(b) || 1;
    const err = Math.abs(b) - 0.62;
    inp = { ...I, throttle: 0.75, steer: dir * clamp(err * 4, -1, 1) };
  } else inp = { ...I, throttle: 0.7, steer: 0.35 }; // open-loop countersteer
  st(inp);
  t += dt;
  const deg = Math.abs(b) * 57.3;
  if (deg >= 25 && deg <= 50 && v.drift.active) { inBand += dt; best = Math.max(best, inBand); } else inBand = 0;
  if (i % 30 === 0) console.log(t.toFixed(2), 'beta', (b * 57.3).toFixed(1), 'v', toKmh(v.speed).toFixed(0), 'drift', v.drift.active, 'yaw', v.body.angvel().y.toFixed(2), 'steer', inp.steer.toFixed(2), 'x', v.position.x.toFixed(1), 'nitro', v.nitro.toFixed(2), 'vr', v.drift.velRate.toFixed(2), 'grip', v.drift.rearGripMul.toFixed(2), 'wf', v.wheels.map(w => (w.slipAngle*57.3).toFixed(0)).join('/'), 'ld', v.wheels.map(w=>w.load.toFixed(0)).join('/'));
}
console.log(carId, mode, 'best in-band seconds', best.toFixed(2));
