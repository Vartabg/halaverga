import { SPEED } from './motion';
import { runtime } from './runtime';
import { useGame } from './store';

export const WHEEL_GAIN = 0.0028;
export const WHEEL_EVENT_CAP = 240;

type WheelSample = { deltaX: number; deltaY: number; deltaMode: number; momentum?: boolean };
const clampThrottle = (v: number) => Math.max(3 / SPEED.surge, Math.min(1, v));

/**
 * Uncapped per-event wheel speed for pointer-locked trackball/mouse cruise:
 * ignores momentum tails, horizontal-dominant swipes, and invalid deltas, and clamps only a single
 * event spike so continuous scroll-wheel / scroll-ring notches adjust speed smoothly across 3..34 m/s.
 */
export function wheelThrottle(current: number, e: WheelSample, pageHeight: number, reverse = false): number {
  if (e.momentum === true) return current;
  if (!Number.isFinite(e.deltaX) || !Number.isFinite(e.deltaY) || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return current;
  const raw = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? pageHeight : 1) * (reverse ? -1 : 1);
  const clamped = Math.max(-WHEEL_EVENT_CAP, Math.min(WHEEL_EVENT_CAP, raw));
  return clampThrottle(current - clamped * WHEEL_GAIN);
}

/** Stops forward cruise while keeping pointer lock (`capture === 'engaged'`) and the remembered scroll throttle. */
export function hoverCaptured(rt = runtime): void {
  Object.assign(rt.trackpad, { active: false, edgeTurn: 0, edgePitch: 0, outside: 0, outsideAge: 0, brakedAt: performance.now() });
  if (useGame.getState().trackpadFlying) useGame.setState({ trackpadFlying: false });
}

/** Resumes forward cruise at the remembered throttle while keeping pointer lock; lifts off if on the ground. */
export function resumeCaptured(rt = runtime): void {
  const g = useGame.getState();
  const throttle = Number.isFinite(rt.trackpad.throttle) && rt.trackpad.throttle > 0
    ? clampThrottle(rt.trackpad.throttle)
    : clampThrottle(g.cruiseSpeed / SPEED.surge);
  Object.assign(rt.trackpad, { active: true, throttle, edgeTurn: 0, edgePitch: 0, outside: 0, outsideAge: 0 });
  if (!g.flying) rt.lift = true;
  if (!g.trackpadFlying) useGame.setState({ trackpadFlying: true });
}

/** Right-click toggle inside pointer-locked Captured mode: switches cruise <-> hover without releasing the pointer. */
export function toggleCapturedCruise(rt = runtime): boolean {
  if (rt.trackpad.active) { hoverCaptured(rt); return false; }
  resumeCaptured(rt);
  return true;
}
