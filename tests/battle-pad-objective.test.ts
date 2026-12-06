import { afterEach, expect, it } from 'vitest';
import { battle, resetBattle } from '../src/game/celestialBattle';
import { createShooter, PHASE } from '../src/game/combat';
import { counterState } from '../src/game/counterState';
import { flowPaths } from '../src/game/combatFlow';
import { runtime } from '../src/game/runtime';
import { useGame } from '../src/game/store';
import { battleObjective } from '../src/ui/battleObjective';
import { sampleWarden } from '../src/ui/EliteHud';

afterEach(() => { runtime.pad.active = false; });

it('names the pad actions for taking wing, striking, countering and shielding', () => {
  const { shooter, position } = runtime, aim = createShooter().aim;
  resetBattle();
  Object.assign(position, { x: 0, y: 30, z: 0 });
  Object.assign(shooter.aim, aim, { origin: { ...position }, valid: true });
  shooter.drones.count = 1;
  shooter.drones.phase[0] = PHASE.patrol;
  Object.assign(shooter.drones.pos[0], position, { z: -15 });
  Object.assign(shooter.targets[0], { c: { ...position, z: -15 }, alive: true, los: true });
  flowPaths[0] = 1;
  const focus = { target: 0, kind: 'strike' } as const, warden = sampleWarden();

  runtime.pad.active = true;
  useGame.setState({ flying: false });
  expect(battleObjective(focus, warden)).toMatchObject({ kind: 'takeoff', text: 'Press A to take wing' });
  useGame.setState({ flying: true });
  expect(battleObjective(focus, warden)).toMatchObject({ kind: 'strike', text: 'Press X to strike the marked Watcher' });
  battle.charging = 0;
  counterState.attacker = 0;
  expect(battleObjective(focus, warden)).toMatchObject({ kind: 'counter', text: 'Press X to counter' });
  const incoming = { ...warden, visible: true, incoming: true, i: 5 };
  expect(battleObjective(focus, incoming)).toMatchObject({ kind: 'shield', text: 'Hold LT to raise your shield' });
  runtime.pad.active = false;
  expect(battleObjective(focus, incoming)).toMatchObject({ kind: 'shield', text: 'Hold V to raise your shield' });
});
