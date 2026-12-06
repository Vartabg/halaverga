import { expect, test, type Page } from '@playwright/test';
import { approachByDrag, crossing, pose, reachPose, stopped } from './crossing-browser';

const reach = (page: Page) => page.locator('main[data-in-reach="true"]');
const won = (page: Page) => page.getByRole('heading', { name: 'The travelers cross.' });

test('a low dive and a fresh sword press turn the Watcher away', async ({ page }, info) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', message => { if (message.type() === 'error' && /WebGLProgram|shader error/i.test(message.text())) errors.push(message.text()); });
  await page.goto('/crossing');
  const start = page.getByRole('button', { name: 'Take wing' });
  await expect(start).toBeEnabled();
  await page.screenshot({ path: info.outputPath('opening.png') });
  await start.click();
  await page.keyboard.down('Space');
  await page.keyboard.down('KeyW');
  await page.keyboard.down('KeyA');
  await page.keyboard.down('KeyF');
  await reachPose(page, 'x', -15, -1);
  await page.keyboard.up('KeyF');
  await page.keyboard.up('KeyA');
  await expect(reach(page)).toBeVisible({ timeout: 8000 });
  await expect(page.getByRole('status')).toHaveText('Strike now.');
  await page.keyboard.down('Space');
  await page.waitForTimeout(140);
  await expect(crossing(page)).toHaveAttribute('data-phase', 'flight');
  await page.keyboard.up('Space');
  await page.keyboard.press('Space');
  await page.keyboard.up('KeyW');
  await expect(won(page)).toBeVisible();
  const ending = await stopped(page);
  await page.screenshot({ path: info.outputPath('crossing.png') });
  await expect(crossing(page)).toHaveAttribute('data-story-beat', 'lit', { timeout: 6000 });
  await page.screenshot({ path: info.outputPath('first-fire.png') });
  await expect(crossing(page)).toHaveAttribute('data-story-beat', 'answered', { timeout: 9000 });
  expect(await pose(page)).toEqual(ending);
  await expect(page.getByText('A second fire answers from the tents.', { exact: false }).first()).toBeVisible();
  await page.screenshot({ path: info.outputPath('valley-reply.png') });
  await page.getByRole('button', { name: 'Fly again' }).click();
  await expect(crossing(page)).toHaveAttribute('data-phase', 'flight');
  await expect(crossing(page)).toHaveAttribute('data-departed', 'false');
  expect(errors).toEqual([]);
});

for (const [route, viewport] of [
  ['hollow', { width: 390, height: 844 }],
  ['shoulder', { width: 844, height: 390 }],
] as const) {
  test(`one thumb can fly the ${route} at ${viewport.width}x${viewport.height} and strike separately`, async ({ browser }, info) => {
    const context = await browser.newContext({ viewport, isMobile: true, hasTouch: true });
    try {
      const page = await context.newPage(), errors: string[] = [];
      page.on('pageerror', e => errors.push(e.message));
      await page.goto('/crossing');
      const start = page.getByRole('button', { name: 'Take wing' });
      await expect(start).toBeEnabled();
      await page.screenshot({ path: info.outputPath('opening.png') });
      await start.tap();
      const cdp = await context.newCDPSession(page);
      const thumb = { x: Math.round(viewport.width * .35), y: Math.round(viewport.height * .62), id: 1 };
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [thumb] });
      await approachByDrag(page, route, async (dx, dy) => {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ id: thumb.id, x: thumb.x + dx, y: thumb.y + dy }] });
      });
      await expect(page.getByRole('status')).toHaveText('Strike now.');
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await page.waitForTimeout(140);
      await expect(crossing(page)).toHaveAttribute('data-phase', 'flight');
      await page.getByRole('button', { name: 'Strike the Watcher' }).tap();
      await expect(won(page)).toBeVisible();
      await page.screenshot({ path: info.outputPath('crossing.png') });
      expect(errors).toEqual([]);
    } finally {
      await context.close();
    }
  });
}

test('a touch drag can look off the pass and steer back toward the arch', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  try {
    const page = await context.newPage();
    await page.goto('/crossing');
    await page.getByRole('button', { name: 'Take wing' }).tap();
    const cdp = await context.newCDPSession(page);
    const thumb = { x: 160, y: 430, id: 1 };
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [thumb] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ ...thumb, x: thumb.x + 71 }] });
    await reachPose(page, 'heading', -.92, -1);
    await expect(page.getByRole('status')).toHaveText('Turn left toward the arch.');
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ ...thumb, x: thumb.x - 71 }] });
    await reachPose(page, 'heading', -.14, 1);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    const parked = await stopped(page);
    expect(Math.abs(parked.heading)).toBeLessThan(.3);
    await page.waitForTimeout(250);
    expect(await pose(page)).toEqual(parked);
  } finally {
    await context.close();
  }
});
