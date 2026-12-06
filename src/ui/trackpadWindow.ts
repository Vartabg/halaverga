import { useEffect, type RefObject } from 'react';
import { clearCursorEdges, cursorSteers, look, runtime } from '@/game/runtime';
import { useGame } from '@/game/store';
import { deskEdge } from '@/game/thumbFlight';
import { recordGesture } from '@/game/gestureLog';
type Point = { x: number; y: number };
const clamp = (v: number, hi: number) => Math.max(0, Math.min(hi, v));
const steeringNow = () => !document.pointerLockElement && cursorSteers(useGame.getState());
/** The header (its Controls, Vote and Pause buttons) and any other control: the cursor is reaching for it, not steering. */
const CHROME = 'header, button, a, input, select, [role="radiogroup"], [role="dialog"], dialog';
const onChrome = (t: EventTarget | null) => t instanceof Element && !!t.closest(CHROME);
/** last/seen are shared with useTrackpad: last is the latest cursor point, seen false until a move seeds it (no jump on re-entry). */
export function useTrackpadWindow(last: RefObject<Point>, seen: RefObject<boolean>) {
  const paused = useGame(s => s.paused), mode = useGame(s => s.desktopMode), steering = useGame(s => s.trackpadSteering);
  useEffect(() => {
    if (paused || mode !== 'trackpad' || steering !== 'free') return;
    const tp = runtime.trackpad;
    const calm = () => { clearCursorEdges(); seen.current = false; };
    const move = (e: PointerEvent) => {
      if (!steeringNow() || e.pointerType === 'touch') return;
      // Reaching for a control or leaving the viewport stops steering. The first move back seeds the pointer position.
      if (onChrome(e.target) || e.clientX < 0 || e.clientX > innerWidth || e.clientY < 0 || e.clientY > innerHeight) { calm(); return; }
      const x = clamp(e.clientX, innerWidth), y = clamp(e.clientY, innerHeight), p = last.current;
      if (seen.current) {
        const dx = x - p.x, dy = y - p.y;
        if (dx || dy) { look(dx, dy); recordGesture('steer', { deltaX: dx, deltaY: dy }); }
      }
      seen.current = true; p.x = x; p.y = y;
      tp.edgeTurn = deskEdge(x, innerWidth); tp.edgePitch = -deskEdge(y, innerHeight);
      tp.edgeAge = 0; tp.outside = 0; tp.outsideAge = 0;
    };
    const out = (e: PointerEvent) => {
      if (steeringNow() && e.relatedTarget === null && e.pointerType !== 'touch') calm();
    };
    const blur = () => calm();
    const visible = () => { if (document.visibilityState === 'hidden') calm(); };
    addEventListener('pointermove', move); addEventListener('pointerout', out); addEventListener('blur', blur);
    document.addEventListener('visibilitychange', visible);
    return () => {
      removeEventListener('pointermove', move); removeEventListener('pointerout', out); removeEventListener('blur', blur);
      document.removeEventListener('visibilitychange', visible);
    };
  }, [paused, mode, steering, last, seen]);
}
