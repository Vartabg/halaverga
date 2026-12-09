import { useCallback, useEffect, useRef, type PointerEvent as ReactPointerEvent, type RefObject } from 'react';
import { brakeFlow, look, runtime, startTrackpad, stopTrackpad } from '@/game/runtime';
import { toggleCapturedCruise, wheelThrottle } from '@/game/capturedCruise';
import { cancelCursorFire, isCursorAimEnv } from '@/game/cursorAim';
import { ScrollStroke } from '@/game/trackpadFlight';
import { useGame } from '@/game/store';
import { useCruiseCapture } from './useCruiseCapture';
import { useFlowTrackpad } from './useFlowTrackpad';
import { useSimpleTrackpad } from './useSimpleTrackpad';
import { recordGesture } from '@/game/gestureLog';
import { touchMode } from '@/game/pointerMode';
import { tapShot } from '@/game/combat';
import { unlockBlasterAudio } from './audioUnlock';
import { HOVER, hoverFires } from './hoverPress';
import { useTrackpadWindow } from './trackpadWindow';
import { updateCursorButtons, type CursorPress } from './cursorButtons';
type Press = { id: number; x: number; y: number; dragged: boolean; stoppedFlight: boolean; fire: boolean };
type Live = ReturnType<typeof useGame.getState>;
const hoverEnv = (g: Live) => ({ shooter: g.shooter, started: g.started, paused: g.paused, desktopMode: g.desktopMode, steering: g.trackpadSteering, touch: touchMode() });
const captureError = () => useGame.setState({ message: 'Mouse capture is unavailable. Choose Trackpad in Flight settings to continue.' });
const cursorStillLive = (held: CursorPress) => held.epoch === runtime.touchEpoch
  && !document.pointerLockElement && isCursorAimEnv(useGame.getState(), touchMode());
export function useTrackpad(surface: RefObject<HTMLDivElement | null>) {
  // seen: last holds the real cursor position (false after the pointer leaves or play resumes, so the first move only seeds it).
  const press = useRef<Press | null>(null), last = useRef({ x: 0, y: 0 }), seen = useRef(false);
  const cursor = useRef<CursorPress | null>(null);
  const stroke = useRef(new ScrollStroke()), capture = useCruiseCapture(surface);
  // While cruising the window listeners own the cursor (steering, edges, exits); the surface handlers below handle press/fire/RMB.
  useTrackpadWindow(last, seen);
  const flow = useFlowTrackpad(surface, capture);
  const simple = useSimpleTrackpad(surface, capture);
  const isFlow = () => useGame.getState().desktopMode === 'trackpad' && useGame.getState().trackpadSteering === 'flow';
  const isSimple = () => useGame.getState().desktopMode === 'trackpad' && useGame.getState().trackpadSteering === 'simple';
  const cancelCapture = capture.cancel;
  const paused = useGame(s => s.paused);
  const dropPress = useCallback(() => { press.current = null; }, []);
  const dropCursor = useCallback(() => {
    const held = cursor.current;
    cursor.current = null;
    cancelCursorFire(runtime.shooter);
    if (held && surface.current?.hasPointerCapture(held.id)) surface.current.releasePointerCapture(held.id);
  }, [surface]);
  const halt = useCallback(() => { dropCursor(); dropPress(); stroke.current.stop(performance.now()); cancelCapture(); stopTrackpad(); }, [cancelCapture, dropCursor, dropPress]);
  useEffect(() => {
    const element = surface.current; if (!element) return;
    // A state marker for tests and debugging: true while a click on the scene fires. The cursor stays visible (as at 7945430).
    const mark = (g: Live) => { const v = String(hoverFires(hoverEnv(g), g.trackpadFlying)); if (element.dataset.hoverFire !== v) element.dataset.hoverFire = v; };
    mark(useGame.getState());
    if (paused) { cancelCursorFire(runtime.shooter); return; }
    stroke.current.stop(performance.now()); seen.current = false;
    const unsubscribe = useGame.subscribe((state, previous) => {
      mark(state);
      if (cursor.current && (!isCursorAimEnv(state, touchMode()) || cursor.current.epoch !== runtime.touchEpoch)) dropCursor();
      if (state.paused || (previous.trackpadFlying && !state.trackpadFlying)) {
        // A keyboard brake cancels a pending right-click toggle. A held left button keeps firing.
        if (cursor.current) cursor.current.right = null;
        dropPress(); stroke.current.stop(performance.now());
      } else if (!state.shooter && press.current?.fire) dropPress();
    });
    // Finish a scene-owned gesture even when the browser releases capture between buttons.
    const followCursor = (e: PointerEvent) => {
      const held = cursor.current;
      if (!held || held.id !== e.pointerId) return;
      if (!cursorStillLive(held) || e.type === 'pointercancel' || (e.type === 'pointermove' && !e.buttons)) {
        dropCursor(); return;
      }
      updateCursorButtons(held, e);
      if (!e.buttons) dropCursor();
      else if (!element.hasPointerCapture(held.id)) element.setPointerCapture(held.id);
    };
    const leaveWindow = (e: PointerEvent) => { if (!e.relatedTarget && cursor.current?.id === e.pointerId) dropCursor(); };
    window.addEventListener('pointermove', followCursor, true);
    window.addEventListener('pointerup', followCursor, true);
    window.addEventListener('pointercancel', followCursor, true);
    window.addEventListener('pointerout', leaveWindow, true);
    const wheel = (e: WheelEvent) => {
      const g = useGame.getState();
      if (g.paused || g.desktopMode !== 'trackpad') return;
      if (['flow', 'simple'].includes(g.trackpadSteering)) return;
      if (e.ctrlKey || e.metaKey) { recordGesture('zoom'); halt(); return; }
      if (e.cancelable) e.preventDefault();
      if (g.trackpadSteering === 'captured' || (g.trackpadSteering === 'free' && g.shooter)) {
        const next = wheelThrottle(runtime.trackpad.throttle, e, innerHeight, g.reverseScroll);
        if (runtime.trackpad.active || runtime.trackpad.capture === 'engaged') runtime.trackpad.throttle = next;
      } else {
        const next = stroke.current.apply(runtime.trackpad.throttle, e, performance.now(), innerHeight, g.reverseScroll);
        if (runtime.trackpad.active) runtime.trackpad.throttle = next;
      }
      recordGesture('wheel', e);
    };
    // Desktop only, decided when the event fires: iPhone Safari fires gesturestart for any second finger (two-thumb play).
    const zoom = () => { if (touchMode()) return; if (['flow', 'simple'].includes(useGame.getState().trackpadSteering)) brakeFlow(); halt(); };
    const error = () => { if (useGame.getState().desktopMode === 'mouse') captureError(); };
    const contextmenu = (e: MouseEvent) => { if (isCursorAimEnv(useGame.getState(), touchMode())) e.preventDefault(); };
    element.addEventListener('wheel', wheel, { passive: false });
    element.addEventListener('gesturestart', zoom);
    element.addEventListener('contextmenu', contextmenu);
    document.addEventListener('pointerlockerror', error);
    return () => {
      unsubscribe();
      window.removeEventListener('pointermove', followCursor, true);
      window.removeEventListener('pointerup', followCursor, true);
      window.removeEventListener('pointercancel', followCursor, true);
      window.removeEventListener('pointerout', leaveWindow, true);
      element.removeEventListener('wheel', wheel); element.removeEventListener('gesturestart', zoom);
      element.removeEventListener('contextmenu', contextmenu);
      document.removeEventListener('pointerlockerror', error);
      dropCursor(); stopTrackpad(); dropPress();
    };
  }, [surface, paused, halt, dropCursor, dropPress]);
  const start = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (isSimple()) { simple.start(e); return; }
    if (isFlow()) { flow.start(e); return; }
    const g = useGame.getState();
    if (e.button === 2 && !e.ctrlKey && !e.metaKey && !g.paused && g.desktopMode === 'trackpad' && g.trackpadSteering === 'captured' && document.pointerLockElement === e.currentTarget) {
      e.preventDefault();
      const cruising = toggleCapturedCruise();
      recordGesture(cruising ? 'press' : 'brake');
      return;
    }
    if (isCursorAimEnv(g, touchMode()) && !document.pointerLockElement) {
      if (cursor.current || e.ctrlKey || e.metaKey || (e.button !== 0 && e.button !== 2)) return;
      cursor.current = { id: e.pointerId, buttons: 0, epoch: runtime.touchEpoch, partialRelease: false, right: null };
      e.currentTarget.setPointerCapture(e.pointerId);
      updateCursorButtons(cursor.current, e.nativeEvent);
      return;
    }
    if (e.button !== 0 || e.ctrlKey || e.metaKey || g.paused) return;
    if (useGame.getState().desktopMode === 'mouse') {
      if (!document.pointerLockElement) {
        const canvas = document.querySelector('canvas');
        if (!canvas?.requestPointerLock) captureError();
        else { try { canvas.requestPointerLock()?.catch(captureError); } catch { captureError(); } }
      }
      return;
    }
    if (document.pointerLockElement === e.currentTarget) { recordGesture('brake'); halt(); return; }
    const stoppedFlight = runtime.trackpad.active;
    recordGesture(stoppedFlight ? 'brake' : 'press');
    stroke.current.stop(performance.now());
    stopTrackpad(); dropPress();
    const fire = !stoppedFlight && hoverFires(hoverEnv(useGame.getState()), false);
    press.current = { id: e.pointerId, x: e.clientX, y: e.clientY, dragged: false, stoppedFlight, fire };
    if (fire) unlockBlasterAudio();
    last.current = { x: e.clientX, y: e.clientY }; seen.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (cursor.current?.id === e.pointerId) return;
    if (isSimple()) { simple.move(e); return; }
    if (isFlow()) { flow.move(e); return; }
    if (useGame.getState().desktopMode !== 'trackpad' || useGame.getState().paused) return;
    if (document.pointerLockElement === e.currentTarget) return;
    const p = press.current;
    if (runtime.trackpad.active) return; // the window listener steers the cruise (trackpadWindow.ts)
    if (!seen.current) { seen.current = true; last.current = { x: e.clientX, y: e.clientY }; }
    if (!p) { last.current = { x: e.clientX, y: e.clientY }; return; }
    if (e.clientX < 0 || e.clientY < 0 || e.clientX > innerWidth || e.clientY > innerHeight) { halt(); return; }
    if (!p.dragged && Math.hypot(e.clientX - p.x, e.clientY - p.y) >= HOVER.dragPx) { p.dragged = true; p.fire = false; }
    if (p.dragged) look(e.clientX - last.current.x, e.clientY - last.current.y);
    recordGesture('steer', { deltaX: e.clientX - last.current.x, deltaY: e.clientY - last.current.y });
    last.current = { x: e.clientX, y: e.clientY };
  };
  const end = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (isSimple()) { simple.end(e); return; }
    if (isFlow()) { flow.end(e); return; }
    const p = press.current; if (!p || p.id !== e.pointerId) return;
    press.current = null;
    if (p.fire) { if (!useGame.getState().paused && useGame.getState().shooter) tapShot(runtime.shooter); }
    else if (!p.dragged && !p.stoppedFlight && !useGame.getState().paused && useGame.getState().desktopMode === 'trackpad') {
      if (useGame.getState().trackpadSteering === 'captured') capture.request(); else startTrackpad();
    }
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
  };
  const leave = () => {
    if (isCursorAimEnv(useGame.getState(), touchMode())) { if (!cursor.current) seen.current = false; return; }
    if (runtime.trackpad.active && !press.current) return;
    seen.current = false; if (!document.pointerLockElement && !isFlow() && !isSimple()) halt();
  };
  return { start, move, end, leave,
    cancel: () => { if (isSimple()) simple.cancel(); else if (isFlow()) flow.cancel(); else halt(); },
    lostCapture: (e: ReactPointerEvent<HTMLDivElement>) => {
      if (isSimple()) simple.lostCapture();
      else if (isFlow()) flow.lostCapture();
      else if (cursor.current?.id === e.pointerId) {
        const held = cursor.current;
        // Chromium can release capture after the first button of a chord comes up.
        if (held.partialRelease && e.buttons === held.buttons && cursorStillLive(held)) {
          held.partialRelease = false;
        } else dropCursor();
      } else if (press.current?.id === e.pointerId) halt();
    } };
}
