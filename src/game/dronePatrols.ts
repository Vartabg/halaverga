import type { Vec3 } from './combat';
import { WORLD } from './motion';

// Patrol loops for the Watchers' host across the 3-wave Mount Hermon summit encounter.
// Every loop clears the massif relief and near-summit stone colliders (verified by tests/waves.test.ts).
export type Patrol = { id: string; c: Vec3; r: Vec3; omega: number; phase: number };

export const PATROLS: readonly Patrol[] = [
  // Wave 1 — Break the Vanguard (slots 0, 1, 2): directly ahead of the Oath Stone at (0, 21.06, 65).
  { id: 'summit-center', c: { x: 0, y: 27, z: 36 }, r: { x: 4.5, y: 1.1, z: 3 }, omega: .52, phase: 0 },
  { id: 'summit-west', c: { x: -12, y: 29, z: 37 }, r: { x: 3.5, y: 1, z: 2.5 }, omega: .56, phase: 1.8 },
  { id: 'summit-east', c: { x: 12, y: 29, z: 37 }, r: { x: 3.5, y: 1, z: 2.5 }, omega: .54, phase: 3.6 },
  // Wave 2 — Silence the Cantor (slots 3, 4 flanking + slot 7 Cinder Cantor).
  { id: 'gorge-west', c: { x: -17, y: 31, z: 26 }, r: { x: 4.5, y: 1.1, z: 3.5 }, omega: .48, phase: .7 },
  { id: 'gorge-east', c: { x: 17, y: 31, z: 26 }, r: { x: 4.5, y: 1.1, z: 3.5 }, omega: .46, phase: 2.4 },
  // Wave 3 — Final 1v1 Duel (slot 5 Chief Warden): open sky directly over the summit throat.
  { id: 'oath-summit', c: { x: 0, y: 34, z: 24 }, r: { x: 6, y: 1.2, z: 4.5 }, omega: .32, phase: .9 },
  // Dormant reserve slot (kept within MAX_DRONES = 8 so ELITES = [5, 7] stays intact).
  { id: 'summit-reserve', c: { x: -18, y: 40, z: -12 }, r: { x: 4, y: 1.2, z: 4 }, omega: .28, phase: 2.6 },
  // Wave 2 Warden (slot 7 Cinder Cantor): high over the gorge mouth with clear sightlines to the terrace.
  { id: 'cantor-crest', c: { x: 0, y: 38, z: 16 }, r: { x: 6, y: 1.2, z: 4 }, omega: .28, phase: 4.1 },
];

export function patrolPosition(p: Patrol, t: number, out: Vec3): Vec3 {
  const a = p.omega * t + p.phase;
  out.x = p.c.x + p.r.x * Math.cos(a);
  out.y = p.c.y + p.r.y * Math.sin(2 * a);
  out.z = p.c.z + p.r.z * Math.sin(a);
  return out;
}

/** Numeric peak speed (m/s) of the analytic velocity over one period. */
export function patrolPeakSpeed(p: Patrol): number {
  let peak = 0;
  for (let n = 0; n < 2048; n++) {
    const a = n / 2048 * 2 * Math.PI, w = p.omega;
    peak = Math.max(peak, Math.hypot(p.r.x * w * Math.sin(a), 2 * p.r.y * w * Math.cos(2 * a), p.r.z * w * Math.cos(a)));
  }
  return peak;
}

const FLY_OUT = 46, FLY_UP = 18, FLY_MARGIN = 8, FLY_CEILING = 95;

/** Fly-in start candidate k (0..7) north/high away from the player; callers also lift above local terrain height. */
export function flyInStart(arrival: Vec3, player: Vec3, k: number, out: Vec3): Vec3 {
  let dx = arrival.x - player.x, dz = arrival.z - player.z;
  const len = Math.hypot(dx, dz);
  if (len > 1e-6) { dx /= len; dz /= len; } else { dx = 0; dz = -1; }
  const step = Math.ceil(k / 2), turn = step * Math.PI / 4 * (k % 2 ? 1 : -1);
  const c = Math.cos(turn), s = Math.sin(turn), rx = dx * c + dz * s, rz = -dx * s + dz * c;
  out.x = Math.min(WORLD.maxX - FLY_MARGIN, Math.max(WORLD.minX + FLY_MARGIN, arrival.x + rx * FLY_OUT));
  out.y = Math.min(FLY_CEILING, WORLD.ceiling - FLY_MARGIN, arrival.y + FLY_UP);
  out.z = Math.min(WORLD.maxZ - FLY_MARGIN, Math.max(WORLD.minZ + FLY_MARGIN, arrival.z + rz * FLY_OUT));
  return out;
}
