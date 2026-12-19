// Dev check with real key presses in the built game (run against `npm run host`):
// straight line with an idle off-centre controller, Space = brake (no slide), X = drift, controller only after use.
import { chromium } from 'playwright';
const url = process.argv[2] ?? 'http://localhost:8091';
const b = await chromium.launch({ args: ['--use-angle=swiftshader'] });
const errs = [];
const log = (tag, s) => console.log(tag.padEnd(34), JSON.stringify(s));

async function start() {
  const page = await b.newPage();
  page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await page.addInitScript(() => {
    const pad = { id: 'Fake Pad (test)', index: 0, mapping: 'standard', connected: true, axes: [-0.3, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0, touched: false })), timestamp: 0, vibrationActuator: null };
    navigator.getGamepads = () => [pad];
    window.__pad = pad;
  });
  await page.goto(`${url}/?quality=low`);
  await page.waitForFunction(() => !!window.__nitro);
  // a controller resting with its stick 30% left, as a worn or cheap pad might
  await page.evaluate(() => { const e = new Event('gamepadconnected'); e.gamepad = window.__pad; window.dispatchEvent(e); });
  await page.getByRole('button', { name: 'Test Drive' }).click();
  await page.waitForFunction(() => window.__nitro?.screen === 'race');
  await page.waitForTimeout(4000);
  const st = () => page.evaluate(() => { const v = window.__nitro.session.vehicle; return { yaw: +(v.yaw * 57.3).toFixed(1), slide: +(v.drift.angle * 57.3).toFixed(1), kmh: Math.round(v.speed * 3.6), drift: v.drift.active }; });
  await page.keyboard.down('ArrowUp');
  await page.waitForTimeout(5000);
  return { page, st };
}

{ // 1: straight line with the idle off-centre controller connected
  const { page, st } = await start();
  const a = await st(); await page.waitForTimeout(2000); const c = await st();
  log('straight, idle off-centre pad', c); console.log('  heading change over 2 s:', (c.yaw - a.yaw).toFixed(1), 'deg');
  await page.close();
}
{ // 2: Space + left = brake and turn, no slide
  const { page, st } = await start();
  await page.keyboard.down('ArrowLeft'); await page.keyboard.down('Space');
  let max = 0; for (let i = 0; i < 5; i++) { await page.waitForTimeout(200); const s = await st(); max = Math.max(max, Math.abs(s.slide)); if (s.drift) console.log('  DRIFT with Space!'); }
  log('Space + left', await st()); console.log('  max slide', max, 'deg');
  await page.close();
}
{ // 3: plain hard left at speed, no X = grip
  const { page, st } = await start();
  await page.keyboard.down('ArrowLeft');
  let max = 0, drift = false; for (let i = 0; i < 6; i++) { await page.waitForTimeout(200); const s = await st(); max = Math.max(max, Math.abs(s.slide)); drift ||= s.drift; }
  log('hard left without X', await st()); console.log('  max slide', max, 'deg, drift', drift);
  await page.close();
}
{ // 4: hold X + left = drift; let go of X = straighten up
  const { page, st } = await start();
  await page.keyboard.down('ArrowLeft'); await page.keyboard.down('KeyX');
  let max = 0, drift = false; for (let i = 0; i < 6; i++) { await page.waitForTimeout(200); const s = await st(); max = Math.max(max, Math.abs(s.slide)); drift ||= s.drift; }
  log('hold X + left', await st()); console.log('  max slide', max, 'deg, drift', drift);
  await page.keyboard.up('KeyX'); await page.keyboard.up('ArrowLeft');
  await page.waitForTimeout(1200);
  log('1.2 s after letting go of X', await st());
  await page.close();
}
{ // 5: the controller takes over only once used
  const { page, st } = await start();
  await page.evaluate(() => { window.__pad.buttons[0].value = 1; window.__pad.buttons[0].pressed = true; });
  await page.waitForTimeout(150);
  await page.evaluate(() => { window.__pad.buttons[0].value = 0; window.__pad.buttons[0].pressed = false; });
  await page.waitForTimeout(400);
  const a = await st(); await page.waitForTimeout(1000); const c = await st();
  log('pad used, stick at rest', c); console.log('  heading change over 1 s:', (c.yaw - a.yaw).toFixed(1), 'deg');
  await page.screenshot({ path: 'e2e/screenshots/handling-pad-toast.png' });
  await page.evaluate(() => { window.__pad.axes[0] = 0.4; });
  await page.waitForTimeout(600);
  const d = await st(); log('pad stick pushed right', d); console.log('  heading change:', (d.yaw - c.yaw).toFixed(1), 'deg');
  await page.close();
}
console.log('console errors', errs.length, errs.slice(0, 3));
await b.close();
