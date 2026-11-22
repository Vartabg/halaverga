import { useCallback, useEffect, useRef, type PointerEvent } from 'react';
import { look } from '@/game/runtime';
import { useGame } from '@/game/store';

type Drag = { id: number; x: number; y: number; moved: boolean };

/**
 * Standard 3rd-person desktop look handler:
 * - Clicking the play surface when unlocked requests Pointer Lock on #expedition (always mounted) for instant 360° look.
 * - Whenever Pointer Lock is not active (declined, unsupported, or mid-request), dragging smoothly rotates 360° as a fallback.
 * - Tracks whether pointer lock was already active prior to mousedown so the lock-acquiring click never fires a sword strike.
 */
export const desktopLockState = { wasLockedOnDown: false };

export function requestPlayLock(fallback?: Element | null) {
  const target = document.getElementById('expedition') ?? fallback;
  if (!target?.requestPointerLock || document.pointerLockElement) return;
  try {
    const p = target.requestPointerLock() as unknown as Promise<void> | undefined;
    p?.catch?.(() => {});
  } catch { /* pointer lock blocked or unsupported; drag + arrow fallback stays active */ }
}

export function useDesktopLook() {
  const drag = useRef<Drag | null>(null);
  const paused = useGame(s => s.paused);

  const cancel = useCallback(() => { drag.current = null; }, []);
  useEffect(() => { if (paused) drag.current = null; }, [paused]);

  const start = (e: PointerEvent<HTMLDivElement>) => {
    if (useGame.getState().paused || e.button !== 0 || e.ctrlKey || e.metaKey || e.altKey) return;
    const locked = !!document.pointerLockElement;
    desktopLockState.wasLockedOnDown = locked;
    if (locked) return;
    requestPlayLock(e.currentTarget);
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* ignore */ }
  };

  const move = (e: PointerEvent<HTMLDivElement>) => {
    if (document.pointerLockElement || useGame.getState().paused) { drag.current = null; return; }
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    d.x = e.clientX; d.y = e.clientY;
    if (dx || dy) { d.moved = true; look(dx, dy, useGame.getState().lookSensitivity); }
  };

  const end = (e: PointerEvent<HTMLDivElement>) => {
    if (drag.current?.id === e.pointerId) drag.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
  };

  return { start, move, end, cancel };
}
