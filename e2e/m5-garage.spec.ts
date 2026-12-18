import { test, expect, Page } from '@playwright/test';
import { watchConsole, shot, dbg } from './helpers';

const screen = (p: Page, name: string, timeout = 30_000) =>
  p.waitForFunction((n) => (window as any).__nitro?.screen === n, name, { timeout });

test('garage, driver creator, avatars in lobby / race / podium', async ({ browser }) => {
  test.setTimeout(240_000);
  const ctxA = await browser.newContext();
  const ctxB = await browser.newContext();
  const a = await ctxA.newPage();
  const b = await ctxB.newPage();
  const conA = watchConsole(a, 'host');
  const conB = watchConsole(b, 'guest');

  // ---- Menu over the showroom, then the garage
  await a.goto('/?quality=low&autopilot=1');
  await screen(a, 'menu');
  await a.fill('#name-input', 'Alice');
  await a.waitForTimeout(800);
  await shot(a, 'm5-menu-showroom');
  await a.click('#garage-btn');
  await screen(a, 'garage');
  await a.click('[data-car="valkyrie"]');
  await expect(a.locator('.garage-body')).toContainText('Valkyrie');
  await a.waitForTimeout(800);
  await shot(a, 'm5-garage-car');
  await a.click('#tab-paint');
  await a.locator('.paint-swatches.big .swatch-btn').nth(3).click();
  await expect(a.locator('[data-finish="chrome"]')).toBeDisabled(); // locked at level 1
  await a.click('[data-finish="matte"]');
  await a.waitForTimeout(600);
  await shot(a, 'm5-garage-paint');
  await a.click('#tab-driver');
  await a.click('[data-driver="redline"]');
  await expect(a.locator('.quote')).toBeVisible();
  await a.waitForTimeout(800);
  await shot(a, 'm5-garage-driver');
  await a.click('#garage-done');
  await screen(a, 'menu');

  // Profile persists across reloads
  await a.reload();
  await screen(a, 'menu');
  const prof = await dbg<{ carId: string; driver: string; finish: string }>(a, 'n.profile');
  expect(prof.carId).toBe('valkyrie');
  expect(prof.driver).toBe('p:redline');
  expect(prof.finish).toBe('matte');
  await expect(a.locator('.profile-driver')).toHaveText('DJ Redline');

  // ---- Guest builds a custom driver
  await b.goto('/?quality=low&autopilot=1');
  await screen(b, 'menu');
  await b.fill('#name-input', 'Bob');
  await b.click('#garage-btn');
  await b.click('#tab-driver');
  await b.click('#driver-custom');
  await expect(b.locator('#creator')).toBeVisible();
  await b.click('#creator-random');
  await b.fill('#creator-name', 'Speedy');
  await b.press('#creator-name', 'Tab');
  await b.fill('#creator-phrase', 'Catch me if you can!');
  await b.press('#creator-phrase', 'Tab');
  await b.selectOption('#creator-headwear', 'cap');
  await b.waitForTimeout(800);
  await shot(b, 'm5-garage-creator');
  expect(await dbg<string>(b, 'n.profile.driver')).toContain('Speedy');
  await b.click('#garage-done');
  await screen(b, 'menu');

  // ---- Lobby shows both avatars and driver names
  await a.fill('#name-input', 'Alice');
  await a.click('#create-btn');
  await screen(a, 'lobby');
  const code = (await a.textContent('#room-code'))!.trim();
  await b.fill('#code-input', code);
  await b.click('#join-btn');
  await screen(b, 'lobby');
  await expect(a.locator('#player-list img.pav')).toHaveCount(2);
  await expect(a.locator('#player-list')).toContainText('DJ Redline');
  await expect(a.locator('#player-list')).toContainText('Speedy');

  // Guest opens the garage from the lobby and comes back with a new paint
  await b.click('#lobby-garage-btn');
  await screen(b, 'garage');
  await b.click('#tab-paint');
  await b.locator('.paint-swatches.big .swatch-btn').nth(5).click();
  const paint = await dbg<string>(b, 'n.profile.paint');
  await b.click('#garage-done');
  await screen(b, 'lobby');
  await a.waitForFunction((p) => [...(window as any).__nitro.online.net.state.players.values()].some((x: any) => x.name === 'Bob' && x.paint === p), paint);
  await a.selectOption('#mode-select', 'drag');
  await b.click('#ready-btn');
  await a.waitForTimeout(800);
  await shot(a, 'm5-lobby-avatars');

  // ---- Race: name tags carry avatars; catchphrase bubbles at GO
  await expect(a.locator('#start-btn')).toBeEnabled();
  await a.click('#start-btn');
  await Promise.all([screen(a, 'race'), screen(b, 'race')]);
  const bubbleA = a.waitForSelector('.my-bubble', { timeout: 40_000 });
  const bubbleB = await b.waitForSelector('.my-bubble', { timeout: 40_000 });
  const lineB = await bubbleB.textContent();
  // GO bubbles last 2.6 s and SwiftShader screenshots are slow: show the finish line now and capture it
  await dbg(b, `n.online.race.tags.say(n.online.net.state, n.online.net.id, 'finish', n.online.net.clock.now())`);
  await b.waitForTimeout(400); // bubble fades in
  await shot(b, 'm5-race-bubble');
  expect(lineB).toContain('Catch me if you can!');
  await bubbleA;
  // the GO line is the driver's own catchphrase, so the custom one shows for the guest
  expect(await dbg<number>(b, 'n.online.race.tags.lastSaid.size')).toBeGreaterThanOrEqual(1);
  await expect(a.locator('.nametag img').first()).toHaveAttribute('src', /^data:image/);

  // ---- Results podium with avatars
  await Promise.all([screen(a, 'results', 120_000), screen(b, 'results', 120_000)]);
  await a.waitForTimeout(2500);
  // one avatar per classified top-3 finisher, plus the local player's own (defeat) avatar when off the podium
  const expected = await dbg<number>(a, `(() => { const st = n.online.net.state; const ps = [...st.players.values()].filter((p) => !p.spectator);
    const top = ps.filter((p) => !p.dnf).sort((x, y) => x.pos - y.pos).slice(0, 3); return top.length + (top.some((p) => p.id === n.online.net.id) ? 0 : 1); })()`);
  expect(await dbg<number>(a, 'n.session.podium.avatars.length')).toBe(expected);
  expect(await dbg<string>(a, 'n.session.podium.avatars[0].anim')).toMatch(/victory|defeat/);
  await shot(a, 'm5-podium-avatars');

  conA.assertClean();
  conB.assertClean();
  await ctxA.close();
  await ctxB.close();
});
