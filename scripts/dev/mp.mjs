// Dev harness: two headless clients create/join/start and print console output + debug state.
import { chromium } from 'playwright';
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const br = await chromium.launch({ args });
const A = await (await br.newContext({ viewport: { width: 960, height: 540 } })).newPage();
const B = await (await br.newContext({ viewport: { width: 960, height: 540 } })).newPage();
for (const [p, l] of [[A, 'A'], [B, 'B']]) { p.on('console', (m) => console.log(l, m.type(), m.text())); p.on('pageerror', (e) => console.log(l, 'PAGEERR', e.message, e.stack)); }
const base = 'http://localhost:5173/?quality=low&autopilot=1';
await A.goto(base); await A.fill('#name-input', 'Alice'); await A.click('#create-btn');
await A.waitForFunction(() => window.__nitro?.screen === 'lobby');
const code = (await A.textContent('#room-code')).trim();
await B.goto(base + '&join=' + code); await B.fill('#name-input', 'Bob'); await B.click('#join-btn');
await B.waitForFunction(() => window.__nitro?.screen === 'lobby');
await B.click('#ready-btn'); await A.waitForTimeout(500); await A.click('#start-btn');
for (let i = 0; i < Number(process.argv[2] ?? 8); i++) {
  await A.waitForTimeout(2000);
  for (const [p, l] of [[A, 'A'], [B, 'B']]) console.log(l, await p.evaluate(() => JSON.stringify({ s: window.__nitro.screen, race: !!window.__nitro.online?.race, on: !!window.__nitro.online, ph: window.__nitro.online?.net.state?.phase, me: window.__nitro.online?.net.id, sp: (()=>{const o=window.__nitro.online; const p=o?.net.state?.players.get(o.net.id); return p?.spectator})(), fps: window.__nitro.debug.fps.toFixed(1), kmh: window.__nitro.debug.speedKmh.toFixed(0), net: window.__nitro.debug.net })));
}
if (process.argv[3]) { await A.screenshot({ path: process.argv[3] + '-a.png' }); await B.screenshot({ path: process.argv[3] + '-b.png' }); }
await br.close();
