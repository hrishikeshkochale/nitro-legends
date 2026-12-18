# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: e2e/m2-effects.spec.ts >> drift smoke, skid marks, nitro flames and a 10 s performance sample
- Location: e2e/m2-effects.spec.ts:10:1

# Error details

```
Error: page.goto: Protocol error (Page.navigate): Cannot navigate to invalid URL
Call log:
  - navigating to "/?quality=medium&track=proving_grounds", waiting until "load"

```

# Test source

```ts
  1  | import { test, expect } from '@playwright/test';
  2  | import { watchConsole, shot, dbg } from './helpers';
  3  | import { appendFileSync } from 'node:fs';
  4  | import { join, dirname } from 'node:path';
  5  | import { fileURLToPath } from 'node:url';
  6  | 
  7  | const set = (page: import('@playwright/test').Page, o: object | null) =>
  8  |   page.evaluate((v) => { (window as any).__nitro.input.override = v; }, o);
  9  | 
  10 | test('drift smoke, skid marks, nitro flames and a 10 s performance sample', async ({ page }) => {
  11 |   const con = watchConsole(page);
> 12 |   await page.goto('/?quality=medium&track=proving_grounds');
     |              ^ Error: page.goto: Protocol error (Page.navigate): Cannot navigate to invalid URL
  13 |   await page.getByRole('button', { name: 'Test Drive' }).click();
  14 |   await page.waitForFunction(() => (window as any).__nitro?.screen === 'race');
  15 |   await set(page, { throttle: 1, brake: 0, steer: 0, handbrake: false, nitro: false });
  16 |   await page.waitForFunction(() => (window as any).__nitro.debug.speedKmh > 110, null, { timeout: 60_000 });
  17 |   await set(page, { throttle: 0.5, brake: 0, steer: -1, handbrake: true, nitro: false });
  18 |   await page.waitForTimeout(350);
  19 |   await set(page, { throttle: 0.8, brake: 0, steer: 0.1, handbrake: false, nitro: false });
  20 |   await page.waitForTimeout(500);
  21 |   await shot(page, 'm2-drift-smoke');
  22 |   const drifting = await dbg<boolean>(page, 'n.session.vehicle.drift.active || n.session.fx.smoke.count > 5');
  23 |   expect(drifting).toBe(true);
  24 |   await set(page, { throttle: 1, brake: 0, steer: 0, handbrake: false, nitro: true });
  25 |   await page.evaluate(() => { (window as any).__nitro.session.vehicle.nitro = 1; });
  26 |   await page.waitForTimeout(700);
  27 |   await shot(page, 'm2-nitro-boost');
  28 |   expect(await dbg<boolean>(page, 'n.session.vehicle.nitroActive')).toBe(true);
  29 |   // 10 s performance sample (autopilot driving)
  30 |   await page.evaluate(() => {
  31 |     const n = (window as any).__nitro;
  32 |     n.input.override = null;
  33 |     n.session.vehicle.resetToTrack();
  34 |     n.perfSamples = [];
  35 |     n.perfRecord = true;
  36 |   });
  37 |   await set(page, null);
  38 |   await page.evaluate(() => { const n = (window as any).__nitro; n.session.enableAutopilot(); });
  39 |   await page.waitForTimeout(10_000);
  40 |   const perf = await page.evaluate(() => {
  41 |     const n = (window as any).__nitro;
  42 |     n.perfRecord = false;
  43 |     const s: number[] = n.perfSamples;
  44 |     const sorted = [...s].sort((a, b) => a - b);
  45 |     return { frames: s.length, avg: s.reduce((a, b) => a + b, 0) / s.length, p95: sorted[Math.floor(sorted.length * 0.95)], drawCalls: n.debug.drawCalls };
  46 |   });
  47 |   const line = `${new Date().toISOString()} medium swiftshader 1280x720: frames=${perf.frames} avg=${perf.avg.toFixed(1)}ms p95=${perf.p95.toFixed(1)}ms drawCalls=${perf.drawCalls}\n`;
  48 |   appendFileSync(join(dirname(fileURLToPath(import.meta.url)), 'perf-log.txt'), line);
  49 |   console.log('[perf]', line.trim());
  50 |   expect(perf.frames).toBeGreaterThan(10);
  51 |   await shot(page, 'm2-autopilot-medium');
  52 |   con.assertClean();
  53 | });
  54 | 
```