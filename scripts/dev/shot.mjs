// Dev helper: node scripts/dev/shot.mjs "<query>" out.png [waitMs] [clickText] [evalJs]
import { chromium } from '@playwright/test';
const [, , query = '', out = 'shot.png', wait = '5000', click = '', js = ''] = process.argv;
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
p.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log('console', m.type(), m.text()); });
p.on('pageerror', (e) => console.log('pageerror', e.message));
await p.goto('http://localhost:5173/' + query);
await p.waitForTimeout(1500);
if (click) await p.getByRole('button', { name: click }).first().click();
if (js) await p.evaluate(js);
await p.waitForTimeout(Number(wait));
await p.screenshot({ path: out });
const dbg = await p.evaluate(() => JSON.stringify(window.__nitro?.debug));
console.log(dbg);
await b.close();
