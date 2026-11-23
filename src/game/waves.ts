import { heightAt } from '@/world/massifData';
import { DRONE_HP, PHASE, droneAlive, pushEvent, type ShooterState, type Vec3 } from './combat';
import { BATTLE, type BattleState } from './celestialBattle';
import { BANISH, MODE, WA, type BanishState } from './banishState';
import { armorFor } from './encounter';
import { PATROLS, flyInStart, patrolPosition } from './dronePatrols';
import { buildTargets, initDroneSlot, type DroneSim } from './drones';

export type WaveDef = {
  label: string;
  title: string;
  banner: string;
  slots: readonly number[];
  delayBefore: number;
};

/** 3-Wave Summit Battle over Mount Hermon: Vanguard -> Flankers + Cinder Cantor -> 1v1 Chief Warden Boss. */
export const WAVES: readonly WaveDef[] = [
  { label: 'WAVE I OF III', title: 'Break the Vanguard', banner: 'WAVE I · THE VANGUARD', slots: [0, 1, 2], delayBefore: 0 },
  { label: 'WAVE II OF III', title: 'Silence the Cantor', banner: 'WAVE II · THE CINDER CANTOR', slots: [3, 4, 7], delayBefore: 1.8 },
  { label: 'FINAL DUEL · WAVE III', title: 'Cast down the Chief Warden', banner: 'FINAL DUEL · THE CHIEF WARDEN', slots: [5], delayBefore: 2.0 },
];

const FLY_DUR = 1.6, FLY_CEILING = 95;
const copy = (o: Vec3, a: Vec3) => { o.x = a.x; o.y = a.y; o.z = a.z; return o; };
const zero = (o: Vec3) => { o.x = o.y = o.z = 0; };

/** Resets every Watcher slot back to Wave 1 summit formation (0..2 active, 3..7 dormant). */
export function resetDroneWaves(s: ShooterState, sim: DroneSim) {
  sim.dodger = -1;
  s.drones.flashHist.fill(-Infinity);
  s.drones.lastHit.fill(-1e9);
  for (let i = 0; i < s.drones.count; i++) initDroneSlot(s, sim, i, i < 3);
  buildTargets(s);
}

/** Lifts a fly-in candidate well above local Mount Hermon relief and verifies midpoint terrain clearance. */
function safeFlyStart(end: Vec3, player: Vec3, k: number, out: Vec3): boolean {
  flyInStart(end, player, k, out);
  out.y = Math.min(FLY_CEILING, Math.max(end.y + 18, heightAt(out.x, out.z) + 14));
  const mx = (out.x + end.x) * .5, my = (out.y + end.y) * .5, mz = (out.z + end.z) * .5;
  return out.y >= heightAt(out.x, out.z) + 10 && my >= heightAt(mx, mz) + 6;
}

/** Swoops Watcher slot `i` into its summit formation from clear sky and resets its combat/Warden state. */
export function spawnWaveSlot(s: ShooterState, sim: DroneSim, ban: BanishState, i: number, player: Vec3, clear: (a: Vec3, b: Vec3) => boolean) {
  const f = s.drones, start = sim.flyStart[i], end = sim.flyEnd[i];
  sim.flyDur[i] = FLY_DUR;
  patrolPosition(PATROLS[i], 0, end);
  let found = false;
  for (let k = 0; k < 8; k++) {
    if (safeFlyStart(end, player, k, start) && clear(start, end)) { found = true; break; }
  }
  if (!found) {
    safeFlyStart(end, player, 0, start);
    start.y = Math.min(FLY_CEILING, Math.max(start.y, end.y + 24));
  }
  initDroneSlot(s, sim, i, true);
  copy(f.pos[i], start); copy(sim.prev[i], start); zero(sim.vel[i]);
  f.hp[i] = DRONE_HP; f.phase[i] = PHASE.arriving; f.phaseT[i] = 0; f.los[i] = 1;
  // Reset banishment and per-slot Warden tactical clocks so newly arriving elites never skip their intro rhythm.
  ban.mode[i] = MODE.free; ban.resist[i] = BANISH.resistance; ban.timer[i] = 0;
  ban.wounds[i] = 0; ban.armor[i] = armorFor(i); ban.guardTime[i] = 0; ban.retaliate[i] = 0;
  ban.hit[i] = 0; ban.struck[i] = 0; ban.twist[i] = 0; ban.blow[i] = -1; ban.blowAt[i] = -1;
  zero(ban.vel[i]); ban.spin[i] = 0;
  const w = ban.wardens;
  w.phase[i] = WA.idle; w.cool[i] = .8; w.turns[i] = 0; w.streak[i] = 0; w.fierce[i] = 0;
  w.engage[i] = 0; w.open[i] = 0; w.opened[i] = 0; w.navSet[i] = 0; w.navLost[i] = 0; w.relocate[i] = 0;
  pushEvent(s, 'arrive', start, end, null, i);
}

function clearProjectiles(b: BattleState, ban: BanishState) {
  b.charging = -1; b.charge = 0;
  for (const o of b.bolts) o.live = false;
  for (const o of ban.wardens.bolts) o.live = false;
}

/** Authoritative 3-wave progression & victory writer. Always ticks bannerT/victoryDelay while unpaused (even when grounded). */
export function stepWaves(b: BattleState, ban: BanishState, s: ShooterState, sim: DroneSim, player: Vec3,
  dt: number, paused: boolean, clear: (a: Vec3, b: Vec3) => boolean) {
  if (paused) return;
  const step = Math.min(.05, Math.max(0, dt));
  if (b.bannerT > 0) { b.bannerT = Math.max(0, b.bannerT - step); if (b.bannerT === 0) b.banner = ''; }
  if (b.status === 'victory') {
    if (!b.victoryDismissed && b.victoryDelay > 0) b.victoryDelay = Math.max(0, b.victoryDelay - step);
    return;
  }
  if (b.status !== 'battle') return;

  const current = WAVES[b.wave] ?? WAVES[0];
  let alive = 0;
  for (const i of current.slots) if (droneAlive(s.drones, i)) alive++;
  const killedInWave = current.slots.length - alive;
  let prior = 0;
  for (let w = 0; w < b.wave; w++) prior += WAVES[w].slots.length;
  b.waveKilled = killedInWave;
  b.waveTotal = current.slots.length;
  b.waveLabel = current.label;
  b.waveTitle = current.title;
  b.banished = prior + killedInWave;

  if (alive > 0) { b.waveDelay = 0; return; }

  // Current wave is cleared: let dying hit-stop finish ('burst' fires at 0.08 s) during the inter-wave breath.
  clearProjectiles(b, ban);
  if (b.wave < WAVES.length - 1) {
    const next = WAVES[b.wave + 1];
    b.waveDelay += step;
    if (b.waveDelay < next.delayBefore) return;
    b.waveDelay = 0;
    b.wave++;
    b.ward = Math.min(BATTLE.ward, b.ward + 1);
    b.waveKilled = 0;
    b.waveTotal = next.slots.length;
    b.waveLabel = next.label;
    b.waveTitle = next.title;
    b.banner = next.banner;
    b.bannerT = 2.8;
    b.nextAttack = b.clock + 2.2;
    for (const i of next.slots) spawnWaveSlot(s, sim, ban, i, player, clear);
    buildTargets(s);
    return;
  }

  // Final wave (Chief Warden) cast down: declare Victory with a brief dramatic beat before opening the Victory card.
  b.status = 'victory';
  b.victoryDelay = 1.6;
  b.victoryDismissed = false;
  b.banner = 'THE WATCHERS ARE CAST DOWN';
  b.bannerT = 3.5;
}
