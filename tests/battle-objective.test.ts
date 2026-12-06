import { beforeEach, expect, it } from 'vitest';
import { BANISH, MODE, banish, resetBanish, stepBanish } from '../src/game/banish';
import { WA } from '../src/game/banishState';
import { BATTLE, battle, resetBattle, stepBattle } from '../src/game/celestialBattle';
import { PHASE, createShooter, type Vec3 } from '../src/game/combat';
import { updateFlowPaths } from '../src/game/combatFlow';
import { COMMAND, requestCommand } from '../src/game/commands';
import { resetCounter, settleCounter, tryCounter, updateCounterWindow } from '../src/game/counter';
import { counterState } from '../src/game/counterState';
import { buildTargets, createDroneSim } from '../src/game/drones';
import { notePointer, resetPointerMode } from '../src/game/pointerMode';
import { runtime } from '../src/game/runtime';
import { useGame } from '../src/game/store';
import { strike } from '../src/game/strike';
import { pressTarget } from '../src/game/swordString';
import { exposeWarden } from '../src/game/wardenCounter';
import { battleObjective } from '../src/ui/battleObjective';
import { readCombatFocus } from '../src/ui/combatFocus';
import { sampleWarden } from '../src/ui/EliteHud';
import { landCut, settle } from './sword-support';

const { shooter, position } = runtime;
const dt = 1 / 60;
function objective() {
  const focus = readCombatFocus({ target: -1, kind: 'search' });
  const action = battleObjective(focus, sampleWarden());
  return { ...action, target: action.marker ?? focus.target };
}

function refreshSight(clear: (from: Vec3, to: Vec3) => boolean = () => true) {
  buildTargets(shooter);
  updateFlowPaths(shooter, position, clear);
}
function placeWatcher(i: number, x = 0, z = -15, y = 30) {
  shooter.drones.phase[i] = PHASE.patrol;
  shooter.drones.los[i] = 1;
  Object.assign(shooter.drones.pos[i], { x, y, z });
  refreshSight();
}
function strikePress(target = -1) {
  requestCommand(shooter, COMMAND.context, target);
  stepBanish(banish, shooter, position, dt);
}
beforeEach(() => {
  Object.assign(shooter, createShooter());
  createDroneSim(shooter);
  shooter.drones.phase.fill(PHASE.dead);
  Object.assign(position, { x: 0, y: 30, z: 0 });
  Object.assign(shooter.aim, { origin: { ...position }, valid: true });
  resetBattle();
  resetBanish(banish, shooter);
  resetCounter();
  resetPointerMode();
  useGame.setState({ flying: true, touchScheme: 'classic', controlLab: 'standard' });
  placeWatcher(0);
});

it('teaches the current takeoff control even when a Watcher is already in reach', () => {
  useGame.setState({ flying: false });
  expect(objective()).toMatchObject({ kind: 'takeoff', text: expect.stringMatching(/Space/), marker: -1 });
  notePointer('touch');
  expect(objective().text).toMatch(/Hold Fly/i);
  useGame.setState({ touchScheme: 'twin' });
  expect(objective().text).toMatch(/Lift off/i);
  useGame.setState({ controlLab: 'draw' });
  expect(objective().text).toMatch(/Lift\b/);
});

it('marks the Watcher an untargeted press really reaches and rejects either blocked sightline', () => {
  shooter.drones.los[0] = 0;
  refreshSight();
  expect(objective()).toMatchObject({ kind: 'search', target: -1 });
  shooter.drones.los[0] = 1;
  refreshSight(() => false);
  expect(objective().kind).toBe('search');
  strikePress();
  expect(strike.phase).toBe(0);
  refreshSight();
  expect(objective()).toMatchObject({ kind: 'strike', target: 0 });
  strikePress();
  expect(objective()).toMatchObject({ kind: 'active', target: 0 });
});

it.each([
  [0, -BANISH.swordReach - 1, 30, /closer/i], [-25, -2, 30, /left/i], [25, -2, 30, /right/i],
  [0, -2, 55, /up/i], [0, -2, 5, /down/i],
] as const)('gives a bearing for an unreachable Watcher at (%s, %s, %s)', (x, z, y, bearing) => {
  placeWatcher(0, x, z, y);
  expect(objective()).toMatchObject({ kind: 'approach', target: 0, text: expect.stringMatching(bearing) });
  strikePress();
  expect(strike.phase).toBe(0);
});

it('follows actual contact through three cuts, then starts fresh on the next standing Watcher', () => {
  placeWatcher(1, 10, -25);
  for (const [before, wounds] of [['strike', 0], ['follow', 1], ['finish', 2]] as const) {
    expect(banish.wounds[0]).toBe(wounds);
    expect(objective()).toMatchObject({ kind: before, target: 0 });
    landCut(banish, shooter, 0, position);
    refreshSight();
  }
  expect(banish.mode[0]).toBeGreaterThanOrEqual(MODE.down);
  expect(objective()).toMatchObject({ kind: 'strike', target: 1 });
});

it('guides a turn away from a blocked retained string until the default press can actually switch', () => {
  placeWatcher(1, 12, -20);
  landCut(banish, shooter, 0, position);
  refreshSight((_from, to) => to !== shooter.targets[0].c);
  expect(pressTarget(banish, shooter, position)).toBe(0);
  expect(objective()).toMatchObject({ kind: 'approach', target: 1, text: expect.stringMatching(/right/i) });
  const { x, z } = shooter.targets[1].c, distance = Math.hypot(x, z);
  Object.assign(shooter.aim.dir, { x: x / distance, y: 0, z: z / distance });
  expect(objective()).toMatchObject({ kind: 'strike', target: 1 });
  settle(position);
  strikePress();
  expect(strike.target).toBe(1);
});

it('marks the current dive through contact, then the explicit queued target over the retained string', () => {
  placeWatcher(1, 12, -20);
  strikePress(0);
  strikePress(1);
  expect(objective()).toMatchObject({ kind: 'active', target: 0 });
  stepBanish(banish, shooter, shooter.targets[0].c, dt);
  expect(objective()).toMatchObject({ kind: 'queued', target: 1 });
  settle(position);
  stepBanish(banish, shooter, position, dt);
  expect(objective()).toMatchObject({ kind: 'active', target: 1 });
});

it('shows an accepted pending counter instead of asking for another input against the same charge', () => {
  placeWatcher(1, 12, -20);
  landCut(banish, shooter, 0, position);
  battle.charging = 1; battle.charge = BATTLE.windup / 2;
  updateCounterWindow(shooter, position, dt);
  expect(objective()).toMatchObject({ kind: 'counter', marker: 1 });
  requestCommand(shooter, COMMAND.context);
  expect(tryCounter(shooter, position)).toBe('pending');
  stepBanish(banish, shooter, position, dt);
  expect(settleCounter(shooter, position)).toBe('');
  updateCounterWindow(shooter, position, dt);
  expect(counterState.pending).toBe(1);
  expect(objective()).toMatchObject({ kind: 'queued', target: 1 });
});

it('prioritizes a Warden parry, an available counter, a Warden attack and a dart over ordinary strikes', () => {
  placeWatcher(5, 9, -30);
  const w = banish.wardens;
  w.active = 5; w.move[5] = WA.rush; w.phase[5] = WA.tell; w.tell[5] = 1;
  const bolt = w.bolts[0]; bolt.live = true; bolt.src = 5;
  Object.assign(bolt.p, position, { z: -2 }); bolt.v.z = 20;
  battle.charging = 0; battle.charge = BATTLE.windup / 2;
  updateCounterWindow(shooter, position, dt);
  expect(objective()).toMatchObject({ kind: 'shield', text: 'Hold V to raise your shield', marker: 5 });
  bolt.live = false;
  expect(objective()).toMatchObject({ kind: 'counter', marker: 0 });
  banish.guardTime[0] = .5;
  expect(objective().kind).toBe('defend');
  banish.guardTime[0] = 0;
  refreshSight(() => false);
  expect(objective().kind).toBe('defend');
  placeWatcher(0, 0, -BANISH.swordReach - 1);
  expect(objective().kind).toBe('defend');
  placeWatcher(0);
  battle.charge = 0;
  updateCounterWindow(shooter, position, dt);
  expect(objective()).toMatchObject({ kind: 'defend', marker: 5 });
  w.phase[5] = WA.idle;
  expect(objective()).toMatchObject({ kind: 'dart', marker: 0 });
});

it.each(['misses', 'expires', 'strikes stone'])('keeps a launched dart marked until it %s', outcome => {
  Object.assign(battle, { charging: 0, charge: BATTLE.windup });
  stepBattle(battle, shooter, position, dt, true, () => true);
  updateCounterWindow(shooter, position, dt);
  expect(battle.charging).toBe(-1);
  expect(objective()).toMatchObject({ kind: 'dart', target: 0 });
  if (outcome === 'misses') position.x = 2;
  if (outcome === 'expires') battle.bolts[0].age = BATTLE.boltLifetime - .1;
  if (outcome === 'strikes stone') stepBattle(battle, shooter, position, dt, true, () => true, () => false);
  expect(objective().kind).toBe('strike');
});

it('keeps an idle Warden visible while guiding an ordinary strike, then points out an earned opening', () => {
  placeWatcher(5, 9, -30);
  expect(sampleWarden()).toMatchObject({ i: 5, visible: true, defending: false });
  expect(objective()).toMatchObject({ kind: 'strike', target: 0 });
  exposeWarden(banish.wardens, 5);
  expect(objective()).toMatchObject({ kind: 'opening', target: 5 });
});

it('hands exploration back after the real victory threshold, including when the pilot lands', () => {
  shooter.stats.kills = BATTLE.goal;
  stepBattle(battle, shooter, position, dt, true, () => true);
  expect(objective()).toMatchObject({ kind: 'victory', marker: -1 });
  useGame.setState({ flying: false });
  expect(objective().text).toMatch(/fly on/i);
});
