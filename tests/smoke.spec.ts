import { expect, test } from '@playwright/test';

test('Mount Hermon (/): grounded start, 360 turning, takeoff, pause and Exit to title', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });

  await page.goto('/');
  const ascend = page.getByRole('button', { name: 'Ascend Mount Hermon' });
  await expect(ascend).toBeEnabled({ timeout: 25000 });
  // Retired voting and 10-scheme control lab picker must be gone.
  await expect(page.getByText(/vote/i)).toHaveCount(0);
  await expect(page.getByTestId('controls-trigger')).toHaveCount(0);

  await ascend.click();
  const telemetry = page.getByTestId('flight-telemetry');
  await expect(telemetry).toBeVisible();
  await expect(telemetry).toHaveAttribute('data-flying', 'false');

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

test('The Cloven Arch (/crossing): hover start, pause menu with Restart and Exit to title', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });

  await page.goto('/crossing');
  const launch = page.getByRole('button', { name: 'Take wing' });
  await expect(launch).toBeEnabled({ timeout: 25000 });
  await expect(page.getByRole('link', { name: 'Exit to title' })).toBeVisible();

  await launch.click();
  const stage = page.locator('main');
  await expect(stage).toHaveAttribute('data-phase', 'flight');

  // Escape opens Flight paused with Resume, Restart, and Exit to title.
  await page.keyboard.press('Escape');
  await expect(page.getByRole('heading', { name: 'Flight paused' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Resume flight' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Restart' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Exit to title' })).toBeVisible();

  // Restart resumes fresh flight.
  await page.getByRole('button', { name: 'Restart' }).click();
  await expect(stage).toHaveAttribute('data-phase', 'flight');
  expect(errors).toEqual([]);
});
