import { expect, test, type Page } from '@playwright/test';
import { controlById, controlsFor, type ControlFamily, type ControlId } from '../src/game/controlTypes';
import { labPage } from './lab-browser';
import { controlId, openSheet, paused, row, sheet, trigger } from './controls-browser';
import { DRIVES } from './controls-every-drive';
// Every control type, end to end.
// For each id on its own family: choose it in the Controls sheet, see its input layer mount (data attributes), do one real gesture,
// and see no page error and no pause. Phone rows: 393x852 and 852x393 with touch emulation (CDP finger; every tap is a touch so the
// page stays in the touch family). Desktop row: 1440x900, no touch. System Chrome emulation only: it proves the wiring and that each
// layer answers a real gesture, never how a control feels on an iPhone or a Mac trackpad. Run against a production build.
const SIZES = [
  { name: 'phone portrait 393x852', family: 'touch' as ControlFamily, touch: true, viewport: { width: 393, height: 852 } },
  { name: 'phone landscape 852x393', family: 'touch' as ControlFamily, touch: true, viewport: { width: 852, height: 393 } },
  { name: 'desktop 1440x900', family: 'desktop' as ControlFamily, touch: false, viewport: { width: 1440, height: 900 } },
];
const LABS: ControlId[] = ['draw', 'conduct', 'brush'];
const tapOrClick = (l: ReturnType<Page['locator']>, touch: boolean) => touch ? l.tap() : l.click();

/** The mounted layer for the id, by the page's own data attributes and test ids. */
async function expectLayer(page: Page, id: ControlId) {
  const lab = LABS.includes(id), hint = page.locator('[class*="trackpadHint"]');
  await expect(trigger(page)).toHaveText(`Controls: ${controlById(id).label}`);
  expect(await controlId(page)).toBe(id);
  expect(await page.evaluate(() => document.documentElement.dataset.controls ?? null)).toBe(lab ? id : null);
  await expect(page.getByTestId('lab-surface')).toHaveCount(lab ? 1 : 0);
  await expect(page.getByTestId('flow-hud')).toHaveCount(id === 'flow' ? 1 : 0);
  await expect(page.getByTestId('flight-surface')).toHaveCount(lab ? 0 : 1);
  if (id === 'one-finger' || id === 'cursor') await expect(page.getByTestId('flight-surface')).toHaveAttribute('data-scheme', 'classic');
  if (id === 'twin-stick') await expect(page.getByTestId('flight-surface')).toHaveAttribute('data-scheme', 'twin');
  if (id === 'cursor') await expect(hint).toContainText('CLICK TO FIRE');
  if (id === 'captured') await expect(hint).toContainText('CLICK TO FLY');
  if (id === 'one-finger-keys') await expect(page.getByTestId('simple-trackpad-hud').or(page.getByTestId('controls-hint')).first()).toBeVisible();
  if (id === 'mouse-keys' || lab) await expect(page.locator('[class*="trackpadHint"], [data-testid=simple-trackpad-hud], [data-testid=flow-hud]')).toHaveCount(0);
}
const notPaused = async (page: Page) => { await expect(paused(page)).toHaveCount(0); await expect(page.getByRole('button', { name: 'Pause expedition' })).toBeVisible(); };

for (const { name, family, touch, viewport } of SIZES) {
  test.describe(name, () => {
    for (const { id, label } of controlsFor(family)) {
      test(`${label}: chosen in the sheet, mounts its layer, one real gesture, no pause`, async ({ browser }) => {
        test.setTimeout(90000);
        const saved = { flowIntroSeen: true, ...(touch && (LABS.includes(id) || id === 'twin-stick') ? { autoFire: false } : {}) };
        const t = await labPage(browser, 'standard', { touch, viewport, saved }), { page, finger } = t;

        // 1. Choose it in the sheet (a tap on a phone: a mouse click would flip the family), then close the sheet.
        await openSheet(page, touch);
        await tapOrClick(row(page, id), touch);
        await expect.poll(() => controlId(page)).toBe(id);
        if (!touch) await sheet(page).getByTestId('controls-done').click(); // a touch pick closes the sheet by itself
        await expect(sheet(page)).toHaveCount(0);
        await page.waitForTimeout(400);
        await notPaused(page);
        await expectLayer(page, id);

        // 2. One real gesture on that layer.
        const did = await DRIVES[id]({ page, finger, view: viewport, touch });
        test.info().annotations.push({ type: 'gesture', description: `${name} ${label}: ${did}` });
        await notPaused(page);
        expect(await controlId(page)).toBe(id);

        expect(t.errors).toEqual([]);
        await t.context.close();
      });
    }
  });
}
