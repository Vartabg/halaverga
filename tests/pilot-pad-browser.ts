import type { Page } from '@playwright/test';

type PadState = { axes: number[]; held: number[]; connected: boolean };
type PadWindow = typeof window & { testPilotPad: PadState };

export async function setPad(page: Page, axes: number[], held: number[] = [], connected = true) {
  await page.evaluate(({ axes, held, connected }) => {
    const browser = window as PadWindow;
    const changed = browser.testPilotPad.connected !== connected;
    browser.testPilotPad = { axes, held, connected };
    if (changed) {
      const event = new Event(connected ? 'gamepadconnected' : 'gamepaddisconnected');
      Object.defineProperty(event, 'gamepad', { value: { index: 1 } });
      window.dispatchEvent(event);
    }
    return new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  }, { axes, held, connected });
}

export async function mockPilotPad(page: Page) {
  await page.addInitScript(() => {
    const browser = window as PadWindow;
    browser.testPilotPad = { axes: [0, 0, 0, 0], held: [], connected: false };
    Object.defineProperty(navigator, 'getGamepads', { value: () => {
      const state = browser.testPilotPad;
      return [null, state.connected ? {
        index: 1, id: 'Playwright controller', connected: true, mapping: 'standard', axes: state.axes,
        buttons: Array.from({ length: 17 }, (_, index) => ({ pressed: state.held.includes(index) })),
      } : null];
    } });
  });
}
