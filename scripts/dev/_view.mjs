// one-off: test drive a track, freeze, and look from a given offset
import { chromium } from 'playwright';
const [track, out, quality = 'high', wait = '4000'] = process.argv.slice(2);
const br = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const A = await (await br.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
A.on('pageerror', (e) => console.log('PAGEERR', e.message));
await A.goto(`http://localhost:5173/?quality=${quality}&autopilot=1&track=${track}`);
await A.waitForFunction(() => window.__nitro?.screen === 'menu');
await A.click('#test-drive-btn');
await A.waitForFunction(() => window.__nitro?.screen === 'race');
await A.waitForTimeout(Number(wait));
await A.screenshot({ path: out });
await br.close();
