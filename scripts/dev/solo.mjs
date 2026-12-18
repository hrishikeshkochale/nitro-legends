// Dev harness: one client hosts a solo race in a given mode and screenshots the results podium.
import { chromium } from 'playwright';
const [mode = 'drag', out = 'solo.png', extra = ''] = process.argv.slice(2);
const br = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const A = await (await br.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
A.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log(m.type(), m.text()); });
A.on('pageerror', (e) => console.log('PAGEERR', e.message));
await A.goto('http://localhost:5173/?quality=low&autopilot=1' + extra);
await A.fill('#name-input', 'Alice'); await A.click('#create-btn');
await A.waitForFunction(() => window.__nitro?.screen === 'lobby');
await A.selectOption('#mode-select', mode);
await A.waitForTimeout(300);
await A.click('#start-btn');
await A.waitForFunction(() => window.__nitro?.screen === 'results', null, { timeout: 240000 });
await A.waitForTimeout(3000);
await A.screenshot({ path: out });
await br.close();
