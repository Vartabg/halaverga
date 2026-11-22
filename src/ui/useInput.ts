import { useEffect } from 'react';
import { clearInput, look, runtime, releaseHeldInput, releaseKeys, exitOwnPointerLock, unlockExpected } from '@/game/runtime';
import { flightFeel } from '@/game/flightFeel';
import { persistGame, useGame } from '@/game/store';
import { touchMode } from '@/game/pointerMode';
import { isOrientationFlip, isPlaying, orientationOf } from './playLifecycle';

export function pause() {
  clearInput(true);
  useGame.setState({ paused: true, landing: false });
  if (document.pointerLockElement) document.exitPointerLock();
}

export function resume() {
  clearInput(true);
  runtime.skipSample = true;
  useGame.setState({ started: true, paused: false, panel: false, journal: false, message: '', leavePrompt: false });
}

export function pointerLockChanged() {
  if (document.pointerLockElement) return;
  const g = useGame.getState();
  if (g.started && !g.paused) {
    if (unlockExpected()) clearInput();
    else pause();
  }
}

const MOVE_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyC', 'Space', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']);

export function useInput() {
  useEffect(() => {
    const keydown = (e: KeyboardEvent) => {
      const state = useGame.getState();
      if (e.code === 'Escape' && !e.repeat) {
        if (state.started && !state.paused && !state.panel && !state.journal) pause();
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const tag = (e.target as HTMLElement | null)?.tagName ?? '';
      if (state.paused || /^(INPUT|SELECT|TEXTAREA)$/.test(tag)) return;

      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
        e.preventDefault();
        runtime.surge = true;
        return;
      }
      if (e.code === 'KeyB' && !e.repeat) {
        e.preventDefault();
        clearInput();
        flightFeel.brake = true;
        flightFeel.serial++;
        return;
      }
      if (e.code === 'KeyE' && !e.repeat && state.nearTerminal) {
        e.preventDefault();
        pause();
        useGame.setState({ journal: true });
        return;
      }
      if (e.code === 'Space' && tag !== 'BUTTON') {
        e.preventDefault();
        if (!state.flying && !e.repeat) runtime.lift = true;
        else runtime.keys.add('Space');
        return;
      }
      if (MOVE_KEYS.has(e.code)) {
        e.preventDefault();
        runtime.keys.add(e.code);
      }
    };

    const keyup = (e: KeyboardEvent) => {
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
        runtime.surge = false;
        return;
      }
      runtime.keys.delete(e.code);
    };

    const mouse = (e: MouseEvent) => {
      if (document.pointerLockElement && !useGame.getState().paused) {
        look(e.movementX, e.movementY, useGame.getState().lookSensitivity);
      }
    };

    const blur = () => {
      if (!touchMode()) pause();
      else if (isPlaying(useGame.getState())) releaseKeys();
    };
    const liveGame = () => { const g = useGame.getState(); return g.started && !g.paused; };
    const hidden = () => { if (document.hidden && liveGame()) pause(); };
    const pagehide = () => { if (liveGame()) pause(); if (useGame.getState().started) persistGame(); };
    const pageshow = (e: PageTransitionEvent) => { if (e.persisted && liveGame()) pause(); };
    const layoutOrientation = () => orientationOf(document.documentElement.clientWidth || innerWidth, document.documentElement.clientHeight || innerHeight);
    let orientation = layoutOrientation();
    const resized = () => {
      const next = layoutOrientation(), flipped = isOrientationFlip(orientation, next);
      orientation = next;
      if (touchMode()) { if (flipped) releaseHeldInput(); return; }
      clearInput(true); exitOwnPointerLock(); useGame.setState(s => ({ landing: false, inputEpoch: s.inputEpoch + 1 }));
    };

    window.addEventListener('keydown', keydown);
    window.addEventListener('keyup', keyup);
    window.addEventListener('mousemove', mouse);
    window.addEventListener('blur', blur);
    window.addEventListener('resize', resized);
    window.addEventListener('pagehide', pagehide);
    window.addEventListener('pageshow', pageshow);
    document.addEventListener('visibilitychange', hidden);
    document.addEventListener('pointerlockchange', pointerLockChanged);
    window.screen.orientation?.addEventListener('change', resized);
    return () => {
      window.removeEventListener('keydown', keydown);
      window.removeEventListener('keyup', keyup);
      window.removeEventListener('mousemove', mouse);
      window.removeEventListener('blur', blur);
      window.removeEventListener('resize', resized);
      window.removeEventListener('pagehide', pagehide);
      window.removeEventListener('pageshow', pageshow);
      document.removeEventListener('visibilitychange', hidden);
      document.removeEventListener('pointerlockchange', pointerLockChanged);
      window.screen.orientation?.removeEventListener('change', resized);
      clearInput(true);
    };
  }, []);
}
