import { BLADE, BODY } from '@/game/bladeReach';
import { momentumVelocity } from '@/game/momentumFlight';
import { moving, setVec, WORLD, type Vec } from '@/game/motion';
import { ARRIVAL, clearApproach, clearRock, watcherAt } from './course';
import { shoulderLift } from './shoulderWind';

export type Phase = 'ready' | 'flight' | 'strike' | 'safe' | 'late';
export type CrossingInput = { forward: number; horizontal: number; vertical: number; turn: number; look: number; strike: boolean };
export const idleCrossingInput = (): CrossingInput => ({ forward: 0, horizontal: 0, vertical: 0, turn: 0, look: 0, strike: false });
export type Crossing = {
  phase: Phase; player: Vec; velocity: Vec; watcher: Vec;
  yaw: number; pitch: number; time: number; windY: number; departed: boolean;
  elapsed: number; after: number; inReach: boolean; strikeTime: number; remainder: number;
};

const STEP = 1 / 120;
const RIDGE_EDGE = 160; // Five metres down-pass. Looking, strafing and idling on the ridge leave the pursuit unstarted.
const REACH = 10;
// Finish inside the measured sword/body reach, leaving the actors an arm's length apart for the cut.
const CONTACT = BLADE.reach + BODY.lesser.radius - .5;
const limit = (n: number) => Number.isFinite(n) ? Math.max(-1, Math.min(1, n)) : 0;

function reset(s: Crossing, phase: Phase) {
  s.phase = phase;
  setVec(s.player, 0, 34, 165);
  setVec(s.velocity, 0, 0, 0);
  s.yaw = s.pitch = s.time = s.windY = 0; s.departed = false;
  watcherAt(0, s.watcher);
  s.elapsed = 0; s.after = 0; s.strikeTime = 0; s.remainder = 0; s.inReach = false;
}

export function createCrossing(): Crossing {
  const s: Crossing = {
    phase: 'ready', player: { x: 0, y: 0, z: 0 }, velocity: { x: 0, y: 0, z: 0 }, watcher: { x: 0, y: 0, z: 0 },
    yaw: 0, pitch: 0, time: 0, windY: 0, departed: false, elapsed: 0, after: 0, strikeTime: 0, remainder: 0, inReach: false,
  };
  reset(s, 'ready');
  return s;
}

export function launchCrossing(s: Crossing) { reset(s, 'flight'); }

function withinReach(s: Crossing) {
  const p = s.player, w = s.watcher;
  const distance = Math.hypot(w.x - p.x, w.y - p.y, w.z - p.z);
  if (!s.departed || distance > REACH) return false;
  const ahead = (-(w.x - p.x) * Math.sin(s.yaw) - (w.z - p.z) * Math.cos(s.yaw)) * Math.cos(s.pitch)
    + (w.y - p.y) * Math.sin(s.pitch);
  return ahead >= -3 && clearApproach(p, w, distance);
}

function coast(s: Crossing) {
  const p = s.player, v = s.velocity;
  p.x += v.x * STEP; p.y += v.y * STEP; p.z += v.z * STEP;
  if (p.x < WORLD.minX || p.x > WORLD.maxX) { p.x = Math.max(WORLD.minX, Math.min(WORLD.maxX, p.x)); v.x = 0; }
  if (p.z < WORLD.minZ || p.z > WORLD.maxZ) { p.z = Math.max(WORLD.minZ, Math.min(WORLD.maxZ, p.z)); v.z = 0; }
  if (p.y > WORLD.ceiling) { p.y = WORLD.ceiling; v.y = 0; }
  clearRock(p, v, s.phase === 'strike');
}

function fly(s: Crossing, input: CrossingInput) {
  s.yaw -= limit(input.turn) * 1.65 * STEP;
  s.pitch = Math.max(-1.2, Math.min(1.2, s.pitch + limit(input.look) * 1.2 * STEP));
  const intent = { forward: limit(input.forward), strafe: limit(input.horizontal) * .88, vertical: limit(input.vertical) * .67 };
  const lift = Math.max(0, intent.forward) * shoulderLift(s.player.x, s.player.y, s.player.z);
  // Remove the wind actually applied on the previous tick before stepping the pilot's own velocity.
  const air = { x: s.velocity.x, y: s.velocity.y - s.windY, z: s.velocity.z };
  const v = momentumVelocity(air, intent, s.yaw, s.pitch, true, false, STEP, !moving(intent));
  setVec(s.velocity, v.x, v.y + lift, v.z);
  s.windY = lift;
  coast(s);
  if (s.player.y >= WORLD.ceiling) s.windY = 0;
  s.inReach = withinReach(s);
  if (s.elapsed >= ARRIVAL) { s.phase = 'late'; s.inReach = false; setVec(s.velocity, 0, 0, 0); }
}

function lunge(s: Crossing) {
  s.strikeTime += STEP;
  const p = s.player, w = s.watcher;
  const dx = w.x - p.x, dy = w.y - p.y, dz = w.z - p.z, distance = Math.hypot(dx, dy, dz);
  const advance = Math.min(46, Math.max(0, distance - CONTACT) / STEP) / Math.max(.001, distance);
  setVec(s.velocity, dx * advance, dy * advance, dz * advance);
  coast(s);
  if (Math.hypot(w.x - p.x, w.y - p.y, w.z - p.z) <= CONTACT + .001) {
    s.phase = 'safe'; setVec(s.velocity, 0, 0, 0);
  }
}

function ending(s: Crossing) {
  const previous = s.after;
  s.after += STEP;
  if (s.after < .11 || previous >= 3.5) return;
  const remaining = Math.max(0, 1 - (s.after - .11) / (3.5 - .11));
  const ease = Math.min(1, (s.after - .11) * 3) * remaining;
  if (s.phase === 'safe') {
    s.watcher.x -= 26 * ease * STEP;
    s.watcher.y += 22 * ease * STEP;
    s.watcher.z -= 9 * ease * STEP;
  } else {
    s.watcher.y += 2 * ease * STEP;
  }
}

/** Consume a press at the pose the pilot saw. Retry and separate mounts each have their own clock and vectors. */
export function stepCrossing(s: Crossing, input: CrossingInput, dt: number) {
  if (s.phase === 'ready' || !Number.isFinite(dt) || dt <= 0) return;
  if (s.phase === 'flight' && input.strike && s.inReach) { s.phase = 'strike'; s.inReach = false; }
  s.remainder += Math.min(.25, dt);
  const ticks = Math.floor((s.remainder + 1e-10) / STEP);
  s.remainder = Math.max(0, s.remainder - ticks * STEP);
  for (let tick = 0; tick < ticks; tick++) {
    if (s.phase === 'safe' || s.phase === 'late') { ending(s); continue; }
    s.time += STEP;
    if (!s.departed && s.player.z <= RIDGE_EDGE) s.departed = true;
    if (s.departed) {
      s.elapsed = Math.min(ARRIVAL, s.elapsed + STEP);
      watcherAt(s.elapsed, s.watcher);
    }
    if (s.phase === 'strike') lunge(s);
    else fly(s, input);
  }
}
