import { expect, test, type Page } from '@playwright/test';
import { settingsCurrent, openSettings, closeAndResume, legend } from './lab-browser';
import { begin, heading, resume, seed, shots, speed, telemetry } from './shooter-browser';
// The saved simple default from before controls version 4 migrates to free cursor.
const GARO = { trackpadSteering: 'simple', controlsVersion: 3, hintProgress: { touch: 0, simple: 0, mouse: 0 } };
const GROUND = 'SPACE TO LIFT · CLICK A DEMON · DRAG TO LOOK';
const HOVER = /^HOLD W TO FLY · (?:CLICK A DEMON · DRAG TO LOOK|SPACE TO LAND · CLICK A DEMON)$/;
const pill = legend;
const scene = (p: Page) => p.getByTestId('flight-surface');
const locked = (p: Page) => p.evaluate(() => !!document.pointerLockElement);
/** data-shots is stamped every 100 ms and telemetry every 350 ms: let both settle before an exact comparison. */
const settle = (p: Page) => p.waitForTimeout(450);

for (const viewport of [{ width: 1440, height: 900 }, { width: 325, height: 928 }]) test.describe(`${viewport.width}x${viewport.height}`, () => {
  test.use({ viewport, hasTouch: false, isMobile: false });
  test('saved free trackpad: click strikes, Space lifts, and W release ends flight input', async ({ page }) => {
    const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
    await seed(page, GARO); await begin(page);
    // Points in the open scene, clear of the header and the Lift/Land button at both sizes.
    const w = viewport.width, h = viewport.height;
    const a = { x: Math.round(w * .5), y: Math.round(h * .38) }, b = { x: Math.round(w * .5) + 100, y: a.y }, c = { x: a.x, y: Math.round(h * .45) };

    // On the ground: the ground pill, no simple-profile panel or hint series, and the aim cursor.
    await expect(pill(page)).toHaveText(GROUND);
    await expect(telemetry(page)).toHaveAttribute('data-flying', 'false');
    await expect(page.getByTestId('controls-hint')).toHaveCount(0);
    await expect(page.getByTestId('simple-trackpad-hud')).toHaveCount(0);
    await expect(scene(page)).toHaveAttribute('data-hover-fire', 'true');
    expect(await scene(page).evaluate(e => getComputedStyle(e).cursor)).not.toBe('none');
    expect(await page.evaluate(() => document.documentElement.dataset.playing ?? null)).toBeNull();

    // An empty-sky click is exactly one command, never a pointer lock or takeoff.
    // Clicking a reachable demon now deliberately launches a sword attack (covered by combat-flow.spec.ts).
    await page.keyboard.down('ArrowUp'); await page.waitForTimeout(1300); await page.keyboard.up('ArrowUp');
    await page.mouse.move(a.x, a.y); await page.mouse.click(a.x, a.y);
    await expect.poll(() => shots(page)).toBe(1);
    await settle(page); expect(await shots(page)).toBe(1);
    expect(await locked(page)).toBe(false);
    await expect(telemetry(page)).toHaveAttribute('data-flying', 'false');
    await expect(scene(page)).toHaveAttribute('data-trackpad-active', 'false');

    await page.keyboard.down('ArrowDown'); await page.waitForTimeout(1300); await page.keyboard.up('ArrowDown');

    await page.keyboard.press('Space');
    await expect(telemetry(page)).toHaveAttribute('data-flying', 'true');
    await expect(pill(page)).toHaveText(HOVER);
    await expect.poll(() => speed(page)).toBeLessThan(.3);
    await expect(scene(page)).toHaveAttribute('data-hover-fire', 'true');

    const before = await heading(page);
    await page.keyboard.down('KeyW');
    await expect.poll(() => speed(page)).toBeGreaterThan(5);
    await page.mouse.move(b.x, b.y, { steps: 10 });
    await expect.poll(() => heading(page)).toBeLessThan(before - .2);
    await page.keyboard.up('KeyW');
    await expect.poll(() => speed(page)).toBeLessThan(.3);
    const hover = await heading(page);
    await page.mouse.move(c.x, c.y, { steps: 5 }); await settle(page);
    expect(Math.abs(await heading(page) - hover)).toBeLessThan(.03);

    // Flight settings: the saved 'simple' default came back as the free cursor. Closing returns focus to the scene, so Space
    // flies instead of reopening the dialog.
    await openSettings(page);
    await expect(page.locator('dialog[open]')).toHaveCount(1);
    expect(await settingsCurrent(page)).toBe('cursor');
    await closeAndResume(page);
    await expect(page.locator('dialog[open]')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Pause expedition' })).toBeVisible();
    await page.keyboard.press('Space'); await page.waitForTimeout(400);
    await expect(page.locator('dialog[open]')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Pause expedition' })).toBeVisible();
    await expect(scene(page)).toHaveAttribute('data-trackpad-active', 'false');
    await expect.poll(() => speed(page)).toBeLessThan(.3);

    // No touch layer, touch cluster, fixed page or sound popup on a non-touch desktop.
    for (const id of ['touch-layer', 'fire-button', 'rise-button', 'touch-stick']) await expect(page.getByTestId(id), id).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.dataset.playing ?? null)).toBeNull();
    await expect(page.getByText('Blaster sound is off')).toHaveCount(0);
    expect(await locked(page)).toBe(false);

    // Escape pauses; Resume brings back the pill for where the explorer is.
    const flying = await telemetry(page).getAttribute('data-flying') === 'true';
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: 'Resume flight' })).toBeVisible();
    await resume(page);
    await expect(pill(page)).toHaveText(flying ? HOVER : GROUND);

    // The save moved to the free cursor (controls version 4), on to version 5, which turns look acceleration, sustained edges and
    // edge rest on (turn-360, 2026-09-25), and on to version 6 (one-finger flight the phone default, 2026-09-26). Written on pagehide.
    await page.reload(); await expect(page.getByRole('button', { name: 'Ascend Mount Hermon' })).toBeVisible();
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('halaverga-flight-v1') || '{}'));
    expect(saved.trackpadSteering).toBe('free'); expect(saved.controlsVersion).toBe(6);
    expect(saved.sustainedEdges).toBe(true); expect(saved.lookAccel).toBe(true);
    expect(errors).toEqual([]);
  });
});
