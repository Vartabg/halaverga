// Cursor-aimed laser shooting for desktop Cursor mode (free + shooter): the visible pointer dictates the 3D shot ray through
// the existing GestureTrack + aimedShot pipeline, while gently drifting flight outside a central deadzone. Pure, no React/three.
import type { ShooterState } from './combat';
import type { Vec } from './motion';
import { aimed, holdAimed } from './gesture/aimedShot';
import { aimFrameFrom, createAimFrame, labAimFrame, unproject } from './gesture/screenRay';
import { pick } from './gesture/tapBlast';
import type { AimFrame } from './gesture/types';

export type CursorAimEnv = {
  started: boolean; paused: boolean; shooter: boolean;
  controlLab: string; desktopMode: string; trackpadSteering: string;
};

/** Radial deadzone and quadratic steer ramp for Star Fox / Freelancer-style gentle drift while cruising. */
export const CURSOR_STEER = { dead: 0.22, yawScale: 0.36, pitchScale: 0.68 } as const;

export const cursorState = { x: 0, y: 0, hasPos: false, firing: false };

const rayDir: Vec = { x: 0, y: 0, z: -1 };
const fallbackFrame: AimFrame = createAimFrame();

export function isCursorAimActive(g: CursorAimEnv, isTouch: boolean): boolean {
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

function frameFor(s: ShooterState, t: number): AimFrame {
  if (labAimFrame.t > 0) return labAimFrame;
  const width = typeof innerWidth === 'number' && innerWidth > 0 ? innerWidth : 1280;
  const height = typeof innerHeight === 'number' && innerHeight > 0 ? innerHeight : 720;
  return aimFrameFrom(s.aim, { left: 0, top: 0, width, height }, t, fallbackFrame);
}

function applyCursorRay(x: number, y: number, t: number, s: ShooterState) {
  if (!s.aim.valid) return;
  const f = frameFor(s, t);
  unproject(f, x, y, rayDir);
  const drone = pick(x, y, t, s.targets, s.drones.count);
  holdAimed(s, rayDir, drone, false);
}

export function startCursorFire(x: number, y: number, t: number, s: ShooterState) {
  cursorState.x = x; cursorState.y = y; cursorState.hasPos = true; cursorState.firing = true;
  if (s.weapon.lock === 0) applyCursorRay(x, y, t, s);
}

export function moveCursorAim(x: number, y: number, t: number, s: ShooterState) {
  cursorState.x = x; cursorState.y = y; cursorState.hasPos = true;
  if (cursorState.firing && s.weapon.lock === 0) applyCursorRay(x, y, t, s);
}

export function refreshCursorAim(t: number, s: ShooterState, active = true) {
  if (!cursorState.firing || !cursorState.hasPos) return;
  if (!active) { cancelCursorFire(s); return; }
  if (s.weapon.lock === 0) applyCursorRay(cursorState.x, cursorState.y, t, s);
}

/** Ends a cursor-aimed press cleanly, guaranteeing at least 1 shot for single-frame clicks. */
export function endCursorFire(s: ShooterState) {
  if (!cursorState.firing) return;
  cursorState.firing = false;
  if (aimed.active && aimed.sustained) aimed.n = Math.max(1, s.weapon.shots - aimed.startShots);
}

/** Aborts cursor-aimed fire immediately without queuing a stray shot (pause, blur, mode switch). */
export function cancelCursorFire(s: ShooterState) {
  cursorState.firing = false;
  holdAimed(s, rayDir, -1, true);
}

export function resetCursorAim() {
  cursorState.x = 0; cursorState.y = 0; cursorState.hasPos = false; cursorState.firing = false;
}
