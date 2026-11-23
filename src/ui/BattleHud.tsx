'use client';
import { useEffect, useState } from 'react';
import { battle, BATTLE, resetBattle } from '@/game/celestialBattle';
import { resetFlightToThreshold, runtime } from '@/game/runtime';
import { banish, MODE, REBUKE_LINE, type Cue } from '@/game/banishState';
import { START } from '@/game/motion';
import { persistGame, useGame } from '@/game/store';
import { counterState } from '@/game/counterState';
import { pause } from './useInput';
import Modal from './Modal';
import CombatTarget from './CombatTarget';
import EliteHud from './EliteHud';
import styles from './BattleHud.module.css';

const CUES: Record<Cue, string> = {
  '': '', far: 'Too far · fly closer', notDown: 'Strike it down before you bind it',
  notBound: 'This Watcher is already being cast down', noTarget: '',
  guarded: 'Warden guarded · defend, then strike the opening',
};
const NEXT: Record<number, [string, string]> = {
  [-1]: ['Aim and press Strike · three cuts cast it down', 'Face a Watcher · Left-click or F to strike'],
  [MODE.free]: ['Aim and press Strike · three cuts cast it down', 'Face a Watcher · Left-click or F to strike'],
  [MODE.staggered]: ['Strike again · next cut', 'Click or F again · next cut'],
  [MODE.down]: ['Strike again · bind it in chains', 'Click or F · bind it in chains'],
  [MODE.bound]: ['Turn to the next Watcher · keep moving', 'Click or F · chain to the next Watcher'],
  [MODE.cast]: ['Turn to the next Watcher · keep moving', 'Click or F · chain to the next Watcher'],
};
const nextStep = () => { const i = banish.last; return i >= 0 && runtime.shooter.targets[i]?.alive ? banish.mode[i] : -1; };
const sample = () => ({
  ward: battle.ward, kills: battle.banished, status: battle.status, hurt: battle.hurt > 0, charging: battle.charging >= 0,
  wave: battle.wave, waveKilled: battle.waveKilled, waveTotal: battle.waveTotal, waveLabel: battle.waveLabel, waveTitle: battle.waveTitle,
  banner: battle.bannerT > 0 ? battle.banner : '',
  victoryOpen: battle.status === 'victory' && !battle.victoryDismissed && battle.victoryDelay <= 0,
  combo: banish.combo, next: nextStep(), teaching: battle.clock < 5, rebuke: banish.clock - banish.rebukeT < REBUKE_LINE,
  fx: banish.fxSerial, modes: banish.mode.join(''), counter: counterState.attacker >= 0,
  slow: Math.min(1, Math.round((1 - counterState.scale) * 6.25) / 5), counters: counterState.serial,
  cue: (banish.clock - banish.cueT < 1.4 ? banish.cue : '') as Cue,
});

export default function BattleHud({ onEnter }: { onEnter: () => void }) {
  const [readout, setReadout] = useState(sample), paused = useGame(s => s.paused);

  useEffect(() => {
    const tick = () => {
      const s = sample();
      setReadout(old => Object.keys(s).every(k => s[k as keyof typeof s] === old[k as keyof typeof s]) ? old : s);
      const modalOpen = s.status === 'fallen' || s.victoryOpen;
      const g = useGame.getState();
      if (modalOpen !== g.battleModal) useGame.setState({ battleModal: modalOpen });
      if (modalOpen && !g.paused) pause();
    };
    tick();
    const id = setInterval(tick, 100);
    return () => { clearInterval(id); useGame.setState({ battleModal: false }); };
  }, []);

  const fightAgain = () => {
    resetBattle(runtime.shooter.stats.kills);
    banish.resetRequested = true;
    resetFlightToThreshold();
    runtime.reset = true;
    useGame.setState({ flying: false, landing: false, checkpoint: START, battleModal: false });
    persistGame();
    setReadout(sample());
    onEnter();
  };

  const continueFlight = () => {
    battle.victoryDismissed = true;
    useGame.setState({ battleModal: false });
    setReadout(sample());
    onEnter();
  };

  if (readout.status === 'fallen') return <Modal title="Your ward is broken" onClose={fightAgain}>
    <p>The Watchers have driven you back. Return to the Oath Stone on Mount Hermon and begin the battle anew.</p>
    <button autoFocus className={styles.retry} onClick={fightAgain}>Return to the summit</button>
  </Modal>;

  if (readout.victoryOpen) return <Modal title="The Watchers are cast down" onClose={continueFlight}>
    <p>You broke the vanguard, silenced the Cinder Cantor, and cast down the Chief Warden over Mount Hermon.</p>
    <div className={styles.modalActions}>
      <button autoFocus className={styles.retry} onClick={fightAgain}>Fight again</button>
      <button className={styles.ghost} onClick={continueFlight}>Continue free flight</button>
    </div>
  </Modal>;

  if (paused) return null;

  const progressText = readout.status === 'victory'
    ? 'Victory · continue your flight'
    : readout.wave === 2
      ? `1v1 Boss Duel${readout.combo > 1 ? ` · ${readout.combo} hit chain` : ''}`
      : `${readout.waveKilled} / ${readout.waveTotal} cast down${readout.combo > 1 ? ` · ${readout.combo} hit chain` : ''}`;

  return <>
    <CombatTarget /><EliteHud />
    <aside className={styles.mission} data-testid="battle-hud" data-wave={readout.wave + 1} data-combo={readout.combo}
      data-ward={readout.ward} data-banished={readout.kills} data-status={readout.status} data-banish-fx={readout.fx}
      data-modes={readout.modes} data-armor={banish.armor.join('')} data-counters={readout.counters} aria-label="Battle objective">
      <span className={styles.chapter}>{readout.combo > 1 ? `${readout.combo} STRIKE CHAIN` : readout.status === 'victory' ? 'MOUNT HERMON CLEARED' : readout.waveLabel}</span>
      <strong>{readout.status === 'victory' ? 'The host is cast down' : readout.waveTitle}</strong>
      <span>{progressText}</span>
      <div className={styles.ward} aria-label={`Protective ward: ${readout.ward} of ${BATTLE.ward}`}>
        {[0, 1, 2].map(i => <i key={i} data-lit={readout.ward > i} />)}<span>WARD</span>
      </div>
    </aside>
    {readout.banner && <p className={styles.waveBanner} role="status" data-testid="wave-banner">{readout.banner}</p>}
    {readout.slow > 0 && <div className={styles.slow} style={{ opacity: readout.slow }} aria-hidden="true" />}
    {readout.counter && <p className={styles.counter} role="status" data-testid="counter-prompt"><span className={styles.coarse}>Strike · counter!</span><span className={styles.fine}>Click or F · counter!</span></p>}
    {readout.charging && !readout.counter && <p className={styles.warning} role="status">Fiery dart · raise the shield or keep moving</p>}
    {readout.rebuke && <p className={styles.rebuke} role="status">“May the Lord rebuke you!” <cite>Jude 9</cite></p>}
    {CUES[readout.cue] && <p className={styles.cue} role="status">{CUES[readout.cue]}</p>}
    {readout.status === 'battle' && readout.wave === 0 && readout.teaching && readout.combo === 0 && readout.kills === 0 && readout.fx === 0 && NEXT[readout.next]?.[0] && <p className={styles.next} role="status" data-testid="next-move">
      <span className={styles.coarse}>{NEXT[readout.next][0]}</span><span className={styles.fine}>{NEXT[readout.next][1]}</span></p>}
    {readout.hurt && <div className={styles.hurt} aria-hidden="true" />}
    <div className="sr-only" aria-live="polite">{readout.status === 'victory' ? 'Victory. The Watchers are cast down.' : `${readout.waveLabel}: ${readout.waveTitle}. Protective ward ${readout.ward} of three. ${readout.kills} Watchers cast down.`}</div>
  </>;
}
