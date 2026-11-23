import { expect, test } from '@playwright/test';

test('Mount Hermon (/): single-CTA landing, Wave 1 HUD, 360 turning, takeoff, pause and Exit to title', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });

  await page.goto('/');
  const ascend = page.getByRole('button', { name: 'Ascend Mount Hermon' });
  await expect(ascend).toBeEnabled({ timeout: 25000 });
  // Retired shepherd detour, voting, and 10-scheme control lab picker must be gone.
  await expect(page.getByRole('link', { name: /Cloven Arch/i })).toHaveCount(0);
  await expect(page.getByText(/vote/i)).toHaveCount(0);
  await expect(page.getByTestId('controls-trigger')).toHaveCount(0);

  await ascend.click();
  const telemetry = page.getByTestId('flight-telemetry');
  await expect(telemetry).toBeVisible();
  await expect(telemetry).toHaveAttribute('data-flying', 'false');

  // Wave 1 Summit Battle objective is immediately visible and clear.
  const hud = page.getByTestId('battle-hud');
  await expect(hud).toBeVisible();
  await expect(hud).toHaveAttribute('data-wave', '1');
  await expect(hud).toContainText('WAVE I OF III');
  await expect(hud).toContainText('Break the Vanguard');
  await expect(hud).toContainText('0 / 3 cast down');

  // Keyboard 360° look turns smoothly from 0 heading.
  const headingBefore = Number(await telemetry.getAttribute('data-heading'));
  await page.keyboard.down('ArrowRight');
  await page.waitForTimeout(550);
  await page.keyboard.up('ArrowRight');
  await expect.poll(async () => Math.abs(Number(await telemetry.getAttribute('data-heading')) - headingBefore)).toBeGreaterThan(0.35);

  // Space lifts off into flight, W moves forward.
  await page.keyboard.press('Space');
  await expect(telemetry).toHaveAttribute('data-flying', 'true');
  const posBefore = JSON.parse((await telemetry.getAttribute('data-position'))!) as number[];
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(700);
  await page.keyboard.up('KeyW');
  await expect.poll(async () => {
    const p = JSON.parse((await telemetry.getAttribute('data-position'))!) as number[];
    return Math.hypot(p[0] - posBefore[0], p[2] - posBefore[2]);
  }).toBeGreaterThan(1.5);

  // Pause card exposes Resume, Restart, and Exit to title.
  await page.keyboard.press('Escape');
  const pauseCard = page.getByRole('region', { name: 'Ascent paused' });
  await expect(pauseCard).toBeVisible();
  await expect(pauseCard.getByRole('button', { name: 'Resume flight' })).toBeVisible();
  await expect(pauseCard.getByRole('button', { name: 'Restart' })).toBeVisible();
  await expect(pauseCard.getByRole('button', { name: 'Exit to title' })).toBeVisible();

  // Exit to title returns cleanly to the Mount Hermon title screen.
  await pauseCard.getByRole('button', { name: 'Exit to title' }).click();
  await expect(ascend).toBeVisible();
  await expect(telemetry).toHaveCount(0);
  expect(errors).toEqual([]);
});
