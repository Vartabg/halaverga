'use client';

import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import { createPilotPadReader, NEUTRAL_PILOT_PAD, samePadAxes, type PilotPadAxes } from '@/game/pilotPad';

type Controls = {
  onAxes: (axes: PilotPadAxes) => void;
  onConfirm: () => void;
  onStrike: () => void;
  onPause: () => void;
  onShieldChange?: (held: boolean) => void;
  onActiveChange?: (active: boolean) => void;
  onConnectionChange?: (connected: boolean) => void;
};

const isPilotPad = (pad: Gamepad | null): pad is Gamepad => Boolean(pad?.connected && pad.mapping === 'standard');

export function usePilotPad(controls: Controls) {
  const current = useRef(controls);
  useLayoutEffect(() => { current.current = controls; }, [controls]);
  const resetReader = useRef<() => void>(() => {});
  const reset = useCallback(() => resetReader.current(), []);

  useEffect(() => {
    if (typeof navigator.getGamepads !== 'function') return;
    const reader = createPilotPadReader();
    let selected: Pick<Gamepad, 'index' | 'id'> | undefined;
    let axes = NEUTRAL_PILOT_PAD, shield = false, engaged = false, revision = 0, frame = 0;
    let focused = document.hasFocus();

    function applyAxes(next: PilotPadAxes) {
      if (samePadAxes(axes, next)) return;
      axes = next;
      current.current.onAxes(next);
    }
    function applyShield(held: boolean) {
      if (held === shield) return;
      shield = held;
      current.current.onShieldChange?.(held);
    }
    function disarm() {
      revision++;
      reader.reset();
      applyAxes(NEUTRAL_PILOT_PAD);
      applyShield(false);
    }
    resetReader.current = disarm;

    function select(pad?: Gamepad) {
      if (pad?.index === selected?.index && pad?.id === selected?.id) return;
      selected = pad && { index: pad.index, id: pad.id };
      disarm();
      current.current.onConnectionChange?.(Boolean(pad));
      if (!engaged) return;
      engaged = false;
      current.current.onActiveChange?.(false);
    }
    function readPads(): (Gamepad | null)[] {
      try { return Array.from(navigator.getGamepads()); }
      catch { return []; }
    }
    function tick() {
      frame = 0;
      if (!focused || document.hidden) return;
      const pads = readPads().filter(isPilotPad);
      const pad = pads.find(p => p.index === selected?.index && p.id === selected.id) ?? pads[0];
      select(pad);
      if (!pad) return;
      frame = requestAnimationFrame(tick);
      const sample = reader.sample(pad);
      if (!sample) return;

      if (!engaged && (sample.axes !== NEUTRAL_PILOT_PAD || sample.confirm || sample.strike || sample.pause || sample.shield)) {
        engaged = true;
        current.current.onActiveChange?.(true);
      }
      if (sample.pause) {
        disarm();
        current.current.onPause();
        return;
      }
      const before = revision;
      if (sample.confirm) current.current.onConfirm();
      // A confirmation can change overlays and disarm this sample.
      if (before !== revision) return;
      applyAxes(sample.axes);
      applyShield(sample.shield);
      if (before === revision && sample.strike) current.current.onStrike();
    }
    function wake() {
      if (!frame && focused && !document.hidden) frame = requestAnimationFrame(tick);
    }
    function suspend() {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      disarm();
    }
    function focus() { focused = true; wake(); }
    function blur() { focused = false; suspend(); }
    function visibility() { if (document.hidden) suspend(); else wake(); }
    function disconnect(event: GamepadEvent) {
      if (event.gamepad?.index === selected?.index) select();
      wake();
    }
    window.addEventListener('gamepadconnected', wake);
    window.addEventListener('gamepaddisconnected', disconnect);
    window.addEventListener('focus', focus);
    window.addEventListener('blur', blur);
    document.addEventListener('visibilitychange', visibility);
    wake();
    return () => {
      suspend();
      window.removeEventListener('gamepadconnected', wake);
      window.removeEventListener('gamepaddisconnected', disconnect);
      window.removeEventListener('focus', focus);
      window.removeEventListener('blur', blur);
      document.removeEventListener('visibilitychange', visibility);
      resetReader.current = () => {};
    };
  }, []);

  return { reset };
}
