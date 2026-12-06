import { describe, expect, it } from 'vitest';
import { Mesh, MeshBasicMaterial, Raycaster } from 'three';
import { BLADE, BODY, axisGap } from '../src/game/bladeReach';
import type { Vec } from '../src/game/motion';
import { ARCH, archSection } from '../src/world/archData';
import { ARRIVAL, clearApproach } from '../src/crossing/course';
import { createCrossing, idleCrossingInput, launchCrossing, stepCrossing, type Crossing, type CrossingInput } from '../src/crossing/flight';
import { makePassGround } from '../src/crossing/passGeometry';
import { passGroundAt } from '../src/crossing/passGround';

const idle = idleCrossingInput();
const straight = { ...idle, forward: 1 };
const leftDive = { ...straight, horizontal: -1, vertical: -1 };
const right = { ...straight, horizontal: 1 };
const routes = [
  { name: 'low', steer: (t: number) => t < 1.75 ? leftDive : straight, press: 4.65 },
  { name: 'high', steer: (t: number) => t < 1.8 ? right : straight, press: 7.15 },
];
const distance = (a: Vec, b: Vec) => Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
function launched() {
  const s = createCrossing();
  launchCrossing(s);
  return s;
}
function advance(s: Crossing, seconds: number, input: CrossingInput, hz: number) {
  for (let frame = 0; frame < Math.round(seconds * hz); frame++) stepCrossing(s, input, 1 / hz);
}

describe.each([30, 120])('crossing flight at %i Hz', hz => {
  it.each(routes)('has a continuous $name opening the pilot can see and act on', route => {
    const s = launched();
    let consecutive = 0, longest = 0;
    for (let frame = 0; frame < Math.round((ARRIVAL + 2) * hz); frame++) {
      stepCrossing(s, route.steer(frame / hz), 1 / hz);
      consecutive = s.inReach ? consecutive + 1 / hz : 0;
      longest = Math.max(longest, consecutive);
      if (s.inReach && route.name === 'low') {
        expect(s.player.x).toBeLessThan(-15);
        expect(s.player.y).toBeLessThan(21);
      } else if (s.inReach) {
        expect(s.player.x).toBeGreaterThan(14);
        expect(s.player.y).toBeGreaterThan(30);
      }
    }
    expect(longest).toBeGreaterThan(.5);
    expect(s.phase).toBe('late');
  });

  it.each(routes)('puts the sword in contact after a deliberate $name strike, then the Watcher pulls away', route => {
    const s = launched();
    for (let frame = 0; frame < Math.round(route.press * hz); frame++) stepCrossing(s, route.steer(frame / hz), 1 / hz);
    expect(s.inReach).toBe(true);
    expect(distance(s.player, s.watcher)).toBeGreaterThan(4);
    advance(s, 1 / hz, { ...straight, strike: true }, hz);
    expect(s.phase).toBe('strike');
    for (let frame = 0; frame < hz && s.phase === 'strike'; frame++) stepCrossing(s, idle, 1 / hz);
    expect(s.phase).toBe('safe');
    const dx = s.player.x - s.watcher.x, dy = s.player.y + BLADE.chest - s.watcher.y - BODY.lesser.y, dz = s.player.z - s.watcher.z;
    expect(axisGap(dx, dy, dz, dx, dy, dz, BODY.lesser.half)).toBeLessThanOrEqual(BLADE.reach + BODY.lesser.radius);
    expect(s.strikeTime).toBeGreaterThan(.08);
    const struckAt = { ...s.watcher };
    advance(s, 1, straight, hz);
    expect(s.watcher.x).toBeLessThan(struckAt.x - 6);
    expect(s.watcher.y).toBeGreaterThan(struckAt.y + 5);
    launchCrossing(s);
    expect(s).toEqual(launched());
  });

  it('lets the Watcher reach the travelers when a pilot mashes strike all the way down the center', () => {
    const s = launched();
    let closest = Infinity;
    for (let frame = 0; frame < Math.round((ARRIVAL + 2) * hz); frame++) {
      stepCrossing(s, { ...straight, strike: true }, 1 / hz);
      closest = Math.min(closest, distance(s.player, s.watcher));
    }
    expect(s.phase).toBe('late');
    expect(s.elapsed).toBeCloseTo(ARRIVAL, 8);
    expect(s.watcher.x).toBeCloseTo(24);
    expect(s.watcher.z).toBeCloseTo(-.82, 1);
    expect(closest).toBeGreaterThan(13);
    advance(s, 4, straight, hz);
    expect(s.after).toBeGreaterThan(3.9);
    launchCrossing(s);
    expect(s).toEqual(launched());
  });

  it('leaves too much gorge to regain the high opening after flying out of the low one', () => {
    const s = launched();
    let highGap = Infinity;
    for (let frame = 0; frame < Math.round((ARRIVAL + 2) * hz); frame++) {
      const t = frame / hz;
      const steering = t < 5.15 ? routes[0].steer(t) : { ...right, vertical: t < 6.55 ? 1 : 0 };
      stepCrossing(s, steering, 1 / hz);
      if (s.elapsed >= 6.35) {
        highGap = Math.min(highGap, distance(s.player, s.watcher));
        expect(s.inReach).toBe(false);
      }
    }
    expect(highGap).toBeGreaterThan(10);
  });
});

it('consumes a missed press once, even if its display frame advances into reach', () => {
  const s = launched();
  advance(s, 1.75, leftDive, 60);
  advance(s, 2.43, straight, 60);
  expect(s.inReach).toBe(false);
  stepCrossing(s, { ...straight, strike: true }, .1);
  expect(s.inReach).toBe(true);
  expect(s.phase).toBe('flight');
  advance(s, 5, straight, 60);
  expect(s.phase).toBe('late');
});

it('accepts a held analog steer and a separate strike during the high opening', () => {
  const s = launched();
  advance(s, 4.7, straight, 60);
  advance(s, 1.9, right, 60);
  advance(s, .45, straight, 60);
  expect(s.inReach).toBe(true);
  advance(s, 1 / 60, { ...straight, strike: true }, 60);
  advance(s, .6, straight, 60);
  expect(s.phase).toBe('safe');
});

it('matches the same physical pose at two display rates and keeps the vectors live across retry', () => {
  const a = launched(), b = launched(), player = a.player;
  for (const [s, hz] of [[a, 30], [b, 120]] as const) {
    advance(s, 1.4, leftDive, hz);
    advance(s, 2.7, straight, hz);
  }
  expect(a).toEqual(b);
  launchCrossing(a);
  expect(a.player).toBe(player);
  expect(a.player).not.toEqual(b.player);
});

it('finishes an earned strike pressed one simulation tick before the Watcher arrives', () => {
  const s = launched();
  advance(s, 2.3, right, 120);
  while (s.elapsed < ARRIVAL - 1 / 120 - .00001) {
    stepCrossing(s, { ...straight, vertical: s.elapsed > 5.7 ? -1 : 0 }, 1 / 120);
  }
  expect(s.inReach).toBe(true);
  stepCrossing(s, { ...straight, strike: true }, 1 / 120);
  expect(s.phase).toBe('strike');
  advance(s, .3, straight, 120);
  expect(s.phase).toBe('safe');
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
  for (const horizontal of [-.75, 0, .75]) {
    const s = launched();
    let floorGap = Infinity, archGap = Infinity;
    for (let frame = 0; frame < (ARRIVAL + 1) * 120; frame++) {
      stepCrossing(s, { ...straight, horizontal: frame < 144 ? horizontal : 0, vertical: -1, strike: false }, 1 / 120);
      const { x, y, z } = s.player;
      floorGap = Math.min(floorGap, y - passGroundAt(x, z));
      if (x < ARCH.x0 || x > ARCH.x1 || Math.abs(z - ARCH.z) > 8) continue;
      const rock = archSection((x - ARCH.x0) / (ARCH.x1 - ARCH.x0));
      archGap = Math.min(archGap, Math.hypot((y - rock.cy) / (rock.ry + 1.3), (z - rock.cz) / (rock.rz + 1.3)));
    }
    expect(floorGap).toBeGreaterThan(2);
    expect(archGap).toBeGreaterThan(1);
    expect(archGap).toBeLessThan(Infinity);
  }
});

it('clears the visible triangles when diving off the shoulder', () => {
  const mesh = new Mesh(makePassGround(), new MeshBasicMaterial()), ray = new Raycaster(), s = launched();
  ray.ray.direction.set(0, -1, 0);
  let nearest = Infinity, measured = 0;
  for (let frame = 0; frame < (ARRIVAL + 1) * 120; frame++) {
    stepCrossing(s, { ...straight, horizontal: frame < 144 ? .5 : 0, vertical: -1, strike: false }, 1 / 120);
    const { x, y, z } = s.player;
    if (x < 5 || x > 25 || z > 75 || z < -45 || frame % 5 !== 0) continue;
    ray.ray.origin.set(x, 150, z);
    const hit = ray.intersectObject(mesh, false)[0];
    if (hit) { measured++; nearest = Math.min(nearest, y - hit.point.y); }
  }
  mesh.geometry.dispose(); mesh.material.dispose();
  expect(measured).toBeGreaterThan(10);
  expect(nearest).toBeGreaterThan(1.5);
});
