import { expect, type Page } from '@playwright/test';

export const crossing = (page: Page) => page.getByRole('main');

export async function pose(page: Page) {
  return crossing(page).evaluate(el => {
    const { position, heading, pitch, speed, phase, departed } = (el as HTMLElement).dataset;
    return {
      position: JSON.parse(position!) as [number, number, number],
      heading: Number(heading), pitch: Number(pitch), speed: Number(speed), phase, departed: departed === 'true',
    };
  });
}

export async function stopped(page: Page) {
  await expect.poll(async () => (await pose(page)).speed).toBe(0);
  return pose(page);
}

export async function reachPose(page: Page, axis: 'x' | 'y' | 'heading' | 'pitch', target: number, direction: -1 | 1) {
  await page.waitForFunction(({ axis, target, direction }) => {
    const data = document.querySelector('main')?.dataset;
    if (!data?.position) return false;
    const [x, y] = JSON.parse(data.position) as [number, number];
    const coordinate = { x, y, heading: Number(data.heading), pitch: Number(data.pitch) }[axis];
    return direction * (coordinate - target) >= 0;
  }, { axis, target, direction }, { timeout: 6500 });
}

/** Steer a continuously held flight input by watching the pilot's rendered telemetry. */
export async function approachByDrag(page: Page, route: 'hollow' | 'shoulder', move: (dx: number, dy: number) => Promise<void>) {
  const width = page.viewportSize()!.width;
  const travel = Math.min(104, Math.max(56, width * .15));
  const offset = Math.round(6 + (travel - 6) * .43 ** (1 / 1.45));
  const low = route === 'hollow', turn = low ? -offset : offset;
  await move(turn, low ? offset : 0);
  if (low) {
    await reachPose(page, 'pitch', -.17, -1);
    await move(turn, 0);
  }
  await reachPose(page, 'heading', low ? .56 : -.46, low ? 1 : -1);
  await move(0, 0);
  await reachPose(page, 'x', low ? -15 : 18, low ? -1 : 1);
  await move(-turn, 0);
  await reachPose(page, 'heading', low ? .02 : -.02, low ? -1 : 1);
  await move(0, 0);
  if (low) {
    await reachPose(page, 'y', 20.5, -1);
    await move(0, -offset);
    await reachPose(page, 'pitch', -.015, 1);
    await move(0, 0);
  }
  await expect(crossing(page)).toHaveAttribute('data-in-reach', 'true', { timeout: 10000 });
}
