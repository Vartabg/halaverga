import { expect, type Page } from '@playwright/test';
// A dart from a demon beyond the sword's reach is only deflected (no count), so the press is retried at the next warning.
/** Counters one demon attack in the running encounter and checks the dive. */
export async function counterOnce(page: Page) {
  const hud = page.getByTestId('battle-hud'), prompt = page.getByTestId('counter-prompt'), telemetry = page.getByTestId('flight-telemetry');
  const position = async () => JSON.parse((await telemetry.getAttribute('data-position'))!) as number[];
  let origin: number[] = [];
  for (let tries = 0; tries < 4 && (await hud.getAttribute('data-counters')) === '0'; tries++) {
    await expect(prompt).toBeVisible({ timeout: 45000 });
    origin = await position();
    await page.keyboard.press('KeyC');
    await expect.poll(async () => (await hud.getAttribute('data-counters')) !== '0' || !(await prompt.isVisible()), { timeout: 2000 }).toBe(true);
  }
  await expect(hud).toHaveAttribute('data-counters', '1');
  // Slow motion shows at once (about .8 s): the HUD vignette.
  await expect(page.locator('[class*="slow"]').first()).toBeAttached({ timeout: 1000 });
  // A short counter can land between the HUD's speed samples. Its displacement remains observable.
  await expect.poll(async () => Math.hypot(...(await position()).map((v, i) => v - origin[i])),
    { timeout: 3000, message: 'the counter dives from a stationary hover' }).toBeGreaterThan(2);
}
