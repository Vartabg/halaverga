import { banish, MODE } from '@/game/banishState';
import { flowPaths } from '@/game/combatFlow';
import { canDive } from '@/game/counter';
import { counterState } from '@/game/counterState';
import { runtime } from '@/game/runtime';
import { strike } from '@/game/strike';
import { pressTarget } from '@/game/swordString';

export type CombatFocus = { target: number; kind: 'search' | 'approach' | 'strike' | 'counter' | 'active' | 'queued' };

/** The target of the current action, or a visible Watcher the pilot can approach. */
export function readCombatFocus(out: CombatFocus) {
  const s = runtime.shooter, player = runtime.position;
  out.target = -1;
  out.kind = 'search';
  if (!s.aim.valid) return out;
  if (strike.phase === 1 && s.targets[strike.target]?.alive) {
    out.target = strike.target;
    out.kind = 'active';
    return out;
  }
  const queued = strike.queued;
  const explicit = queued && strike.queueTarget >= 0 && banish.mode[strike.queueTarget] < MODE.down;
  const counter = counterState.attacker;
  const target = explicit ? strike.queueTarget : counter >= 0 ? counter : pressTarget(banish, s, player);
  if (canDive(s, player, target) && banish.guardTime[target] <= 0) {
    out.target = target;
    out.kind = queued ? 'queued' : counter === target ? 'counter' : 'strike';
    return out;
  }

  let nearest = Infinity;
  for (let i = 0; i < s.drones.count; i++) {
    const t = s.targets[i];
    if (!t.alive || !t.los || !flowPaths[i] || banish.mode[i] >= MODE.down) continue;
    const distance = Math.hypot(t.c.x - player.x, t.c.y - player.y, t.c.z - player.z);
    if (distance >= nearest) continue;
    nearest = distance;
    out.target = i;
    out.kind = 'approach';
  }
  return out;
}

export function approachInstruction(target: number) {
  const { aim, targets } = runtime.shooter, p = targets[target].c;
  const x = p.x - aim.origin.x, y = p.y - aim.origin.y, z = p.z - aim.origin.z;
  const side = x * aim.right.x + y * aim.right.y + z * aim.right.z;
  const up = x * aim.up.x + y * aim.up.y + z * aim.up.z;
  const ahead = x * aim.dir.x + y * aim.dir.y + z * aim.dir.z;
  if (ahead > 0 && Math.max(Math.abs(side), Math.abs(up)) < ahead * .32) return 'Fly closer to the marked Watcher';
  if (Math.abs(up) > Math.abs(side) && ahead > 0) return up > 0 ? 'Look up toward the Watcher' : 'Look down toward the Watcher';
  return side < 0 ? 'Turn left toward the Watcher' : 'Turn right toward the Watcher';
}
