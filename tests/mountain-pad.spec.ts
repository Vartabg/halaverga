import { expect, test } from '@playwright/test';
import { mockPilotPad, setPad } from './pilot-pad-browser';
import { begin, heading, shots, speed, telemetry } from './shooter-browser';

const neutral = [0, 0, 0, 0];
const forward = [0, -1, 0, 0];

test('a standard pad flies from the mountain entry and re-arms after pause, a dialog and reconnect', async ({ page }) => {
  await mockPilotPad(page);
  await begin(page);
  const flight = telemetry(page), objective = page.getByTestId('battle-hud').locator('strong');
  const still = () => expect.poll(() => speed(page), { timeout: 3000 }).toBeLessThan(.3);
  await expect(objective).toHaveText('Press Space to take wing');
  await setPad(page, neutral);
  await setPad(page, [0, 0, .12, 0]);
  await expect(objective).toHaveText('Press Space to take wing');
  const yaw = await heading(page);
  await setPad(page, [0, 0, .8, 0]);
  await expect.poll(() => heading(page)).toBeLessThan(yaw - .18);
  await expect(flight).toHaveAttribute('data-flying', 'false');
  await expect(objective).toHaveText('Press A to take wing');
  await setPad(page, neutral, [0]);
  await expect(flight).toHaveAttribute('data-flying', 'true');
  // Buttons only (Garo, 2026-11-17: the screen was flooded with text): no tip under Brake, and no B key beside it on a pad.
  await expect(page.getByText('Center the left stick to hover')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Brake to hover' }).locator('kbd')).toHaveCount(0);
  await setPad(page, neutral); await still();

  await setPad(page, forward);
  await expect.poll(() => speed(page)).toBeGreaterThan(5);
  await setPad(page, forward, [9, 2]);
  const resume = page.getByRole('button', { name: 'Resume flight' });
  await expect(resume).toBeVisible();
  await setPad(page, neutral);
  await setPad(page, neutral, [9]);
  await expect(resume).toBeVisible();
  await setPad(page, neutral);
  await setPad(page, forward, [0, 2]);
  await expect(resume).toHaveCount(0); await page.waitForTimeout(750); await still();
  expect(await shots(page)).toBe(0);

  await setPad(page, neutral);
  await page.getByRole('button', { name: 'Pause expedition' }).click();
  await page.getByRole('button', { name: 'Flight settings' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await setPad(page, forward, [0, 2]);
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByRole('button', { name: 'Close dialog' }).click();
  await expect(resume).toBeVisible();
  await setPad(page, neutral);
  await setPad(page, neutral, [0]);
  await expect(resume).toHaveCount(0); await still();
  expect(await shots(page)).toBe(0);

  await setPad(page, neutral);
  await setPad(page, forward);
  await expect.poll(() => speed(page)).toBeGreaterThan(5);
  await setPad(page, neutral, [], false); await still();
  await setPad(page, forward);
  await page.waitForTimeout(750); await still();
  await setPad(page, neutral);
  await setPad(page, neutral, [2]);
  await expect.poll(() => shots(page)).toBe(1);
  await page.waitForTimeout(450); expect(await shots(page)).toBe(1);

  await setPad(page, neutral);
  await setPad(page, neutral, [9]);
  const padHint = page.getByText('Press A to resume.');
  await expect(padHint).toBeVisible();
  await page.getByRole('button', { name: 'Flight settings' }).hover();
  await page.mouse.down(); await expect(padHint).toBeVisible();
  await page.mouse.up(); await expect(page.getByRole('dialog')).toBeVisible();
});
