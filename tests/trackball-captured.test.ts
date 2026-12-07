import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { hoverCaptured, resumeCaptured, toggleCapturedCruise, WHEEL_GAIN, wheelThrottle } from '../src/game/capturedCruise';
import { SPEED } from '../src/game/motion';
import { clearInput, runtime, startTrackpad } from '../src/game/runtime';
import { useGame } from '../src/game/store';
import { swallowsPress, type ShooterEnv } from '../src/ui/shooterKeys';

const wheel = (deltaY: number, extra: Partial<{ deltaX: number; deltaMode: number; momentum?: boolean }> = {}) =>
  ({ deltaX: 0, deltaY, deltaMode: 0, ...extra });

beforeEach(() => {
  useGame.setState({ ...useGame.getInitialState(), started: true, paused: false, trackpadSteering: 'captured', desktopMode: 'trackpad', shooter: true });
});
afterEach(() => {
  clearInput(true);
  useGame.setState(useGame.getInitialState());
});

describe('wheelThrottle (trackball / mouse wheel cruise speed)', () => {
  it('applies continuous wheel ticks without a 160 px stroke cap', () => {
    let t = 8 / SPEED.surge;
    t = wheelThrottle(t, wheel(-100), 1000);
    expect(t).toBeCloseTo(8 / SPEED.surge + 100 * WHEEL_GAIN, 6);
    t = wheelThrottle(t, wheel(-100), 1000);
    t = wheelThrottle(t, wheel(-100), 1000);
    expect(t).toBe(1);
  });

  it('ignores momentum tails, horizontal-dominant swipes, and NaN deltas', () => {
    expect(wheelThrottle(.4, wheel(-100, { momentum: true }), 1000)).toBe(.4);
    expect(wheelThrottle(.4, wheel(-20, { deltaX: 80 }), 1000)).toBe(.4);
    expect(wheelThrottle(.4, wheel(NaN), 1000)).toBe(.4);
    expect(wheelThrottle(.4, wheel(-40, { deltaX: NaN }), 1000)).toBe(.4);
  });

  it('normalizes deltaMode 1 lines, honors reverse scroll, and clamps to [3 / SPEED.surge, 1]', () => {
    expect(wheelThrottle(.4, wheel(-3, { deltaMode: 1 }), 1000)).toBeCloseTo(wheelThrottle(.4, wheel(-48), 1000), 8);
    expect(wheelThrottle(.4, wheel(-50), 1000, true)).toBeLessThan(.4);
    expect(wheelThrottle(.1, wheel(500), 1000)).toBe(3 / SPEED.surge);
    expect(wheelThrottle(.9, wheel(-500), 1000)).toBe(1);
  });
});

describe('captured cruise <-> hover toggle (keeps pointer lock)', () => {
  it('preserves remembered throttle and capture === engaged across hover and resume', () => {
    startTrackpad();
    runtime.trackpad.capture = 'engaged';
    runtime.trackpad.throttle = 0.72;
    useGame.setState({ flying: true });

    expect(toggleCapturedCruise()).toBe(false);
    expect(runtime.trackpad.active).toBe(false);
    expect(runtime.trackpad.capture).toBe('engaged');
    expect(runtime.trackpad.throttle).toBe(0.72);
    expect(useGame.getState().trackpadFlying).toBe(false);

    expect(toggleCapturedCruise()).toBe(true);
    expect(runtime.trackpad.active).toBe(true);
    expect(runtime.trackpad.capture).toBe('engaged');
    expect(runtime.trackpad.throttle).toBe(0.72);
    expect(runtime.lift).toBe(false);
    expect(useGame.getState().trackpadFlying).toBe(true);
  });

  it('sets runtime.lift when resuming from the ground and falls back to cruiseSpeed if throttle is zero', () => {
    runtime.trackpad.capture = 'engaged';
    runtime.trackpad.throttle = 0;
    useGame.setState({ flying: false, cruiseSpeed: 12 });
    hoverCaptured();
    resumeCaptured();
    expect(runtime.lift).toBe(true);
    expect(runtime.trackpad.throttle).toBeCloseTo(12 / SPEED.surge, 6);
    expect(useGame.getState().trackpadFlying).toBe(true);
  });
});

describe('swallowsPress routing & module size cap', () => {
  const locked: ShooterEnv = { enabled: true, started: true, paused: false, aimToggle: false, desktopMode: 'trackpad', steering: 'captured', locked: true };
  const press = (button: number) => ({ button, ctrlKey: false, metaKey: false, altKey: false });

  it('swallows locked LMB when blaster is on, but never RMB or blaster-off LMB', () => {
    expect(swallowsPress(press(0), locked, false)).toBe(true);
    expect(swallowsPress(press(2), locked, false)).toBe(false);
    expect(swallowsPress(press(0), { ...locked, enabled: false }, false)).toBe(false);
    expect(swallowsPress(press(0), { ...locked, locked: false }, false)).toBe(false);
  });

  it('keeps all edited and added src modules at or under 200 lines', () => {
    const files = [
      'src/game/capturedCruise.ts',
      'src/game/controlTypes.ts',
      'src/ui/shooterKeys.ts',
      'src/ui/useCruiseCapture.ts',
      'src/ui/useTrackpad.ts',
      'src/ui/useInput.ts',
      'src/ui/TrackpadSettings.tsx',
      'src/ui/trackpadPill.ts',
    ];
    for (const file of files) {
      const lines = readFileSync(file, 'utf8').trimEnd().split('\n').length;
      expect(lines, `${file} has ${lines} lines`).toBeLessThanOrEqual(200);
    }
  });
});
