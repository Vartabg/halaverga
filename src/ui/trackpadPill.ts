// The one-line trackpad pill for the classic profiles (free cursor, captured steering). Pure and landing-safe: Experience
// imports it on the first load, so it holds no React, no three.js and no blaster UI markers.
export type PillEnv = { steering: string; shooter: boolean; cruising: boolean; flying: boolean; canLand?: boolean };

const CRUISE = 'MOVE TO STEER · SCROLL FOR SPEED · CLICK TO HOVER';
const START = 'CLICK TO FLY · DRAG TO LOOK';

export function trackpadPill({ steering, shooter, cruising, flying, canLand = false }: PillEnv): string | null {
  if (steering === 'free') {
    if (!shooter) return cruising ? 'MOVE TO STEER · SCROLL FOR SPEED · RELEASE TO HOVER' : 'HOLD TO FLY · RIGHT-DRAG TO LOOK';
    if (!flying) return 'SPACE TO LIFT · CLICK A DEMON · DRAG TO LOOK';
    if (canLand) return 'HOLD W TO FLY · SPACE TO LAND · CLICK A DEMON';
    return 'HOLD W TO FLY · CLICK A DEMON · DRAG TO LOOK';
  }
  if (steering === 'captured') return cruising ? `${CRUISE} + RELEASE` : START;
  return null;
}

export function mountainPadHint(g: { flying: boolean; canLand: boolean; landing: boolean; shooter: boolean }): string {
  if (!g.flying) return 'A TO LIFT · LEFT STICK MOVES · RIGHT STICK LOOKS';
  if (g.landing) return 'A TO CANCEL LANDING';
  if (g.canLand) return 'A TO LAND · STICKS MOVE AND LOOK';
  return `STICKS MOVE AND LOOK · RB RISES · LB DESCENDS${g.shooter ? ' · X STRIKES' : ''}`;
}
