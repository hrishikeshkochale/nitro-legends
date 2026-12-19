// Glancing wall hits with no steering: does the car scrape along and carry on, or spin? BEFORE=1 = old yaw settling.
import { setup, step, DT } from '../../tests/simHelpers';
import { wrapAngle } from '../../shared/math';
import { VEHICLE } from '../../shared/config';
if (process.env.BEFORE === '1') Object.assign(VEHICLE as object, { steerReturnRate: 7, yawSettleRate: 3.6 });
for (const kmh of [80, 150, 250, 400]) for (const deg of [5, 12, 25, 40, 90]) for (const thr of [1, 0]) {
  const { pw, v } = await setup('drag_strip', 'huayra', 0);
  const go = { throttle: 1, brake: 0, steer: 0, handbrake: false, nitro: false };
  let n = 0;
  while (v.speed * 3.6 < kmh && n++ < 120 * 40) step(pw, v, { ...go, nitro: true });
  if (v.speed * 3.6 < kmh) v.body.setLinvel({ x: 0, y: 0, z: kmh / 3.6 }, true);
  // aim the car at the wall
  const yaw = v.yaw + (deg / 57.3); const sp = Math.max(v.speed, kmh / 3.6); const p = v.position;
  v.teleport(p, { x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }, { x: Math.sin(yaw) * sp, y: 0, z: Math.cos(yaw) * sp });
  let maxBeta = 0, hitT = -1, maxHe = 0, minSp = 999, maxLat = 0, minKeep = 1; const v0 = v.speed;
  for (let i = 0; i < 6 / DT; i++) {
    step(pw, v, { ...go, throttle: thr });
    maxLat = Math.max(maxLat, Math.abs(v.lateral));
    if (v.lastImpact > 0 && hitT < 0) hitT = i * DT;
    if (hitT >= 0) {
      if (v.speed > 5) maxBeta = Math.max(maxBeta, Math.abs(v.drift.angle));
      maxHe = Math.max(maxHe, Math.abs(wrapAngle(v.yaw)));
      minSp = Math.min(minSp, v.speed);
      if (i * DT - hitT < 1.5) minKeep = Math.min(minKeep, v.speed / v0);
    }
  }
  console.log(`${kmh} km/h at ${deg} deg throttle ${thr}: hit at ${hitT.toFixed(2)}s, max slide after ${(maxBeta * 57.3).toFixed(0)} deg, max heading vs road ${(maxHe * 57.3).toFixed(0)} deg, final heading ${(wrapAngle(v.yaw) * 57.3).toFixed(0)}, min speed ${(minSp * 3.6).toFixed(0)}, end speed ${(v.speed * 3.6).toFixed(0)} km/h, speed kept ${(minKeep * 100).toFixed(0)}% (cos^2 would be ${(Math.cos(deg / 57.3) ** 2 * 100).toFixed(0)}%), max lateral ${maxLat.toFixed(2)} of ${(pw.track.def.halfWidth + pw.track.def.shoulder).toFixed(1)}`);
  pw.dispose();
}
