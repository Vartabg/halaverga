import { pressFire, releaseFire, type LookSource, type ShooterState } from '../game/combat';
import { SHIELD } from '../game/commands';

export type ShooterEnv = { enabled: boolean; started: boolean; paused: boolean; locked: boolean };
export type ShooterKey = { code: string; repeat: boolean; metaKey: boolean; ctrlKey: boolean; altKey: boolean; targetTag: string };

const live = (env: ShooterEnv) => env.enabled && env.started && !env.paused;
const HAND_KEYS = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyF']);

/** KeyF strikes/chains; arrows tag lookSource as desktop. */
export function keyDown(e: ShooterKey, env: ShooterEnv, s: ShooterState) {
  if (!live(env) || e.metaKey || e.ctrlKey || e.altKey || e.repeat || /^(INPUT|SELECT|TEXTAREA)$/.test(e.targetTag)) return false;
  if (HAND_KEYS.has(e.code)) s.input.lookSource = 'mouse';
  if (e.code === 'KeyF') { pressFire(s, 'keys'); return true; }
  return false;
}

export function keyUp(code: string, _env: ShooterEnv, s: ShooterState) {
  if (code === 'KeyF') releaseFire(s, 'keys');
}

/** Left-click while pointer-locked strikes; right-click holds Shield of Faith (locked or unlocked). */
export function mouseDown(button: number, env: ShooterEnv, s: ShooterState) {
  if (!live(env)) return false;
  if (button === 0 && env.locked) { pressFire(s, 'click'); return true; }
  if (button === 2) { s.input.shield |= SHIELD.mouse; return true; }
  return false;
}

export function mouseUp(button: number, _env: ShooterEnv, s: ShooterState) {
  if (button === 0) releaseFire(s, 'click');
  else if (button === 2) s.input.shield &= ~SHIELD.mouse;
}

export function lookSourceFor(pointerType: string, capable = true): LookSource {
  return pointerType === 'touch' || (pointerType === 'pen' && capable) ? 'touch' : 'mouse';
}
