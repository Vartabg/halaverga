import { describe, expect, it } from 'vitest';
import { HOVER, hoverFires, type HoverEnv } from '../src/ui/hoverPress';
const ENV: HoverEnv = { shooter: true, started: true, paused: false, desktopMode: 'trackpad', steering: 'free', touch: false };
describe('hoverFires', () => {
  it('is true only for the free trackpad with the blaster on, live, on a desktop pointer and not cruising', () => {
    expect(hoverFires(ENV, false)).toBe(true);
    const off: [string, Partial<HoverEnv>, boolean][] = [
      ['blaster off', { shooter: false }, false], ['simple', { steering: 'simple' }, false], ['captured', { steering: 'captured' }, false],
      ['flow', { steering: 'flow' }, false], ['mouse', { desktopMode: 'mouse' }, false], ['touch', { touch: true }, false],
      ['cruising', {}, true], ['paused', { paused: true }, false], ['not started', { started: false }, false],
    ];
    for (const [name, patch, cruising] of off) expect([name, hoverFires({ ...ENV, ...patch }, cruising)]).toEqual([name, false]);
  });
});
describe('HOVER', () => {
  it('keeps the 7945430 drag threshold and has no hold-to-fire timer', () => {
    expect(HOVER).toEqual({ dragPx: 6 });
  });
});
