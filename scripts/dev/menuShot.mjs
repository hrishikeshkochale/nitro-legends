// one-off: screenshot the main menu (needs the vite dev server on :5173)
import { chromium } from 'playwright';
const [out] = process.argv.slice(2);
const br = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const A = await (await br.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
A.on('pageerror', (e) => console.log('PAGEERR', e.message));
await A.goto('http://localhost:5173/?quality=low');
await A.waitForFunction(() => window.__nitro?.screen === 'menu');
await A.fill('#name-input', 'Solo');
await A.waitForTimeout(1500);
await A.screenshot({ path: out });
await br.close();
