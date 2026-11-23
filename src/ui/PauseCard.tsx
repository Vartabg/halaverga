import { useEffect, useId, useRef, useState } from 'react';
import { persistGame, useGame } from '@/game/store';
import { exitOwnPointerLock, resetFlightToThreshold, runtime } from '@/game/runtime';
import { resetBattle } from '@/game/celestialBattle';
import { banish } from '@/game/banishState';
import { START } from '@/game/motion';
import { touchMode } from '@/game/pointerMode';
import { computeLayout } from '@/game/touchLayout';
import { headerBand, readInsets, viewportBox } from './touchInsets';
import { isStandalone, keepPlaying, leaveGame } from './playSession';
import styles from './Experience.module.css';

type Props = { ready: boolean; onEnter: () => void; note?: string };

function crampedNow(probe: HTMLElement | null): boolean {
  if (!probe || !touchMode()) return false;
  const s = useGame.getState(), box = viewportBox(), insets = readInsets(probe);
  const top = headerBand(box, insets.top);
  return computeLayout(box.w, box.h, insets, top, { size: s.controlSize, flip: s.flipSides, fire: s.shooter, aim: s.shooter, tapPad: false }).cramped;
}

export default function PauseCard({ ready, onEnter, note = '' }: Props) {
  const leave = useGame(s => s.leavePrompt), zoomNote = useGame(s => s.zoomNote), shooter = useGame(s => s.shooter);
  const tipSeen = useGame(s => s.homeTipSeen);
  const probe = useRef<HTMLDivElement>(null), card = useRef<HTMLElement>(null), go = useRef<HTMLButtonElement>(null), kicker = useId();
  const [cramped, setCramped] = useState(false), [tip, setTip] = useState(false);

  useEffect(() => {
    const update = () => { setCramped(crampedNow(probe.current)); setTip(touchMode() && !isStandalone()); };
    update();
    const vv = window.visualViewport;
    vv?.addEventListener('resize', update); window.addEventListener('resize', update);
    return () => { vv?.removeEventListener('resize', update); window.removeEventListener('resize', update); };
  }, []);

  useEffect(() => {
    if (!ready) card.current?.focus({ preventScroll: true });
    else if (document.activeElement === card.current) go.current?.focus({ preventScroll: true });
  }, [ready]);

  const probeNode = <div ref={probe} className={styles.insetProbe} aria-hidden="true" />;
  if (leave) return <section ref={card} tabIndex={-1} className={styles.pauseCard} aria-label="Leave the game">
    {probeNode}
    <h2>Leave the game?</h2><p>Your progress is saved.</p>
    <button ref={go} className={styles.primary} autoFocus disabled={!ready} onClick={() => { useGame.setState({ leavePrompt: false }); keepPlaying(); onEnter(); }}>Keep playing <span aria-hidden="true">↗</span></button>
    <button className={styles.secondary} onClick={leaveGame}>Leave</button>
  </section>;

  const showTip = tip && !tipSeen;
  const resume = () => { if (showTip) { useGame.setState({ homeTipSeen: true }); persistGame(); } onEnter(); };

  const restart = () => {
    resetBattle(runtime.shooter.stats.kills);
    banish.resetRequested = true;
    resetFlightToThreshold();
    runtime.reset = true;
    useGame.setState({ flying: false, landing: false, checkpoint: START, battleModal: false });
    persistGame();
    onEnter();
  };

  const exitToTitle = () => {
    exitOwnPointerLock();
    resetBattle(runtime.shooter.stats.kills);
    banish.resetRequested = true;
    resetFlightToThreshold();
    useGame.setState({ started: false, paused: true, panel: false, journal: false, battleModal: false, flying: false, landing: false, checkpoint: START, message: '', leavePrompt: false });
    persistGame();
  };

  const mountedAt = useRef(0);
  useEffect(() => { mountedAt.current = performance.now(); }, []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.code === 'Escape' && !e.repeat && performance.now() - mountedAt.current > 180) { e.preventDefault(); resume(); }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });

  return <><div className={styles.pauseScrim} data-testid="pause-scrim" aria-hidden="true" onClick={resume} />
  <section ref={card} tabIndex={-1} className={styles.pauseCard} aria-labelledby={kicker}>
    {probeNode}
    <p id={kicker} className={styles.kicker}>Ascent paused</p>
    <h2>Take your time.</h2>
    {shooter && runtime.shooter.stats.kills > 0 && <p>Watchers cast down: {runtime.shooter.stats.kills}</p>}
    <p className={styles.note} role="status">{note || (zoomNote ? 'Pinch out to normal size, then tap Resume.' : cramped ? 'Screen too short for touch controls. Zoom out or turn the phone.' : '')}</p>
    <button ref={go} className={styles.primary} autoFocus disabled={!ready} onClick={resume}>{ready ? 'Resume flight' : 'Restoring your angel…'} <span aria-hidden="true">↗</span></button>
    <div className={styles.pauseRows}>
      <div className={styles.pair}>
        <button className={styles.secondary} onClick={restart}>Restart</button>
        <button className={styles.secondary} onClick={exitToTitle}>Exit to title</button>
      </div>
      <div className={styles.pair}>
        <button className={styles.secondary} onClick={() => useGame.setState({ journal: true })}>Field guide</button>
        <button className={styles.secondary} onClick={() => useGame.setState({ panel: true })}>Flight settings</button>
      </div>
    </div>
    <p className={`${styles.pauseNote} ${styles.portraitLine}`}>Best played sideways.</p>
    {showTip && <p className={styles.pauseNote}>Tip: Share › Add to Home Screen for full screen.</p>}
  </section></>;
}
