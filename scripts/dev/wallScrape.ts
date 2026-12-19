// Drive pressed against a wall (as a player who went wide does) and count snags: sudden stops with no steering reason.
import { setup, step, DT } from '../../tests/simHelpers';
import { BotDriver } from '../../shared/sim/botDriver';
const tracks = (process.argv[2] ?? 'drag_strip,proving_grounds,night_city,coastal_highway,mountain_pass').split(',');
const secs = Number(process.argv[3] ?? 40);
for (const t of tracks) for (const side of [-1, 1]) for (const cap of [30, 60]) {
  const { pw, v } = await setup(t, 'huayra', 0);
  const bot = new BotDriver(pw.track, { skill: 1, laneOffset: 0 });
  let snags = 0, contact = 0, dist = 0, maxBeta = 0, cool = 0; const hist: number[] = [];
  for (let i = 0; i < secs / DT; i++) {
    const b = bot.update(v.botView(), DT);
    // lean on the wall: steer toward it until touching, the bot's own steering keeps the car pointing along the road
    const edge = pw.track.samples[Math.max(0, v.trackHint)].w + pw.track.def.shoulder;
    const lean = side * v.lateral < edge - 1.6 ? side * 0.25 : side * 0.06;
    const he = v.headingError(pw.track.frameAt(v.lastProjS + 8).t);
    const steer = Math.max(-1, Math.min(1, -he * 3 + lean));
    const lim = process.env.NOBOT ? cap : Math.min(cap, bot.targetSpeed); const thr = v.speed < lim ? 1 : 0;
    step(pw, v, { throttle: thr, brake: v.speed > lim * 1.15 ? 0.6 : 0, steer, handbrake: false, nitro: false });
    if (process.env.P && v.lastProjS > 225 && v.lastProjS < 262 && i % 4 === 0 && i * DT < 12) console.log(`     t=${(i*DT).toFixed(2)} pos=(${v.position.x.toFixed(2)},${v.position.z.toFixed(2)}) y=${v.position.y.toFixed(2)} yaw=${(v.yaw*57.3).toFixed(0)} v=${v.forwardSpeed.toFixed(1)} imp=${(v.lastImpact/v.phys.mass).toFixed(0)} dir=${pw.impacts[0] ? [pw.impacts[0].dir.x, pw.impacts[0].dir.y, pw.impacts[0].dir.z].map((a) => a.toFixed(2)).join(',') : ''} g=${v.grounded} up=${v.up.y.toFixed(2)}`);
    hist.push(v.forwardSpeed); if (hist.length > 4) hist.shift();
    if (v.timeSinceWall < 0.2) contact += DT;
    cool -= DT;
    if (cool <= 0 && hist[0] > 12 && v.forwardSpeed < hist[0] * 0.6) { snags++; cool = 2; if (process.env.V) console.log(`   snag at t=${(i * DT).toFixed(1)} s=${v.lastProjS.toFixed(0)} lat=${v.lateral.toFixed(1)} from ${hist[0].toFixed(0)} to ${v.forwardSpeed.toFixed(0)} m/s he=${(he * 57.3).toFixed(0)}`); }
    if (v.speed > 8) maxBeta = Math.max(maxBeta, Math.abs(v.drift.angle));
    dist += Math.max(0, v.forwardSpeed) * DT;
    if (process.env.V && i % 240 === 0) console.log(`   t=${(i * DT).toFixed(0)} s=${v.lastProjS.toFixed(0)} lat=${v.lateral.toFixed(1)} v=${v.speed.toFixed(0)} he=${(he * 57.3).toFixed(0)} steer=${steer.toFixed(2)}`);
  }
  console.log(`${t} side ${side} cap ${cap} m/s: snags ${snags} in ${contact.toFixed(0)} s on the wall (${dist.toFixed(0)} m), max slide ${(maxBeta * 57.3).toFixed(0)} deg, resets ${v.resets}`);
  pw.dispose();
}
