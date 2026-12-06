import { expect, test } from '@playwright/test';
import { CLASSIC, seed } from './shooter-browser';
test('a one-thumb Fly cancellation before the next step leaves the angel on the ground', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true });
  try {
    const page = await context.newPage(); await seed(page, CLASSIC); await page.goto('/');
    await page.getByRole('button', { name: 'Ascend Mount Hermon' }).tap();
    const fly = page.getByRole('button', { name: 'Hold to fly', exact: true });
    const flight = page.getByTestId('flight-telemetry');
    await fly.evaluate(button => {
      document.addEventListener('pointerdown', event => {
        button.dispatchEvent(new PointerEvent('pointercancel', { bubbles: true, pointerId: event.pointerId, pointerType: 'touch' }));
      }, { once: true });
    });
    const b = (await fly.boundingBox())!;
    const cdp = await context.newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ id: 1, x: b.x + b.width / 2, y: b.y + b.height / 2 }] });
    await page.waitForTimeout(750);
    await expect(flight).toHaveAttribute('data-flying', 'false');
    await expect(flight).toHaveAttribute('data-speed', '0.00');
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
  } finally { await context.close(); }
});
test('the phone look surface and a held walk key do not request takeoff together', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true });
  try {
    const page = await context.newPage(); await seed(page, CLASSIC); await page.goto('/?shooter=0');
    await page.getByRole('button', { name: 'Ascend Mount Hermon' }).tap();
    const flight = page.getByTestId('flight-telemetry');
    const cdp = await context.newCDPSession(page);
    const finger = { id: 1, x: 190, y: 390 };
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [finger] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ ...finger, x: 240 }] });
    await expect.poll(() => flight.getAttribute('data-heading').then(Number)).toBeLessThan(-.08);
    await page.keyboard.down('KeyW');
    await expect.poll(() => flight.getAttribute('data-speed').then(Number)).toBeGreaterThan(.5);
    await expect(flight).toHaveAttribute('data-flying', 'false');
    await page.keyboard.up('KeyW');
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } finally { await context.close(); }
});
for (const viewport of [{ width: 393, height: 852 }, { width: 852, height: 393 }]) {
  test(`held phone flight releases on interruption at ${viewport.width}x${viewport.height}`, async ({ browser }) => {
    const context = await browser.newContext({ viewport, isMobile: true, hasTouch: true });
    try {
      const page = await context.newPage(); await seed(page, CLASSIC); await page.goto('/'); await page.getByRole('button', { name: 'Ascend Mount Hermon' }).tap();
      const cdp = await context.newCDPSession(page), t = page.getByTestId('flight-telemetry');
      const speed = () => t.getAttribute('data-speed').then(Number);
      const send = (type: 'touchStart' | 'touchMove' | 'touchEnd' | 'touchCancel', touchPoints: { id: number; x: number; y: number }[]) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
      const hold = async () => { const b = (await page.getByRole('button', { name: 'Hold to fly', exact: true }).boundingBox())!;
        const p = { id: 1, x: b.x + b.width / 2, y: b.y + b.height / 2 }; await send('touchStart', [p]); await page.waitForTimeout(900); expect(await speed()).toBeGreaterThan(6); return p; };
      await hold(); await send('touchCancel', []); await expect.poll(speed, { timeout: 5000 }).toBeLessThan(.5); // the flare takes its distance
      await hold(); await page.setViewportSize({ width: viewport.height, height: viewport.width });
      await expect.poll(speed, { timeout: 5000 }).toBeLessThan(.5); await send('touchCancel', []);
      await page.getByRole('button', { name: 'Pause expedition' }).tap(); await page.getByRole('button', { name: 'Resume flight' }).tap();
      await page.waitForTimeout(600); expect(await speed()).toBeLessThan(.5);
      // Native keyboard/assistive activation is a bounded pulse, never a latched cruise.
      await page.getByRole('button', { name: 'Hold to fly', exact: true }).focus(); await page.keyboard.press('Enter');
      await expect.poll(speed, { timeout: 5000 }).toBeLessThan(.5);
      await page.screenshot({ path: test.info().outputPath('interrupted-hover.png') });
    } finally { await context.close(); }
  });
}
for (const viewport of [{ width: 393, height: 852 }, { width: 852, height: 393 }]) {
  test(`a second finger selects a demon while Fly stays held at ${viewport.width}x${viewport.height}`, async ({ browser }) => {
    const context = await browser.newContext({ viewport, isMobile: true, hasTouch: true });
    try {
      const page = await context.newPage(), errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
      await seed(page, CLASSIC); await page.goto('/'); await page.getByRole('button', { name: 'Ascend Mount Hermon' }).tap();
      const cdp = await context.newCDPSession(page), t = page.getByTestId('flight-telemetry'), cue = page.getByTestId('combat-target');
      const send = (type: 'touchStart' | 'touchEnd', touchPoints: { id: number; x: number; y: number }[]) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
      const b = (await page.getByRole('button', { name: 'Hold to fly', exact: true }).boundingBox())!;
      const fly = { id: 1, x: b.x + b.width / 2, y: b.y + b.height / 2 };
      await page.keyboard.down('KeyV'); await send('touchStart', [fly]);
      let target = { id: 2, x: 0, y: 0 }, found = false;
      for (let n = 0; n < 65; n++) {
        const x = Number(await cue.getAttribute('data-x')), y = Number(await cue.getAttribute('data-y'));
        if (await cue.locator('i').isVisible() && await cue.getAttribute('data-edge') === 'false' && x > 30 && x < viewport.width - 30 && y > (viewport.height > 500 ? 180 : 145) && y < viewport.height - 100) {
          target = { id: 2, x, y }; found = true; break;
        }
        await page.keyboard.down('ArrowRight'); await page.waitForTimeout(80); await page.keyboard.up('ArrowRight');
      }
      expect(found, 'a visible in-world demon to tap').toBe(true);
      const hud = page.getByTestId('battle-hud'), combo = Number(await hud.getAttribute('data-combo'));
      await send('touchStart', [fly, target]); await send('touchEnd', [target]);
      await expect.poll(async () => Number(await hud.getAttribute('data-combo')), { timeout: 8000 }).toBeGreaterThan(combo);
      await send('touchEnd', []); await expect.poll(async () => Number(await t.getAttribute('data-speed')), { timeout: 8000 }).toBeLessThan(.5);
      await page.screenshot({ path: test.info().outputPath('second-finger-strike.png') }); expect(errors).toEqual([]);
    } finally { await context.close(); }
  });
}
