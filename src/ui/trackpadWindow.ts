import { useEffect, type RefObject } from 'react';
import { look, runtime } from '@/game/runtime';
import { useGame } from '@/game/store';
import { deskEdge } from '@/game/thumbFlight';
import { exitKind } from '@/game/trackpadFlight';
import { recordGesture } from '@/game/gestureLog';
import { touchMode } from '@/game/pointerMode';
import { cancelCursorFire, cursorSteer, isCursorAimActive, moveCursorAim } from '@/game/cursorAim';
import { markAt } from './gesture/tapMark';
// Desktop free cursor while cruising (turn-360 spec 1.5): the cursor is tracked by window listeners, so the header and its buttons
// no longer count as leaving and a windowed browser keeps steering; over them it holds the heading still (onChrome). A side exit keeps the full edge turn (edgeTurn.ts holds it up to
// 6 s); a top or bottom exit flies straight after 1 s. A blur or a hidden page drops the edge turn and the cruise flies straight.
// In Cursor + blaster mode, the visible pointer also positions the reticle and shoots directly along the cursor ray while gently drifting flight.
type Point = { x: number; y: number };
const clamp = (v: number, hi: number) => Math.max(0, Math.min(hi, v));
const cruising = () => runtime.trackpad.active && !document.pointerLockElement && !touchMode();
/** The header (brand, lab bar, Field guide, settings, Pause) and any other control: the cursor is reaching for it, not steering. */
const CHROME = 'header, button, a, input, select, [role="radiogroup"], [role="dialog"], dialog';
const onChrome = (t: EventTarget | null) => t instanceof Element && !!t.closest(CHROME);
/** last/seen are shared with useTrackpad: last is the latest cursor point, seen false until a move seeds it (no jump on re-entry). */
export function useTrackpadWindow(last: RefObject<Point>, seen: RefObject<boolean>) {
  const started = useGame(s => s.started), paused = useGame(s => s.paused), shooter = useGame(s => s.shooter);
  const lab = useGame(s => s.controlLab), mode = useGame(s => s.desktopMode), steering = useGame(s => s.trackpadSteering);
  const cursorAim = !paused && started && shooter && lab === 'standard' && mode === 'trackpad' && steering === 'free';
  useEffect(() => {
    const html = document.documentElement;
    if (cursorAim) html.dataset.cursorAim = '';
    else { delete html.dataset.cursorAim; html.style.removeProperty('--lab-tap-x'); html.style.removeProperty('--lab-tap-y'); }
    return () => { delete html.dataset.cursorAim; html.style.removeProperty('--lab-tap-x'); html.style.removeProperty('--lab-tap-y'); };
  }, [cursorAim]);
  useEffect(() => {
    if (paused || mode !== 'trackpad' || steering === 'simple' || steering === 'flow') return;
    const tp = runtime.trackpad;
    const move = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      const x = clamp(e.clientX, innerWidth), y = clamp(e.clientY, innerHeight);
      if (isCursorAimActive(useGame.getState(), touchMode())) {
        markAt(x, y);
        moveCursorAim(x, y, performance.now(), runtime.shooter);
        if (!cruising()) return;
        if (onChrome(e.target)) { tp.edgeTurn = tp.edgePitch = 0; tp.edgeAge = 0; tp.outside = 0; tp.outsideAge = 0; seen.current = false; return; }
        const steer = cursorSteer(x, y, innerWidth, innerHeight);
        tp.edgeTurn = steer.turn; tp.edgePitch = steer.pitch;
        tp.edgeAge = 0; tp.outside = 0; tp.outsideAge = 0;
        seen.current = true; last.current.x = x; last.current.y = y;
        return;
      }
      if (!cruising()) return;
      // Review 2026-09-25: the lab bar and the header buttons sit inside the 72 px top pitch band, so reaching for them flipped the
      // view into the sky. Over any control the look and the edge turn and pitch freeze; back over the world, the next move re-seeds
      // (no jump). Keys 1-4 switch styles without moving the cursor at all.
      if (onChrome(e.target)) { tp.edgeTurn = tp.edgePitch = 0; tp.edgeAge = 0; tp.outside = 0; tp.outsideAge = 0; seen.current = false; return; }
      const p = last.current;
      if (seen.current) {
        const dx = x - p.x, dy = y - p.y;
        if (dx || dy) { look(dx, dy); recordGesture('steer', { deltaX: dx, deltaY: dy }); }
      }
      seen.current = true; p.x = x; p.y = y;
      tp.edgeTurn = deskEdge(x, innerWidth); tp.edgePitch = -deskEdge(y, innerHeight);
      tp.edgeAge = 0; tp.outside = 0; tp.outsideAge = 0;
    };
    const out = (e: PointerEvent) => {
      if (e.relatedTarget !== null || e.pointerType === 'touch') return;
      if (isCursorAimActive(useGame.getState(), touchMode())) {
        if (cruising()) { tp.edgeTurn = tp.edgePitch = 0; tp.outside = 0; tp.outsideAge = 0; seen.current = false; }
        return;
      }
      if (!cruising()) return;
      // The out event carries the exit point itself, which beats the last move after a fast flick off the side.
      const x = clamp(e.clientX, innerWidth), y = clamp(e.clientY, innerHeight);
      tp.outside = exitKind(x, y, innerWidth, innerHeight); tp.outsideAge = 0; seen.current = false;
      if (tp.outside === 1) { tp.edgeTurn = x < innerWidth / 2 ? -1 : 1; tp.edgePitch = 0; tp.edgeAge = 0; }
    };
    const calm = () => {
      cancelCursorFire(runtime.shooter);
      if (!runtime.trackpad.active) return;
      tp.outside = 0; tp.outsideAge = 0; tp.edgeTurn = tp.edgePitch = 0; seen.current = false;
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
