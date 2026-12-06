import { describe, expect, it } from 'vitest';
import { createPilotPadReader, NEUTRAL_PILOT_PAD } from '@/game/pilotPad';

function pad(axes = [0, 0, 0, 0], held: number[] = []) {
  return { axes, buttons: Array.from({ length: 17 }, (_, index) => {
    const pressed = held.includes(index);
    return { pressed, value: Number(pressed), touched: pressed };
  }) };
}

describe('pilot gamepad', () => {
  it('keeps small stick motion inside the dead zone and separates movement, look and elevation', () => {
    const reader = createPilotPadReader();
    expect(reader.sample(pad([.11, -.11, .05, .02]))).toBeNull();
    expect(reader.sample(pad([.11, -.11, .05, .02]))?.axes).toEqual(NEUTRAL_PILOT_PAD);
    const forward = reader.sample(pad([.6, -.8, -.8, -.6], [5]))!.axes;
    expect(forward.horizontal).toBeCloseTo(.6);
    expect(forward.forward).toBeCloseTo(.8);
    expect(forward.turn).toBeCloseTo(-.8);
    expect(forward.look).toBeCloseTo(.6);
    expect(forward.vertical).toBe(1);
    const reverse = reader.sample(pad([0, 1, 0, 1], [4]))!.axes;
    expect(reverse.forward).toBe(-1);
    expect(reverse.look).toBe(-1);
    expect(reverse.vertical).toBe(-1);
  });

  it('reports fresh edges and requires released sticks and buttons after reset', () => {
    const reader = createPilotPadReader();
    expect(reader.sample(pad([0, 0, 0, 0], [4, 5]))).toBeNull();
    expect(reader.sample(pad([0, -1, 0, 0]))).toBeNull();
    expect(reader.sample(pad())).toBeNull();
    const commands = pad([0, 0, 0, 0], [0, 2, 9]);
    expect(reader.sample(commands)).toMatchObject({ confirm: true, strike: true, pause: true });
    expect(reader.sample(commands)).toMatchObject({ confirm: false, strike: false, pause: false });
    reader.reset();
    expect(reader.sample(commands)).toBeNull();
    expect(reader.sample(pad())).toBeNull();
    expect(reader.sample(pad([0, 0, 0, 0], [2]))).toMatchObject({ confirm: false, strike: true, pause: false });
  });

  it('samples LT as a held shield and requires its release to rearm', () => {
    const reader = createPilotPadReader();
    const shield = pad([0, 0, 0, 0], [6]);
    reader.sample(pad());
    expect(reader.sample(shield)).toMatchObject({ shield: true, axes: NEUTRAL_PILOT_PAD });
    expect(reader.sample(shield)?.shield).toBe(true);
    expect(reader.sample(pad())?.shield).toBe(false);
    reader.reset();
    expect(reader.sample(shield)).toBeNull();
    expect(reader.sample(pad())).toBeNull();
    expect(reader.sample(shield)?.shield).toBe(true);
  });
});
