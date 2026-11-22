import { expect, test, type Browser, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const wcag = async (page: Page) =>
  expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze()).violations).toEqual([]);

async function touchSession(browser: Browser, viewport: { width: number; height: number }) {
  const context = await browser.newContext({ viewport, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  const cdp = await context.newCDPSession(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const ascend = page.getByRole('button', { name: 'Ascend Mount Hermon' });
  await expect(ascend).toBeEnabled({ timeout: 25000 });
  await ascend.tap();
  await expect(page.getByTestId('flight-surface')).toBeVisible();
  return { context, page, cdp, errors };
}

test('desktop (/): landing, field guide, play, pause card and flight settings satisfy AA checks', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  // Unlocked desktop mode keeps playing HUD mounted while @axe-core/playwright opens its internal runner page.
  await page.addInitScript(() => { Element.prototype.requestPointerLock = () => Promise.resolve(); });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  const ascend = page.getByRole('button', { name: 'Ascend Mount Hermon' });
  await expect(ascend).toBeEnabled({ timeout: 25000 });
  await expect(page.locator('h1')).toHaveCount(1);
  await expect(page.locator('main')).toHaveCount(1);

  await page.keyboard.press('Tab');
  await expect(page.getByText('Skip to text field guide')).toBeFocused();
  await wcag(page);

  // Field guide dialog
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toBeVisible();
  await wcag(page);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // Playing state
  await ascend.click();
  await expect(page.getByTestId('flight-telemetry')).toBeVisible();
  await wcag(page);

  // Pause card (with Resume, Restart, Exit to title, Field guide, Flight settings)
  await page.getByRole('button', { name: 'Pause expedition' }).click();
  const card = page.getByRole('region', { name: 'Ascent paused' });
  await expect(card).toBeVisible();
  await wcag(page);

  // Flight settings modal
  await card.getByRole('button', { name: 'Flight settings', exact: true }).click();
  await expect(page.getByLabel('Reduced camera motion')).toBeChecked();
  await wcag(page);
  await page.getByRole('button', { name: 'Resume flight' }).click();
  await expect(page.getByTestId('flight-telemetry')).toBeVisible();
  expect(errors).toEqual([]);
});

for (const viewport of [{ width: 852, height: 393 }, { width: 393, height: 852 }]) {
  test(`touch ${viewport.width}x${viewport.height}: play, pause, settings, leave and zoom cards satisfy AA checks`, async ({ browser }) => {
    const t = await touchSession(browser, viewport), { page, cdp } = t;
    await wcag(page);
    await page.getByRole('button', { name: 'Pause expedition' }).tap();
    await expect(page.getByText('Tip: Share › Add to Home Screen for full screen.')).toBeVisible();
    await wcag(page);
    await page.getByRole('button', { name: 'Flight settings', exact: true }).tap();
    await expect(page.getByTestId('touch-settings')).toBeVisible();
    await page.getByTestId('screen-diagnostics').locator('summary').tap();
    await expect(page.getByTestId('screen-diagnostics').getByText('Visual size')).toBeVisible();
    await wcag(page);
    await page.getByRole('button', { name: 'Resume flight' }).tap();
    await page.evaluate(() => history.back());
    await expect(page.getByRole('heading', { name: 'Leave the game?' })).toBeVisible();
    await wcag(page);
    await page.getByRole('button', { name: 'Keep playing' }).tap();
    await page.getByRole('button', { name: 'Pause expedition' }).tap();
    const card = (await page.getByRole('region', { name: 'Ascent paused' }).boundingBox())!;
    await cdp.send('Input.synthesizePinchGesture', {
      x: Math.round(card.x + card.width / 2), y: Math.round(card.y + card.height / 2),
      scaleFactor: 2, relativeSpeed: 600, gestureSourceType: 'touch',
    });
    await expect.poll(() => page.evaluate(() => visualViewport!.scale)).toBeGreaterThan(1.5);
    await page.getByRole('button', { name: 'Resume flight' }).dispatchEvent('click');
    await expect(page.getByText('Pinch out to normal size, then tap Resume.')).toBeVisible();
    await wcag(page);
    expect(t.errors).toEqual([]);
    await t.context.close();
  });
}

test('The Cloven Arch (/crossing and /crossing/account) satisfy AA checks', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  // Unlocked desktop mode keeps playing HUD mounted while @axe-core/playwright opens its internal runner page.
  await page.addInitScript(() => { Element.prototype.requestPointerLock = () => Promise.resolve(); });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/crossing');
  const launch = page.getByRole('button', { name: 'Take wing' });
  await expect(launch).toBeEnabled({ timeout: 25000 });
  await wcag(page);

  await launch.click();
  await expect(page.locator('main')).toHaveAttribute('data-phase', 'flight');
  await wcag(page);

  await page.getByRole('button', { name: 'Pause' }).click();
  await expect(page.getByRole('heading', { name: 'Flight paused' })).toBeVisible();
  await wcag(page);

  await page.goto('/crossing/account');
  await expect(page.getByRole('heading', { name: 'The oath and the warning' })).toBeVisible();
  await wcag(page);
  expect(errors).toEqual([]);
});
