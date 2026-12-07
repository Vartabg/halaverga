'use client';
import { useEffect, useState } from 'react';
import { battle, BATTLE, resetBattle } from '@/game/celestialBattle';
import { runtime } from '@/game/runtime';
import { banish, REBUKE_LINE } from '@/game/banishState';
import { useGame } from '@/game/store';
import { counterState } from '@/game/counterState';
import { COMMAND, requestCommand } from '@/game/commands';
import { pause, resume } from './useInput';
import { unlockBlasterAudio } from './audioUnlock';
import Modal from './Modal';
import CombatTarget from './CombatTarget';
import EliteHud, { sampleWarden } from './EliteHud';
import { readCombatFocus } from './combatFocus';
import { battleObjective } from './battleObjective';
import styles from './BattleHud.module.css';

function sample() {
  const warden = sampleWarden();
  const focus = readCombatFocus({ target: -1, kind: 'search' });
  return {
    warden, objective: battleObjective(focus, warden),
    ward: battle.ward, kills: battle.banished, status: battle.status, hurt: battle.hurt > 0,
    combo: banish.combo, rebuke: banish.clock - banish.rebukeT < REBUKE_LINE,
    fx: banish.fxSerial, modes: banish.mode.join(''), armor: banish.armor.join(''),
    slow: Math.min(1, Math.round((1 - counterState.scale) * 6.25) / 5), counters: counterState.serial,
  };
}

export default function BattleHud() {
  const [readout, setReadout] = useState(sample);
  const covered = useGame(s => s.paused || s.controlsOpen || s.voteOpen || s.panel || s.journal);
  useEffect(() => {
    function tick() {
      const next = sample();
      setReadout(old => JSON.stringify(old) === JSON.stringify(next) ? old : next);
      if (next.status === 'fallen' && !useGame.getState().paused) pause();
    }
    const id = setInterval(tick, 80);
    return () => clearInterval(id);
  }, []);
  const retry = () => {
    resetBattle(runtime.shooter.stats.kills);
    banish.resetRequested = true;
    runtime.reset = true;
    setReadout(sample());
    resume();
  };
  if (readout.status === 'fallen') return <Modal title="Your ward is broken" onClose={retry}>
    <p>The host has driven you back. Return to the Threshold of Hermon, take wing, and try again.</p>
    <button className={styles.retry} onClick={retry}>Return to the threshold</button>
  </Modal>;
  if (covered) return null;

  const { objective } = readout;
  const fighting = readout.status === 'battle';
  const counter = objective.kind === 'counter';
  return <>
    {fighting && <CombatTarget marker={objective.marker} />}
    {fighting && objective.kind !== 'takeoff' && <EliteHud s={readout.warden} />}
    {fighting && <button className={styles.attack} aria-label="Strike next demon" onPointerDown={e => e.stopPropagation()} onPointerUp={e => e.stopPropagation()}
      onClick={e => { e.stopPropagation(); unlockBlasterAudio(); requestCommand(runtime.shooter, COMMAND.context); }}>Strike</button>}
    <aside className={styles.mission} data-testid="battle-hud" data-combo={readout.combo} data-ward={readout.ward} data-banished={readout.kills} data-status={readout.status} data-banish-fx={readout.fx} data-modes={readout.modes} data-armor={readout.armor} data-counters={readout.counters} aria-label="Battle objective">
      <strong role="status" aria-atomic="true" data-action={objective.kind} data-testid={counter ? 'counter-prompt' : undefined}>{objective.text}</strong>
      {/* Beside the one action line, only the count and the ward (Garo, 2026-11-17: the screen was flooded with text). */}
      <div className={styles.progress}>
        <span className={styles.count}>{Math.min(BATTLE.goal, readout.kills)} / {BATTLE.goal}</span>
        <span className={styles.ward} role="img" aria-label={`Protective ward: ${readout.ward} of ${BATTLE.ward}`}>
          {[0, 1, 2].map(i => <i key={i} data-lit={readout.ward > i} />)}
        </span>
      </div>
    </aside>
    {readout.slow > 0 && <div className={styles.slow} style={{ opacity: readout.slow }} aria-hidden="true" />}
    {readout.rebuke && <p className={styles.rebuke} role="status">“May the Lord rebuke you!” <cite>Jude 9</cite></p>}
    {readout.hurt && <div className={styles.hurt} aria-hidden="true" />}
    <div className="sr-only" aria-live="polite">{`Protective ward ${readout.ward} of three. ${readout.kills} cast down.`}</div>
  </>;
}
