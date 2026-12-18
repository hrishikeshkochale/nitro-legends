import { test, expect } from '@playwright/test';
import { watchConsole, shot, dbg } from './helpers';
import { appendFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const set = (page: import('@playwright/test').Page, o: object | null) =>
  page.evaluate((v) => { (window as any).__nitro.input.override = v; }, o);

test('drift smoke, skid marks, nitro flames and a 10 s performance sample', async ({ page }) => {
  const con = watchConsole(page);
  await page.goto('/?quality=medium&track=proving_grounds');
  await page.getByRole('button', { name: 'Test Drive' }).click();
  await page.waitForFunction(() => (window as any).__nitro?.screen === 'race');
  await set(page, { throttle: 1, brake: 0, steer: 0, handbrake: false, nitro: false });
  await page.waitForFunction(() => (window as any).__nitro.debug.speedKmh > 110, null, { timeout: 60_000 });
  await set(page, { throttle: 0.5, brake: 0, steer: -1, handbrake: true, nitro: false });
  await page.waitForTimeout(350);
  await set(page, { throttle: 0.8, brake: 0, steer: 0.1, handbrake: false, nitro: false });
  await page.waitForTimeout(500);
  await shot(page, 'm2-drift-smoke');
  const drifting = await dbg<boolean>(page, 'n.session.vehicle.drift.active || n.session.fx.smoke.count > 5');
  expect(drifting).toBe(true);
  await set(page, { throttle: 1, brake: 0, steer: 0, handbrake: false, nitro: true });
  await page.evaluate(() => { (window as any).__nitro.session.vehicle.nitro = 1; });
  await page.waitForTimeout(700);
  await shot(page, 'm2-nitro-boost');
  expect(await dbg<boolean>(page, 'n.session.vehicle.nitroActive')).toBe(true);
  // 10 s performance sample (autopilot driving)
  await page.evaluate(() => {
    const n = (window as any).__nitro;
    n.input.override = null;
    n.session.vehicle.resetToTrack();
    n.perfSamples = [];
    n.perfRecord = true;
  });
  await set(page, null);
  await page.evaluate(() => { const n = (window as any).__nitro; n.session.enableAutopilot(); });
  await page.waitForTimeout(10_000);
  const perf = await page.evaluate(() => {
    const n = (window as any).__nitro;
    n.perfRecord = false;
    const s: number[] = n.perfSamples;
    const sorted = [...s].sort((a, b) => a - b);
    return { frames: s.length, avg: s.reduce((a, b) => a + b, 0) / s.length, p95: sorted[Math.floor(sorted.length * 0.95)], drawCalls: n.debug.drawCalls };
  });
  const line = `${new Date().toISOString()} medium swiftshader 1280x720: frames=${perf.frames} avg=${perf.avg.toFixed(1)}ms p95=${perf.p95.toFixed(1)}ms drawCalls=${perf.drawCalls}\n`;
  appendFileSync(join(dirname(fileURLToPath(import.meta.url)), 'perf-log.txt'), line);
  console.log('[perf]', line.trim());
  expect(perf.frames).toBeGreaterThan(10);
  await shot(page, 'm2-autopilot-medium');
  con.assertClean();
});
