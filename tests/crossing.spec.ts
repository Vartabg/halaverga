import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { crossing, pose, reachPose, stopped } from './crossing-browser';

test('launch hovers until the pilot departs, allowing a miss and a fresh attempt', async ({ page }) => {
  await page.goto('/crossing');
  await page.getByRole('button', { name: 'Take wing' }).click();
  const game = crossing(page);
  await expect(game).toHaveAttribute('data-phase', 'flight');
  const objective = page.getByRole('status');
  await expect(game).toHaveAttribute('data-story-beat', 'waiting');
  await expect(objective).toHaveText('Fly forward from the ridge to start the pursuit.');
  await expect(page.getByRole('button', { name: 'Strike the Watcher' })).toBeDisabled();
  const ridge = await pose(page);
  await page.waitForTimeout(3100);
  expect(await pose(page)).toEqual(ridge);
  await page.keyboard.press('KeyC');
  await page.keyboard.down('KeyW');
  await expect(game).toHaveAttribute('data-departed', 'true');
  await page.keyboard.up('KeyW');
  await expect(game).toHaveAttribute('data-phase', 'late', { timeout: 25000 });
  await expect(page.getByRole('heading', { name: 'The travelers turn back.' })).toBeVisible();
  await expect(game).toHaveAttribute('data-story-beat', 'hidden');
  await expect(page.getByText('Try the low route. Hold forward and angle left and down into the hollow.')).toBeVisible();
  const retry = page.getByRole('button', { name: 'Fly again' });
  await expect(retry).toBeFocused();
  await retry.press('Enter');
  await expect(game).toHaveAttribute('data-phase', 'flight');
  await expect(game).toHaveAttribute('data-in-reach', 'false');
  await expect(game).toHaveAttribute('data-story-beat', 'waiting');
  await expect(objective).toHaveText('Fly forward from the ridge to start the pursuit.');
  await expect.poll(() => pose(page)).toEqual(ridge);
});

test('arrows turn at rest and the translation keys release independently', async ({ page }) => {
  await page.goto('/crossing');
  await page.getByRole('button', { name: 'Take wing' }).click();
  await expect(crossing(page)).toHaveAttribute('data-position', '[0,34,165]');
  await page.keyboard.down('KeyR');
  await expect.poll(async () => (await pose(page)).position[1]).toBeGreaterThan(35);
  await page.keyboard.up('KeyR');
  const raised = await stopped(page);
  expect(raised.position.slice(0, 1)).toEqual([0]);
  expect(raised.position[2]).toBe(165);
  await page.keyboard.down('KeyD');
  await expect.poll(async () => (await pose(page)).position[0]).toBeGreaterThan(1);
  await page.keyboard.up('KeyD');
  const right = await stopped(page);
  await page.keyboard.down('KeyS');
  await expect.poll(async () => (await pose(page)).position[2]).toBeGreaterThan(right.position[2] + 1);
  await page.keyboard.up('KeyS');
  const backed = await stopped(page);
  expect(backed.departed).toBe(false);
  await page.keyboard.down('KeyW');
  await expect.poll(async () => (await pose(page)).position[2]).toBeLessThan(backed.position[2] - 1);
  await page.keyboard.up('KeyW');
  const hover = await stopped(page);
  await page.keyboard.down('ArrowRight');
  await reachPose(page, 'heading', -.23, -1);
  await page.keyboard.up('ArrowRight');
  const turned = await pose(page);
  expect(turned.position).toEqual(hover.position);
  expect(turned.speed).toBe(0);
  await page.keyboard.down('ArrowLeft');
  await reachPose(page, 'heading', -.025, 1);
  await page.keyboard.up('ArrowLeft');
  expect((await pose(page)).position).toEqual(hover.position);
});

test('opening, pause and context-loss recovery are accessible by keyboard', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/crossing');
  const takeWing = page.getByRole('button', { name: 'Take wing' });
  await expect(takeWing).toBeFocused();
  const scan = () => new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
  expect((await scan()).violations).toEqual([]);
  await takeWing.press('Enter');
  await page.keyboard.press('Escape');
  const resume = page.getByRole('button', { name: 'Resume flight' });
  await expect(resume).toBeFocused();
  await expect(page.getByRole('status')).toBeEmpty();
  expect((await scan()).violations).toEqual([]);
  await resume.press('Enter');
  await expect(page.getByRole('main')).toBeFocused();
  await page.locator('canvas').dispatchEvent('webglcontextlost', { cancelable: true });
  const reload = page.getByRole('button', { name: 'Reload flight' });
  await expect(reload).toBeFocused();
  await reload.press('Enter');
  await expect(takeWing).toBeFocused();
});

test('rotating the phone pauses even with a thumb held on the flight surface', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  try {
    const page = await context.newPage();
    await page.goto('/crossing');
    await page.getByRole('button', { name: 'Take wing' }).tap();
    const touch = await context.newCDPSession(page);
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 120, y: 350, id: 1 }] });
    await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 90, y: 390, id: 1 }] });
    await reachPose(page, 'heading', .14, 1);
    await page.setViewportSize({ width: 844, height: 390 });
    await expect(page.getByRole('heading', { name: 'Flight paused' })).toBeVisible();
    await touch.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
    await page.getByRole('button', { name: 'Resume flight' }).tap();
    await expect(page.getByRole('main')).toHaveAttribute('data-phase', 'flight');
    const parked = await stopped(page);
    await page.waitForTimeout(280);
    expect(await pose(page)).toEqual(parked);
    await expect(page.getByRole('main')).toHaveAttribute('data-in-reach', 'false');
  } finally {
    await context.close();
  }
});
