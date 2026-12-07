import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { createShooter } from '../src/game/combat';
import {
  CURSOR_STEER, cancelCursorFire, cursorState, cursorSteer, endCursorFire,
  isCursorAimActive, moveCursorAim, refreshCursorAim, resetCursorAim, startCursorFire,
} from '../src/game/cursorAim';
import { aimed, resetAimed, shotDirOf, trackAimed } from '../src/game/gesture/aimedShot';
import { labFacing } from '../src/game/gesture/aimFacing';
import { gesture } from '../src/game/gesture/bus';
import { aimFrameFrom, labAimFrame, resetTrack } from '../src/game/gesture/screenRay';

function setupShooter() {
  const s = createShooter();
  s.aim.valid = true;
  s.aim.origin = { x: 0, y: 10, z: 0 };
  s.aim.dir = { x: 0, y: 0, z: -1 };
  s.aim.right = { x: 1, y: 0, z: 0 };
  s.aim.up = { x: 0, y: 1, z: 0 };
  s.aim.fov = 65;
  aimFrameFrom(s.aim, { left: 0, top: 0, width: 1280, height: 720 }, 100, labAimFrame);
  return s;
}

describe('cursorAim', () => {
  beforeEach(() => {
    resetAimed();
    resetCursorAim();
    resetTrack();
    gesture.scheme = 'off';
    gesture.facing = 0;
  });

  it('activates only for desktop standard free-cursor mode with shooter on', () => {
    const base = { started: true, paused: false, shooter: true, controlLab: 'standard', desktopMode: 'trackpad', trackpadSteering: 'free' };
    expect(isCursorAimActive(base, false)).toBe(true);
    expect(isCursorAimActive(base, true)).toBe(false);
    expect(isCursorAimActive({ ...base, paused: true }, false)).toBe(false);
    expect(isCursorAimActive({ ...base, shooter: false }, false)).toBe(false);
    expect(isCursorAimActive({ ...base, trackpadSteering: 'captured' }, false)).toBe(false);
    expect(isCursorAimActive({ ...base, desktopMode: 'mouse' }, false)).toBe(false);
    expect(isCursorAimActive({ ...base, controlLab: 'draw' }, false)).toBe(false);
  });

  it('cursorSteer respects radial deadzone, signs (+right, +up), and caps', () => {
    expect(cursorSteer(640, 360, 1280, 720)).toEqual({ turn: 0, pitch: 0 });
    expect(cursorSteer(640 + 60, 360 - 30, 1280, 720)).toEqual({ turn: 0, pitch: 0 });

    const right = cursorSteer(1280, 360, 1280, 720);
    expect(right.turn).toBeCloseTo(CURSOR_STEER.yawScale, 4);
    expect(right.pitch).toBeCloseTo(0, 4);

    const left = cursorSteer(0, 360, 1280, 720);
    expect(left.turn).toBeCloseTo(-CURSOR_STEER.yawScale, 4);

    const top = cursorSteer(640, 0, 1280, 720);
    expect(top.pitch).toBeCloseTo(CURSOR_STEER.pitchScale, 4);
    expect(top.turn).toBeCloseTo(0, 4);

    const bottom = cursorSteer(640, 720, 1280, 720);
    expect(bottom.pitch).toBeCloseTo(-CURSOR_STEER.pitchScale, 4);
  });

  it('unprojects off-center cursor clicks into aimed shot direction and aims chest outside Gesture Lab', () => {
    const s = setupShooter();
    startCursorFire(320, 180, 110, s); // top-left quadrant
    expect(cursorState.firing).toBe(true);
    expect(aimed.active).toBe(true);
    expect(s.input.fireSource).toBe('gesture');
    const dir = shotDirOf(s);
    expect(dir.x).toBeLessThan(-0.3);
    expect(dir.y).toBeGreaterThan(0.2);
    expect(dir.z).toBeLessThan(0);
    expect(labFacing()).toBe(2);

    moveCursorAim(960, 540, 120, s); // bottom-right quadrant
    expect(shotDirOf(s).x).toBeGreaterThan(0.3);
    expect(shotDirOf(s).y).toBeLessThan(-0.2);
  });

  it('guarantees at least 1 shot on single-frame click and drops cleanly on cancel', () => {
    const s = setupShooter();
    startCursorFire(320, 360, 110, s);
    endCursorFire(s);
    expect(cursorState.firing).toBe(false);
    expect(aimed.n).toBe(1);
    expect(trackAimed(s)).toBe(true);
    s.weapon.shots += 1;
    expect(trackAimed(s)).toBe(false);
    expect(aimed.active).toBe(false);

    startCursorFire(320, 360, 130, s);
    cancelCursorFire(s);
    expect(cursorState.firing).toBe(false);
    expect(aimed.n).toBe(0);
    expect(trackAimed(s)).toBe(false);
  });

  it('does not re-trigger aimed fire while weapon is overheated (lock > 0)', () => {
    const s = setupShooter();
    s.weapon.lock = 0.8;
    startCursorFire(320, 360, 110, s);
    expect(aimed.active).toBe(false);
    refreshCursorAim(120, s, true);
    expect(aimed.active).toBe(false);
  });

  it('keeps all touched src/ modules within the 200-line cap', () => {
    const files = [
      'src/game/cursorAim.ts',
      'src/game/gesture/aimFacing.ts',
      'src/world/Scene.tsx',
      'src/world/GestureTrack.tsx',
      'src/ui/trackpadWindow.ts',
      'src/ui/useTrackpad.ts',
      'src/ui/trackpadPill.ts',
      'src/game/controlTypes.ts',
      'src/ui/TrackpadSettings.tsx',
    ];
    for (const f of files) {
      const lines = readFileSync(resolve(process.cwd(), f), 'utf8').trimEnd().split('\n').length;
      expect(lines, `${f} has ${lines} lines`).toBeLessThanOrEqual(200);
    }
  });
});
