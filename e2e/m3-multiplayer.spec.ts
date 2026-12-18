import { test, expect, Page } from '@playwright/test';
import { watchConsole, shot, dbg } from './helpers';

interface NetDbg { id: string; phase: string; remotes: { id: string; visible: boolean; x: number; z: number; speedKmh: number }[]; positions: Record<string, number>; ping: number }

async function netInfo(page: Page): Promise<NetDbg> { return dbg<NetDbg>(page, 'n.debug.net'); }

test('two clients: create lobby, join by code, race and agree on positions', async ({ browser }) => {
  const ctxA = await browser.newContext();
  const ctxB = await browser.newContext();
  const a = await ctxA.newPage();
  const b = await ctxB.newPage();
  const conA = watchConsole(a, 'host');
  const conB = watchConsole(b, 'guest');

  // Host creates a lobby
  await a.goto('/?quality=low&autopilot=1');
  await a.fill('#name-input', 'Alice');
  await a.click('#create-btn');
  await a.waitForFunction(() => (window as any).__nitro?.screen === 'lobby');
  const code = (await a.textContent('#room-code'))!.trim();
  expect(code).toMatch(/^[A-Z2-9]{5}$/);
  await a.waitForTimeout(400);
  await shot(a, 'm3-lobby-host');

  // Guest opens the invite link and joins by code
  await b.goto(`/?quality=low&autopilot=1&join=${code}`);
  await expect(b.locator('#code-input')).toHaveValue(code);
  await b.fill('#name-input', 'Bob');
  await shot(b, 'm3-join-by-link');
  await b.click('#join-btn');
  await b.waitForFunction(() => (window as any).__nitro?.screen === 'lobby');
  await expect(a.locator('#player-list .player-row')).toHaveCount(2);
  await expect(b.locator('#player-list .player-row')).toHaveCount(2);

  // Guest picks a car and readies up; chat + emote
  await b.selectOption('#car-select', 'chiron');
  await b.fill('#chat-input', 'gl hf!');
  await b.press('#chat-input', 'Enter');
  await expect(a.locator('.chat-log')).toContainText('gl hf!');
  await expect(a.locator('#start-btn')).toBeDisabled();
  await b.click('#ready-btn');
  await expect(a.locator('#start-btn')).toBeEnabled();
  await expect(a.locator('#player-list')).toContainText('Chiron');
  await shot(b, 'm3-lobby-guest-ready');

  // Host starts: server countdown on both clients
  await a.click('#start-btn');
  await Promise.all([
    a.waitForFunction(() => (window as any).__nitro?.screen === 'race'),
    b.waitForFunction(() => (window as any).__nitro?.screen === 'race'),
  ]);
  await a.waitForTimeout(1500);
  await shot(a, 'm3-countdown');

  // Wait for racing, then check both clients see the other car moving
  await a.waitForFunction(() => (window as any).__nitro?.debug?.net?.phase === 'racing', null, { timeout: 30_000 });
  await a.waitForTimeout(8000);
  for (const [page, label] of [[a, 'host'], [b, 'guest']] as const) {
    const n1 = await netInfo(page);
    expect(n1.remotes.length, `${label} sees one remote`).toBe(1);
    expect(n1.remotes[0].visible).toBe(true);
    await page.waitForTimeout(1500);
    const n2 = await netInfo(page);
    const moved = Math.hypot(n2.remotes[0].x - n1.remotes[0].x, n2.remotes[0].z - n1.remotes[0].z);
    expect(moved, `${label} remote moved`).toBeGreaterThan(1.5);
    const speed = await dbg<number>(page, 'n.debug.speedKmh');
    expect(speed, `${label} local car moving`).toBeGreaterThan(20);
  }
  await shot(a, 'm3-race-host');
  await shot(b, 'm3-race-guest');

  // Identical race positions on both clients (server authoritative)
  let same = false;
  for (let i = 0; i < 10 && !same; i++) {
    const [pa, pb] = [await netInfo(a), await netInfo(b)];
    same = JSON.stringify(pa.positions) === JSON.stringify(pb.positions) && Object.keys(pa.positions).length === 2;
    const vals = Object.values(pa.positions).sort();
    expect(vals).toEqual([1, 2]);
    if (!same) await a.waitForTimeout(300);
  }
  expect(same).toBe(true);

  conA.assertClean();
  conB.assertClean();
  await ctxA.close();
  await ctxB.close();
});
