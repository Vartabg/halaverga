import { useEffect, type RefObject } from 'react';
import { look, runtime } from '@/game/runtime';
import { useGame } from '@/game/store';
import { deskEdge } from '@/game/thumbFlight';
import { exitKind } from '@/game/trackpadFlight';
import { recordGesture } from '@/game/gestureLog';
import { touchMode } from '@/game/pointerMode';
import {
  cancelCursorFire, cursorAim, cursorSteer, isCursorAimEnv,
  leaveCursorWindow, moveCursorPointer, noteRawPointer, recenterCursorAim,
} from '@/game/cursorAim';
// Desktop free cursor while cruising (turn-360 spec 1.5): window listeners track the pointer so header buttons hold the heading
// still (onChrome). In Cursor + blaster mode, the visible pointer drives the single unified reticle and aim ray while gently
// drifting cruise flight; Arrow keys (or Begin/Resume) cleanly recenter to (50%, 50%) for pure keyboard play.
type Point = { x: number; y: number };
const clamp = (v: number, hi: number) => Math.max(0, Math.min(hi, v));
const cruising = () => runtime.trackpad.active && !document.pointerLockElement && !touchMode();
/** The header (brand, lab bar, Field guide, settings, Pause) and any other control: the cursor is reaching for it, not steering. */
const CHROME = 'header, button, a, input, select, [role="radiogroup"], [role="dialog"], dialog';
const onChrome = (t: EventTarget | null) => t instanceof Element && !!t.closest(CHROME);
const ARROWS = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']);

/** last/seen are shared with useTrackpad: last is the latest cursor point, seen false until a move seeds it (no jump on re-entry). */
export function useTrackpadWindow(last: RefObject<Point>, seen: RefObject<boolean>) {
  const started = useGame(s => s.started), paused = useGame(s => s.paused), shooter = useGame(s => s.shooter);
  const lab = useGame(s => s.controlLab), mode = useGame(s => s.desktopMode), steering = useGame(s => s.trackpadSteering);
  const cursorEnv = !paused && started && shooter && lab === 'standard' && mode === 'trackpad' && steering === 'free';
  useEffect(() => {
    recenterCursorAim();
    if (!paused) return;
    const seed = (e: PointerEvent) => { if (e.pointerType !== 'touch') noteRawPointer(e.clientX, e.clientY); };
    addEventListener('pointerdown', seed, { capture: true, passive: true });
    return () => removeEventListener('pointerdown', seed, { capture: true });
  }, [cursorEnv, paused]);
  useEffect(() => {
    if (paused || mode !== 'trackpad' || steering === 'simple' || steering === 'flow') return;
    const tp = runtime.trackpad;
    const move = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      const x = clamp(e.clientX, innerWidth), y = clamp(e.clientY, innerHeight);
      if (isCursorAimEnv(useGame.getState(), touchMode()) && !document.pointerLockElement) {
        const chrome = onChrome(e.target);
        const active = moveCursorPointer(x, y, runtime.shooter, chrome);
        if (!cruising()) return;
        if (chrome || !active) {
          tp.edgeTurn = tp.edgePitch = 0; tp.edgeAge = 0; tp.outside = 0; tp.outsideAge = 0; seen.current = false; return;
        }
        const steer = cursorSteer(x, y, innerWidth, innerHeight);
        tp.edgeTurn = steer.turn; tp.edgePitch = steer.pitch;
        tp.edgeAge = 0; tp.outside = 0; tp.outsideAge = 0;
        seen.current = true; last.current.x = x; last.current.y = y;
        return;
      }
      if (!cruising()) return;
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
    const keydown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (/^(INPUT|SELECT|TEXTAREA)$/.test((e.target as HTMLElement | null)?.tagName ?? '')) return;
      if (!isCursorAimEnv(useGame.getState(), touchMode()) || document.pointerLockElement) return;
      if (ARROWS.has(e.code)) {
        recenterCursorAim();
        tp.edgeTurn = tp.edgePitch = 0; tp.edgeAge = 0; tp.outside = 0; tp.outsideAge = 0;
      } else if ((e.code === 'KeyC' || e.code === 'KeyQ') && (cursorAim.overChrome || cursorAim.outside)) {
        recenterCursorAim();
      }
    };
    const out = (e: PointerEvent) => {
      if (e.relatedTarget !== null || e.pointerType === 'touch') return;
      if (isCursorAimEnv(useGame.getState(), touchMode()) && !document.pointerLockElement) {
        leaveCursorWindow();
        if (cruising()) { tp.edgeTurn = tp.edgePitch = 0; tp.outside = 0; tp.outsideAge = 0; seen.current = false; }
        return;
      }
      if (!cruising()) return;
      const x = clamp(e.clientX, innerWidth), y = clamp(e.clientY, innerHeight);
      tp.outside = exitKind(x, y, innerWidth, innerHeight); tp.outsideAge = 0; seen.current = false;
      if (tp.outside === 1) { tp.edgeTurn = x < innerWidth / 2 ? -1 : 1; tp.edgePitch = 0; tp.edgeAge = 0; }
    };
    const calm = () => {
      cancelCursorFire(runtime.shooter); recenterCursorAim();
      if (!runtime.trackpad.active) return;
      tp.outside = 0; tp.outsideAge = 0; tp.edgeTurn = tp.edgePitch = 0; seen.current = false;
    };
    const blur = () => calm();
    const visible = () => { if (document.visibilityState === 'hidden') calm(); };
    addEventListener('pointermove', move); addEventListener('pointerout', out);
    addEventListener('keydown', keydown); addEventListener('blur', blur);
    document.addEventListener('visibilitychange', visible);
    return () => {
      cancelCursorFire(runtime.shooter); recenterCursorAim();
      removeEventListener('pointermove', move); removeEventListener('pointerout', out);
      removeEventListener('keydown', keydown); removeEventListener('blur', blur);
      document.removeEventListener('visibilitychange', visible);
    };
  }, [paused, mode, steering, last, seen]);
}
