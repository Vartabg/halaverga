import type { Vector3 } from 'three';
import { START, setVec, type Intent } from './motion';
import { useGame } from './store';
import { aimGain, createShooter, engaged, resetShooterInput, releaseFire } from './combat';
import type { LimitCue } from './limitCue';

// Landing-safe plain state: three.js is imported for types only so the 3D bundle stays lazy-loaded.
export const runtime = {
  position: { ...START }, velocity: { x: 0, y: 0, z: 0 },
  yaw: 0, pitch: -0.12, surge: false, lift: false, reset: false,
  poseEpoch: 0, cameraDistance: 0, unlockUntil: -Infinity,
  turn: { lateral: 0, guard: 0 },
  clearance: { active: false, cue: '' as LimitCue, point: { x: 0, y: 0, z: 0 }, normal: { x: 0, y: 1, z: 0 } },
  keys: new Set<string>(),
  landTarget: null as Vector3 | null, landGoal: null as Vector3 | null,
  flown: false,
  speed: 0, altitude: START.y, frames: [] as number[], elapsed: 0, location: 'Threshold of Hermon',
  frameIndex: 0, skipSample: true, resources: { drawCalls: 0, triangles: 0, geometries: 0, textures: 0 },
  peakResources: { drawCalls: 0, triangles: 0, geometries: 0, textures: 0 },
  shooter: createShooter(),
  keyHold: { yaw: 0, pitch: 0, yawSign: 0, pitchSign: 0 },
  stick: {
    forward: 0, strafe: 0, rise: 0, descend: 0, descendUsed: false, active: false, boost: false, cruise: false,
    moves: 0, climbs: 0, lookTravel: 0, edgeTurn: 0,
  },
  touchEpoch: 0,
};

export const DESCEND_RATE = .85;
const clamp1 = (v: number) => Math.max(-1, Math.min(1, v));

function verticalIntent(): number {
  const k = runtime.keys, st = runtime.stick, flying = useGame.getState().flying;
  const climb = Number(flying && k.has('Space')) + st.rise;
  const sinkRaw = Number(flying && k.has('KeyC')) + st.descend;
  const sink = st.descendUsed ? 0 : sinkRaw * DESCEND_RATE;
  return climb && sink ? 0 : clamp1(climb - sink);
}

export function readIntent(): Intent {
  const k = runtime.keys, st = runtime.stick;
  const forward = Number(k.has('KeyW')) - Number(k.has('KeyS')) + st.forward;
  const strafe = Number(k.has('KeyD')) - Number(k.has('KeyA')) + st.strafe;
  return { forward: clamp1(forward), strafe: clamp1(strafe), vertical: verticalIntent() };
}

export const KEY_FINE = .3, KEY_RAMP = .15;
export const keyTurnRate = (held: number, blend: number, fine: boolean) =>
  aimGain(blend) * (fine && held < KEY_RAMP - 1e-9 ? KEY_FINE : 1);
const clearKeyHold = () => { const h = runtime.keyHold; h.yaw = h.pitch = h.yawSign = h.pitchSign = 0; };

export function arrowLook(dt: number) {
  const k = runtime.keys, h = runtime.keyHold, s = runtime.shooter, fine = engaged(s), a = s.aim.blend;
  const sy = Number(k.has('ArrowLeft')) - Number(k.has('ArrowRight')), sp = Number(k.has('ArrowUp')) - Number(k.has('ArrowDown'));
  if (sy !== h.yawSign) { h.yawSign = sy; h.yaw = 0; }
  if (sp !== h.pitchSign) { h.pitchSign = sp; h.pitch = 0; }
  runtime.yaw += sy * dt * 2.4 * keyTurnRate(h.yaw, a, fine);
  runtime.pitch = Math.max(-1.3, Math.min(1.25, runtime.pitch + sp * dt * 1.8 * keyTurnRate(h.pitch, a, fine)));
  if (sy) h.yaw += dt;
  if (sp) h.pitch += dt;
}

function zeroStick() {
  const st = runtime.stick;
  st.forward = st.strafe = st.rise = st.descend = st.edgeTurn = 0;
  st.descendUsed = st.active = st.boost = st.cruise = false;
}

export function clearInput(stop = false, keepShooter = false) {
  if (!keepShooter) resetShooterInput(runtime.shooter);
  runtime.keys.clear(); clearKeyHold(); zeroStick();
  runtime.surge = false; runtime.lift = false; runtime.landGoal = null; runtime.touchEpoch++;
  useGame.setState({ landing: false });
  if (stop) setVec(runtime.velocity, 0, 0, 0);
}

export function releaseHeldInput() {
  runtime.keys.clear(); clearKeyHold(); zeroStick();
  runtime.surge = false; runtime.lift = false;
  const s = runtime.shooter;
  if (s.input.fireSource === 'touch' && !s.input.auto) releaseFire(s, 'touch');
  s.input.touchId = null;
  runtime.touchEpoch++;
}

export function releaseKeys() {
  runtime.keys.clear(); clearKeyHold(); runtime.surge = false;
  const s = runtime.shooter;
  if (s.input.fireSource === 'keys') releaseFire(s, 'keys');
}

export function look(dx: number, dy: number, sensitivity = 1) {
  const g = aimGain(runtime.shooter.aim.blend);
  runtime.yaw -= dx * g * 0.003 * sensitivity;
  runtime.pitch = Math.max(-1.3, Math.min(1.25, runtime.pitch - dy * g * 0.003 * sensitivity));
}

export function exitOwnPointerLock() {
  runtime.unlockUntil = performance.now() + 400;
  if (typeof document !== 'undefined' && document.pointerLockElement) document.exitPointerLock();
}

export const unlockExpected = () => performance.now() < runtime.unlockUntil;

/** Synchronous full reset to the dawn threshold (used by Restart and Exit to Title, including while paused). */
export function resetFlightToThreshold() {
  clearInput(true);
  setVec(runtime.position, START.x, START.y, START.z);
  runtime.yaw = 0; runtime.pitch = -0.12; runtime.speed = 0; runtime.altitude = START.y;
  runtime.reset = false; runtime.poseEpoch++;
}
