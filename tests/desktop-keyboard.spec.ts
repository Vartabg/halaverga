import { expect, test, type Page } from '@playwright/test';
import { begin, heading, resume, speed, telemetry } from './shooter-browser';

test.use({ viewport: { width: 1440, height: 900 }, hasTouch: false, isMobile: false });
const position = async (page: Page) => JSON.parse((await telemetry(page).getAttribute('data-position'))!) as number[];
const drift = (a: number[], b: number[]) => Math.hypot(...a.map((v, i) => v - b[i]));
const atRest = (page: Page) => expect.poll(() => speed(page), { timeout: 2500 }).toBeLessThan(.3);

test('Space lifts the default flight vertically and the pilot can turn in place', async ({ page }) => {
  await begin(page);
  await page.keyboard.down('KeyW'); await expect.poll(() => speed(page)).toBeGreaterThan(.5);
  await expect(telemetry(page)).toHaveAttribute('data-flying', 'false');
  await page.keyboard.up('KeyW'); await atRest(page);
  const ground = await position(page);
  await page.keyboard.press('Space');
  await expect(telemetry(page)).toHaveAttribute('data-flying', 'true');
  await expect.poll(async () => (await position(page))[1]).toBeGreaterThan(ground[1] + 1);
  await atRest(page);
  const parked = await position(page), yaw = await heading(page);
  expect(Math.hypot(parked[0] - ground[0], parked[2] - ground[2])).toBeLessThan(.2);
  await page.keyboard.down('ArrowRight');
  await expect.poll(() => heading(page)).toBeLessThan(yaw - .3);
  await page.keyboard.up('ArrowRight'); await page.waitForTimeout(800);
  expect(drift(await position(page), parked)).toBeLessThan(.03);
  await expect(page.getByTestId('flight-surface')).toHaveAttribute('data-trackpad-active', 'false');
});

test('W and S move only while held, and a press surviving pause cannot restart flight by repeating', async ({ page }) => {
  await begin(page); await page.keyboard.press('Space');
  await expect(telemetry(page)).toHaveAttribute('data-flying', 'true');
  await atRest(page);
  const start = await position(page);
  await page.keyboard.down('KeyW');
  await expect.poll(async () => (await position(page))[2]).toBeLessThan(start[2] - 2);
  await page.keyboard.up('KeyW'); await atRest(page);
  const forward = await position(page);
  await page.waitForTimeout(650); expect(drift(await position(page), forward)).toBeLessThan(.03);
  await page.keyboard.down('KeyS');
  await expect.poll(async () => (await position(page))[2]).toBeGreaterThan(forward[2] + 2);
  await page.keyboard.press('Escape');
  await resume(page); await atRest(page);
  const parked = await position(page);
  await page.keyboard.down('KeyS'); // auto-repeat: the original KeyS down is still held
  await page.waitForTimeout(750); expect(drift(await position(page), parked)).toBeLessThan(.03);
  await page.keyboard.up('KeyS');
  await page.keyboard.down('KeyS'); await expect.poll(() => speed(page)).toBeGreaterThan(2);
  await page.keyboard.up('KeyS'); await atRest(page);
});

test('a touch laptop driven by its mouse keeps selection and zoom (touch-only guards follow the live pointer)', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, hasTouch: true, isMobile: false });
  const page = await context.newPage();
  await page.goto('/'); await page.getByRole('button', { name: 'Ascend Mount Hermon' }).click();
  await expect(page.getByRole('button', { name: 'Pause expedition' })).toBeVisible();
  const input = () => page.evaluate(() => document.documentElement.dataset.input);
  await page.mouse.click(720, 380); await expect.poll(input).toBe('mouse');
  const blocked = (type: string) => page.evaluate(t => {
    const e = new Event(t, { bubbles: true, cancelable: true });
    document.querySelector('main')!.dispatchEvent(e); return e.defaultPrevented;
  }, type);
  expect(await blocked('selectstart')).toBe(false);
  // A finger lands: touch mode, and the Safari guards come back exactly as on a phone.
  await page.evaluate(() => document.body.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'touch', bubbles: true })));
  await expect.poll(input).toBe('touch');
  expect(await blocked('selectstart')).toBe(true);
  await context.close();
});
