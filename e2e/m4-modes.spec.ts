import { test, expect, Page } from '@playwright/test';
import { watchConsole, shot, dbg } from './helpers';

const screen = (p: Page, name: string, timeout = 30_000) => p.waitForFunction((n) => (window as any).__nitro?.screen === n, name, { timeout });

test('drag and drift modes end on the results podium; back to lobby and rematch', async ({ browser }) => {
  const ctxA = await browser.newContext();
  const ctxB = await browser.newContext();
  const a = await ctxA.newPage();
  const b = await ctxB.newPage();
  const conA = watchConsole(a, 'host');
  const conB = watchConsole(b, 'guest');

  await a.goto('/?quality=low&autopilot=1');
  await a.fill('#name-input', 'Alice');
  await a.click('#create-btn');
  await screen(a, 'lobby');
  const code = (await a.textContent('#room-code'))!.trim();
  await b.goto(`/?quality=low&autopilot=1&join=${code}`);
  await b.fill('#name-input', 'Bob');
  await b.click('#join-btn');
  await screen(b, 'lobby');

  // ---- Drag
  await a.selectOption('#mode-select', 'drag');
  await expect(b.locator('#mode-select')).toHaveValue('drag');
  await expect(b.locator('#track-select')).toHaveValue('drag_strip');
  await b.selectOption('#car-select', 'valkyrie');
  await b.click('#ready-btn');
  await expect(a.locator('#start-btn')).toBeEnabled();
  await shot(a, 'm4-lobby-drag');
  await a.click('#start-btn');
  await Promise.all([screen(a, 'race'), screen(b, 'race')]);
  await a.waitForTimeout(2500);
  await expect(a.locator('.launch-meter')).toBeVisible();
  await shot(a, 'm4-drag-launch-control');
  await a.waitForFunction(() => (window as any).__nitro?.debug?.net?.phase === 'racing');
  await a.waitForTimeout(3500);
  await shot(b, 'm4-drag-run');
  await Promise.all([screen(a, 'results', 120_000), screen(b, 'results', 120_000)]);
  await expect(a.locator('#results tr')).toHaveCount(3);
  await expect(a.locator('#results')).toContainText(' s');
  await expect(a.locator('#results')).toContainText('km/h');
  await a.waitForTimeout(2500);
  await shot(a, 'm4-results-drag');
  await shot(b, 'm4-results-drag-guest');

  // ---- Back to lobby, drift (1 minute)
  await a.click('#lobby-btn');
  await Promise.all([screen(a, 'lobby'), screen(b, 'lobby')]);
  await a.selectOption('#mode-select', 'drift');
  await expect(a.locator('#drift-time-select')).toBeVisible();
  await a.selectOption('#drift-time-select', '60');
  await expect(b.locator('#drift-time-select')).toHaveValue('60');
  await b.click('#ready-btn');
  await expect(a.locator('#start-btn')).toBeEnabled();
  await a.click('#start-btn');
  await Promise.all([screen(a, 'race'), screen(b, 'race')]);
  await a.waitForFunction(() => (window as any).__nitro?.debug?.net?.phase === 'racing');
  await a.waitForTimeout(12_000);
  await expect(a.locator('.drift-panel')).toBeVisible();
  await expect(a.locator('.hud-timer')).toContainText('LEFT');
  await shot(a, 'm4-drift-hud');
  await Promise.all([screen(a, 'results', 120_000), screen(b, 'results', 120_000)]);
  await expect(a.locator('#results')).toContainText('Score');
  await a.waitForTimeout(2000);
  await shot(a, 'm4-results-drift');
  const scores = await dbg<number[]>(a, '[...n.online.net.state.players.values()].map((p) => p.score)');
  console.log(`[drift] autopilot scores: ${scores.join(', ')}`);

  // ---- Rematch keeps everyone together
  const seq = await dbg<number>(a, 'n.online.net.state.raceSeq');
  await a.click('#rematch-btn');
  await Promise.all([screen(a, 'race'), screen(b, 'race')]);
  expect(await dbg<number>(b, 'n.online.net.state.raceSeq')).toBe(seq + 1);

  conA.assertClean();
  conB.assertClean();
  await ctxA.close();
  await ctxB.close();
});
