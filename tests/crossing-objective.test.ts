import { describe, expect, it } from 'vitest';
import { ARRIVAL } from '../src/crossing/course';
import { createCrossing, idleCrossingInput, launchCrossing, stepCrossing, type Crossing, type CrossingInput } from '../src/crossing/flight';
import { cueFor, type FlightCue } from '../src/crossing/objective';

const idle = idleCrossingInput();
const straight = { ...idle, forward: 1 };
function launched() {
  const flight = createCrossing();
  launchCrossing(flight);
  return flight;
}
function steer(flight: Crossing, input: CrossingInput, seconds: number, hz: number) {
  for (let frame = 0; frame < Math.round(seconds * hz); frame++) stepCrossing(flight, input, 1 / hz);
}

function follow(cue: FlightCue | null): CrossingInput {
  if (cue === 'hollow') return { ...straight, horizontal: -1, vertical: -1 };
  const horizontal = cue?.includes('left') ? -1 : cue?.includes('right') ? 1 : 0;
  const vertical = cue?.includes('dive') ? -1 : cue?.includes('climb') ? 1 : 0;
  return { ...straight, horizontal, vertical, strike: cue === 'strike' };
}

// Read the instruction six times a second so that success cannot depend on reacting in a single frame.
function flyByCue(flight: Crossing, hz: number) {
  const seen = new Set<FlightCue | null>();
  let input = idle;
  for (let frame = 0; frame <= (ARRIVAL + 1) * hz; frame++) {
    const cue = cueFor(flight);
    expect(cue === 'strike').toBe(flight.inReach);
    seen.add(cue);
    if (frame % Math.round(hz / 6) === 0) input = follow(cue);
    stepCrossing(flight, input, 1 / hz);
    if (flight.phase === 'safe' || flight.phase === 'late') break;
  }
  return seen;
}

describe.each([30, 120])('maneuvers at %i Hz', hz => {
  it('leads from the opening dive through level flight to an actual low strike', () => {
    const flight = launched(), seen = flyByCue(flight, hz);
    for (const cue of ['hollow', 'hold-low', 'strike', 'intercepting'] as const) expect(seen.has(cue)).toBe(true);
    expect(flight.phase).toBe('safe');
    expect(flight.player.x).toBeLessThan(0);
  });
  it('recognizes an early right bank and holds the high approach', () => {
    const flight = launched();
    steer(flight, { ...straight, horizontal: 1 }, .65, hz);
    const seen = flyByCue(flight, hz);
    expect(seen.has('right')).toBe(true);
    expect(seen.has('hold-high')).toBe(true);
    expect(flight.phase).toBe('safe');
    expect(flight.player.x).toBeGreaterThan(0);
  });
  it('gives a straight-flying pilot a reachable second opportunity', () => {
    const flight = launched();
    steer(flight, straight, 4.7, hz);
    expect(cueFor(flight)).toBe('right');
    flyByCue(flight, hz);
    expect(flight.phase).toBe('safe');
  });
  it('lets a missed low line escape and resets the maneuver on retry', () => {
    const flight = launched();
    steer(flight, { ...straight, horizontal: -1, vertical: -1 }, 1.75, hz);
    steer(flight, straight, 4.5, hz);
    expect(cueFor(flight)).toBe('follow');
    steer(flight, { ...straight, strike: true }, ARRIVAL, hz);
    expect(flight.phase).toBe('late');
    expect(cueFor(flight)).toBeNull();
    launchCrossing(flight);
    expect(cueFor(flight)).toBe('depart');
  });
});
