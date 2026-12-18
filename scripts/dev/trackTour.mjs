// Dev harness: autopilot test drive on each track, screenshots + draw calls (needs `npm run dev`).
import { chromium } from 'playwright';
const [out = '.', quality = 'medium', only] = process.argv.slice(2);
const tracks = ['night_city', 'coastal_highway', 'mountain_pass', 'drag_strip', 'proving_grounds'];
const br = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
for (const t of tracks) {
  if (only && t !== only) continue;
  const A = await (await br.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
  A.on('console', (m) => { if (m.type() === 'error') console.log(t, 'ERR', m.text()); });
  A.on('pageerror', (e) => console.log(t, 'PAGEERR', e.message));
  await A.goto(`http://localhost:5173/?quality=${quality}&autopilot=1&track=${t}`);
  await A.waitForFunction(() => window.__nitro?.screen === 'menu');
  await A.click('#test-drive-btn');
  await A.waitForFunction(() => window.__nitro?.screen === 'race');
  for (const [i, wait] of [[1, 5000], [2, 9000]]) {
    await A.waitForTimeout(wait);
    await A.screenshot({ path: `${out}/${t}-${i}.png` });
  }
  console.log(t, await A.evaluate(() => JSON.stringify({ dc: window.__nitro.debug.drawCalls, fps: window.__nitro.debug.fps.toFixed(1), kmh: window.__nitro.debug.speedKmh.toFixed(0), tris: window.__nitro.gfx.renderer.info.render.triangles })));
  await A.context().close();
}
await br.close();
