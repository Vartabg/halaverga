// Unified desktop Cursor aiming state (free + shooter): single authoritative aim ray through the live pointer, decoupled
// from Gesture Lab touch-tap aimedShot/tapBlast. Supports seamless 'center' <-> 'cursor' switching and native 'click' fire.
import { pressFire, releaseFire, type ShooterState, type Vec3 } from './combat';
import { aimFrameFrom, createAimFrame, unproject, type ScreenRect } from './gesture/screenRay';
import type { AimFrame } from './gesture/types';

export type CursorAimEnv = {
  started: boolean; paused: boolean; shooter: boolean;
  controlLab: string; desktopMode: string; trackpadSteering: string;
};

/** Radial deadzone and quadratic steer ramp for Star Fox / Freelancer-style gentle drift while cruising. */
export const CURSOR_STEER = { dead: 0.22, yawScale: 0.36, pitchScale: 0.68 } as const;
/** Minimum pointer travel (CSS px) over the open scene to wake 'cursor' mode after keyboard recenter or resume. */
export const CURSOR_WAKE_PX = 4;

export const cursorAim = {
  active: false,
  overChrome: false,
  outside: false,
  x: 0,
  y: 0,
  dir: { x: 0, y: 0, z: -1 } as Vec3,
  dirValid: false,
  engaged: false,
  firing: false,
};

const canvasRect: ScreenRect = { left: 0, top: 0, width: 0, height: 0 };
const frameScratch: AimFrame = createAimFrame();
const anchor = { x: 0, y: 0, set: false };
const raw = { x: 0, y: 0, set: false };
const listeners = new Set<() => void>();

/** Registers a synchronous DOM updater for ShooterHud (zero React state, zero rAF lag). */
export function subscribeCursorHud(fn: () => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}

function syncDom() {
  if (typeof document !== 'undefined') {
    const html = document.documentElement;
    if (cursorAim.active && !cursorAim.overChrome && !cursorAim.outside) html.dataset.cursorAim = '';
    else delete html.dataset.cursorAim;
  }
  for (const fn of listeners) fn();
}

export function isCursorAimEnv(g: CursorAimEnv, isTouch: boolean): boolean {
  return !isTouch && g.started && !g.paused && g.shooter && g.controlLab === 'standard'
    && g.desktopMode === 'trackpad' && g.trackpadSteering === 'free';
}

/** Computes gentle cruise turn (+right) and pitch (+up) from cursor screen coords, with a radial deadzone. */
export function cursorSteer(x: number, y: number, width: number, height: number): { turn: number; pitch: number } {
  const nx = width > 0 ? (x / width) * 2 - 1 : 0;
  const ny = height > 0 ? 1 - (y / height) * 2 : 0;
  const r = Math.hypot(nx, ny);
  if (r <= CURSOR_STEER.dead) return { turn: 0, pitch: 0 };
  const t = Math.min(1, (r - CURSOR_STEER.dead) / (1 - CURSOR_STEER.dead));
  const mag = t * t;
  return {
    turn: (nx / r) * mag * CURSOR_STEER.yawScale,
    pitch: (ny / r) * mag * CURSOR_STEER.pitchScale,
  };
}

function updateRay(s: ShooterState) {
  if (!cursorAim.active || !s.aim.valid) { cursorAim.dirValid = false; return; }
  const rect: ScreenRect = canvasRect.width > 0 && canvasRect.height > 0
    ? canvasRect
    : {
      left: 0, top: 0,
      width: typeof innerWidth === 'number' && innerWidth > 0 ? innerWidth : 1280,
      height: typeof innerHeight === 'number' && innerHeight > 0 ? innerHeight : 720,
    };
  aimFrameFrom(s.aim, rect, 0, frameScratch);
  unproject(frameScratch, cursorAim.x, cursorAim.y, cursorAim.dir);
  cursorAim.dirValid = true;
}

/** Seeds the last raw pointer position (e.g. clicking Begin/Resume) so stationary compatibility moves never wake cursor mode. */
export function noteRawPointer(x: number, y: number) {
  raw.x = x; raw.y = y; raw.set = true;
}

export function moveCursorPointer(x: number, y: number, s: ShooterState, overChrome: boolean): boolean {
  if (overChrome) {
    raw.x = x; raw.y = y; raw.set = true;
    cursorAim.overChrome = true; cursorAim.outside = false;
    if (!cursorAim.active) { anchor.x = x; anchor.y = y; anchor.set = true; }
    syncDom();
    return false;
  }
  const wasHidden = cursorAim.overChrome || cursorAim.outside;
  cursorAim.overChrome = false; cursorAim.outside = false;
  if (!cursorAim.active) {
    if (anchor.set && Math.hypot(x - anchor.x, y - anchor.y) < CURSOR_WAKE_PX) {
      raw.x = x; raw.y = y; raw.set = true;
      if (wasHidden) syncDom();
      return false;
    }
    if (!anchor.set && raw.set && Math.hypot(x - raw.x, y - raw.y) < CURSOR_WAKE_PX) {
      anchor.x = raw.x; anchor.y = raw.y; anchor.set = true;
      if (wasHidden) syncDom();
      return false;
    }
    cursorAim.active = true; anchor.set = false;
  }
  raw.x = x; raw.y = y; raw.set = true;
  cursorAim.x = x; cursorAim.y = y;
  updateRay(s);
  syncDom();
  return true;
}

export function leaveCursorWindow() {
  cursorAim.outside = true;
  syncDom();
}

export function recenterCursorAim() {
  cursorAim.active = false; cursorAim.dirValid = false;
  cursorAim.overChrome = false; cursorAim.outside = false; cursorAim.engaged = false;
  if (raw.set) { anchor.x = raw.x; anchor.y = raw.y; anchor.set = true; } else anchor.set = false;
  syncDom();
}

export function syncCursorRay(s: ShooterState, rect: ScreenRect, allowed: boolean) {
  if (rect.width > 0 && rect.height > 0) {
    canvasRect.left = rect.left; canvasRect.top = rect.top;
    canvasRect.width = rect.width; canvasRect.height = rect.height;
  }
  if (!allowed) {
    const changed = cursorAim.active || cursorAim.overChrome || cursorAim.outside;
    if (cursorAim.firing) cancelCursorFire(s);
    cursorAim.active = false; cursorAim.overChrome = false; cursorAim.outside = false;
    cursorAim.dirValid = false; cursorAim.engaged = false;
    if (changed) syncDom();
    return;
  }
  cursorAim.engaged = cursorAim.active && (s.input.fire || s.aim.blend > 0 || s.aim.fireHold > 0);
  updateRay(s);
}

export function startCursorFire(x: number, y: number, s: ShooterState) {
  cursorAim.active = true; cursorAim.overChrome = false; cursorAim.outside = false;
  anchor.set = false; raw.x = x; raw.y = y; raw.set = true;
  cursorAim.x = x; cursorAim.y = y; cursorAim.firing = true; cursorAim.engaged = true;
  updateRay(s);
  pressFire(s, 'click');
  syncDom();
}

export function endCursorFire(s: ShooterState) {
  if (!cursorAim.firing) return;
  cursorAim.firing = false;
  releaseFire(s, 'click');
}

export function cancelCursorFire(s: ShooterState) {
  if (!cursorAim.firing) return;
  cursorAim.firing = false;
  releaseFire(s, 'click');
}

export function resetCursorAim(s?: ShooterState) {
  if (s) cancelCursorFire(s); else cursorAim.firing = false;
  cursorAim.active = false; cursorAim.overChrome = false; cursorAim.outside = false;
  cursorAim.dirValid = false; cursorAim.engaged = false; cursorAim.x = 0; cursorAim.y = 0;
  anchor.set = false; raw.set = false; canvasRect.width = 0; canvasRect.height = 0;
  syncDom();
}
