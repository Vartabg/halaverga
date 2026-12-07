import { approachHost } from './flight-support';
import { expect, test, type Page } from '@playwright/test';

const mission = (page: Page) => page.getByRole('complementary', { name: 'Battle objective' });
const instruction = (page: Page) => mission(page).getByRole('status');

test('the Hermon entry, accessible source distinction and battle objective agree', async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
  const models = new Set<string>(); page.on('response', r => { if (r.ok() && r.url().endsWith('.glb')) models.add(new URL(r.url()).pathname); });
  await page.goto('/');
  await expect(page).toHaveTitle('Halaverga — The Watchers of Hermon');
  await expect(page.getByRole('heading', { name: 'Hermon at dawn.' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Play The Cloven Arch' })).toHaveAttribute('href', '/crossing');
  await expect(page.getByRole('button', { name: 'Ascend Mount Hermon' })).toBeEnabled();
  await test.info().attach('hermon-entry', { body: await page.screenshot(), contentType: 'image/png' });
  await page.getByRole('button', { name: 'Field guide', exact: true }).click();
  await expect(page.getByText(/The fight is game fiction\. Its imagery is drawn from these passages/)).toBeVisible();
  await page.getByRole('button', { name: 'Recover tablet record' }).click();
  await expect(page.getByText('Quoted source · 1 Enoch 6:6', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Close dialog' }).click();
  await page.getByRole('button', { name: 'Ascend Mount Hermon' }).click();
  const action = instruction(page);
  await expect(mission(page)).toHaveAttribute('data-ward', '3');
  await expect(action).toBeVisible();
  await expect(action).toHaveAttribute('aria-atomic', 'true');
  await expect(action).toHaveText('Press Space to take wing');
  await expect(mission(page).getByRole('img', { name: 'Protective ward: 3 of 3' })).toBeVisible();
  await expect(page.getByTestId('combat-target')).toBeHidden();
  await page.keyboard.press('Space');
  await expect(page.getByTestId('flight-telemetry')).toHaveAttribute('data-flying', 'true');
  await expect(action).toHaveText(/Press C to strike the marked Watcher/);
  // Garo 2026-11-17: the screen was flooded with text, so the key legend and the old coaching line stay gone beside the one action line.
  await expect(page.getByLabel('Combat strokes')).toHaveCount(0);
  await expect(page.getByTestId('next-move')).toHaveCount(0);
  await expect(page.getByTestId('combat-target')).toBeVisible();
  await page.keyboard.press('KeyB');
  await page.keyboard.down('KeyV');
  const hud = page.getByTestId('shooter-hud');
  await page.keyboard.press('KeyC');
  await expect(action).toHaveText(/Press C again for the second cut/);
  await page.keyboard.press('KeyC');
  await expect(action).toHaveText(/Press C for the finishing blow/);
  await page.keyboard.press('KeyC');
  await expect(mission(page)).toHaveAttribute('data-banished', '1', { timeout: 10000 });
  await page.keyboard.up('KeyV');
  // The three presses are sword commands. The bracer stays cold throughout the real encounter.
  await expect.poll(async () => Number(await hud.getAttribute('data-shots'))).toBeGreaterThan(0);
  await expect(hud).toHaveAttribute('data-heat', '0'); await expect(hud).toHaveAttribute('data-cannon', 'none');
  expect(models.has('/models/arm-cannon.glb')).toBe(false);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('pause-scrim')).toBeVisible();
  await expect(action).toHaveCount(0);
  expect(errors).toEqual([]);
});

for (const viewport of [{ width: 393, height: 852 }, { width: 852, height: 393 }]) {
  test(`the Hermon entry and ward remain usable at ${viewport.width}x${viewport.height}`, async ({ browser }) => {
    const context = await browser.newContext({ viewport, isMobile: true, hasTouch: true });
    try {
      const page = await context.newPage(), errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
      await page.emulateMedia({ reducedMotion: 'reduce' }); await page.goto('/');
      const begin = page.getByRole('button', { name: 'Ascend Mount Hermon' }); await expect(begin).toBeEnabled();
      await expect(page.getByText('Two hundred Watchers swear an oath. Two shepherds carry the warning down the mountain.')).toBeVisible();
      await expect(page.getByText('Ascend for free flight.', { exact: true })).toBeVisible();
      const button = (await begin.boundingBox())!; expect(button.x).toBeGreaterThanOrEqual(0);
      expect(button.x + button.width).toBeLessThanOrEqual(viewport.width); expect(button.y + button.height).toBeLessThanOrEqual(viewport.height);
      await test.info().attach('entry', { body: await page.screenshot(), contentType: 'image/png' });
      await begin.tap(); await expect(mission(page)).toBeVisible();
      await expect(instruction(page)).toHaveText('Hold Fly to take wing');
      const fly = (await page.getByRole('button', { name: 'Hold to fly' }).boundingBox())!;
      const touch = await context.newCDPSession(page);
      await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: fly.x + fly.width / 2, y: fly.y + fly.height / 2 }] });
      try { await expect(page.getByTestId('flight-telemetry')).toHaveAttribute('data-flying', 'true'); }
      finally { await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); }
      await expect(instruction(page)).toHaveText(/Watcher|dart|counter/i);
      await expect(mission(page)).toBeInViewport({ ratio: 1 });
      await test.info().attach('battle', { body: await page.screenshot(), contentType: 'image/png' });
      expect(errors).toEqual([]);
    } finally { await context.close(); }
  });
}

test('incoming fire breaks a stationary ward, then regroup restores the player and encounter', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Ascend Mount Hermon' }).click();
  await approachHost(page);
  await expect(page.getByTestId('flight-telemetry')).toHaveAttribute('data-flying', 'true');
  await expect(instruction(page)).toHaveText('Press C to counter', { timeout: 45000 });
  await expect(page.getByRole('heading', { name: 'Your ward is broken' })).toBeVisible({ timeout: 45000 });
  await expect(instruction(page)).toHaveCount(0);
  await page.getByRole('button', { name: 'Return to the threshold' }).click();
  await expect(page.getByTestId('battle-hud')).toHaveAttribute('data-ward', '3');
  await expect(page.getByTestId('battle-hud')).toHaveAttribute('data-banished', '0');
  await expect(page.getByTestId('flight-telemetry')).toHaveAttribute('data-flying', 'false');
  await expect(instruction(page)).toHaveText('Press Space to take wing');
});
