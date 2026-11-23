import { describe, expect, it } from 'vitest';
import { PHASE, createShooter, droneAlive } from '../src/game/combat';
import { advanceDrones, buildTargets, createDroneContext, createDroneSim } from '../src/game/drones';
import { PATROLS, patrolPosition } from '../src/game/dronePatrols';
import { createBanish, resetBanish } from '../src/game/banish';
import { BATTLE, createBattle } from '../src/game/celestialBattle';
import { armorFor } from '../src/game/encounter';
import { absorbEliteStrike } from '../src/game/eliteCombat';
import { exposeWarden, reserveWardenCounter } from '../src/game/wardenCounter';
import { WAVES, resetDroneWaves, spawnWaveSlot, stepWaves } from '../src/game/waves';
import { START } from '../src/game/motion';
import { heightAt } from '../src/world/massifData';
import { makeNearMassif } from '../src/world/nearMassifData';

const clearAll = () => true;

function killSlot(s: ReturnType<typeof createShooter>, i: number) {
  s.drones.hp[i] = 0;
  s.drones.phase[i] = PHASE.dying;
  s.drones.phaseT[i] = 0;
  s.stats.kills++;
  buildTargets(s);
}

describe('3-wave Mount Hermon summit battle', () => {
  it('starts with Wave 1 [0, 1, 2] active, Waves 2 & 3 dormant, and never auto-respawns defeated Watchers', () => {
    const s = createShooter(), sim = createDroneSim(s), ctx = createDroneContext();
    buildTargets(s);
    for (const i of [0, 1, 2]) {
      expect(s.drones.phase[i]).toBe(PHASE.patrol);
      expect(droneAlive(s.drones, i)).toBe(true);
    }
    for (const i of [3, 4, 5, 6, 7]) {
      expect(s.drones.phase[i]).toBe(PHASE.dead);
      expect(s.drones.hp[i]).toBe(0);
      expect(droneAlive(s.drones, i)).toBe(false);
    }
    killSlot(s, 0);
    // Advance 12 seconds (> legacy 8 s respawn): slot 0 finishes hit-stop burst and stays dead.
    let burstSeen = false;
    for (let k = 0; k < 720; k++) {
      ctx.dt = 1 / 60; s.clock += 1 / 60;
      advanceDrones(s, sim, ctx, clearAll);
      if (s.events.some(e => e.kind === 'burst' && e.drone === 0)) burstSeen = true;
    }
    expect(burstSeen).toBe(true);
    expect(s.drones.phase[0]).toBe(PHASE.dead);
    expect(droneAlive(s.drones, 0)).toBe(false);
  });

  it('keeps every patrol point clear of Mount Hermon relief and near-summit stone solids', () => {
    const massif = makeNearMassif();
    const out = { x: 0, y: 0, z: 0 };
    for (const p of PATROLS) {
      const period = 2 * Math.PI / p.omega;
      for (let k = 0; k < 32; k++) {
        patrolPosition(p, period * k / 32, out);
        expect(out.y, `${p.id} terrain`).toBeGreaterThanOrEqual(heightAt(out.x, out.z) + 5);
        for (const solid of massif.solids) {
          const dx = Math.max(0, Math.abs(out.x - solid.position[0]) - solid.size[0]);
          const dy = Math.max(0, Math.abs(out.y - solid.position[1]) - solid.size[1]);
          const dz = Math.max(0, Math.abs(out.z - solid.position[2]) - solid.size[2]);
          expect(Math.hypot(dx, dy, dz), `${p.id} solid`).toBeGreaterThanOrEqual(4);
        }
      }
    }
    massif.geometry.dispose();
    massif.terrains.forEach(t => t.geometry.dispose());
  });

  it('lifts Wave 2 & 3 fly-in starts and midpoints cleanly above terrain from varied player positions', () => {
    const s = createShooter(), sim = createDroneSim(s), ban = createBanish();
    resetBanish(ban, s);
    for (const player of [START, { x: -18, y: 28, z: 38 }, { x: 22, y: 42, z: -10 }]) {
      for (const slot of [3, 4, 7, 5]) {
        spawnWaveSlot(s, sim, ban, slot, player, clearAll);
        const a = sim.flyStart[slot], b = sim.flyEnd[slot];
        expect(a.y, `slot ${slot} start`).toBeGreaterThanOrEqual(heightAt(a.x, a.z) + 10);
        const mx = (a.x + b.x) * .5, my = (a.y + b.y) * .5, mz = (a.z + b.z) * .5;
        expect(my, `slot ${slot} mid`).toBeGreaterThanOrEqual(heightAt(mx, mz) + 5);
        expect(s.drones.phase[slot]).toBe(PHASE.arriving);
        expect(ban.wardens.cool[slot]).toBeCloseTo(.8, 5);
      }
    }
  });

  it('progresses Wave 1 -> Wave 2 (Cinder Cantor) -> Wave 3 (Chief Warden Boss) -> Victory, and resets cleanly', () => {
    const s = createShooter(), sim = createDroneSim(s), ban = createBanish(), b = createBattle(0);
    resetBanish(ban, s);
    const step = (sec: number, paused = false) => {
      const steps = Math.round(sec * 60);
      for (let k = 0; k < steps; k++) stepWaves(b, ban, s, sim, START, 1 / 60, paused, clearAll);
    };

    // Wave 1 clear: takes 1 damage first to verify +1 Ward restoration entering Wave 2.
    b.ward = 2;
    for (const i of WAVES[0].slots) killSlot(s, i);
    step(1.0);
    expect(b.wave).toBe(0); // still in inter-wave breath
    step(1.0);
    expect(b.wave).toBe(1);
    expect(b.ward).toBe(BATTLE.ward);
    expect(b.banner).toBe(WAVES[1].banner);
    for (const i of WAVES[1].slots) {
      expect(s.drones.phase[i]).toBe(PHASE.arriving);
      expect(s.targets[i].alive).toBe(true); // targets rebuilt immediately on spawn
    }
    expect(ban.armor[7]).toBe(2);

    // Wave 2 clear -> Wave 3 1v1 Chief Warden duel (3 armor, zero minions).
    for (const i of WAVES[1].slots) killSlot(s, i);
    step(2.2);
    expect(b.wave).toBe(2);
    expect(b.waveTotal).toBe(1);
    expect(s.drones.phase[5]).toBe(PHASE.arriving);
    expect(ban.armor[5]).toBe(3);
    for (const i of [0, 1, 2, 3, 4, 6, 7]) expect(droneAlive(s.drones, i)).toBe(false);

    // Wave 3 clear -> Victory with 1.6 s dramatic beat (ticks down even while grounded/unpaused).
    killSlot(s, 5);
    step(0.1);
    expect(b.status).toBe('victory');
    expect(b.victoryDelay).toBeGreaterThan(1.3);
    step(1.7);
    expect(b.victoryDelay).toBe(0);
    b.victoryDismissed = true;
    step(0.5);
    expect(b.victoryDismissed).toBe(true);

    // Full reset from Victory / mid-Wave 3 restores Wave 1 cleanly.
    resetDroneWaves(s, sim);
    resetBanish(ban, s);
    for (const i of [0, 1, 2]) expect(droneAlive(s.drones, i)).toBe(true);
    for (const i of [3, 4, 5, 6, 7]) expect(droneAlive(s.drones, i)).toBe(false);
  });

  it('gives Chief Warden 3 armor layers: opener cracks layer 1, then two defended counters crack layers 2 & 3', () => {
    const s = createShooter(), ban = createBanish();
    createDroneSim(s); resetBanish(ban, s);
    expect(armorFor(5)).toBe(3);
    expect(armorFor(7)).toBe(2);
    expect(ban.armor[5]).toBe(3);

    // Opener breaks 3 -> 2 without counter.
    expect(absorbEliteStrike(ban, s, 5)).toBe(true);
    expect(ban.armor[5]).toBe(2);
    // Un-countered spam at armor 2 is repelled.
    expect(absorbEliteStrike(ban, s, 5)).toBe(true);
    expect(ban.armor[5]).toBe(2);
    // First defended counter breaks 2 -> 1.
    exposeWarden(ban.wardens, 5, true); reserveWardenCounter(ban.wardens, 5);
    expect(absorbEliteStrike(ban, s, 5)).toBe(true);
    expect(ban.armor[5]).toBe(1);
    // Second defended counter breaks 1 -> 0 and passes through to the casting finisher!
    exposeWarden(ban.wardens, 5, false); reserveWardenCounter(ban.wardens, 5);
    expect(absorbEliteStrike(ban, s, 5)).toBe(false);
    expect(ban.armor[5]).toBe(0);
  });
});
