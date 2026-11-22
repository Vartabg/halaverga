import { useEffect, useRef } from 'react';
import { releaseFire, resetShooterInput } from '@/game/combat';
import { SHIELD } from '@/game/commands';
import { runtime } from '@/game/runtime';
import { useGame } from '@/game/store';
import { touchCapable, touchMode } from '@/game/pointerMode';
import { keyDown, keyUp, lookSourceFor, mouseDown, mouseUp, type ShooterEnv } from './shooterKeys';

const env: ShooterEnv = { enabled: false, started: false, paused: true, locked: false };
export function readEnv() {
  const g = useGame.getState();
  env.enabled = g.shooter; env.started = g.started; env.paused = g.paused;
  env.locked = !!document.pointerLockElement;
  return env;
}

export function useShooterInput(options?: { unlock?: () => void }) {
  const unlock = useRef(options?.unlock);
  useEffect(() => { unlock.current = options?.unlock; });
  useEffect(() => {
    const s = runtime.shooter, on = () => useGame.getState().shooter;
    const keydown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName ?? '';
      if (!keyDown({ code: e.code, repeat: e.repeat, metaKey: e.metaKey, ctrlKey: e.ctrlKey, altKey: e.altKey, targetTag: tag }, readEnv(), s)) return;
      e.preventDefault(); unlock.current?.();
    };
    const keyup = (e: KeyboardEvent) => keyUp(e.code, readEnv(), s);
    const tag = (e: PointerEvent) => { s.input.lookSource = lookSourceFor(e.pointerType, touchCapable()); };
    const pointerdown = (e: PointerEvent) => {
      if (!on()) return;
      tag(e);
      if (e.pointerType === 'mouse' && s.input.touchId !== null) {
        releaseFire(s, 'touch'); s.input.touchId = null;
      } else if (e.pointerType === 'touch' && (s.input.fireSource === 'keys' || s.input.fireSource === 'click')) {
        releaseFire(s, s.input.fireSource);
      }
    };
    const pointermove = (e: PointerEvent) => { if (on()) tag(e); };
    // Capture phase reads document.pointerLockElement BEFORE useDesktopLook requests lock on an unlocked click,
    // so the click that acquires pointer lock never accidentally swings the sword.
    const mousedown = (e: MouseEvent) => { if (mouseDown(e.button, readEnv(), s)) unlock.current?.(); };
    const mouseup = (e: MouseEvent) => mouseUp(e.button, readEnv(), s);
    const clearMouseCombat = () => {
      releaseFire(s, 'click');
      s.input.shield &= ~SHIELD.mouse;
    };
    const lock = () => { if (!document.pointerLockElement) clearMouseCombat(); };
    const zoom = () => { if (!touchMode() && on() && s.input.touchId === null) resetShooterInput(s); };
    const wheel = (e: WheelEvent) => { if (e.ctrlKey || e.metaKey) zoom(); };
    const cap = { capture: true }, passive = { capture: true, passive: true };
    window.addEventListener('keydown', keydown);
    window.addEventListener('keyup', keyup);
    window.addEventListener('pointerdown', pointerdown, cap);
    window.addEventListener('pointermove', pointermove, passive);
    window.addEventListener('mousedown', mousedown, cap);
    window.addEventListener('mouseup', mouseup, cap);
    window.addEventListener('blur', clearMouseCombat);
    document.addEventListener('pointerlockchange', lock);
    window.addEventListener('wheel', wheel, passive);
    window.addEventListener('gesturestart', zoom);
    return () => {
      window.removeEventListener('keydown', keydown);
      window.removeEventListener('keyup', keyup);
      window.removeEventListener('pointerdown', pointerdown, cap);
      window.removeEventListener('pointermove', pointermove, passive);
      window.removeEventListener('mousedown', mousedown, cap);
      window.removeEventListener('mouseup', mouseup, cap);
      window.removeEventListener('blur', clearMouseCombat);
      document.removeEventListener('pointerlockchange', lock);
      window.removeEventListener('wheel', wheel, passive);
      window.removeEventListener('gesturestart', zoom);
      resetShooterInput(s);
    };
  }, []);
}
