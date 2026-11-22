import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CONTROLS_VERSION, PERSISTED_KEYS, hydrateGame, overrideShooter, persistGame, useGame, type PersistedKey } from '../src/game/store';
import { START } from '../src/game/motion';

const saved: Record<string, string> = {}, STORAGE = 'halaverga-flight-v1';

const NON_DEFAULT: Record<PersistedKey, unknown> = {
  checkpoint: { x: 30, y: 61.415, z: -38 }, camera: 'first', quality: 'low', reduced: true, muted: false, discovered: true,
  lookSensitivity: 1.7, heroPoses: false, shooter: false, aimAssist: 1.5, controlsVersion: CONTROLS_VERSION + 1, autoFire: false,
  touchLook: 1.6, touchAim: .7, lookAccel: false, edgeRest: false, invertY: true, flipSides: true,
  controlSize: 1.15, controlOpacity: .5, flyWhereILook: true, homeTipSeen: true,
};

const DEFAULTS: Record<PersistedKey, unknown> = {
  checkpoint: START, camera: 'third', quality: 'high', reduced: false, muted: true, discovered: false,
  lookSensitivity: 1, heroPoses: true, shooter: true, aimAssist: 1, controlsVersion: CONTROLS_VERSION, autoFire: true,
  touchLook: 1, touchAim: 1, lookAccel: true, edgeRest: true, invertY: false, flipSides: false,
  controlSize: 1, controlOpacity: .85, flyWhereILook: false, homeTipSeen: false,
};

const expectAll = (table: Record<PersistedKey, unknown>) => {
  const s = useGame.getState();
  for (const key of PERSISTED_KEYS) expect([key, s[key]]).toEqual([key, table[key]]);
};

beforeEach(() => {
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => saved[key] ?? null,
    setItem: (key: string, value: string) => { saved[key] = value; },
    removeItem: (key: string) => { delete saved[key]; },
  });
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  useGame.setState(DEFAULTS as never);
});

afterEach(() => {
  useGame.setState({ shooter: true });
  persistGame();
  vi.unstubAllGlobals();
  Object.keys(saved).forEach(key => delete saved[key]);
});

describe('persistence (v7 Option-A schema)', () => {
  it('writes exactly the authoritative v7 persisted key list', () => {
    persistGame();
    expect(Object.keys(JSON.parse(saved[STORAGE])).sort()).toEqual([...PERSISTED_KEYS].sort());
    expect(CONTROLS_VERSION).toBe(7);
  });

  it('covers every persisted key in both tables and moves every key off its default', () => {
    expect(Object.keys(NON_DEFAULT).sort()).toEqual([...PERSISTED_KEYS].sort());
    for (const key of PERSISTED_KEYS) expect([key, NON_DEFAULT[key]]).not.toEqual([key, DEFAULTS[key]]);
  });

  it('round-trips a full settings state through persist and hydrate', () => {
    useGame.setState(NON_DEFAULT as never);
    persistGame();
    useGame.setState(DEFAULTS as never);
    expectAll(DEFAULTS);
    hydrateGame();
    expectAll(NON_DEFAULT);
  });

  it('restores persisted keys while ignoring runtime-only and retired v1–v6 keys', () => {
    useGame.setState({ started: true, paused: false, panel: false, journal: false, message: 'live', nearGround: true, leavePrompt: true, zoomNote: true });
    saved[STORAGE] = JSON.stringify({
      ...NON_DEFAULT,
      started: false, paused: true, ready: true, panel: true, journal: true, message: 'poison',
      flying: true, nearGround: false, leavePrompt: false, zoomNote: false,
      // Legacy removed keys from pre-reset versions must be silently ignored and never re-written.
      controlLab: 'brush', trackpadSteering: 'flow', desktopMode: 'trackpad', touchScheme: 'classic',
      tapControls: true, cruiseSpeed: 22, aimButton: false, aimToggle: true, hintProgress: { touch: 2 },
      sustainedEdges: false, reverseScroll: true, flowIntroSeen: true, voteOpen: true, controlsOpen: true,
    });
    hydrateGame();
    expectAll(NON_DEFAULT);
    const s = useGame.getState();
    expect([s.started, s.paused, s.ready, s.panel, s.journal, s.message, s.flying, s.nearGround, s.leavePrompt, s.zoomNote])
      .toEqual([true, false, false, false, false, 'live', false, true, true, true]);
    persistGame();
    const written = JSON.parse(saved[STORAGE]);
    for (const removed of ['controlLab', 'trackpadSteering', 'desktopMode', 'touchScheme', 'tapControls', 'cruiseSpeed', 'voteOpen', 'controlsOpen', 'started', 'paused']) {
      expect(written).not.toHaveProperty(removed);
    }
  });

  it('upgrades controlsVersion below 7 to 7 while preserving valid user preferences', () => {
    for (const version of [undefined, 1, 3, 5, 6, 7, 9]) {
      saved[STORAGE] = JSON.stringify({ controlsVersion: version, camera: 'first', lookSensitivity: 1.5 });
      hydrateGame();
      const s = useGame.getState();
      expect(s.controlsVersion).toBe(typeof version === 'number' && version > CONTROLS_VERSION ? version : CONTROLS_VERSION);
      expect(s.camera).toBe('first');
      expect(s.lookSensitivity).toBe(1.5);
    }
  });

  it('clamps numeric settings and rejects invalid types', () => {
    const table: [PersistedKey, unknown, unknown][] = [
      ['lookSensitivity', 9, 2], ['lookSensitivity', .1, .5], ['lookSensitivity', 'x', 1], ['lookSensitivity', NaN, 1],
      ['aimAssist', 9, 1.5], ['aimAssist', -1, 0], ['aimAssist', 'x', 1], ['aimAssist', null, 1],
      ['touchLook', 9, 2], ['touchLook', .1, .5], ['touchLook', 'x', 1], ['touchLook', NaN, 1],
      ['touchAim', 3, 1.5], ['touchAim', 0, .5], ['touchAim', null, 1],
      ['controlSize', 2, 1.2], ['controlSize', .2, .85], ['controlSize', '1.1', 1],
      ['controlOpacity', 5, 1], ['controlOpacity', 0, .4], ['controlOpacity', [], .85],
      ['shooter', 'no', true], ['autoFire', 'no', true], ['autoFire', false, false],
      ['lookAccel', 'no', true], ['edgeRest', 0, true], ['invertY', 1, false], ['flipSides', 'true', false],
      ['flyWhereILook', 0, false], ['homeTipSeen', {}, false],
    ];
    for (const [key, raw, want] of table) {
      saved[STORAGE] = JSON.stringify({ [key]: raw });
      hydrateGame();
      expect([key, raw, useGame.getState()[key]]).toEqual([key, raw, want]);
    }
  });

  it('overrideShooter pins the session override without overwriting saved preference until player changes it', () => {
    saved[STORAGE] = JSON.stringify({ shooter: true });
    hydrateGame();
    expect(useGame.getState().shooter).toBe(true);
    overrideShooter(false);
    persistGame();
    expect(useGame.getState().shooter).toBe(false);
    expect(JSON.parse(saved[STORAGE]).shooter).toBe(true);
    // Changing shooter explicitly releases the pin and persists the new choice.
    useGame.setState({ shooter: true }); persistGame();
    expect(JSON.parse(saved[STORAGE]).shooter).toBe(true);
    useGame.setState({ shooter: false }); persistGame();
    expect(JSON.parse(saved[STORAGE]).shooter).toBe(false);
    overrideShooter(true); persistGame();
    expect(JSON.parse(saved[STORAGE]).shooter).toBe(false);
  });
});
