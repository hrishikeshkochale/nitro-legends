// one-off: load the single-port production build, create a lobby with bots and start a race
import { chromium } from 'playwright';
const [url, out] = process.argv.slice(2);
const br = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const A = await (await br.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
const errs = [];
A.on('pageerror', (e) => errs.push(e.message));
A.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
await A.goto(`${url}/?quality=low&autopilot=1`);
await A.waitForFunction(() => window.__nitro?.screen === 'menu');
await A.fill('#name-input', 'Host');
await A.click('#bots-btn');
await A.waitForFunction(() => window.__nitro?.screen === 'lobby');
await A.click('#start-btn');
await A.waitForFunction(() => window.__nitro?.online?.race?.debugInfo().remotes.filter((r) => r.speedKmh > 20).length === 3, null, { timeout: 90000 });
await A.screenshot({ path: out });
console.log('ok, errors:', errs.length, errs.slice(0, 3));
await br.close();
