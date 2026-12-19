// Keyboard-style driver in the headless sim: all-or-nothing arrow keys, pressed after a reaction delay.
// The driver anticipates a little (LEAD seconds of lead on the aim error, as people do). Reports weave and wall hits.
// BEFORE=1 restores the old steering (no key shaper, slow wheel return, slow yaw settle) for comparison.
import { setup, step, DT } from '../../tests/simHelpers';
import { BotDriver } from '../../shared/sim/botDriver';
import { KeySteer } from '../../shared/sim/keySteer';
import { VEHICLE, BOT } from '../../shared/config';
const BEFORE = process.env.BEFORE === '1';
if (BEFORE) Object.assign(VEHICLE as object, { steerReturnRate: 7, yawSettleRate: 3.6 });
const LEAD = Number(process.env.LEAD ?? 0);
const DEAD = Number(process.env.DEAD ?? 1) / 57.3;
const tracks = (process.argv[2] ?? 'night_city,coastal_highway,mountain_pass,proving_grounds').split(',');
const delays = (process.argv[3] ?? '0.18,0.25').split(',').map(Number);
const secs = Number(process.argv[4] ?? 60);
const car = process.argv[5] ?? 'huayra';
const verbose = process.argv[6] === 'v';
for (const t of tracks) for (const delay of delays) {
  const { pw, v } = await setup(t, car);
  const bot = new BotDriver(pw.track, { skill: 1, laneOffset: 0 });
  const ks = new KeySteer();
  const q: { key: number; brake: boolean }[] = []; const D = Math.round(delay / DT);
  let wallHits = 0, sinceWall = 99, flips = 0, lastKey = 0, he2 = 0, n = 0, maxHe = 0, dist = 0, maxBeta = 0, prevAng = 0, dAng = 0, keyT = 0;
  for (let i = 0; i < secs / DT; i++) {
    const b = bot.update(v.botView(), DT);
    const ang = (b.steer * v.steerMax) / BOT.steerGain; // aim error (rad), + = target is to the right
    dAng += ((ang - prevAng) / DT - dAng) * Math.min(1, DT * 20); prevAng = ang;
    const u = ang + LEAD * dAng;
    const dead = LEAD > 0 ? DEAD : (0.3 * v.steerMax) / BOT.steerGain;
    q.push({ key: Math.abs(u) > dead ? Math.sign(u) : 0, brake: b.brake > 0.5 });
    const o = q.length > D ? q.shift()! : { key: 0, brake: false };
    const steer = BEFORE ? o.key : ks.update(o.key, v.speed, DT);
    step(pw, v, { throttle: o.brake ? 0 : 1, brake: o.brake ? 1 : 0, steer, handbrake: false, nitro: false });
    if (v.lastImpact > 0) { if (sinceWall > 0.5) wallHits++; sinceWall = 0; } else sinceWall += DT;
    if (o.key !== 0 && lastKey !== 0 && o.key !== lastKey) flips++;
    if (o.key !== 0) { lastKey = o.key; keyT += DT; }
    const he = v.headingError(pw.track.frameAt(v.lastProjS).t);
    he2 += he * he; n++; maxHe = Math.max(maxHe, Math.abs(he)); dist += v.speed * DT;
    if (sinceWall > 1 && v.speed > 8) maxBeta = Math.max(maxBeta, Math.abs(v.drift.angle));
    if (verbose && i % 12 === 0) console.log(`  t=${(i * DT).toFixed(1)} v=${(v.speed * 3.6).toFixed(0)} key=${o.key} steer=${steer.toFixed(2)} he=${(he * 57.3).toFixed(1)} lat=${v.lateral.toFixed(1)} wy=${v.body.angvel().y.toFixed(2)}`);
  }
  console.log(`${BEFORE ? 'BEFORE' : 'AFTER '} ${t} ${car} delay ${delay}s lead ${LEAD}s: wall hits ${wallHits}, key reversals ${(flips / secs).toFixed(2)}/s, key held ${(100 * keyT / secs).toFixed(0)}%, heading vs road rms ${(Math.sqrt(he2 / n) * 57.3).toFixed(1)} max ${(maxHe * 57.3).toFixed(0)} deg, distance ${dist.toFixed(0)} m, max slide ${(maxBeta * 57.3).toFixed(0)}, resets ${v.resets}`);
  pw.dispose();
}
