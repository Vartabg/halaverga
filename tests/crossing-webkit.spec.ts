import { existsSync } from 'node:fs';
import { expect, test, webkit } from '@playwright/test';
import { approachByDrag, crossing } from './crossing-browser';

test('desktop WebKit in both phone layouts accepts a held drag and a separate strike tap', async ({ baseURL }, info) => {
  test.skip(!existsSync(webkit.executablePath()), 'The matching desktop WebKit test browser is not installed.');
  test.setTimeout(90000);
  const browser = await webkit.launch({
    executablePath: webkit.executablePath(),
    args: [],
    // Keep the held pointer isolated from the host cursor throughout the approach.
    headless: true,
    timeout: 15000,
  });
  try {
    for (const [route, viewport] of [
      ['shoulder', { width: 390, height: 844 }],
      ['hollow', { width: 844, height: 390 }],
    ] as const) {
      const context = await browser.newContext({ baseURL, viewport, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
      try {
        const page = await context.newPage(), errors: string[] = [];
        page.on('pageerror', error => errors.push(error.message));
        await page.goto('/crossing');
        await page.getByRole('button', { name: 'Take wing' }).tap();
        // Playwright exposes touch taps in WebKit. Use its real pointer input for the sustained drag.
        const x = Math.round(viewport.width * .35), y = Math.round(viewport.height * .62);
        await page.mouse.move(x, y);
        await page.mouse.down();
        await approachByDrag(page, route, (dx, dy) => page.mouse.move(x + dx, y + dy));
        await page.mouse.up();
        await expect(crossing(page)).toHaveAttribute('data-phase', 'flight');
        await page.getByRole('button', { name: 'Strike the Watcher' }).tap();
        await expect(page.getByRole('heading', { name: 'The travelers cross.' })).toBeVisible();
        await page.screenshot({ path: info.outputPath(`webkit-${viewport.width}.png`) });
        expect(errors).toEqual([]);
      } finally { await context.close(); }
    }
  } finally { await browser.close(); }
});
