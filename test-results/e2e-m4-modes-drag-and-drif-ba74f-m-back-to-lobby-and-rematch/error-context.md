# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: e2e/m4-modes.spec.ts >> drag and drift modes end on the results podium; back to lobby and rematch
- Location: e2e/m4-modes.spec.ts:6:1

# Error details

```
Error: page.goto: Protocol error (Page.navigate): Cannot navigate to invalid URL
Call log:
  - navigating to "/?quality=low&autopilot=1", waiting until "load"

```

# Test source

```ts
  1  | import { test, expect, Page } from '@playwright/test';
  2  | import { watchConsole, shot, dbg } from './helpers';
  3  | 
  4  | const screen = (p: Page, name: string, timeout = 30_000) => p.waitForFunction((n) => (window as any).__nitro?.screen === n, name, { timeout });
  5  | 
  6  | test('drag and drift modes end on the results podium; back to lobby and rematch', async ({ browser }) => {
  7  |   const ctxA = await browser.newContext();
  8  |   const ctxB = await browser.newContext();
  9  |   const a = await ctxA.newPage();
  10 |   const b = await ctxB.newPage();
  11 |   const conA = watchConsole(a, 'host');
  12 |   const conB = watchConsole(b, 'guest');
  13 | 
> 14 |   await a.goto('/?quality=low&autopilot=1');
     |           ^ Error: page.goto: Protocol error (Page.navigate): Cannot navigate to invalid URL
  15 |   await a.fill('#name-input', 'Alice');
  16 |   await a.click('#create-btn');
  17 |   await screen(a, 'lobby');
  18 |   const code = (await a.textContent('#room-code'))!.trim();
  19 |   await b.goto(`/?quality=low&autopilot=1&join=${code}`);
  20 |   await b.fill('#name-input', 'Bob');
  21 |   await b.click('#join-btn');
  22 |   await screen(b, 'lobby');
  23 | 
  24 |   // ---- Drag
  25 |   await a.selectOption('#mode-select', 'drag');
  26 |   await expect(b.locator('#mode-select')).toHaveValue('drag');
  27 |   await expect(b.locator('#track-select')).toHaveValue('drag_strip');
  28 |   await b.selectOption('#car-select', 'valkyrie');
  29 |   await b.click('#ready-btn');
  30 |   await expect(a.locator('#start-btn')).toBeEnabled();
  31 |   await shot(a, 'm4-lobby-drag');
  32 |   await a.click('#start-btn');
  33 |   await Promise.all([screen(a, 'race'), screen(b, 'race')]);
  34 |   await a.waitForTimeout(2500);
  35 |   await expect(a.locator('.launch-meter')).toBeVisible();
  36 |   await shot(a, 'm4-drag-launch-control');
  37 |   await a.waitForFunction(() => (window as any).__nitro?.debug?.net?.phase === 'racing');
  38 |   await a.waitForTimeout(3500);
  39 |   await shot(b, 'm4-drag-run');
  40 |   await Promise.all([screen(a, 'results', 120_000), screen(b, 'results', 120_000)]);
  41 |   await expect(a.locator('#results tr')).toHaveCount(3);
  42 |   await expect(a.locator('#results')).toContainText(' s');
  43 |   await expect(a.locator('#results')).toContainText('km/h');
  44 |   await a.waitForTimeout(2500);
  45 |   await shot(a, 'm4-results-drag');
  46 |   await shot(b, 'm4-results-drag-guest');
  47 | 
  48 |   // ---- Back to lobby, drift (1 minute)
  49 |   await a.click('#lobby-btn');
  50 |   await Promise.all([screen(a, 'lobby'), screen(b, 'lobby')]);
  51 |   await a.selectOption('#mode-select', 'drift');
  52 |   await expect(a.locator('#drift-time-select')).toBeVisible();
  53 |   await a.selectOption('#drift-time-select', '60');
  54 |   await expect(b.locator('#drift-time-select')).toHaveValue('60');
  55 |   await b.click('#ready-btn');
  56 |   await expect(a.locator('#start-btn')).toBeEnabled();
  57 |   await a.click('#start-btn');
  58 |   await Promise.all([screen(a, 'race'), screen(b, 'race')]);
  59 |   await a.waitForFunction(() => (window as any).__nitro?.debug?.net?.phase === 'racing');
  60 |   await a.waitForTimeout(12_000);
  61 |   await expect(a.locator('.drift-panel')).toBeVisible();
  62 |   await expect(a.locator('.hud-timer')).toContainText('LEFT');
  63 |   await shot(a, 'm4-drift-hud');
  64 |   await Promise.all([screen(a, 'results', 120_000), screen(b, 'results', 120_000)]);
  65 |   await expect(a.locator('#results')).toContainText('Score');
  66 |   await a.waitForTimeout(2000);
  67 |   await shot(a, 'm4-results-drift');
  68 |   const scores = await dbg<number[]>(a, '[...n.online.net.state.players.values()].map((p) => p.score)');
  69 |   console.log(`[drift] autopilot scores: ${scores.join(', ')}`);
  70 | 
  71 |   // ---- Rematch keeps everyone together
  72 |   const seq = await dbg<number>(a, 'n.online.net.state.raceSeq');
  73 |   await a.click('#rematch-btn');
  74 |   await Promise.all([screen(a, 'race'), screen(b, 'race')]);
  75 |   expect(await dbg<number>(b, 'n.online.net.state.raceSeq')).toBe(seq + 1);
  76 | 
  77 |   conA.assertClean();
  78 |   conB.assertClean();
  79 |   await ctxA.close();
  80 |   await ctxB.close();
  81 | });
  82 | 
```