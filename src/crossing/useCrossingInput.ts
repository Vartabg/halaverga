import { useCallback, useLayoutEffect, useRef, type PointerEvent } from 'react';
import { NEUTRAL_PILOT_PAD, type PilotPadAxes } from '@/game/pilotPad';
import type { CrossingInput } from './flight';

const movement = {
  forward: ['KeyW', 'KeyS'], horizontal: ['KeyD', 'KeyA'], vertical: ['KeyR', 'KeyF'],
  turn: ['ArrowRight', 'ArrowLeft'], look: ['ArrowUp', 'ArrowDown'],
} as const;
const steerKeys = new Set<string>(Object.values(movement).flat());
const clamp = (n: number) => Math.max(-1, Math.min(1, n));

type Drag = {
  pointer: number; element: HTMLDivElement; x: number; y: number; turn: number; look: number;
};

function dragAxis(offset: number, travel: number) {
  const strength = Math.max(0, Math.min(1, (Math.abs(offset) - 6) / (travel - 6)));
  return Math.sign(offset) * strength ** 1.45;
}

export function useCrossingInput(input: CrossingInput, active: boolean, canStrike: () => boolean) {
  const keys = useRef(new Set<string>());
  const drag = useRef<Drag | null>(null);
  const pad = useRef(NEUTRAL_PILOT_PAD);

  const steer = useCallback(() => {
    const axis = ([positive, negative]: readonly [string, string]) =>
      Number(keys.current.has(positive)) - Number(keys.current.has(negative));
    input.forward = clamp(axis(movement.forward) + pad.current.forward + Number(drag.current !== null));
    input.horizontal = clamp(axis(movement.horizontal) + pad.current.horizontal);
    input.vertical = clamp(axis(movement.vertical) + pad.current.vertical);
    input.turn = clamp(axis(movement.turn) + pad.current.turn + (drag.current?.turn ?? 0));
    input.look = clamp(axis(movement.look) + pad.current.look + (drag.current?.look ?? 0));
  }, [input]);

  const clear = useCallback(() => {
    keys.current.clear();
    pad.current = NEUTRAL_PILOT_PAD;
    const held = drag.current;
    drag.current = null;
    if (held?.element.hasPointerCapture(held.pointer)) held.element.releasePointerCapture(held.pointer);
    input.strike = false;
    steer();
  }, [input, steer]);

  const setPad = (axes: PilotPadAxes) => {
    if (!active) return;
    pad.current = axes;
    steer();
  };
  const strike = useCallback(() => {
    if (active && canStrike()) input.strike = true;
  }, [active, canStrike, input]);

  useLayoutEffect(() => {
    if (!active) return;
    const down = (event: KeyboardEvent) => {
      if (event.altKey || event.metaKey || event.ctrlKey) return;
      if (event.code === 'Space' && event.target instanceof Element && event.target.closest('button, a')) return;
      if (event.code === 'Space' || event.code === 'KeyC') {
        event.preventDefault();
        if (!event.repeat) strike();
      } else if (steerKeys.has(event.code)) {
        event.preventDefault();
        if (!event.repeat) { keys.current.add(event.code); steer(); }
      }
    };
    const up = (event: KeyboardEvent) => {
      if (keys.current.delete(event.code)) { event.preventDefault(); steer(); }
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); clear(); };
  }, [active, clear, steer, strike]);

  function onPointerDown(e: PointerEvent<HTMLDivElement>) {
    if (!active || drag.current || e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { pointer: e.pointerId, element: e.currentTarget, x: e.clientX, y: e.clientY, turn: 0, look: 0 };
    steer();
  }
  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    const held = drag.current;
    if (held?.pointer !== e.pointerId) return;
    const travel = Math.min(104, Math.max(56, e.currentTarget.clientWidth * .15));
    held.turn = dragAxis(e.clientX - held.x, travel);
    held.look = dragAxis(held.y - e.clientY, travel);
    steer();
  }
  function release(e: PointerEvent<HTMLDivElement>) {
    if (drag.current?.pointer !== e.pointerId) return;
    drag.current = null;
    steer();
  }
  return {
    clear, setPad, strike,
    surface: {
      onPointerDown, onPointerMove, onPointerUp: release, onPointerCancel: release, onLostPointerCapture: release,
    },
  };
}
