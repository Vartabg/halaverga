// Touch look thumb edge-rest turning in the physics step.
import { runtime } from './runtime';
import { aimGain } from './combat';
export const EDGE = { yaw: 3.5, yawRM: 2.5, easeS: .15 } as const;
type EdgePrefs = { reduced: boolean; shooter: boolean };
let stickLevel = 0;
const slew = (level: number, target: number, dt: number) => {
  const step = dt / EDGE.easeS;
  return level + Math.max(-step, Math.min(step, target - level));
};
export function applyEdgeTurns(dt: number, g: EdgePrefs, rt = runtime): void {
  stickLevel = slew(stickLevel, rt.stick.edgeTurn || 0, dt);
  if (stickLevel === 0) return;
  const rate = (g.reduced ? EDGE.yawRM : EDGE.yaw) * (g.shooter ? aimGain(rt.shooter.aim.blend) : 1);
  rt.yaw += stickLevel * rate * dt;
}
export function resetEdgeTurns(): void { stickLevel = 0; }
