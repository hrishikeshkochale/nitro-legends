import { test, expect, Page } from '@playwright/test';
import { watchConsole, shot, dbg } from './helpers';

const TRACKS = ['night_city', 'coastal_highway', 'mountain_pass', 'drag_strip'];

async function testDrive(page: Page, query: string): Promise<void> {
  await page.goto(`/?${query}`);
  await page.waitForFunction(() => (window as any).__nitro?.screen === 'menu');
  await page.click('#test-drive-btn');
  await page.waitForFunction(() => (window as any).__nitro?.screen === 'race');
}

test('GPU auto-detect picks a preset; every track renders its scenery', async ({ page }) => {
  test.setTimeout(240_000);
  const con = watchConsole(page, 'tracks');

  // No ?quality: auto-detect runs. Headless Chromium renders with SwiftShader, which must map to Low.
  await page.goto('/');
  await page.waitForFunction(() => (window as any).__nitro?.screen === 'menu');
  expect(await dbg<string>(page, 'n.debug.gpu')).toMatch(/swiftshader/i);
  expect(await dbg<string>(page, 'n.gfx.qualityName')).toBe('low');
  expect(await dbg<boolean>(page, 'n.adaptive.enabled')).toBe(true);

  for (const [i, t] of TRACKS.entries()) {
    const q = i % 2 === 0 ? 'medium' : 'high';
    await testDrive(page, `quality=${q}&autopilot=1&track=${t}`);
    expect(await dbg<boolean>(page, 'n.adaptive.enabled')).toBe(false); // explicit ?quality disables auto
    await page.waitForTimeout(7000);
    expect(await dbg<number>(page, 'n.debug.speedKmh'), `${t} car moving`).toBeGreaterThan(30);
    const dc = await dbg<number>(page, 'n.debug.drawCalls');
    expect(dc, `${t} draw calls`).toBeLessThan(220);
    console.log(`[perf] ${t} ${q}: drawCalls=${dc}`);
    await shot(page, `m6-${t.replace('_', '-')}`);
  }
  con.assertClean();
});
