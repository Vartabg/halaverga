import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { HEAT, createShooter, pressFire } from '../src/game/combat';
import { advanceAssist, createAssistMemory } from '../src/game/aimAssist';
import {
  CURSOR_STEER, CURSOR_WAKE_PX, cancelCursorFire, cursorAim, cursorSteer, endCursorFire,
  isCursorAimEnv, leaveCursorWindow, moveCursorPointer, noteRawPointer, recenterCursorAim,
  resetCursorAim, startCursorFire, syncCursorRay,
} from '../src/game/cursorAim';
import { aimed, resetAimed, shotDirOf } from '../src/game/gesture/aimedShot';
import { aimFacing, labFacing } from '../src/game/gesture/aimFacing';
import { gesture } from '../src/game/gesture/bus';
import { pointAt, createAimFrame, aimFrameFrom } from '../src/game/gesture/screenRay';
import { advanceWeapon } from '../src/game/weapon';

const RECT = { left: 0, top: 0, width: 1280, height: 720 };

function setupShooter() {
  const s = createShooter();
  s.aim.valid = true;
  s.aim.origin = { x: 0, y: 10, z: 0 };
  s.aim.dir = { x: 0, y: 0, z: -1 };
  s.aim.right = { x: 1, y: 0, z: 0 };
  s.aim.up = { x: 0, y: 1, z: 0 };
  s.aim.fov = 65;
  syncCursorRay(s, RECT, true);
  return s;
}

describe('cursorAim overhaul', () => {
  beforeEach(() => {
    resetAimed();
    resetCursorAim();
    gesture.scheme = 'off';
    gesture.facing = 0;
  });

  it('activates only for desktop standard free-cursor mode with shooter on', () => {
    const base = { started: true, paused: false, shooter: true, controlLab: 'standard', desktopMode: 'trackpad', trackpadSteering: 'free' };
    expect(isCursorAimEnv(base, false)).toBe(true);
    expect(isCursorAimEnv(base, true)).toBe(false);
    expect(isCursorAimEnv({ ...base, paused: true }, false)).toBe(false);
    expect(isCursorAimEnv({ ...base, shooter: false }, false)).toBe(false);
    expect(isCursorAimEnv({ ...base, trackpadSteering: 'captured' }, false)).toBe(false);
    expect(isCursorAimEnv({ ...base, desktopMode: 'mouse' }, false)).toBe(false);
    expect(isCursorAimEnv({ ...base, controlLab: 'draw' }, false)).toBe(false);
  });

  it('cursorSteer respects radial deadzone, signs (+right, +up), and caps', () => {
    expect(cursorSteer(640, 360, 1280, 720)).toEqual({ turn: 0, pitch: 0 });
    expect(cursorSteer(640 + 60, 360 - 30, 1280, 720)).toEqual({ turn: 0, pitch: 0 });
    expect(cursorSteer(1280, 360, 1280, 720).turn).toBeCloseTo(CURSOR_STEER.yawScale, 4);
    expect(cursorSteer(0, 360, 1280, 720).turn).toBeCloseTo(-CURSOR_STEER.yawScale, 4);
    expect(cursorSteer(640, 0, 1280, 720).pitch).toBeCloseTo(CURSOR_STEER.pitchScale, 4);
    expect(cursorSteer(640, 720, 1280, 720).pitch).toBeCloseTo(-CURSOR_STEER.pitchScale, 4);
  });

  it('unprojects exact floating-point cursor coords into shotDirOf for both LMB and KeyC without Gesture Lab aimedShot', () => {
    const s = setupShooter();
    expect(moveCursorPointer(320.5, 180.25, s, false)).toBe(true);
    expect(cursorAim.x).toBe(320.5);
    expect(cursorAim.y).toBe(180.25);
    expect(aimed.active).toBe(false);
    const hoverDir = { ...shotDirOf(s) };
    expect(hoverDir.x).toBeLessThan(-0.3);
    expect(hoverDir.y).toBeGreaterThan(0.2);

    // Pressing KeyC shoots through the exact visible cursor reticle
    pressFire(s, 'keys');
    expect(shotDirOf(s)).toEqual(hoverDir);

    // LMB uses native 'click' fireSource (not 'gesture')
    startCursorFire(960.25, 540.75, s);
    expect(s.input.fireSource).toBe('click');
    expect(aimed.active).toBe(false);
    expect(shotDirOf(s).x).toBeGreaterThan(0.3);
    expect(shotDirOf(s).y).toBeLessThan(-0.2);
  });

  it('fires 1 shot on single-frame LMB click and supports active-vent on click during overheat', () => {
    const s = setupShooter();
    startCursorFire(320, 360, s);
    endCursorFire(s);
    expect(cursorAim.firing).toBe(false);
    expect(s.input.fire).toBe(false);
    expect(advanceWeapon(s.weapon, s.input.fire, s.input.pressSerial, 1 / 60)).toBe(1);
    expect(advanceWeapon(s.weapon, s.input.fire, s.input.pressSerial, 1 / 60)).toBe(0);

    // Overheated weapon in vent window: clicking LMB active-vents cleanly
    s.weapon.lock = HEAT.lock;
    s.weapon.lockT = HEAT.ventAt;
    s.weapon.heat = HEAT.max;
    startCursorFire(320, 360, s);
    advanceWeapon(s.weapon, s.input.fire, s.input.pressSerial, 0);
    expect(s.weapon.justVented).toBe(true);
    expect(s.weapon.lock).toBe(0);
    cancelCursorFire(s);
    expect(s.input.fire).toBe(false);
  });

  it('advanceAssist acquires off-center drones under the cursor ray and ignores empty center (no 28 px touch snap)', () => {
    const s = setupShooter();
    const f = aimFrameFrom(s.aim, RECT, 0, createAimFrame());
    s.drones.count = 1;
    s.targets[0].alive = true;
    s.targets[0].los = true;
    pointAt(f, 360, 260, 40, s.targets[0].c);
    const mem = createAssistMemory();

    // Centered: off-center drone at (360, 260) is not acquired
    advanceAssist(s, mem, s.aim.origin, shotDirOf(s), s.aim.fov, 1, 1 / 60);
    expect(s.aim.acquired).toBe(false);

    // Hovering directly on (360, 260): acquires cleanly
    moveCursorPointer(360, 260, s, false);
    advanceAssist(s, mem, s.aim.origin, shotDirOf(s), s.aim.fov, 1, 1 / 60);
    expect(s.aim.acquired).toBe(true);
    expect(s.aim.target).toBe(0);

    // Aiming 24 px away at 50 m (outside mouse/trackpad magnet cone): does NOT hijack shotDirOf like touch tapBlast
    pointAt(f, 360, 260, 50, s.targets[0].c);
    moveCursorPointer(384, 260, s, false);
    const before = { ...shotDirOf(s) };
    startCursorFire(384, 260, s);
    expect(shotDirOf(s)).toEqual(before);
    endCursorFire(s);
  });

  it('recenterCursorAim restores center aim, ignores <= 3 px jitter, and wakes on >= 4 px move or click', () => {
    const s = setupShooter();
    moveCursorPointer(360, 290, s, false);
    expect(cursorAim.active).toBe(true);

    recenterCursorAim();
    expect(cursorAim.active).toBe(false);
    expect(shotDirOf(s)).toEqual(s.aim.dir);

    // Small desk/trackball bump under CURSOR_WAKE_PX stays centered
    expect(moveCursorPointer(360 + CURSOR_WAKE_PX - 1, 290, s, false)).toBe(false);
    expect(cursorAim.active).toBe(false);
    expect(shotDirOf(s)).toEqual(s.aim.dir);

    // Real pointer movement wakes cursor mode
    expect(moveCursorPointer(360 + CURSOR_WAKE_PX + 2, 290, s, false)).toBe(true);
    expect(cursorAim.active).toBe(true);
    expect(shotDirOf(s).x).toBeLessThan(-0.2);

    // Hovering UI chrome or leaving window does not overwrite cursor coords
    const savedX = cursorAim.x, savedY = cursorAim.y;
    expect(moveCursorPointer(1200, 30, s, true)).toBe(false);
    expect(cursorAim.overChrome).toBe(true);
    expect(cursorAim.x).toBe(savedX);
    expect(cursorAim.y).toBe(savedY);

    leaveCursorWindow();
    expect(cursorAim.outside).toBe(true);

    // Stationary compatibility move after noteRawPointer + recenter stays centered
    noteRawPointer(180, 580);
    recenterCursorAim();
    expect(moveCursorPointer(180, 580, s, false)).toBe(false);
    expect(cursorAim.active).toBe(false);
  });

  it('aimFacing and labFacing engage only while firing or ADSing in cursor mode', () => {
    const s = setupShooter();
    const head = { x: 0, y: 10, z: -2 };
    const out = { yaw: 0, pitch: 0 };
    moveCursorPointer(320, 180, s, false);
    syncCursorRay(s, RECT, true);
    expect(cursorAim.engaged).toBe(false);
    expect(labFacing()).toBe(0);
    expect(aimFacing(s, head, 0, 0, out)).toEqual({ yaw: 0, pitch: 0 });

    s.aim.blend = 1;
    syncCursorRay(s, RECT, true);
    expect(cursorAim.engaged).toBe(true);
    expect(labFacing()).toBe(2);
    aimFacing(s, head, 0, 0, out);
    expect(Math.abs(out.yaw)).toBeGreaterThan(0.2);
    expect(out.pitch).toBeGreaterThan(0.1);
  });

  it('keeps all touched src/ modules within the 200-line cap', () => {
    const files = [
      'src/game/cursorAim.ts',
      'src/game/gesture/aimedShot.ts',
      'src/game/gesture/aimFacing.ts',
      'src/game/shooterStep.ts',
      'src/game/Shooter.tsx',
      'src/game/FlightPresentation.tsx',
      'src/world/Scene.tsx',
      'src/world/GestureTrack.tsx',
      'src/ui/ShooterHud.tsx',
      'src/ui/trackpadWindow.ts',
      'src/ui/useTrackpad.ts',
      'src/ui/TrackpadSettings.tsx',
    ];
    for (const f of files) {
      const lines = readFileSync(resolve(process.cwd(), f), 'utf8').trimEnd().split('\n').length;
      expect(lines, `${f} has ${lines} lines`).toBeLessThanOrEqual(200);
    }
  });
});
