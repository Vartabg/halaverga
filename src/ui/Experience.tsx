'use client';
import dynamic from 'next/dynamic';
import { useCallback, useEffect, useRef, useState, type ComponentType } from 'react';
import { hydrateGame, overrideShooter, useGame } from '@/game/store';
import { runtime } from '@/game/runtime';
import { clearShooterFault, shooterFault } from '@/game/shooterFault';
import { pause, resume, useInput } from './useInput';
import { useShooterInput } from './useShooterInput';
import { usePlayGuard } from './usePlayGuard';
import { onPlayGesture } from './playSession';
import { useFieldGuide } from './useFieldGuide';
import { touchMode } from '@/game/pointerMode';
import { unlockBlasterAudio } from './audioUnlock';
import { useAudio } from './useAudio';
import { secondFingerTap } from './secondFingerTap';
import { requestPlayLock } from './useDesktopLook';
import Boundary from './Boundary';
import Telemetry from './Telemetry';
import StatusBanner, { useMessageClock } from './StatusBanner';
import PauseCard from './PauseCard';
import Landing, { Brand } from './Landing';
import styles from './Experience.module.css';

const Scene = dynamic(() => import('@/world/Scene'), { ssr: false });
const BattleHud = dynamic(() => import('./BattleHud'), { ssr: false });
const FlightFeel = dynamic(() => import('./FlightFeel'), { ssr: false });
const Reticle = () => <div className={styles.reticle} aria-hidden="true"><span /></div>;
const loadHud = () => import('./ShooterHud');
const ShooterHud = dynamic(loadHud, { ssr: false, loading: Reticle });
const loadTouch = () => import('./TouchControls');
const loadPanel = () => import('./TestPanel');
const TestPanel = dynamic(loadPanel, { ssr: false, loading: () => null });

const skip = () => {};

export default function Experience() {
  const state = useGame(), [hydrated, setHydrated] = useState(false), [failed, setFailed] = useState(false);
  const [sceneKey, setSceneKey] = useState(0), [touchReady, setTouchReady] = useState(false);
  const [TouchControls, setTouchControls] = useState<ComponentType | null>(null);
  const main = useRef<HTMLElement>(null), guide = useFieldGuide(hydrated);

  useEffect(() => {
    hydrateGame();
    const blaster = new URLSearchParams(location.search).get('shooter');
    if (blaster === '1') { clearShooterFault(); overrideShooter(true); }
    else if (blaster === '0') overrideShooter(false);
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (hydrated) void loadTouch().then(m => setTouchControls(() => m.default)).catch(() => {}).finally(() => setTouchReady(true));
  }, [hydrated]);
  useEffect(() => { if (hydrated && state.shooter) void loadHud().catch(() => {}); }, [hydrated, state.shooter]);
  useEffect(() => { if (state.started) void loadPanel().catch(() => {}); }, [state.started]);

  const bar = state.started && !failed;
  useInput(); useAudio(); useShooterInput({ unlock: unlockBlasterAudio }); usePlayGuard();
  const failure = useCallback(() => { setFailed(true); pause(); }, []);

  // Synchronous activation gesture: unlock audio, reject pinch-zoomed start, and request pointer lock on always-mounted <main>.
  const enter = () => {
    if (!onPlayGesture()) { useGame.setState({ zoomNote: true }); return; }
    useGame.setState({ zoomNote: false });
    unlockBlasterAudio();
    resume();
    main.current?.focus();
    if (!touchMode()) requestPlayLock(main.current);
  };

  const closePanel = () => state.set({ panel: false }), closeGuide = () => state.set({ journal: false });
  const retry = async () => {
    pause();
    const { clearWorldCache } = await import('@/world/Suit');
    clearWorldCache();
    setFailed(false); setSceneKey(v => v + 1); state.set({ ready: false, flying: false, landing: false });
  };

  const playing = state.started && !state.paused;
  const ready = state.ready && touchReady;
  useMessageClock();

  return <>
    <a className="skip" href="#field-guide" onClick={() => { pause(); state.set({ journal: true }); }}>Skip to text field guide</a>
    <main id="expedition" ref={main} className={styles.experience} tabIndex={-1} aria-label="Halaverga expedition"
      onContextMenu={e => { if (!(e.target as Element).closest('dialog')) e.preventDefault(); }}>
      <div className={styles.world}>
        {hydrated && !failed && <Boundary key={sceneKey} fallback={null} onError={failure}><Scene onLoss={failure} /></Boundary>}
      </div>
      <div className={`${styles.vignette} ${!state.started ? styles.introVignette : ''}`} aria-hidden="true" />
      <header className={styles.header} data-play={bar ? '' : undefined}>
        {!bar && <Brand />}
        <div className={styles.headerActions}>
          {bar ? (
            playing && <button className={styles.pause} onClick={pause} onPointerUp={secondFingerTap(pause)} aria-label="Pause expedition">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4h4v16H7zM13 4h4v16h-4z" fill="currentColor" /></svg>
            </button>
          ) : (
            <button id="field-guide" onClick={() => { pause(); state.set({ journal: true }); }}>Field guide</button>
          )}
        </div>
      </header>
      {bar && <span id="field-guide" className="sr-only" tabIndex={-1} />}
      {state.started && <div className={styles.bandProbe} data-band="" aria-hidden="true" />}
      <Landing started={state.started} failed={failed} ready={ready} zoomNote={state.zoomNote} note={guide.note} onEnter={enter} onRetry={retry} />
      {state.started && <>
        {state.shooter && <Boundary fallback={null} onError={skip}><BattleHud onEnter={enter} /></Boundary>}
        {TouchControls && <TouchControls key={`${state.paused}-${state.inputEpoch}`} />}
        {playing && <>
          {state.shooter ? <Boundary fallback={<Reticle />} onError={() => shooterFault('hud', null)}><ShooterHud /></Boundary> : <Reticle />}
          <StatusBanner />
          <Telemetry />
          <Boundary fallback={null} onError={skip}><FlightFeel /></Boundary>
          <div className={styles.actions} data-ghost-avoid="" data-shooter={String(state.shooter)} data-twin="true">
            <button className={styles.action} onMouseDown={e => { if (!touchMode()) e.preventDefault(); }} onClick={() => { runtime.lift = true; }}>
              <span aria-hidden="true">{state.flying ? '↓' : '↑'}</span>{state.landing ? 'Cancel landing' : state.flying ? 'Land' : 'Take off'}
            </button>
          </div>
          {!state.limitHint && <div className={styles.legend} data-testid="legend">
            Move mouse to look · WASD walk/fly · Space take off/climb · C descend/land · Shift boost · Click/F strike · Right-click/V guard · Esc pause
          </div>}
        </>}
        {state.paused && !state.panel && !guide.Guide && !state.battleModal && !failed && <PauseCard ready={ready} onEnter={enter} note={guide.note} />}
      </>}
      <div className="sr-only" aria-live="polite">{state.message}</div>
      {guide.Guide && <Boundary fallback={null} onError={guide.fail}><guide.Guide onClose={closeGuide} /></Boundary>}
      {state.panel && <TestPanel onClose={closePanel} onResume={() => { closePanel(); enter(); }} ready={ready} />}
    </main>
  </>;
}
