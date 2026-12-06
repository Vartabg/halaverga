import { useCallback, useEffect } from 'react';
import { COMMAND, requestCommand, SHIELD } from '@/game/commands';
import { NEUTRAL_PILOT_PAD } from '@/game/pilotPad';
import { runtime } from '@/game/runtime';
import { useGame } from '@/game/store';
import { unlockBlasterAudio } from './audioUnlock';
import { pause } from './useInput';
import { usePilotPad } from './usePilotPad';

type MountainState = ReturnType<typeof useGame.getState>;
const covered = (g: MountainState) => g.panel || g.journal || g.controlsOpen || g.voteOpen || g.leavePrompt;
const HAND_KEYS = new Set(['Space', 'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyR', 'KeyF', 'KeyV', 'KeyC', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']);

export default function MountainPilotPad({ ready, onResume, onActiveChange }: {
  ready: boolean;
  onResume: () => void;
  onActiveChange: (active: boolean) => void;
}) {
  const activeDevice = useCallback((active: boolean) => {
    if (runtime.pad.active === active) return;
    runtime.pad.active = active; onActiveChange(active);
  }, [onActiveChange]);
  const { reset } = usePilotPad({
    onActiveChange: activeDevice,
    onAxes: axes => {
      const g = useGame.getState();
      if (g.paused || covered(g)) Object.assign(runtime.pad, NEUTRAL_PILOT_PAD);
      else {
        Object.assign(runtime.pad, axes);
        if (axes.forward || axes.horizontal || axes.vertical || axes.turn || axes.look) activeDevice(true);
      }
    },
    onConfirm: () => {
      const g = useGame.getState();
      if (covered(g)) return;
      activeDevice(true);
      if (g.paused) { if (ready) onResume(); }
      else runtime.lift = true;
    },
    onStrike: () => {
      const g = useGame.getState();
      if (g.paused || covered(g) || !g.shooter) return;
      activeDevice(true);
      runtime.shooter.input.lookSource = 'trackpad';
      unlockBlasterAudio();
      requestCommand(runtime.shooter, COMMAND.context);
    },
    onShieldChange: held => {
      const g = useGame.getState(), input = runtime.shooter.input;
      if (held && !g.paused && !covered(g) && g.shooter) { activeDevice(true); input.shield |= SHIELD.pad; }
      else input.shield &= ~SHIELD.pad;
    },
    onPause: () => {
      const g = useGame.getState();
      if (covered(g) || g.paused) return;
      activeDevice(true); pause();
    },
  });
  useEffect(() => {
    let epoch = runtime.touchEpoch;
    return useGame.subscribe((state, previous) => {
      const interrupted = epoch !== runtime.touchEpoch || state.inputEpoch !== previous.inputEpoch
        || state.paused !== previous.paused || covered(state) !== covered(previous);
      epoch = runtime.touchEpoch;
      if (interrupted) reset();
    });
  }, [reset]);
  useEffect(() => {
    // Keep the pause card stable between pointerdown and the user's click on a menu action.
    const handInput = () => { const g = useGame.getState(); if (!g.paused && !covered(g)) activeDevice(false); };
    const key = (e: KeyboardEvent) => { if (!e.repeat && HAND_KEYS.has(e.code)) handInput(); };
    const pointer = handInput;
    window.addEventListener('keydown', key); window.addEventListener('pointerdown', pointer);
    return () => {
      window.removeEventListener('keydown', key); window.removeEventListener('pointerdown', pointer);
      activeDevice(false);
    };
  }, [activeDevice]);
  return null;
}
