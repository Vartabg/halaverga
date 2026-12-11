import { useEffect, useRef, useState } from 'react';
import { APPROACH, aimedThroughGate, canal, formatTime, GATE, inDistrict, onPad, ROOF, type RunStage } from '@/game/canalRun';
import { FOOT, type Vec } from '@/game/motion';
import { runtime } from '@/game/runtime';
import { useGame } from '@/game/store';
import styles from './Canal.module.css';

const spoken: Record<RunStage, string> = {
  waiting: '', free: '', drone: 'Canal run. Take down a drone to light the gate.',
  gate: 'Canal run. Fly through the amber gate at the broken viaduct below ten metres. Pause to leave the run.',
  roof: 'Gate cleared. Climb to seventy metres, then look down and land on the marked roof.',
  finished: 'Canal run complete.',
};

function replayTarget(p: Vec) {
  let near = Infinity, aim: Vec = GATE;
  for (const t of runtime.shooter.targets) {
    if (!t.alive) continue;
    const d = Math.hypot(t.c.x - p.x, t.c.y - p.y, t.c.z - p.z);
    if (d < near) { near = d; aim = t.c; }
  }
  return aim;
}

// Screen-space bearing from the current view. A target directly behind calls for a turn, not a dive.
function bearing(x: number, y: number, z: number) {
  const { right, up, dir } = runtime.shooter.aim;
  const side = x * right.x + y * right.y + z * right.z;
  const above = x * up.x + y * up.y + z * up.z;
  const ahead = x * dir.x + y * dir.y + z * dir.z;
  if (ahead <= 0) return side < 0 ? -90 : 90;
  return Math.hypot(side, above) < ahead * .08 ? 0 : Math.round(Math.atan2(side, above) * 180 / Math.PI);
}

export default function CanalHud() {
  const [stage, setStage] = useState(canal.stage);
  const arrow = useRef<SVGSVGElement>(null), distance = useRef<HTMLSpanElement>(null);
  const action = useRef<HTMLElement>(null), clock = useRef<HTMLTimeElement>(null);
  const lesson = useGame(s => s.hintVisible);
  const busy = useGame(s => !!(s.limitHint || s.message || s.descendBlocked || (s.flying && s.canLand)));
  useEffect(() => {
    const update = () => {
      const { elapsed, position: p, landTarget } = runtime;
      const visible = canal.stage === 'finished' && elapsed - canal.finish > 8 ? 'free' : canal.stage;
      if (visible !== stage) { setStage(visible); return; }
      if (!action.current || !arrow.current || !distance.current || !clock.current) return;
      const replay = stage === 'drone', gate = stage === 'gate';
      const linedUp = landTarget && onPad({ x: landTarget.x, y: landTarget.y + FOOT, z: landTarget.z });
      const climb = !linedUp && p.y < ROOF.y + 5;
      const aim = replay ? replayTarget(p) : gate ? GATE : climb ? APPROACH : ROOF;
      const x = aim.x - p.x, y = aim.y - p.y, z = aim.z - p.z;
      const instruction = replay ? (inDistrict(p) ? 'Take down a drone' : 'Return to the canal')
        : gate ? 'Clear gate below 10 m' : climb ? 'Climb to 70 m'
        : linedUp ? 'Land on the pad' : Math.hypot(x, z) < 12 ? 'Look down at the pad' : 'Fly to the roof';
      if (action.current.textContent !== instruction) action.current.textContent = instruction;
      const metres = Math.round(Math.hypot(x, y, z)) + ' m';
      if (distance.current.textContent !== metres) distance.current.textContent = metres;
      const aligned = gate && aimedThroughGate(p, runtime.shooter.aim.dir);
      arrow.current.style.transform = 'rotate(' + (aligned ? 0 : bearing(x, y, z)) + 'deg)';
      clock.current.textContent = canal.start < 0 ? 'Ready' : formatTime(elapsed - canal.start);
    };
    update();
    const timer = setInterval(update, 100);
    return () => clearInterval(timer);
  }, [stage]);
  const done = stage === 'finished', active = stage === 'gate' || stage === 'roof' || stage === 'drone';
  return <>
    <div className="sr-only" role="status">{spoken[stage]}{done && ' Time ' + formatTime(canal.last) + '. Pause to replay.'}</div>
    {(done || active) && <aside aria-label="Canal run" className={styles.strip}
      data-testid="canal-run" data-stage={stage} data-lesson={lesson} data-busy={busy}>
      {active ? <>
        <svg ref={arrow} width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="M10 1 18 18 10 14 2 18Z" fill="currentColor" /></svg>
        <div><span>Canal run{stage === 'gate' ? ' · 1/2' : stage === 'roof' ? ' · 2/2' : ''}</span><strong ref={action} /></div>
        <div className={styles.numbers}><time ref={clock} /><span ref={distance} /></div>
      </> : <>
        <div><span>Canal run complete</span><strong>Pause to replay</strong></div>
        <div className={styles.numbers}><time>{formatTime(canal.last)}</time><span>Best {formatTime(canal.best)}</span></div>
      </>}
    </aside>}
  </>;
}
