// Dev harness: renders every car on the showroom turntable from two angles into a contact sheet folder.
import { chromium } from 'playwright';
const out = process.argv[2] ?? '.';
const only = process.argv[3];
const br = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const A = await (await br.newContext({ viewport: { width: 640, height: 400 } })).newPage();
A.on('pageerror', (e) => console.log('PAGEERR', e.message));
await A.goto('http://localhost:5173/?quality=low');
await A.waitForFunction(() => window.__nitro?.screen === 'menu');
await A.evaluate(() => { document.getElementById('ui').style.display = 'none'; const sr = window.__nitro.showroom; sr.autoRotate = false; sr.setView('garage'); });
const ids = await A.evaluate(() => window.__nitroCars ?? null) ?? ['agera_r','jesko_absolut','chiron','veyron_ss','huayra','aventador_svj','revuelto','laferrari','sf90','valkyrie','dbs_superleggera'];
for (const id of ids) {
  if (only && id !== only) continue;
  for (const [tag, yaw] of [['side', 0.9], ['rear', 2.6]]) {
    await A.evaluate(([id, yaw]) => { const sr = window.__nitro.showroom; sr.setCar(id, '#d0d4dc', 'gloss'); sr.yaw = yaw; sr.dist = 6.2; sr.pitch = 0.25; }, [id, yaw]);
    await A.waitForTimeout(500);
    await A.screenshot({ path: `${out}/car-${id}-${tag}.png` });
  }
}
await br.close();
