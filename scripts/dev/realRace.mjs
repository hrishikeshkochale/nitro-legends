// Dev check: the REAL built game, "Race the Bots", real key presses. Records every physics step.
// node scripts/dev/realRace.mjs [url] [track] [mode] [seconds] [keys: up|human]
import { chromium } from 'playwright';
const url = process.argv[2] ?? 'http://localhost:8091';
const track = process.argv[3] ?? '';
const mode = process.argv[4] ?? '';
const secs = Number(process.argv[5] ?? 20);
const style = process.argv[6] ?? 'up';
const bots = process.argv[7] ?? '3';
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await b.newPage({ viewport: { width: 1280, height: 720 } });
const errs = [];
page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
page.on('pageerror', (e) => errs.push('pageerror ' + e.message));
await page.goto(`${url}/?quality=low`);
await page.waitForFunction(() => window.__nitro?.screen === 'menu');
await page.fill('#name-input', 'Tester');
await page.click('#bots-btn');
await page.waitForFunction(() => window.__nitro?.screen === 'lobby');
if (mode) await page.selectOption('#mode-select', mode);
if (track) { await page.waitForTimeout(500); await page.selectOption('#track-select', track); }
if (bots !== '3') await page.selectOption('#bots-select', bots);
await page.waitForTimeout(800);
await page.click('#start-btn');
await page.waitForFunction(() => window.__nitro?.screen === 'race');
await page.setViewportSize({ width: 256, height: 144 });
await page.evaluate(() => {
  const n = window.__nitro; const s = n.session; const v = s.vehicle; const tr = s.scene.track;
  const rec = window.__rec = { rows: [], frames: 0, t0: performance.now(), steps: 0 };
  s.onFrame.push(() => { rec.frames++; });
  s.onPostStep.push(() => {
    rec.steps++;
    const f = tr.frameAt(v.lastProjS);
    const wv = v.body.angvel();
    let near = 99;
    const p = v.position;
    for (const rc of n.online.race.remotes.cars.values()) { if (!rc.proxy) continue; const q = rc.proxy.translation(); near = Math.min(near, Math.hypot(q.x - p.x, q.z - p.z)); }
    rec.rows.push([rec.steps, +(performance.now() - rec.t0).toFixed(0), +v.speed.toFixed(2), +v.yaw.toFixed(4), +wv.y.toFixed(4), +v.input.steer.toFixed(2), +v.steerAngle.toFixed(4),
      +v.drift.angle.toFixed(4), v.drift.active ? 1 : 0, +v.lateral.toFixed(2), +v.headingError(f.t).toFixed(4), +(v.lastImpact / v.phys.mass).toFixed(1), v.lastImpactCar ? 1 : 0, v.resets, v.grounded, +near.toFixed(2), v.input.throttle, s.controlsEnabled ? 1 : 0, +v.lastProjS.toFixed(1)]);
  });
});
// wait for GO
await page.waitForFunction(() => window.__nitro.session.controlsEnabled, null, { timeout: 60000 });
await page.keyboard.down('ArrowUp');
if (style === 'up') await page.waitForTimeout(secs * 1000);
else if (style === 'auto') { await page.evaluate(() => window.__nitro.session.enableAutopilot(true)); await page.waitForTimeout(secs * 1000); }
else if (style === 'pro') {
  // competent keyboard player: the game's own racing-line brain decides, real arrow keys are pressed (digital, ~0.15 s late)
  await page.evaluate(() => { const s = window.__nitro.session; s.enableAutopilot(true); const C = s.autopilot.constructor; s.enableAutopilot(false); window.__brain = new C(s.scene.track, { skill: 1, laneOffset: 0 }); });
  const end = Date.now() + secs * 1000; let cur = 0, brk = false; const q = [];
  while (Date.now() < end) {
    const a = await page.evaluate(() => { const v = window.__nitro.session.vehicle; const b = window.__brain.update(v.botView(), 0.05); return { steer: Math.abs(b.steer) > 0.3 ? Math.sign(b.steer) : 0, brake: b.brake > 0.5 }; });
    q.push(a); const w = q.length > 3 ? q.shift() : { steer: 0, brake: false };
    if (w.steer !== cur) { if (cur) await page.keyboard.up(cur > 0 ? 'ArrowRight' : 'ArrowLeft'); if (w.steer) await page.keyboard.down(w.steer > 0 ? 'ArrowRight' : 'ArrowLeft'); cur = w.steer; }
    if (w.brake !== brk) { if (w.brake) { await page.keyboard.up('ArrowUp'); await page.keyboard.down('ArrowDown'); } else { await page.keyboard.up('ArrowDown'); await page.keyboard.down('ArrowUp'); } brk = w.brake; }
    await page.waitForTimeout(45);
  }
} else {
  // human-like: bang-bang arrow keys toward the road direction, checked every ~120 ms
  const end = Date.now() + secs * 1000; let cur = 0;
  while (Date.now() < end) {
    const want = await page.evaluate(() => { const v = window.__nitro.session.vehicle; const tr = window.__nitro.session.scene.track; const f = tr.frameAt(v.lastProjS + Math.max(12, v.speed * 0.5)); const he = v.headingError(f.t); const aim = he + v.lateral * 0.02; return aim > 0.05 ? -1 : aim < -0.05 ? 1 : 0; });
    if (want !== cur) { if (cur) await page.keyboard.up(cur > 0 ? 'ArrowRight' : 'ArrowLeft'); if (want) await page.keyboard.down(want > 0 ? 'ArrowRight' : 'ArrowLeft'); cur = want; }
    await page.waitForTimeout(100);
  }
}
const rec = await page.evaluate(() => window.__rec);
const info = await page.evaluate(() => ({ track: window.__nitro.session.cfg.trackId, mode: window.__nitro.session.cfg.mode, car: window.__nitro.session.cfg.carId, slot: window.__nitro.session.cfg.gridSlot, dbg: window.__nitro.online.race.debugInfo() }));
await b.close();
if (process.env.REC_DIR) (await import('node:fs')).writeFileSync(`${process.env.REC_DIR}/rec-${info.track}-${style}.json`, JSON.stringify(rec.rows));
const R = rec.rows.filter((r) => r[17]);
const wall = (R[R.length - 1][1] - R[0][1]) / 1000;
console.log(JSON.stringify(info));
console.log(`steps ${R.length} = ${(R.length / 120).toFixed(1)} sim s in ${wall.toFixed(1)} wall s (time scale ${(R.length / 120 / wall).toFixed(2)}), frames ${rec.frames}`);
let ownTurn = 0, maxOwn = 0, impacts = 0, carImpacts = 0, driftSteps = 0, maxBeta = 0, lastSteer = -999, lastImp = -999, wallHits = 0, carHits = 0;
let last = null;
for (const r of R) {
  const [st, ms, sp, yaw, wy, steer, sa, beta, drift, lat, he, imp, impCar, resets, g, near] = r;
  if (steer !== 0 || Math.abs(sa) > 0.002) lastSteer = st;
  const ev = [];
  if (imp > 0) { impacts++; if (impCar) carImpacts++; if (st - lastImp > 60) { ev.push(`IMPACT ${impCar ? 'car' : 'wall'} ${imp}`); if (impCar) carHits++; else wallHits++; } lastImp = st; }
  // turning on its own: no steering for 0.4 s, no impact for 1 s, still yawing
  if (st - lastSteer > 48 && st - lastImp > 120 && Math.abs(wy) > 0.05 && sp > 5) { ownTurn++; maxOwn = Math.max(maxOwn, Math.abs(wy)); }
  if (drift) driftSteps++;
  if (sp > 5 && st - lastImp > 120) maxBeta = Math.max(maxBeta, Math.abs(beta));
  if (last) { if (resets !== last[13]) ev.push('RESET'); if (drift && !last[8]) ev.push('DRIFT ON'); }
  if (ev.length || (process.env.V && st % 30 === 0)) console.log(`  t=${((st - R[0][0]) / 120).toFixed(2)}s v=${(sp * 3.6).toFixed(0)}km/h yaw=${(yaw * 57.3).toFixed(1)} wy=${wy} steer=${steer} sa=${(sa * 57.3).toFixed(1)} beta=${(beta * 57.3).toFixed(1)} lat=${lat} headErr=${(he * 57.3).toFixed(1)} near=${near} g=${g} ${ev.join(' ')}`);
  last = r;
}
console.log(`RESULT ${info.track} ${style}: turning on its own (no steer 0.4 s, no impact 1 s, |yaw rate|>0.05): ${(ownTurn / 120).toFixed(2)} s (max ${maxOwn.toFixed(2)} rad/s); wall hits ${wallHits}, car hits ${carHits} (impact steps ${impacts}); drift ${(driftSteps / 120).toFixed(2)} s; max slide away from impacts ${(maxBeta * 57.3).toFixed(1)} deg; resets ${R[R.length - 1][13] - R[0][13]}; distance ${(R[R.length-1][18]-R[0][18]).toFixed(0)} m; console errors ${errs.length} ${errs.slice(0, 3).join(' | ')}`);
