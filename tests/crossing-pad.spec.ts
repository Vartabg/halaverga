import { expect, test } from '@playwright/test';
import { crossing, pose, stopped } from './crossing-browser';
import { mockPilotPad, setPad } from './pilot-pad-browser';

const neutral = [0, 0, 0, 0], forward = [0, -1, 0, 0];

test('a standard gamepad takes wing, respects Menu priority and rearms after interruptions', async ({ page }) => {
  await mockPilotPad(page);
  await page.goto('/crossing');
  await page.bringToFront();
  const game = crossing(page);
  const takeWing = page.getByRole('button', { name: 'Take wing' });
  await expect(takeWing).toBeEnabled();
  await setPad(page, forward, [0, 2]);
  await expect(takeWing).toBeVisible();
  await expect(page.getByText(/A to take wing\. Left stick to fly/)).toBeVisible();
  await setPad(page, neutral);
  await setPad(page, forward, [0, 2, 9]);
  await expect(takeWing).toBeVisible();
  await setPad(page, neutral);
  await setPad(page, forward, [0, 2]);
  await expect(game).toHaveAttribute('data-phase', 'flight');
  await expect(page.getByRole('status')).toHaveText('Push the left stick forward to leave the ridge.');
  await page.waitForTimeout(300);
  const origin = await pose(page);
  expect(origin.position).toEqual([0, 34, 165]);
  expect(origin.speed).toBe(0);

  await setPad(page, [.1, -.1, 0, 0]);
  await setPad(page, [.1, -.1, .85, -.55]);
  await expect.poll(async () => (await pose(page)).heading).toBeLessThan(-.2);
  await setPad(page, neutral);
  expect((await pose(page)).pitch).toBeGreaterThan(.06);
  expect((await pose(page)).position).toEqual(origin.position);

  await setPad(page, [0, 0, 0, 0], [5]);
  await expect.poll(async () => (await pose(page)).position[1]).toBeGreaterThan(35);
  await setPad(page, forward, [0, 2, 9]);
  const resume = page.getByRole('button', { name: 'Resume flight' });
  await expect(resume).toBeFocused();
  await expect(page.getByText('Press A to resume.')).toBeVisible();
  const paused = await pose(page);
  await setPad(page, forward, [0, 2]);
  await page.waitForTimeout(250);
  await expect(resume).toBeVisible();
  expect(await pose(page)).toEqual(paused);
  await setPad(page, neutral);
  await setPad(page, forward, [0, 2]);
  await expect(resume).toBeHidden();
  const resumed = await stopped(page);
  await setPad(page, forward);
  await page.waitForTimeout(250);
  expect(await pose(page)).toEqual(resumed);

  await setPad(page, neutral);
  await setPad(page, forward);
  await expect.poll(async () => (await pose(page)).speed).toBeGreaterThan(3);
  await setPad(page, forward, [], false);
  const disconnected = await stopped(page);
  await setPad(page, forward);
  await page.waitForTimeout(250);
  expect(await pose(page)).toEqual(disconnected);
  await setPad(page, neutral);
  await setPad(page, forward);
  await expect.poll(async () => (await pose(page)).speed).toBeGreaterThan(3);

  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await expect(resume).toBeFocused();
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await setPad(page, forward, [0]);
  await expect(resume).toBeVisible();
  await setPad(page, neutral);
  await setPad(page, neutral, [0]);
  await expect(resume).toBeHidden();
  expect((await stopped(page)).phase).toBe('flight');
});
