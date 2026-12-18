import { test, expect, Page } from '@playwright/test';
import { watchConsole, shot, dbg } from './helpers';

const screen = (p: Page, name: string, timeout = 30_000) =>
  p.waitForFunction((n) => (window as any).__nitro?.screen === n, name, { timeout });

test('settings, race the bots, pause, XP and rematch', async ({ page: a }) => {
  test.setTimeout(240_000);
  const con = watchConsole(a, 'solo');
  await a.goto('/?quality=low&autopilot=1');
  await screen(a, 'menu');
  await a.fill('#name-input', 'Solo');

  // ---- Settings screen
  await a.click('#settings-btn');
  await expect(a.locator('#settings')).toBeVisible();
  await shot(a, 'm7-settings-graphics');
  await a.click('#settings-tab-audio');
  await a.locator('#vol-music').fill('20');
  await shot(a, 'm7-settings-audio');
  await a.click('#settings-tab-controls');
  await shot(a, 'm7-settings-controls');
  await a.click('#settings-tab-units');
  await a.selectOption('#units-select', 'mph');
  await a.click('#settings-done');
  await expect(a.locator('#settings')).toHaveCount(0);
  expect(await dbg<string>(a, 'n.settings.units')).toBe('mph');
  expect(await dbg<number>(a, 'n.settings.music')).toBeCloseTo(0.2, 2);

  // ---- Race the bots: lobby fills with AI opponents
  await a.click('#bots-btn');
  await screen(a, 'lobby');
  await expect(a.locator('#player-list .player-row')).toHaveCount(4);
  await expect(a.locator('#player-list .pready.bot')).toHaveCount(3);
  await expect(a.locator('#bots-select')).toHaveValue('3');
  await a.selectOption('#mode-select', 'drag');
  await a.waitForTimeout(800);
  await shot(a, 'm7-lobby-bots');
  await expect(a.locator('#start-btn')).toBeEnabled();
  await a.click('#start-btn');
  await screen(a, 'race');

  // bots drive on the server and stream like players
  await a.waitForFunction(() => {
    const r = (window as any).__nitro.online?.race?.debugInfo();
    return r && r.remotes.length === 3 && r.remotes.filter((x: any) => x.speedKmh > 30).length === 3;
  }, null, { timeout: 60_000 });
  await expect(a.locator('#hud-board .brow')).toHaveCount(4);
  await expect(a.locator('.hud .unit')).toHaveText('MPH');
  await shot(a, 'm7-race-bots');

  // ---- Pause menu (race keeps running online)
  await a.keyboard.press('Escape');
  await expect(a.locator('#pause-menu')).toBeVisible();
  await shot(a, 'm7-pause');
  await a.click('#pause-resume');
  await expect(a.locator('#pause-menu')).toHaveCount(0);

  // ---- Results: XP, level bar, records
  await screen(a, 'results', 120_000);
  await expect(a.locator('#xp-box')).toBeVisible();
  await a.waitForTimeout(2000);
  await shot(a, 'm7-results-xp');
  const prof = await dbg<{ xp: number; records: { races: number } }>(a, 'n.profile');
  expect(prof.xp).toBeGreaterThan(0);
  expect(prof.records.races).toBe(1);
  const standings = await dbg<{ bot: boolean; stats: string }[]>(a, '[...n.online.net.state.players.values()].map((p) => ({ bot: p.bot, stats: p.stats }))');
  expect(standings.filter((p) => p.bot && p.stats.includes('etMs')).length).toBeGreaterThanOrEqual(1);

  // ---- Rematch keeps the room (and the bots) together without reloading
  const seq = await dbg<number>(a, 'n.online.net.state.raceSeq');
  await a.click('#rematch-btn');
  await a.waitForFunction((s) => (window as any).__nitro.online?.net.state.raceSeq > s && (window as any).__nitro.screen === 'race', seq, { timeout: 30_000 });
  await a.waitForFunction(() => (window as any).__nitro.online?.race?.debugInfo().remotes.length === 3, null, { timeout: 30_000 });

  // back on the menu the profile card shows the new record line
  await dbg(a, 'n.online.leave()');
  await screen(a, 'menu');
  await expect(a.locator('.profile-record')).toContainText('1 race');
  con.assertClean();
});

test('reconnect, late-join spectating and host handoff', async ({ browser }) => {
  test.setTimeout(240_000);
  const ctx = await Promise.all([browser.newContext(), browser.newContext(), browser.newContext()]);
  const [a, b, c] = await Promise.all(ctx.map((x) => x.newPage()));
  const cons = [watchConsole(a, 'host'), watchConsole(b, 'guest'), watchConsole(c, 'late')];
  for (const [p, n] of [[a, 'Alice'], [b, 'Bob']] as const) {
    await p.goto('/?quality=low&autopilot=1');
    await screen(p, 'menu');
    await p.fill('#name-input', n);
  }
  await a.click('#create-btn');
  await screen(a, 'lobby');
  const code = (await a.textContent('#room-code'))!.trim();
  await b.fill('#code-input', code);
  await b.click('#join-btn');
  await screen(b, 'lobby');
  await b.click('#ready-btn');
  await expect(a.locator('#start-btn')).toBeEnabled();
  await a.click('#start-btn');
  await Promise.all([screen(a, 'race'), screen(b, 'race')]);
  await a.waitForFunction(() => (window as any).__nitro.online?.race?.debugInfo().remotes.some((r: any) => r.speedKmh > 20), null, { timeout: 60_000 });

  // ---- Guest's connection drops: overlay, then the same slot comes back
  const bid = await dbg<string>(b, 'n.online.net.id');
  await dbg(b, 'n.online.net.dropConnection(4000)');
  await expect(b.locator('#reconnect-overlay')).toBeVisible();
  await a.waitForFunction((id) => (window as any).__nitro.online.net.state.players.get(id)?.connected === false, bid);
  await shot(b, 'm7-reconnecting');
  await expect(b.locator('#reconnect-overlay')).toHaveCount(0, { timeout: 30_000 });
  expect(await dbg<string>(b, 'n.online.net.id')).toBe(bid);
  await a.waitForFunction((id) => (window as any).__nitro.online.net.state.players.get(id)?.connected === true, bid);
  expect(await dbg<string>(b, 'n.screen')).toBe('race');
  await b.waitForFunction(() => (window as any).__nitro.online?.race?.debugInfo().remotes.some((r: any) => r.speedKmh > 20), null, { timeout: 30_000 });
  const posA = await dbg<Record<string, number>>(a, 'n.online.race.debugInfo().positions');
  const posB = await dbg<Record<string, number>>(b, 'n.online.race.debugInfo().positions');
  expect(posB).toEqual(posA);

  // ---- A late joiner spectates the race in progress
  await c.goto(`/?join=${code}&quality=low`);
  await screen(c, 'menu', 90_000);
  await c.fill('#name-input', 'Cleo');
  await c.click('#join-btn');
  await screen(c, 'race', 90_000); // three SwiftShader pages share the CPU here
  await expect(c.locator('#spectate-banner')).toContainText('SPECTATING');
  await c.waitForFunction(() => { const r = (window as any).__nitro.online?.race?.debugInfo(); return r?.spectating && r.remotes.length === 2 && r.remotes.some((x: any) => x.speedKmh > 20); }, null, { timeout: 30_000 });
  await c.keyboard.press('ArrowRight');
  await c.waitForTimeout(1500);
  await shot(c, 'm7-spectate');

  // ---- Host leaves: the next player becomes host
  await dbg(a, 'n.online.leave()');
  await screen(a, 'menu');
  await b.waitForFunction(() => { const n = (window as any).__nitro; return n.online.net.state.hostId === n.online.net.id; }, null, { timeout: 15_000 });
  await c.waitForFunction(() => [...(window as any).__nitro.online.net.state.chat].some((m: any) => /Bob is now the host/.test(m.text)));
  for (const x of cons) x.assertClean();
  for (const x of ctx) await x.close();
});
