import { expect, test, type Page } from '@playwright/test';
import { settingsCurrent, pickControl, resumeFromCard, openSettings, closeAndResume } from './lab-browser';
const scene = (page: Page) => page.getByTestId('flight-surface');
const telemetry = (page: Page) => page.getByTestId('flight-telemetry');
const speed = async (page: Page) => Number(await telemetry(page).getAttribute('data-speed'));
const heading = async (page: Page) => Number(await telemetry(page).getAttribute('data-heading'));
const hold = async (page: Page, x = 720, y = 500) => { await page.mouse.move(x, y); await page.mouse.down(); };
const parked = (page: Page) => expect.poll(() => speed(page)).toBeLessThan(.3);
async function begin(page: Page) {
  await page.addInitScript(() => {
    const saved = JSON.parse(localStorage.getItem('halaverga-flight-v1') || '{}');
    if (!saved.trackpadSteering || saved.shooter === undefined) localStorage.setItem('halaverga-flight-v1', JSON.stringify({ trackpadSteering: 'free', controlsVersion: 2, shooter: false, ...saved }));
  });
  await page.goto('/'); await page.getByRole('button', { name: 'Ascend Mount Hermon' }).click();
  await page.waitForTimeout(250);
}
for (const camera of ['third', 'first']) test(`trackpad-only held flight, steering, speed and hover in ${camera} person`, async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(camera => localStorage.setItem('halaverga-flight-v1', JSON.stringify({ camera, trackpadSteering: 'free', controlsVersion: 2, shooter: false })), camera);
  await begin(page); await hold(page);
  await expect(scene(page)).toHaveAttribute('data-trackpad-active', 'true');
  await expect(telemetry(page)).toHaveAttribute('data-flying', 'true');
  await expect.poll(() => speed(page)).toBeGreaterThan(7);
  const before = await heading(page);
  await page.mouse.move(820, 470, { steps: 10 });
  await expect.poll(() => heading(page)).toBeLessThan(before - .2);
  const beforeScroll = await speed(page);
  await page.mouse.wheel(0, -160); await expect.poll(() => speed(page)).toBeGreaterThan(beforeScroll + 2);
  expect(await page.evaluate(() => document.pointerLockElement)).toBeNull();
  await page.mouse.up();
  await expect(scene(page)).toHaveAttribute('data-trackpad-active', 'false');
  await expect.poll(() => speed(page)).toBeLessThan(.3);
  expect(errors).toEqual([]);
});
test('cursor-only takeoff, hover look and assisted landing', async ({ page }) => {
  await begin(page);
  await page.mouse.move(620, 450); await page.mouse.down({ button: 'right' });
  await page.mouse.move(720, 450, { steps: 10 }); await page.mouse.up({ button: 'right' });
  await expect(telemetry(page)).toHaveAttribute('data-flying', 'false');
  await expect.poll(() => heading(page)).toBeLessThan(-.2);
  await hold(page, 720, 450); await expect(telemetry(page)).toHaveAttribute('data-flying', 'true'); await page.mouse.up();
  await expect.poll(() => speed(page)).toBeLessThan(.3);
  await page.mouse.down({ button: 'right' }); await page.mouse.move(720, 800, { steps: 15 }); await page.mouse.up({ button: 'right' });
  await expect(scene(page)).toHaveAttribute('data-trackpad-active', 'false');
  await expect(page.getByText('SURFACE IN REACH · LAND')).toBeVisible();
  await page.getByRole('button', { name: 'Land', exact: true }).click();
  await expect(telemetry(page)).toHaveAttribute('data-flying', 'false', { timeout: 10000 });
  expect(await page.evaluate(() => document.pointerLockElement)).toBeNull();
});
// The desktop top row is hit-testable across its whole width, as the header always was: the trackpad's hover freeze keys on `header`, so a cursor travelling
// along the strip between the readout and the buttons holds the view still, not only a cursor over a button. (With the pass-through for touch, the header
// box was first shrunk to its buttons for every input; a cursor on the way to Pause then steered and pitched the view. The mouse keeps the full row.)
test('a cursor travelling along the top strip during keyboard flight holds the heading', async ({ page }) => {
  await begin(page);
  await page.mouse.move(720, 500); await page.keyboard.press('Space');
  await expect(telemetry(page)).toHaveAttribute('data-flying', 'true');
  await page.keyboard.down('KeyW');
  await expect.poll(() => speed(page)).toBeGreaterThan(7);
  const strip = await page.evaluate(() => { const h = document.querySelector('header')!.getBoundingClientRect(), t = document.querySelector('[data-testid=flight-telemetry]')!.getBoundingClientRect(); return { top: h.top, bottom: h.bottom, left: h.left, right: h.right, readoutRight: t.right }; });
  expect(strip.right - strip.left, 'the header box is the whole row').toBeGreaterThan(1000);
  expect(strip.bottom - strip.top, 'one 44 px row').toBeLessThanOrEqual(44.5);
  const y = (strip.top + strip.bottom) / 2, x0 = strip.readoutRight + 120;
  await page.mouse.move(x0, y, { steps: 8 }); await page.waitForTimeout(350);
  const entered = await heading(page);
  await page.mouse.move(x0 + 300, y, { steps: 15 }); await page.waitForTimeout(400);
  expect(Math.abs(await heading(page) - entered), 'moving 300 px along the strip holds the view').toBeLessThan(.05);
  await page.mouse.move(x0 + 300, 300); await page.waitForTimeout(400);
  const world = await heading(page);
  await page.mouse.move(x0, 300, { steps: 15 });
  await expect.poll(async () => Math.abs(await heading(page) - world)).toBeGreaterThan(.3);
  await page.keyboard.up('KeyW'); await parked(page);
});

test('resize, pinch zoom, pointer release and blur drop held flight', async ({ page }) => {
  await begin(page); await hold(page); await expect.poll(() => speed(page)).toBeGreaterThan(7);
  await page.setViewportSize({ width: 1200, height: 900 });
  await expect(scene(page)).toHaveAttribute('data-trackpad-active', 'false');
  await parked(page); await page.mouse.up();
  await hold(page, 600, 450);
  const zoomPrevented = await scene(page).evaluate(el => {
    const event = new WheelEvent('wheel', { deltaY: -100, ctrlKey: true, bubbles: true, cancelable: true });
    el.dispatchEvent(event); return event.defaultPrevented;
  });
  expect(zoomPrevented).toBe(false);
  await expect(scene(page)).toHaveAttribute('data-trackpad-active', 'false'); await page.mouse.up();
  await hold(page, 600, 450); await scene(page).dispatchEvent('gesturestart', { bubbles: true });
  await expect(scene(page)).toHaveAttribute('data-trackpad-active', 'false'); await page.mouse.up();
  await hold(page, 600, 450); await expect.poll(() => speed(page)).toBeGreaterThan(7);
  await page.mouse.up(); await parked(page);
  const position = await telemetry(page).getAttribute('data-position');
  await page.waitForTimeout(600); expect(await telemetry(page).getAttribute('data-position')).toBe(position);
  await hold(page, 600, 450); await expect.poll(() => speed(page)).toBeGreaterThan(7);
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await expect(page.getByRole('button', { name: 'Resume flight' })).toBeVisible();
  await page.mouse.up();
});

test('optional mouse capture persists and failure offers trackpad recovery', async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
  await begin(page); await openSettings(page);
  await pickControl(page, 'Mouse + keys'); // Flight settings' Controls row opens the sheet; the pick, Done, and the pause card is back
  await resumeFromCard(page);
  await page.mouse.click(720, 500);
  await expect.poll(() => page.evaluate(() => document.pointerLockElement?.tagName)).toBe('CANVAS');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Resume flight' })).toBeVisible();
  await page.reload(); await page.getByRole('button', { name: 'Ascend Mount Hermon' }).click();
  await openSettings(page);
  expect(await settingsCurrent(page)).toBe('mouse-keys');
  await closeAndResume(page);
  await page.evaluate(() => { document.querySelector('canvas')!.requestPointerLock = () => Promise.reject(new Error('Capture unavailable')); });
  await page.mouse.click(720, 500);
  await expect(page.getByText('Mouse capture is unavailable.', { exact: false }).first()).toBeVisible();
  await openSettings(page);
  await pickControl(page, 'Cursor');
  await resumeFromCard(page);
  await hold(page); await expect.poll(() => speed(page)).toBeGreaterThan(7); await page.mouse.up();
  expect(errors).toEqual([]);
});
test('edge steering continues at rest; touch handover and cancelled drag stay neutral', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, hasTouch: true });
  await context.addInitScript(() => localStorage.setItem('halaverga-flight-v1', JSON.stringify({ sustainedEdges: true, trackpadSteering: 'free', controlsVersion: 2, shooter: false })));
  const page = await context.newPage(); await begin(page); await hold(page);
  await page.mouse.move(1430, 500, { steps: 10 }); await page.waitForTimeout(450);
  const before = await heading(page); await page.waitForTimeout(450);
  expect(await heading(page)).toBeLessThan(before - .25);
  const cdp = await context.newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 500, y: 600, id: 1 }] });
  await expect(scene(page)).toHaveAttribute('data-trackpad-active', 'false');
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
  await parked(page); await page.mouse.up();
  await page.mouse.move(720, 500); await page.mouse.down();
  await scene(page).dispatchEvent('pointercancel', { pointerType: 'mouse', pointerId: 1 });
  await page.mouse.up(); await expect(scene(page)).toHaveAttribute('data-trackpad-active', 'false');
  await hold(page); await expect(scene(page)).toHaveAttribute('data-trackpad-active', 'true');
  await scene(page).dispatchEvent('pointercancel', { pointerType: 'mouse', pointerId: 1 });
  await expect(scene(page)).toHaveAttribute('data-trackpad-active', 'false');
  await context.close();
});
// Turn-360 spec 1.5 (Chromium on this Mac; not trackpad hardware, not a windowed-browser check on a real display).
const surfaceOut = (page: Page, x: number, y: number) => page.evaluate(([cx, cy]) => {
  document.elementFromPoint(Math.min(cx, innerWidth - 1), Math.min(cy, innerHeight - 1))!
    .dispatchEvent(new PointerEvent('pointerout', { bubbles: true, clientX: cx, clientY: cy, pointerType: 'mouse', pointerId: 1, relatedTarget: null }));
}, [x, y]);
test('turning 360: the pointer held at the right edge turns 300 deg or more in 2.5 s', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage(); await begin(page); await hold(page, 720, 450);
  await expect(scene(page)).toHaveAttribute('data-trackpad-active', 'true');
  const before = await heading(page);
  await page.mouse.move(1438, 450, { steps: 8 });
  await expect.poll(() => heading(page), { timeout: 2500, intervals: [200] }).toBeLessThan(before - 300 * Math.PI / 180);
  await expect(scene(page)).toHaveAttribute('data-trackpad-active', 'true');
  await context.close();
});
test('leaving the viewport ends edge steering and release settles the flight', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage(); await begin(page); await hold(page, 720, 450);
  await page.mouse.move(1430, 450, { steps: 8 });
  await expect.poll(() => heading(page)).toBeLessThan(-1);
  await surfaceOut(page, 1440, 450);
  await page.waitForTimeout(650);
  const still = await heading(page); await page.waitForTimeout(650);
  expect(Math.abs(await heading(page) - still)).toBeLessThan(.03);
  await page.mouse.up();
  await expect(scene(page)).toHaveAttribute('data-trackpad-active', 'false');
  await parked(page);
  await context.close();
});
