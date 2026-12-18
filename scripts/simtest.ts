// Dev harness: run physics in Node and print handling metrics.
import { initPhysics, PhysicsWorld } from '../shared/sim/world';
import { Vehicle, VehicleInput } from '../shared/sim/vehicle';
import { BotDriver } from '../shared/sim/botDriver';
import { getTrack } from '../shared/tracks/track';
import { CARS, getCar } from '../shared/cars';
import { toKmh } from '../shared/math';
import { PHYSICS } from '../shared/config';

await initPhysics();
const mode = process.argv[2] ?? 'drag';
const carId = process.argv[3] ?? 'huayra';
const dt = PHYSICS.fixedDt;

if (mode === 'drag') {
  for (const car of carId === 'all' ? CARS : [getCar(carId)]) {
    const pw = new PhysicsWorld(getTrack('drag_strip'));
    const g = pw.track.gridSlot(0);
    const v = new Vehicle(pw, car, g.p, g.q);
    for (let i = 0; i < 120; i++) { v.step({ throttle: 0, brake: 0, steer: 0, handbrake: false, nitro: false }, dt); pw.step(); v.postStep(dt); }
    const start = v.position.z; let t = 0; const marks: Record<string, number> = {};
    let qm = 0, hm = 0, maxV = 0;
    while (t < 60) {
      v.step({ throttle: 1, brake: 0, steer: 0, handbrake: false, nitro: false }, dt); pw.step(); v.postStep(dt); t += dt;
      const kmh = toKmh(v.speed); maxV = Math.max(maxV, kmh);
      for (const m of [100, 200, 300]) if (!marks[m] && kmh >= m) marks[m] = t;
      const d = v.position.z - start;
      if (!qm && d >= 402) qm = t; if (!hm && d >= 805) hm = t;
      if (d > 4000) break;
    }
    console.log(`${car.id.padEnd(18)} 0-100 ${marks[100]?.toFixed(2)} 0-200 ${marks[200]?.toFixed(2)} 0-300 ${marks[300]?.toFixed(2)} qm ${qm.toFixed(2)} hm ${hm.toFixed(2)} max ${maxV.toFixed(0)} / ${toKmh(v.phys.topSpeed).toFixed(0)} y=${v.position.y.toFixed(2)} up=${v.up.y.toFixed(3)}`);
    pw.dispose();
  }
}
if (mode === 'lap') {
  const trackId = process.argv[4] ?? 'proving_grounds';
  const pw = new PhysicsWorld(getTrack(trackId));
  const g = pw.track.gridSlot(0);
  const v = new Vehicle(pw, getCar(carId), g.p, g.q);
  const bot = new BotDriver(pw.track, { skill: 1, laneOffset: 0 });
  let t = 0, dist = 0, lastS = g.s, maxOff = 0, resets = 0;
  while (t < 400 && dist < pw.track.length) {
    const inp: VehicleInput = bot.update(v.botView(), dt);
    v.step(inp, dt); pw.step(); v.postStep(dt); t += dt;
    let ds = v.lastProjS - lastS; if (ds < -pw.track.length / 2) ds += pw.track.length; if (ds > pw.track.length / 2) ds -= pw.track.length;
    dist += ds; lastS = v.lastProjS;
    maxOff = Math.max(maxOff, v.offRoadTimer);
    if (v.needsReset) { resets++; v.resetToTrack(); }
    if (Math.round(t / dt) % 600 === 0) console.log(`t=${t.toFixed(0)} d=${dist.toFixed(0)} v=${toKmh(v.speed).toFixed(0)} tgt=${toKmh(bot.targetSpeed).toFixed(0)} lat=${v.lateral.toFixed(1)} up=${v.up.y.toFixed(2)} drift=${v.drift.active}`);
  }
  console.log(`lap ${trackId} ${carId}: time ${t.toFixed(1)}s dist ${dist.toFixed(0)}/${pw.track.length.toFixed(0)} maxOff ${maxOff.toFixed(2)} resets ${resets}`);
}
