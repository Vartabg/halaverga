import { useCallback, useEffect, useRef, type PointerEvent, type RefObject } from 'react';
import type { CrossingInput } from './flight';

const MOVE_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'KeyC', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'ShiftLeft', 'ShiftRight']);
const clamp = (n: number) => Math.max(-1, Math.min(1, n));

type TouchStick = { id: number; ox: number; oy: number; f: number; s: number };
type LookDrag = { id: number; x: number; y: number };

export function useCrossingInput(input: CrossingInput, active: boolean, stage: RefObject<HTMLElement | null>) {
  const keys = useRef(new Set<string>());
  const touchV = useRef({ climb: false, descend: false });
  const stick = useRef<TouchStick | null>(null);
  const lookDrag = useRef<LookDrag | null>(null);

  const sync = useCallback(() => {
    const h = keys.current;
    const kf = Number(h.has('KeyW')) - Number(h.has('KeyS'));
    const ks = Number(h.has('KeyD')) - Number(h.has('KeyA'));
    const kv = (Number(h.has('Space')) || Number(touchV.current.climb)) - (Number(h.has('KeyC')) || Number(touchV.current.descend)) * .85;
    input.forward = clamp(kf + (stick.current?.f ?? 0));
    input.strafe = clamp(ks + (stick.current?.s ?? 0));
    input.vertical = clamp(kv);
    input.boost = h.has('ShiftLeft') || h.has('ShiftRight');
    input.yawRate = (Number(h.has('ArrowLeft')) - Number(h.has('ArrowRight'))) * 2.4;
    input.pitchRate = (Number(h.has('ArrowUp')) - Number(h.has('ArrowDown'))) * 1.8;
  }, [input]);

  const clear = useCallback(() => {
    keys.current.clear();
    touchV.current.climb = false; touchV.current.descend = false;
    stick.current = null; lookDrag.current = null;
    Object.assign(input, { forward: 0, strafe: 0, vertical: 0, yawDelta: 0, pitchDelta: 0, yawRate: 0, pitchRate: 0, boost: false, strike: false });
  }, [input]);

  const requestLock = useCallback(() => {
    const el = stage.current;
    if (!el?.requestPointerLock || document.pointerLockElement) return;
    try { (el.requestPointerLock() as unknown as Promise<void> | undefined)?.catch?.(() => {}); } catch { /* fallback active */ }
  }, [stage]);

  useEffect(() => {
    clear();
    if (!active) return;
    const down = (e: KeyboardEvent) => {
      if (e.altKey || e.metaKey || e.ctrlKey) return;
      const tag = (e.target as HTMLElement | null)?.tagName ?? '';
      if (/^(INPUT|SELECT|TEXTAREA)$/.test(tag)) return;
      if (e.code === 'Space' && (e.target as HTMLElement).closest('button, a')) return;
      if (e.code === 'KeyF') {
        e.preventDefault();
        if (!e.repeat) input.strike = true;
        return;
      }
      if (MOVE_KEYS.has(e.code)) {
        e.preventDefault();
        keys.current.add(e.code);
        sync();
      }
    };
    const up = (e: KeyboardEvent) => {
      if (keys.current.delete(e.code)) { e.preventDefault(); sync(); }
    };
    const mouse = (e: MouseEvent) => {
      if (!document.pointerLockElement) return;
      input.yawDelta -= e.movementX * 0.003;
      input.pitchDelta -= e.movementY * 0.003;
    };
    const mousedown = (e: MouseEvent) => {
      if (e.button === 0 && document.pointerLockElement) input.strike = true;
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('mousemove', mouse);
    window.addEventListener('mousedown', mousedown, true);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('mousemove', mouse);
      window.removeEventListener('mousedown', mousedown, true);
      clear();
    };
  }, [active, clear, input, sync]);

  function onPointerDown(e: PointerEvent<HTMLDivElement>) {
    if (!active) return;
    if (e.pointerType === 'mouse') {
      if (e.button !== 0 || document.pointerLockElement) return;
      requestLock();
      lookDrag.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
      try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      return;
    }
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    const leftSide = e.clientX < e.currentTarget.clientWidth * .45;
    if (leftSide && !stick.current) {
      stick.current = { id: e.pointerId, ox: e.clientX, oy: e.clientY, f: 0, s: 0 };
    } else if (!lookDrag.current) {
      lookDrag.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
    }
  }

  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    if (!active) return;
    if (stick.current?.id === e.pointerId) {
      const r = 48;
      stick.current.s = clamp((e.clientX - stick.current.ox) / r);
      stick.current.f = clamp((stick.current.oy - e.clientY) / r);
      sync();
      return;
    }
    if (lookDrag.current?.id === e.pointerId && !document.pointerLockElement) {
      input.yawDelta -= (e.clientX - lookDrag.current.x) * 0.004;
      input.pitchDelta -= (e.clientY - lookDrag.current.y) * 0.004;
      lookDrag.current.x = e.clientX; lookDrag.current.y = e.clientY;
    }
  }

  function release(e: PointerEvent<HTMLDivElement>) {
    if (stick.current?.id === e.pointerId) { stick.current = null; sync(); }
    if (lookDrag.current?.id === e.pointerId) lookDrag.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
  }

  return {
    clear,
    requestLock,
    setTouchClimb: (on: boolean) => { touchV.current.climb = on; sync(); },
    setTouchDescend: (on: boolean) => { touchV.current.descend = on; sync(); },
    surface: {
      onPointerDown, onPointerMove, onPointerUp: release, onPointerCancel: release, onLostPointerCapture: release,
    },
  };
}
