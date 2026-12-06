import { describe, expect, it } from 'vitest';
import { trackpadPill, type PillEnv } from '../src/ui/trackpadPill';
const pill = (o: Partial<PillEnv>) => trackpadPill({ steering: 'free', shooter: true, cruising: false, flying: false, ...o });
const CRUISE = 'MOVE TO STEER · SCROLL FOR SPEED · CLICK TO HOVER';

describe('trackpadPill', () => {
  it('free cursor with combat names Space for takeoff and W for held flight', () => {
    expect(pill({ flying: false })).toBe('SPACE TO LIFT · CLICK A DEMON · DRAG TO LOOK');
    expect(pill({ flying: true })).toBe('HOLD W TO FLY · CLICK A DEMON · DRAG TO LOOK');
    expect(pill({ flying: true, canLand: true })).toBe('HOLD W TO FLY · SPACE TO LAND · CLICK A DEMON');
  });
  it('free cursor with combat off prompts for a held press and release', () => {
    for (const flying of [true, false]) {
      expect(pill({ shooter: false, cruising: true, flying })).toBe('MOVE TO STEER · SCROLL FOR SPEED · RELEASE TO HOVER');
      expect(pill({ shooter: false, flying })).toBe('HOLD TO FLY · RIGHT-DRAG TO LOOK');
    }
  });
  it('captured steering keeps its own cruise line, blaster on or off', () => {
    for (const shooter of [true, false]) for (const flying of [true, false]) {
      expect(pill({ steering: 'captured', shooter, cruising: true, flying })).toBe(`${CRUISE} + RELEASE`);
      expect(pill({ steering: 'captured', shooter, flying })).toBe('CLICK TO FLY · DRAG TO LOOK');
    }
  });
  it('no pill for one finger + keyboard, Flow or an unknown profile', () => {
    for (const steering of ['simple', 'flow', 'mystery', '']) for (const shooter of [true, false]) for (const cruising of [true, false])
      expect(pill({ steering, shooter, cruising })).toBeNull();
  });
  it('every line is under 70 characters', () => {
    for (const steering of ['free', 'captured']) for (const shooter of [true, false]) for (const cruising of [true, false]) for (const flying of [true, false]) for (const canLand of [true, false]) {
      const text = pill({ steering, shooter, cruising, flying, canLand });
      expect(text).not.toBeNull(); expect(text!.length).toBeLessThan(70);
    }
  });
});
