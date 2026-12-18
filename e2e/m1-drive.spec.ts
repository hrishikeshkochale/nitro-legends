import { test, expect } from '@playwright/test';
import { watchConsole, shot, dbg } from './helpers';

test('menu loads and car drives on the test track', async ({ page }) => {
  const con = watchConsole(page);
  await page.goto('/?quality=low&autopilot=1');
  await expect(page.getByText('NITRO LEGENDS').first()).toBeVisible();
  await page.waitForTimeout(500);
  await shot(page, 'm1-main-menu');
  await page.getByRole('button', { name: 'Test Drive' }).click();
  await page.waitForFunction(() => (window as any).__nitro?.screen === 'race');
  await page.waitForTimeout(6000);
  const speed = await dbg<number>(page, 'n.debug.speedKmh');
  expect(speed).toBeGreaterThan(30);
  await shot(page, 'm1-test-drive-chase-cam');
  con.assertClean();
});
