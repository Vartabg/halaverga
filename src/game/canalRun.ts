import { FLIGHT_FLOOR, FOOT, type Vec } from './motion';

// The clear span left of the fallen slab and the 8 m landing plate in world/cityData.
export const GATE = { x: -3, y: 6, z: -1, half: 5, top: 11 };
export const ROOF = { x: 30, y: 61.415, z: -38, half: 4 };
export const APPROACH = { x: 9, y: 69, z: -38 };
export const inDistrict = (p: Vec) => Math.abs(p.x) <= 205 && p.z >= -188 && p.z <= 108;

export type RunStage = 'waiting' | 'drone' | 'gate' | 'roof' | 'finished' | 'free';
export function newRun() {
  return {
    stage: 'waiting' as RunStage, kills: 0, epoch: -1, previous: { x: 0, y: 0, z: 0 }, airborne: false,
    start: -1, finish: -1, best: Infinity, last: Infinity,
  };
}
export type CanalRun = ReturnType<typeof newRun>;
export const canal = newRun();

function throughOpening(a: Vec, dx: number, dy: number, dz: number, maxT: number) {
  if (!dz) return false;
  const t = (GATE.z - a.z) / dz;
  if (t <= 0 || t > maxT) return false;
  const x = a.x + dx * t, y = a.y + dy * t;
  return Math.abs(x - GATE.x) <= GATE.half && y >= FLIGHT_FLOOR && y <= GATE.top;
}

// Guidance considers the whole opening. Only a completed segment can actually clear it.
export const aimedThroughGate = (a: Vec, dir: Vec) => throughOpening(a, dir.x, dir.y, dir.z, Infinity);
export const crossGate = (a: Vec, b: Vec) => throughOpening(a, b.x - a.x, b.y - a.y, b.z - a.z, 1);

export function onPad(p: Vec) {
  return Math.abs(p.y - FOOT - ROOF.y) < .2 && Math.abs(p.x - ROOF.x) <= ROOF.half && Math.abs(p.z - ROOF.z) <= ROOF.half;
}

export function resetRun(run: CanalRun, stage: 'waiting' | 'free' | 'drone', kills: number) {
  run.stage = stage;
  run.start = run.finish = -1;
  run.airborne = false;
  run.kills = kills;
}

export function formatTime(seconds: number) {
  const tenths = Math.round(seconds * 10);
  return Math.floor(tenths / 600) + ':' + String(Math.floor(tenths / 10) % 60).padStart(2, '0') + '.' + tenths % 10;
}

type Game = { started: boolean; paused: boolean; shooter: boolean; flying: boolean };
type Sample = { position: Vec; poseEpoch: number; elapsed: number; shooter: { stats: { kills: number } } };

/** Runs after the camera publishes active play time. Never writes to the sampled game or physics state. */
export function stepRun(run: CanalRun, game: Game, sample: Sample) {
  const { position: p, poseEpoch, elapsed } = sample;
  const kills = sample.shooter.stats.kills;
  if (!game.started || !game.shooter || run.epoch !== poseEpoch || kills < run.kills) {
    run.epoch = poseEpoch;
    resetRun(run, 'waiting', kills);
    return;
  }
  if (game.paused || run.stage === 'finished' || run.stage === 'free') return;
  if (!inDistrict(p)) {
    // A deliberate replay from the outer city stays armed while the pilot returns.
    if (run.stage === 'gate' || run.stage === 'roof') resetRun(run, 'free', kills);
    run.kills = kills;
    return;
  }
  if (run.stage === 'waiting' || run.stage === 'drone') {
    if (kills <= run.kills) return;
    run.stage = 'gate';
    // This frame's motion came before the kill. Only subsequent travel can score.
  } else if (run.stage === 'gate') {
    if (run.airborne && game.flying && crossGate(run.previous, p)) run.stage = 'roof';
  } else if (run.airborne && !game.flying && onPad(p)) {
    run.stage = 'finished';
    run.finish = elapsed;
    run.last = elapsed - run.start;
    run.best = Math.min(run.last, run.best);
  }
  if (game.flying && run.start < 0) run.start = elapsed;
  run.kills = kills;
  run.airborne = game.flying;
  Object.assign(run.previous, p);
}
