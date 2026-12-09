import { expect, test, type Page } from '@playwright/test';
import { begin, heading, hud, shots } from './shooter-browser';

const scene = (page: Page) => page.getByTestId('flight-surface');
const point = { x: 620, y: 420 };
const settleMs = 300; // The HUD samples shot counts every 100 ms.

async function expectFireStopped(page: Page) {
  await page.waitForTimeout(settleMs);
  const settled = await shots(page);
  await page.waitForTimeout(settleMs);
  expect(await shots(page)).toBe(settled);
}

test('Cursor can fire during a right drag and releasing Fire leaves the drag intact', async ({ page }) => {
  await begin(page, '/?trackpad=free&shooter=1');
  await expect(hud(page)).toHaveAttribute('data-shots', '0');
  await page.mouse.move(point.x, point.y);
  const initialHeading = await heading(page);

  await page.mouse.down({ button: 'right' });
  await page.mouse.move(point.x + 80, point.y, { steps: 4 });
  await expect.poll(() => heading(page)).toBeLessThan(initialHeading - .1);
  await page.mouse.down({ button: 'left' });
  await expect.poll(() => shots(page)).toBeGreaterThan(1);
  await expect(hud(page)).toHaveAttribute('data-aim-mode', 'cursor');
  const reticlePosition = await hud(page).evaluate(el => {
    const { left, top } = el.getBoundingClientRect();
    return { x: Math.round(left), y: Math.round(top) };
  });
  expect(reticlePosition).toEqual({ x: point.x + 80, y: point.y });

  await page.mouse.up({ button: 'left' });
  const dragHeading = await heading(page);
  await page.mouse.move(point.x + 160, point.y, { steps: 4 });
  await expect.poll(() => heading(page)).toBeLessThan(dragHeading - .1);
  await expectFireStopped(page);

  const controls = page.getByTestId('controls-trigger');
  await expect(controls).toHaveAttribute('aria-expanded', 'false');
  const box = (await controls.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 8 });
  await page.mouse.up({ button: 'right' });
  await expect(controls).toHaveAttribute('aria-expanded', 'false');
  await expect(scene(page)).toHaveAttribute('data-trackpad-active', 'false');

  await page.mouse.click(point.x, point.y, { button: 'right' });
  await expect(scene(page)).toHaveAttribute('data-trackpad-active', 'true');
});

test('Cursor can right-click to brake while Fire stays held', async ({ page }) => {
  await begin(page, '/?trackpad=free&shooter=1');
  await page.mouse.click(point.x, point.y, { button: 'right' });
  await expect(scene(page)).toHaveAttribute('data-trackpad-active', 'true');

  await page.mouse.down({ button: 'left' });
  await expect.poll(() => shots(page)).toBeGreaterThan(0);
  await page.mouse.down({ button: 'right' });
  await page.mouse.up({ button: 'right' });
  await expect(scene(page)).toHaveAttribute('data-trackpad-active', 'false');
  const atBrake = await shots(page);
  await expect.poll(() => shots(page)).toBeGreaterThan(atBrake);

  await page.mouse.up({ button: 'left' });
  await expectFireStopped(page);
});

test('Cursor drops held mouse buttons on pause and late releases do not start Fire or cruise', async ({ page }) => {
  await begin(page, '/?trackpad=free&shooter=1');
  await page.mouse.move(point.x, point.y);
  await page.mouse.down({ button: 'left' });
  await expect.poll(() => shots(page)).toBeGreaterThan(0);
  await page.mouse.down({ button: 'right' });
  await page.keyboard.press('Escape');
  const resumeButton = page.getByRole('button', { name: 'Resume flight' });
  await expect(resumeButton).toBeVisible();
  await resumeButton.press('Enter');
  await expect(scene(page)).toHaveAttribute('data-trackpad-active', 'false');

  const pausedShots = await shots(page);
  await page.mouse.up({ button: 'left' });
  await page.mouse.up({ button: 'right' });
  await page.waitForTimeout(settleMs);
  expect(await shots(page)).toBe(pausedShots);
  await expect(scene(page)).toHaveAttribute('data-trackpad-active', 'false');
});

test.describe('Cursor on touch-capable desktop', () => {
  test.use({ hasTouch: true, isMobile: false });

  test('switching input to touch cancels a pending right click and a held Fire button', async ({ page }) => {
    await begin(page, '/?trackpad=free&shooter=1');
    await page.mouse.move(point.x, point.y);
    await page.mouse.down({ button: 'right' });
    await page.mouse.down({ button: 'left' });
    await expect.poll(() => shots(page)).toBeGreaterThan(0);

    await page.locator('header').evaluate(el => {
      // Switch input family without creating a click or navigating.
      el.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', bubbles: true }));
    });
    await expect(page.locator('html')).toHaveAttribute('data-input', 'touch');
    await page.mouse.up({ button: 'right' });
    await expect(scene(page)).toHaveAttribute('data-trackpad-active', 'false');
    await expectFireStopped(page);
    await page.mouse.up({ button: 'left' });
    await expect(scene(page)).toHaveAttribute('data-trackpad-active', 'false');
    await expectFireStopped(page);
  });
});
