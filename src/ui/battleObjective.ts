import { banish, WA, type Cue } from '@/game/banishState';
import { battle, BATTLE } from '@/game/celestialBattle';
import { canDive, dartIntercept } from '@/game/counter';
import { counterState } from '@/game/counterState';
import { isElite } from '@/game/encounter';
import { touchMode } from '@/game/pointerMode';
import { runtime } from '@/game/runtime';
import { useGame } from '@/game/store';
import { LAST } from '@/game/swordString';
import { approachInstruction, type CombatFocus } from './combatFocus';
import type { WardenReadout } from './EliteHud';

const feedback: Record<Cue, string> = {
  '': '', far: 'Fly closer before striking', guarded: 'Dodge the Warden’s attack to open its guard',
  notDown: 'Strike the Watcher before binding it', notBound: 'Find the next Watcher', noTarget: '',
};

/** The marker override points out an immediate threat. Otherwise the ring follows the ordinary combat focus. */
function action(kind: string, text: string, marker?: number) { return { kind, text, marker }; }

function dartSource() {
  let soonest = Infinity;
  let source = battle.charging !== counterState.pending ? battle.charging : -1;
  for (const bolt of battle.bolts) {
    if (!bolt.live) continue;
    const eta = dartIntercept(bolt.p, bolt.v, runtime.position, BATTLE.hitRadius);
    if (eta > 0 && eta < soonest && eta <= BATTLE.boltLifetime - bolt.age) {
      soonest = eta;
      source = bolt.src;
    }
  }
  return source;
}

export function battleObjective(focus: CombatFocus, warden: WardenReadout) {
  const game = useGame.getState(), pad = runtime.pad.active, touch = touchMode();
  const press = pad ? 'Press X' : touch ? 'Tap Strike' : 'Press C';
  if (battle.status === 'victory') return action('victory', 'The pass is clear. Fly on.', -1);
  if (!game.flying) {
    const lift = game.controlLab !== 'standard' ? 'Use Lift to take wing'
      : game.touchScheme === 'twin' ? 'Use Lift off to take wing' : 'Hold Fly to take wing';
    return action('takeoff', pad ? 'Press A to take wing' : touch ? lift : 'Press Space to take wing', -1);
  }
  if (warden.visible && warden.incoming) return action('shield', pad ? 'Hold LT to raise your shield' : touch ? 'Hold shield now' : 'Hold V to raise your shield', warden.i);
  const attacker = counterState.attacker;
  if (attacker >= 0 && attacker !== counterState.pending && banish.guardTime[attacker] <= 0 && canDive(runtime.shooter, runtime.position, attacker))
    return action('counter', press + ' to counter', counterState.attacker);
  if (warden.visible && warden.defending) {
    const text = warden.move === WA.rush ? 'Dodge sideways out of the rush'
      : warden.move === WA.fan ? 'Hover in the gap between the darts'
      : warden.move === WA.sweep ? 'Back away from the sweeping blade' : 'Dodge the Warden’s volley';
    return action('defend', text, warden.i);
  }
  const dart = dartSource();
  if (dart >= 0) return action('dart', 'Keep moving to dodge the dart', dart);
  if (focus.kind === 'active') return action('active', 'Closing in for the strike');
  if (focus.kind === 'queued' || counterState.pending >= 0) return action('queued', 'Your next strike is queued');
  if (banish.clock - banish.cueT < 1.4 && feedback[banish.cue]) return action('feedback', feedback[banish.cue]);
  if (focus.kind === 'search') return action('search', 'Fly into the open gorge to find a Watcher');
  if (focus.kind === 'approach') {
    if (isElite(focus.target) && banish.guardTime[focus.target] > 0) return action('bait', 'Give the Warden room to attack');
    return action('approach', approachInstruction(focus.target));
  }

  const i = focus.target;
  if (isElite(i)) {
    if (banish.wardens.open[i] > 0 && banish.wardens.pending !== i) return action('opening', press + ' while its guard is open');
    if (banish.armor[i] === 1) return action('bait', 'Dodge its next attack to open its guard');
    if (banish.armor[i] > 1) return action('armor', press + ' to break its armor');
  }
  if (banish.wounds[i] >= LAST || isElite(i)) return action('finish', press + ' for the finishing blow');
  if (banish.wounds[i] > 0) return action('follow', press + ' again for the second cut');
  return action('strike', press + ' to strike the marked Watcher');
}
