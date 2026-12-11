import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { autoTouchPage, telemetry } from './shooter-browser';
import { droneIn, tel } from './lab-browser';

test('a drone tap, low pass and rooftop landing complete a replayable canal run', async ({ browser }) => {
  test.setTimeout(105000);
  const t = await autoTouchPage(browser, { width: 852, height: 393 });
  const { page, errors } = t;
  const run = page.getByTestId('canal-run');
  const snap = async (name: string) => {
    // Allow a resized canvas and the phone HUD to finish their next paint.
    await page.waitForTimeout(450);
    const path = test.info().outputPath(name + '.png');
    await page.screenshot({ path });
    await test.info().attach(name, { path, contentType: 'image/png' });
  };
  const stage = (goal: string) => expect(run).toHaveAttribute('data-stage', goal);
  const scan = async () => expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze()).violations).toEqual([]);
  const pause = () => page.getByRole('button', { name: 'Pause expedition' }).tap();
  const tap = (name: string) => page.getByRole('button', { name, exact: true }).tap();

  await expect(run).toHaveCount(0);
  await page.waitForTimeout(750);
  for (let n = 0; n < 14 && !await run.count(); n++) {
    const eye = await droneIn(page, { x0: 35, y0: 106, x1: 817, y1: 290 }, 6);
    if (eye) await page.touchscreen.tap(eye.x, eye.y);
    await page.waitForTimeout(380);
  }
  await stage('gate');
  await expect(run).toContainText('Ready');
  await expect(run).toContainText('Clear gate below 10 m');
  await page.setViewportSize({ width: 393, height: 852 });
  await snap('portrait');
  await scan();
  await page.setViewportSize({ width: 852, height: 393 });
  await tap('Lift');
  await expect(telemetry(page)).toHaveAttribute('data-flying', 'true');
  // Use the real keyboard controls for repeatable flight, correcting against sampled position.
  async function axis(i: number, destination: number, positive: string, negative: string, tolerance = 2) {
    for (let n = 0; n < 5; n++) {
      const delta = destination - (await tel(page)).pos[i];
      if (Math.abs(delta) <= tolerance) return;
      const key = delta > 0 ? positive : negative;
      await page.keyboard.down(key);
      await page.waitForTimeout(Math.max(80, 1000 * (Math.abs(delta) / 13 + .12)));
      await page.keyboard.up(key);
      await page.waitForTimeout(800);
    }
    expect(Math.abs(destination - (await tel(page)).pos[i])).toBeLessThanOrEqual(tolerance);
  }
  const forward = (z: number) => axis(2, z, 's', 'w');
  const height = (y: number) => axis(1, y, 'r', 'f');
  await forward(28);
  await height(10);
  await snap('approach');
  await expect(run.locator('svg')).toHaveAttribute('style', /rotate\(0deg\)/);
  await forward(-10);
  await stage('roof');
  await expect(run).toContainText('Climb to 70 m');
  await snap('climb');
  const beforePause = await run.locator('time').textContent();
  await pause();
  await expect(run).toHaveCount(0);
  await page.waitForTimeout(1200);
  await tap('Resume flight');
  await stage('roof');
  const seconds = (value: string) => { const [m, s] = value.split(':'); return Number(m) * 60 + Number(s); };
  expect(seconds(await run.locator('time').innerText()) - seconds(beforePause!)).toBeLessThan(1.2);
  await height(75);
  await forward(-33);
  await snap('above');
  await axis(0, 30, 'd', 'a', 1.6);
  await page.keyboard.down('ArrowDown'); await page.waitForTimeout(1300); await page.keyboard.up('ArrowDown');
  await page.waitForTimeout(550);
  await snap('pad');
  await expect(run).toContainText('Land on the pad');
  await tap('Land');
  await expect(telemetry(page)).toHaveAttribute('data-flying', 'false', { timeout: 10000 });
  await stage('finished');
  await expect(run).toContainText('Best');
  await snap('result');
  await page.setViewportSize({ width: 393, height: 852 });
  await snap('portrait-result');
  await page.setViewportSize({ width: 852, height: 393 });
  await pause();
  await expect(page.getByRole('button', { name: 'Replay canal run' })).toBeVisible();
  await snap('pause');
  await page.setViewportSize({ width: 393, height: 852 });
  await scan();
  await snap('portrait-pause');
  await tap('Replay canal run');
  await stage('drone');
  await expect(run).toContainText('Take down a drone');
  await snap('replay');
  await pause();
  await tap('Leave canal run');
  await expect(run).toHaveCount(0);
  await expect(telemetry(page)).toHaveAttribute('data-flying', 'false');
  expect(errors).toEqual([]);
  await t.context.close();
});
