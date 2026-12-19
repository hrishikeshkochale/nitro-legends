// Keyboard tap response on a dead-straight road: heading change per tap, settle time, overshoot.
import { setup, step, DT } from '../../tests/simHelpers';
import { wrapAngle } from '../../shared/math';
import { KeySteer } from '../../shared/sim/keySteer';
const KS = process.env.KS !== '0';
const cars = (process.argv[2] ?? 'huayra,chiron').split(',');
const verbose = process.argv[3] === 'v';
for (const c of cars) for (const kmh of [60, 120, 180, 250]) for (const tapMs of [60, 100, 150, 200, 300, 500]) {
  const { pw, v } = await setup('drag_strip', c, 0);
  const go = { throttle: 1, brake: 0, steer: 0, handbrake: false, nitro: false };
  let n = 0;
  while (v.speed * 3.6 < kmh && n++ < 120 * 40) step(pw, v, go);
  const yaw0 = v.yaw; const x0 = v.position.x;
  let hitT = -1; let peakWy = 0, peakBeta = 0, settle = 0, minYawAfter = 1e9, maxYaw = 0, revWy = 0;
  const steps = Math.round(3 / DT); const ks = new KeySteer(); let relYaw = 0, maxSteer = 0;
  for (let i = 0; i < steps; i++) {
    const t = i * DT;
    const key = t * 1000 < tapMs ? 1 : 0;
    const st = KS ? ks.update(key, v.speed, DT) : key;
    if (Math.abs(t * 1000 - tapMs) < DT * 500) relYaw = wrapAngle(v.yaw - yaw0);
    step(pw, v, { ...go, throttle: v.speed * 3.6 < kmh ? 1 : 0.3, steer: st }); maxSteer = Math.max(maxSteer, Math.abs(v.steerInput));
    if (v.lastImpact > 0) { hitT = t; break; }
    const wy = v.body.angvel().y; // steer right => yaw decreases? measure sign-free
    const dy = wrapAngle(v.yaw - yaw0);
    peakWy = Math.max(peakWy, Math.abs(wy));
    peakBeta = Math.max(peakBeta, Math.abs(v.drift.angle));
    if (Math.abs(wy) > 0.01) settle = t;
    maxYaw = Math.max(maxYaw, Math.abs(dy));
    if (verbose && i % 6 === 0 && t < 1.2) console.log(`   t=${t.toFixed(2)} steerIn=${v.steerInput.toFixed(2)} sa=${(v.steerAngle*57.3).toFixed(2)} wy=${wy.toFixed(3)} dyaw=${(dy*57.3).toFixed(2)} beta=${(v.drift.angle*57.3).toFixed(2)}`);
  }
  const final = wrapAngle(v.yaw - yaw0);
  const velHead = Math.atan2(v.velocity.x, v.velocity.z);
  console.log(`${c} ${kmh}km/h tap ${tapMs}ms: steerPeak ${maxSteer.toFixed(2)} atRelease ${(relYaw * 57.3).toFixed(2)} heading ${(final * 57.3).toFixed(2)}deg (peak ${(maxYaw * 57.3).toFixed(2)}) velHeading ${(wrapAngle(velHead - yaw0) * 57.3).toFixed(2)} peakWy=${peakWy.toFixed(3)} peakBeta=${(peakBeta * 57.3).toFixed(2)}deg settle=${settle.toFixed(2)}s hit=${hitT.toFixed(2)}`);
  pw.dispose();
}
