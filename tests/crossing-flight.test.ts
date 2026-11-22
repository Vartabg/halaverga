import { describe, expect, it } from 'vitest';
import { Mesh, MeshBasicMaterial, Raycaster } from 'three';
import { BLADE, BODY, axisGap } from '../src/game/bladeReach';
import type { Vec } from '../src/game/motion';
import { ARCH, archSection } from '../src/world/archData';
import { ARRIVAL, PASS_BOUNDS, clearApproach } from '../src/crossing/course';
import { createCrossing, launchCrossing, stepCrossing, type Crossing, type CrossingInput } from '../src/crossing/flight';
import { makePassGround } from '../src/crossing/passGeometry';
import { passGroundAt } from '../src/crossing/passGround';

const idle = (): CrossingInput => ({
  forward: 0, strafe: 0, vertical: 0, yawDelta: 0, pitchDelta: 0, yawRate: 0, pitchRate: 0, boost: false, strike: false,
});
const input = (patch: Partial<CrossingInput> = {}): CrossingInput => ({ ...idle(), ...patch });
const distance = (a: Vec, b: Vec) => Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);

function launched() {
  const s = createCrossing();
  launchCrossing(s);
  return s;
}

function advance(s: Crossing, seconds: number, patch: Partial<CrossingInput>, hz: number) {
  const frames = Math.round(seconds * hz);
  for (let frame = 0; frame < frames; frame++) stepCrossing(s, input(patch), 1 / hz);
}

/** Pilot helper: smoothly aims yaw/pitch at a 3D target and flies forward, like mouse + WASD. */
function steerToward(s: Crossing, target: Vec, dt: number, boost = true): CrossingInput {
  const dx = target.x - s.player.x, dy = target.y - s.player.y, dz = target.z - s.player.z;
  const flat = Math.hypot(dx, dz);
  const wantYaw = Math.atan2(-dx, -dz);
  const wantPitch = Math.atan2(dy, Math.max(0.01, flat));
  let diffYaw = wantYaw - s.yaw;
  while (diffYaw > Math.PI) diffYaw -= Math.PI * 2;
  while (diffYaw < -Math.PI) diffYaw += Math.PI * 2;
  const maxTurn = 4 * dt;
  const yawDelta = Math.max(-maxTurn, Math.min(maxTurn, diffYaw));
  const pitchDelta = Math.max(-maxTurn, Math.min(maxTurn, wantPitch - s.pitch));
  return input({ forward: 1, boost, yawDelta, pitchDelta });
}

describe('crossing Option-A 360° flight', () => {
  it('starts in steady hover instead of auto-gliding forward, and rotates 360° freely', () => {
    const s = launched();
    const startPos = { ...s.player };
    advance(s, 1, {}, 60);
    expect(Math.hypot(s.player.x - startPos.x, s.player.z - startPos.z)).toBeLessThan(0.01);
    expect(Math.hypot(s.velocity.x, s.velocity.z)).toBe(0);

    // Turning full 360° via mouse delta and arrow rate works without snapping back to yaw = 0.
    stepCrossing(s, input({ yawDelta: Math.PI / 2, pitchDelta: 0.3 }), 1 / 60);
    expect(s.yaw).toBeCloseTo(Math.PI / 2, 5);
    expect(s.pitch).toBeCloseTo(0.24, 5);
    advance(s, 1, { yawRate: Math.PI, pitchRate: -4 }, 60);
    expect(s.yaw).toBeCloseTo(Math.PI * 1.5, 2);
    expect(s.pitch).toBeCloseTo(-1.25, 5); // pitch clamped cleanly
  });

  it('lets the Watcher reach the travelers when the pilot hovers passively until arrival', () => {
    for (const hz of [30, 120]) {
      const s = launched();
      let closest = Infinity;
      for (let frame = 0; frame < Math.round(ARRIVAL * hz); frame++) {
        stepCrossing(s, input({ strike: true }), 1 / hz);
        closest = Math.min(closest, distance(s.player, s.watcher));
      }
      expect(s.phase).toBe('late');
      expect(s.elapsed).toBeCloseTo(ARRIVAL, 6);
      expect(s.watcher.x).toBeCloseTo(24);
      expect(closest).toBeGreaterThan(20);
      advance(s, 4, {}, hz);
      expect(s.after).toBeGreaterThan(3.9);
      launchCrossing(s);
      expect(s).toEqual(launched());
    }
  });

  it.each([30, 120])('allows intercepting the Watcher via free 360° flight at %i Hz and finishes sword contact', hz => {
    const s = launched();
    let struck = false;
    for (let frame = 0; frame < Math.round(ARRIVAL * hz); frame++) {
      const cmd = steerToward(s, s.watcher, 1 / hz, true);
      if (s.inReach) { cmd.strike = true; struck = true; }
      stepCrossing(s, cmd, 1 / hz);
      if (struck) break;
    }
    expect(struck).toBe(true);
    expect(s.phase).toBe('strike');
    for (let frame = 0; frame < hz && s.phase === 'strike'; frame++) stepCrossing(s, idle(), 1 / hz);
    expect(s.phase).toBe('safe');
    const dx = s.player.x - s.watcher.x, dy = s.player.y + BLADE.chest - s.watcher.y - BODY.lesser.y, dz = s.player.z - s.watcher.z;
    expect(axisGap(dx, dy, dz, dx, dy, dz, BODY.lesser.half)).toBeLessThanOrEqual(BLADE.reach + BODY.lesser.radius);
    const struckAt = { ...s.watcher };
    advance(s, 1, {}, hz);
    expect(s.watcher.x).toBeLessThan(struckAt.x - 6);
    expect(s.watcher.y).toBeGreaterThan(struckAt.y + 5);
  });

  it('supports high-ridge interception after waiting, and works from any approach angle (360°)', () => {
    const s = launched();
    // Wait briefly in hover, then turn right and intercept over the east ridge (~7–9.5 s).
    advance(s, 3.2, {}, 60);
    let struck = false;
    for (let frame = 0; frame < Math.round((ARRIVAL - 3.2) * 60); frame++) {
      const cmd = steerToward(s, s.watcher, 1 / 60, true);
      if (s.inReach && s.player.x > 5) { cmd.strike = true; struck = true; }
      stepCrossing(s, cmd, 1 / 60);
      if (struck) break;
    }
    expect(struck).toBe(true);
    expect(s.phase).toBe('strike');
    advance(s, 0.8, {}, 60);
    expect(s.phase).toBe('safe');
  });

  it('matches the same physical pose at two display rates and keeps vectors live across retry', () => {
    const a = launched(), b = launched(), player = a.player;
    for (const [s, hz] of [[a, 30], [b, 120]] as const) {
      advance(s, 1.5, { forward: 1, yawRate: 0.4, vertical: -0.3, boost: true }, hz);
      advance(s, 1.0, { forward: 1, strafe: -0.5 }, hz);
    }
    expect(a.player.x).toBeCloseTo(b.player.x, 5);
    expect(a.player.y).toBeCloseTo(b.player.y, 5);
    expect(a.player.z).toBeCloseTo(b.player.z, 5);
    expect(a.yaw).toBeCloseTo(b.yaw, 5);
    launchCrossing(a);
    expect(a.player).toBe(player);
    expect(a.player).not.toEqual(b.player);
  });

  it('clamps free 360° flight inside PASS_BOUNDS', () => {
    const s = launched();
    // Fly due south (yaw = PI) past maxZ and high past ceiling.
    stepCrossing(s, input({ yawDelta: Math.PI }), 1 / 60);
    advance(s, 5, { forward: 1, vertical: 1, boost: true }, 60);
    expect(s.player.z).toBeLessThanOrEqual(PASS_BOUNDS.maxZ + 1e-6);
    expect(s.player.y).toBeLessThanOrEqual(PASS_BOUNDS.ceiling + 1e-6);
    expect(s.player.x).toBeGreaterThanOrEqual(PASS_BOUNDS.minX - 1e-6);
    expect(s.player.x).toBeLessThanOrEqual(PASS_BOUNDS.maxX + 1e-6);
  });

  it('uses both the arch opening and the mountain relief for sight', () => {
    const across = (y: number, z0: number, z1: number) =>
      clearApproach({ x: 0, y, z: z0 }, { x: 0, y, z: z1 }, Math.abs(z1 - z0));
    expect(across(11.6, 7, -9)).toBe(false);
    expect(across(5, 7, -9)).toBe(true);
    expect(across(18, 7, -9)).toBe(true);
    expect(across(14, 41, 89)).toBe(false);
  });

  it('keeps a held dive above the dry ground, the promontory and the cloven rock', () => {
    for (const yawOffset of [-0.35, 0, 0.35]) {
      const s = launched();
      stepCrossing(s, input({ yawDelta: yawOffset }), 1 / 120);
      let floorGap = Infinity, archGap = Infinity;
      for (let frame = 0; frame < Math.round(ARRIVAL * 120); frame++) {
        stepCrossing(s, input({ forward: 1, vertical: -1, boost: true }), 1 / 120);
        const { x, y, z } = s.player;
        floorGap = Math.min(floorGap, y - passGroundAt(x, z));
        if (x < ARCH.x0 || x > ARCH.x1 || Math.abs(z - ARCH.z) > 8) continue;
        const rock = archSection((x - ARCH.x0) / (ARCH.x1 - ARCH.x0));
        archGap = Math.min(archGap, Math.hypot((y - rock.cy) / (rock.ry + 1.3), (z - rock.cz) / (rock.rz + 1.3)));
      }
      expect(floorGap).toBeGreaterThan(2);
      if (archGap < Infinity) expect(archGap).toBeGreaterThan(1);
    }
  });

  it('clears the visible triangles when diving off the shoulder', () => {
    const mesh = new Mesh(makePassGround(), new MeshBasicMaterial()), ray = new Raycaster(), s = launched();
    stepCrossing(s, input({ yawDelta: -0.15 }), 1 / 120);
    ray.ray.direction.set(0, -1, 0);
    let nearest = Infinity, measured = 0;
    for (let frame = 0; frame < Math.round(ARRIVAL * 120); frame++) {
      stepCrossing(s, input({ forward: 1, vertical: -1, boost: true }), 1 / 120);
      const { x, y, z } = s.player;
      if (x < 5 || x > 25 || z > 75 || z < -45 || frame % 3 !== 0) continue;
      ray.ray.origin.set(x, 150, z);
      const hit = ray.intersectObject(mesh, false)[0];
      if (hit) { measured++; nearest = Math.min(nearest, y - hit.point.y); }
    }
    mesh.geometry.dispose(); mesh.material.dispose();
    expect(measured).toBeGreaterThan(10);
    expect(nearest).toBeGreaterThan(1.5);
  });
});
