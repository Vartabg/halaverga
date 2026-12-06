import { describe, expect, it } from 'vitest';
import { createCrossing, idleCrossingInput, launchCrossing, stepCrossing, type Crossing, type CrossingInput } from '../src/crossing/flight';
import { cueFor } from '../src/crossing/objective';
import { warningBeat } from '../src/crossing/warning';

const idle = idleCrossingInput();
const speed = (s: Crossing) => Math.hypot(s.velocity.x, s.velocity.y, s.velocity.z);
function flight() { const s = createCrossing(); launchCrossing(s); return s; }
function hold(s: Crossing, control: Partial<CrossingInput>, seconds: number, hz = 60) {
  const input = { ...idle, ...control };
  for (let i = 0; i < Math.round(seconds * hz); i++) stepCrossing(s, input, 1 / hz);
}

describe.each([30, 120])('manual flight at %i Hz', hz => {
  it('waits indefinitely on the ridge and lets the pilot look without drifting or triggering the chase', () => {
    const s = flight(), start = { ...s.player }, watcher = { ...s.watcher };
    hold(s, {}, 14, hz);
    expect(s).toMatchObject({ player: start, watcher, phase: 'flight', departed: false, elapsed: 0 });
    expect(speed(s)).toBe(0); expect(warningBeat(s)).toBe('waiting');
    expect(cueFor(s)).toBe('depart');
    hold(s, { turn: 1, look: .25 }, 1.2, hz);
    expect(s.yaw).toBeLessThan(-1.8); expect(s.pitch).toBeGreaterThan(.25);
    expect(cueFor(s)).toBe('face-left');
    expect(s.player).toEqual(start); expect(speed(s)).toBe(0);
    launchCrossing(s);
    expect(s).toEqual(flight());
  });

  it('brakes on release, holds the stopped pose, and treats reverse as a deliberate command', () => {
    const s = flight();
    hold(s, { forward: 1 }, 1.5, hz);
    expect(s.departed).toBe(true); expect(s.velocity.z).toBeLessThan(-12);
    const releaseZ = s.player.z;
    hold(s, {}, .9, hz);
    expect(speed(s)).toBe(0); expect(releaseZ - s.player.z).toBeLessThan(7);
    const hover = { ...s.player };
    hold(s, {}, 1, hz);
    expect(s.player).toEqual(hover);
    hold(s, { forward: -1 }, .7, hz);
    expect(s.player.z).toBeGreaterThan(hover.z + 3);
    expect(s.player.x).toBeCloseTo(hover.x);
  });

  it('can turn around and fly toward the newly chosen heading and pitch', () => {
    const s = flight(), start = { ...s.player };
    hold(s, { turn: -1, look: .15 }, 1.9, hz);
    hold(s, { forward: 1 }, 1, hz);
    expect(s.player.z).toBeGreaterThan(start.z + 5);
    expect(s.player.y).toBeGreaterThan(start.y + 1);
    expect(s.departed).toBe(false);
  });
});

it('lets a pilot park in the shoulder wind without being carried upward', () => {
  const s = flight();
  Object.assign(s.player, { x: 24, y: 36, z: 69 });
  hold(s, {}, 1);
  expect(s.player).toEqual({ x: 24, y: 36, z: 69 });
  hold(s, { forward: 1 }, .6);
  hold(s, {}, .9);
  const stopped = { ...s.player };
  hold(s, { turn: 1 }, .8);
  expect(s.player).toEqual(stopped);
  expect(speed(s)).toBe(0);
});

it.each(['safe', 'late'])('keeps the angel at the actual %s outcome while the story plays', ending => {
  const s = flight();
  for (let i = 0; i < 12 * 120 && (s.phase === 'flight' || s.phase === 'strike'); i++) {
    const dive = ending === 'safe' && i < 1.75 * 120 ? -1 : 0;
    stepCrossing(s, { ...idle, forward: 1, horizontal: dive, vertical: dive, strike: ending === 'safe' && s.inReach }, 1 / 120);
  }
  expect(s.phase).toBe(ending);
  const position = { ...s.player };
  hold(s, {}, 6);
  expect(s.after).toBeGreaterThan(5); expect(s.player).toEqual(position); expect(speed(s)).toBe(0);
});
