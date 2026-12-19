// Hands-off straight-line check: full throttle, no steering, from every grid slot on every track.
import { setup, step, DT } from '../../tests/simHelpers';
import { wrapAngle } from '../../shared/math';
const tracks = (process.argv[2] ?? 'proving_grounds,night_city,coastal_highway,mountain_pass,drag_strip').split(',');
const cars = (process.argv[3] ?? 'huayra,chiron').split(',');
const secs = Number(process.argv[4] ?? 5);
const verbose = process.argv[5] === 'v';
for (const t of tracks) for (const c of cars) for (const slot of [0, 1, 3]) {
  const { pw, v } = await setup(t, c, slot);
  const yaw0 = v.yaw; const lat0 = v.lateral;
  let maxYawRate = 0, maxBeta = 0, maxRoll = 0; let hit = 0;
  const f0 = pw.track.frameAt(v.lastProjS);
  const he0 = v.headingError(f0.t);
  for (let i = 0; i < secs / DT; i++) {
    step(pw, v, { throttle: 1, brake: 0, steer: 0, handbrake: false, nitro: false });
    const wy = v.body.angvel().y;
    maxYawRate = Math.max(maxYawRate, Math.abs(wy));
    if (v.speed > 3) maxBeta = Math.max(maxBeta, Math.abs(v.drift.angle));
    const up = v.up; maxRoll = Math.max(maxRoll, Math.acos(Math.min(1, up.y)));
    if (v.lastImpact > 0) hit++;
    if (verbose && i % 30 === 0) console.log(`  t=${(i * DT).toFixed(2)} v=${v.speed.toFixed(1)} yaw=${(wrapAngle(v.yaw - yaw0) * 57.3).toFixed(2)} wy=${wy.toFixed(3)} beta=${(v.drift.angle * 57.3).toFixed(2)} lat=${v.lateral.toFixed(2)} upy=${up.y.toFixed(4)} g=${v.grounded} loads=${v.wheels.map((w) => (w.load / 1000).toFixed(1)).join('/')}`);
  }
  const f1 = pw.track.frameAt(v.lastProjS);
  console.log(`${t} ${c} slot${slot}: dyaw=${(wrapAngle(v.yaw - yaw0) * 57.3).toFixed(2)}deg roadTurn=${(wrapAngle(Math.atan2(f1.t.x, f1.t.z) - Math.atan2(f0.t.x, f0.t.z)) * 57.3).toFixed(2)}deg headErr0=${(he0 * 57.3).toFixed(2)} lat ${lat0.toFixed(2)}->${v.lateral.toFixed(2)} maxWy=${maxYawRate.toFixed(3)} maxBeta=${(maxBeta * 57.3).toFixed(2)} maxTilt=${(maxRoll * 57.3).toFixed(1)} hits=${hit} v=${v.speed.toFixed(0)} resets=${v.resets}`);
  pw.dispose();
}
