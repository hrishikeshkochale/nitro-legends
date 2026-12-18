import { Page, expect } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

export const SHOTS = join(dirname(fileURLToPath(import.meta.url)), 'screenshots');
mkdirSync(SHOTS, { recursive: true });

/** Collects console errors and page errors; call assertClean() at the end. */
export function watchConsole(page: Page, label = 'page'): { errors: string[]; assertClean: () => void } {
  const errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`[${label}] ${m.text()}`); });
  page.on('pageerror', (e) => errors.push(`[${label}] pageerror: ${e.message}`));
  return { errors, assertClean: () => expect(errors, errors.join('\n')).toEqual([]) };
}

export async function shot(page: Page, name: string): Promise<void> {
  await page.screenshot({ path: join(SHOTS, `${name}.png`) });
}

export async function dbg<T = unknown>(page: Page, expr: string): Promise<T> {
  return page.evaluate(`(() => { const n = window.__nitro; return ${expr}; })()`) as Promise<T>;
}
