import { create } from 'zustand';
import { START, validCheckpoint, type Vec } from './motion';
import type { LimitCue } from './limitCue';

export type CameraMode = 'third' | 'first';
/** 7: Unified Option-A controls (3rd-person pointer-lock look + WASD on desktop, twin-stick on touch). */
export const CONTROLS_VERSION = 7;

type GameState = {
  started: boolean; paused: boolean; ready: boolean; panel: boolean; journal: boolean; battleModal: boolean;
  camera: CameraMode; quality: 'high' | 'low'; reduced: boolean; muted: boolean;
  heroPoses: boolean; lookSensitivity: number;
  shooter: boolean; aimAssist: number; controlsVersion: number; autoFire: boolean;
  touchLook: number; touchAim: number; lookAccel: boolean; edgeRest: boolean;
  invertY: boolean; flipSides: boolean; controlSize: number; controlOpacity: number;
  flyWhereILook: boolean; homeTipSeen: boolean;
  nearGround: boolean; leavePrompt: boolean; zoomNote: boolean; descendBlocked: boolean;
  flying: boolean; landing: boolean; canLand: boolean; nearTerminal: boolean;
  limitCue: LimitCue; limitHint: string; clearanceActive: boolean; inputEpoch: number;
  checkpoint: Vec; discovered: boolean; message: string;
  set: (patch: Partial<Omit<GameState, 'set'>>) => void;
};

export const useGame = create<GameState>((set) => ({
  started: false, paused: true, ready: false, panel: false, journal: false, battleModal: false,
  camera: 'third', quality: 'high', reduced: false, muted: true,
  heroPoses: true, lookSensitivity: 1,
  shooter: true, aimAssist: 1, controlsVersion: CONTROLS_VERSION, autoFire: true,
  touchLook: 1, touchAim: 1, lookAccel: true, edgeRest: true,
  invertY: false, flipSides: false, controlSize: 1, controlOpacity: .85,
  flyWhereILook: false, homeTipSeen: false,
  nearGround: false, leavePrompt: false, zoomNote: false, descendBlocked: false,
  flying: false, landing: false, canLand: false, nearTerminal: false,
  limitCue: '', limitHint: '', clearanceActive: false, inputEpoch: 0,
  checkpoint: START, discovered: false, message: '', set,
}));

const STORAGE = 'halaverga-flight-v1';
export const PERSISTED_KEYS = [
  'checkpoint', 'camera', 'quality', 'reduced', 'muted', 'discovered',
  'lookSensitivity', 'heroPoses', 'shooter', 'aimAssist', 'controlsVersion', 'autoFire',
  'touchLook', 'touchAim', 'lookAccel', 'edgeRest', 'invertY', 'flipSides',
  'controlSize', 'controlOpacity', 'flyWhereILook', 'homeTipSeen',
] as const;

export const TOUCH_RANGES = { touchLook: [.5, 2, 1], touchAim: [.5, 1.5, 1], controlSize: [.85, 1.2, 1], controlOpacity: [.4, 1, .85] } as const;
const ranged = (v: unknown, [lo, hi, fallback]: readonly [number, number, number]) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : fallback;
const strict = (v: unknown, fallback: boolean) => typeof v === 'boolean' ? v : fallback;
export type PersistedKey = typeof PERSISTED_KEYS[number];

export function hydrateGame() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE) || '{}');
    const version = typeof saved.controlsVersion === 'number' && Number.isFinite(saved.controlsVersion) ? saved.controlsVersion : 0;
    useGame.setState({
      checkpoint: validCheckpoint(saved.checkpoint) ? saved.checkpoint : START,
      camera: saved.camera === 'first' ? 'first' : 'third',
      quality: saved.quality === 'low' ? 'low' : 'high',
      reduced: typeof saved.reduced === 'boolean' ? saved.reduced : matchMedia('(prefers-reduced-motion: reduce)').matches,
      muted: saved.muted !== false,
      discovered: saved.discovered === true,
      heroPoses: saved.heroPoses !== false,
      lookSensitivity: typeof saved.lookSensitivity === 'number' && Number.isFinite(saved.lookSensitivity) ? Math.max(.5, Math.min(2, saved.lookSensitivity)) : 1,
      shooter: saved.shooter !== false,
      aimAssist: typeof saved.aimAssist === 'number' && Number.isFinite(saved.aimAssist) ? Math.max(0, Math.min(1.5, saved.aimAssist)) : 1,
      controlsVersion: Math.max(CONTROLS_VERSION, version),
      autoFire: saved.autoFire !== false,
      touchLook: ranged(saved.touchLook, TOUCH_RANGES.touchLook),
      touchAim: ranged(saved.touchAim, TOUCH_RANGES.touchAim),
      lookAccel: strict(saved.lookAccel, true),
      edgeRest: strict(saved.edgeRest, true),
      invertY: strict(saved.invertY, false),
      flipSides: strict(saved.flipSides, false),
      controlSize: ranged(saved.controlSize, TOUCH_RANGES.controlSize),
      controlOpacity: ranged(saved.controlOpacity, TOUCH_RANGES.controlOpacity),
      flyWhereILook: strict(saved.flyWhereILook, false),
      homeTipSeen: strict(saved.homeTipSeen, false),
    });
  } catch {
    useGame.setState({ reduced: matchMedia('(prefers-reduced-motion: reduce)').matches });
  }
}

const pins: Record<string, { session: unknown; saved: unknown }> = {};
export function overrideShooter(on: boolean) {
  const state = useGame.getState();
  (pins.shooter ??= { session: on, saved: state.shooter }).session = on;
  useGame.setState({ shooter: on });
}

export function persistGame() {
  try {
    const state = useGame.getState() as Record<string, unknown>;
    const saved: Record<string, unknown> = {};
    for (const key of PERSISTED_KEYS) saved[key] = state[key];
    for (const key in pins) if (state[key] === pins[key].session) saved[key] = pins[key].saved; else delete pins[key];
    localStorage.setItem(STORAGE, JSON.stringify(saved));
  } catch { /* Private browsing may prohibit storage; play remains available. */ }
}
