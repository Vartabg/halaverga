import { describe, expect, it } from 'vitest';
import { Euler, Quaternion } from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { makeCity } from '../src/world/cityData';
import { FlightSafety } from '../src/game/FlightSafety';
import { FOOT, START, FLIGHT_FLOOR } from '../src/game/motion';
import { APPROACH, GATE, ROOF, aimedThroughGate, crossGate, formatTime, newRun, onPad, resetRun, stepRun } from '../src/game/canalRun';

function pilot() {
  const run = newRun(), game = { started: true, paused: false, flying: false, shooter: true };
  const stats = { kills: 2 }, p = { ...START };
  const data = { position: p, poseEpoch: 3, elapsed: 12, shooter: { stats } };
  const step = (dt = 0) => { data.elapsed += dt; stepRun(run, game, data); return run.stage; };
  step();
  return { run, game, data, stats, p, step };
}
const before = { x: 0, y: 7, z: 1 }, after = { x: 0, y: 7, z: -2 };
const landed = { x: ROOF.x, y: ROOF.y + FOOT, z: ROOF.z };

describe('optional canal run', () => {
  it('waits for a fresh kill and lift, times through pause and missed approaches, and scores only a real landing', () => {
    const { run, game, p, step, stats } = pilot();
    expect(step(1)).toBe('waiting');
    stats.kills++;
    expect(step(1)).toBe('gate');
    expect(run.start).toBe(-1);
    game.flying = true;
    Object.assign(p, before, { y: 22 }); step(20);
    expect(run.start).toBe(34);
    p.z = -3; expect(step(2)).toBe('gate');
    game.paused = true;
    Object.assign(p, before); expect(step()).toBe('gate');
    game.paused = false;
    Object.assign(p, after); step(1);
    Object.assign(p, before); expect(step(1)).toBe('roof');
    stats.kills++;
    Object.assign(p, landed); expect(step(8)).toBe('roof');
    game.flying = false; p.x = 37; expect(step(1)).toBe('roof');
    p.x = 30; expect(step(1)).toBe('roof');
    game.flying = true; step(1); game.flying = false;
    expect(step(1)).toBe('finished');
    expect(run.best).toBe(16);
    step(9); expect(run.last).toBe(16);
    resetRun(run, 'drone', stats.kills);
    expect(step()).toBe('drone');
    game.flying = true; Object.assign(p, before); stats.kills++; expect(step()).toBe('gate');
    Object.assign(p, after); expect(step(3)).toBe('roof');
    Object.assign(p, landed); game.flying = false; expect(step(5)).toBe('finished');
    expect(run.best).toBe(8);
  });
  it('keeps an explicit replay armed outside the district but requires a fresh local takedown', () => {
    const { run, stats, p, step } = pilot();
    p.x = 260;
    resetRun(run, 'drone', stats.kills);
    stats.kills++; expect(step()).toBe('drone');
    p.x = 0; expect(step()).toBe('drone');
    stats.kills++; expect(step()).toBe('gate');
  });
  it('guides straight ahead on an off-centre approach without scoring before the crossing', () => {
    const p = { x: 0, y: 10, z: 28 };
    expect(aimedThroughGate(p, { x: 0, y: -.12, z: -1 })).toBe(true);
    expect(crossGate(p, { ...p, z: 26 })).toBe(false);
    expect(aimedThroughGate(p, { x: .1, y: 0, z: -1 })).toBe(false);
    expect(aimedThroughGate(p, { x: 0, y: .2, z: -1 })).toBe(false);
    expect(aimedThroughGate(p, { x: 0, y: 0, z: 1 })).toBe(false);
  });
  it('accepts a swept low pass in either direction, rejecting high, wide, parallel or below-floor travel', () => {
    expect(crossGate(before, after)).toBe(true);
    expect(crossGate(after, before)).toBe(true);
    expect(crossGate({ ...before, y: 15 }, after)).toBe(true);
    expect(crossGate({ ...before, x: 13 }, after)).toBe(false);
    expect(crossGate(before, { ...after, y: 17 })).toBe(false);
    expect(crossGate(before, before)).toBe(false);
    expect(crossGate(GATE, GATE)).toBe(false);
    expect(crossGate({ ...before, y: 0 }, { ...after, y: 0 })).toBe(false);
    expect(onPad({ ...landed, y: 69 })).toBe(false);
    expect(onPad({ ...landed, z: -30 })).toBe(false);
    expect(formatTime(59.98)).toBe('1:00.0');
    expect(formatTime(63.54)).toBe('1:03.5');
  });
  for (const cause of ['epoch', 'disabled', 'title', 'leave', 'skip']) it('cancels on ' + cause + ' without counting old kills', () => {
    const { run, game, p, stats, data, step } = pilot();
    game.flying = true; Object.assign(p, before); step();
    Object.assign(p, after); stats.kills++; expect(step()).toBe('gate');
    if (cause === 'epoch') data.poseEpoch++;
    if (cause === 'disabled') { game.shooter = false; game.paused = true; }
    if (cause === 'title') { game.started = false; game.paused = true; }
    if (cause === 'leave') p.z = 200;
    if (cause === 'skip') resetRun(run, 'free', stats.kills);
    step();
    Object.assign(p, before); game.started = game.shooter = true; game.paused = false;
    const dismissed = cause === 'skip' || cause === 'leave';
    expect(step()).toBe(dismissed ? 'free' : 'waiting');
    stats.kills++; expect(step()).toBe(dismissed ? 'free' : 'gate');
  });
  it('clears the viaduct and reaches the actual marked landing surface with the flight capsule', async () => {
    await RAPIER.init();
    const city = makeCity(), world = new RAPIER.World({ x: 0, y: 0, z: 0 });
    try {
      for (const s of city.solids) world.createCollider(RAPIER.ColliderDesc.cuboid(...s.size)
        .setTranslation(...s.position).setRotation(new Quaternion().setFromEuler(new Euler(...s.rotation))));
      const body = world.createCollider(RAPIER.ColliderDesc.capsule(.6, .4).setTranslation(0, 90, 0));
      world.step();
      const safe = new FlightSafety(world, RAPIER, body);
      for (const x of [GATE.x - GATE.half, GATE.x, GATE.x + GATE.half]) {
        for (const y of [FLIGHT_FLOOR, GATE.y, GATE.top]) {
          expect(safe.pathClear({ x, y, z: 6 }, { x, y, z: -8 }), 'gate ' + [x, y]).toBe(true);
        }
      }
      expect(safe.canLand(ROOF)).toBe(true);
      expect(safe.pathClear(GATE, APPROACH)).toBe(true);
      expect(safe.pathClear(APPROACH, { ...landed, y: 69 })).toBe(true);
      expect(safe.pathClear({ ...landed, y: 69 }, landed)).toBe(true);
    } finally { world.free(); city.geometry.dispose(); }
  });
});
