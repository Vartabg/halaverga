'use client';
import dynamic from 'next/dynamic';
import { useCallback, useEffect, useRef, useState, type ComponentType, type ReactNode } from 'react';
import { HINT_STEPS, hydrateGame, overrideShooter, persistGame, useGame } from '@/game/store';
import { runtime } from '@/game/runtime';
import { clearShooterFault, shooterFault } from '@/game/shooterFault';
import { pause, resume, useInput } from './useInput';
import { useShooterInput } from './useShooterInput';
import { usePlayGuard } from './usePlayGuard';
import { onPlayGesture } from './playSession';
import { touchMode } from '@/game/pointerMode';
import { unlockBlasterAudio } from './audioUnlock';
import { useAudio } from './useAudio';
import { trackpadPill } from './trackpadPill';
import { labFault } from './labSwitch';
import Boundary from './Boundary';
import TapControls from './TapControls';
import FieldGuide from './FieldGuide';
import Telemetry from './Telemetry';
import FlowHud from './FlowHud';
import FlowWelcome from './FlowWelcome';
import SimpleTrackpadHud from './SimpleTrackpadHud';
import styles from './Experience.module.css';
const Scene = dynamic(() => import('@/world/Scene'), { ssr: false });
// The blaster HUD is its own chunk: the landing page's first load carries no shooter UI. It is warmed once the setting is on.
const Reticle = () => <div className={styles.reticle} aria-hidden="true"><span /></div>;
const loadHud = () => import('./ShooterHud');
const ShooterHud = dynamic(loadHud, { ssr: false, loading: Reticle });
// Touch controls load after hydration; held in state so Begin never suspends on first mount.
const loadTouch = () => import('./TouchControls');
const ControlsHint = dynamic(() => import('./ControlsHint'), { ssr: false, loading: () => null });
const loadPanel = () => import('./TestPanel');
const loadPause = () => import('./PauseCard');
// Gesture Lab and controls picker live in lazy chunks so they never enter landing first load.
type LabProps = { scheme: 'draw' | 'conduct' | 'brush'; onError?: (error: unknown) => void };
const loadLab = () => import('./gesture/LabControls');
const ControlsEntry = dynamic(() => import('./controls/ControlsEntry'), { ssr: false, loading: () => null });
const skip = () => {};
const Optional = ({ children }: { children: ReactNode }) => <Boundary fallback={null} onError={skip}>{children}</Boundary>;
const LAB_LOAD_FAILED = 'The Gesture Lab could not load. Standard controls are on.', LAB_FAILED = 'The Gesture Lab stopped. Standard controls are on.';
const TestPanel = dynamic(loadPanel, { ssr: false, loading: () => null });
const PauseCard = dynamic(loadPause, { ssr: false, loading: () => null });
export default function Experience() {
  const state = useGame(), [hydrated, setHydrated] = useState(false), [failed, setFailed] = useState(false);
  const [sceneKey, setSceneKey] = useState(0), [touchReady, setTouchReady] = useState(false);
  const [TouchControls, setTouchControls] = useState<ComponentType | null>(null);
  const [LabControls, setLabControls] = useState<ComponentType<LabProps> | null>(null);
  const lab = state.controlLab;
  const main = useRef<HTMLElement>(null);
  useEffect(() => {
    let cancelled = false;
    hydrateGame();
    const query = new URLSearchParams(location.search), profile = query.get('trackpad'), blaster = query.get('shooter');
    // ?shooter=1 / 0 overrides the saved setting for this session only.
    if (blaster === '1') { clearShooterFault(); overrideShooter(true); } else if (blaster === '0') overrideShooter(false);
    if (profile === 'simple' || profile === 'flow' || profile === 'free' || profile === 'captured') useGame.setState({ desktopMode: 'trackpad', trackpadSteering: profile });
    // ?controls= (a session override) comes from a lazy chunk: Begin waits for it, and a failed load still hydrates.
    const go = () => { if (!cancelled) setHydrated(true); }, c = query.get('controls');
    if (c) import('./controls/controlsQuery').then(m => m.applyControlsQuery(c)).catch(() => {}).finally(go); else go();
    return () => { cancelled = true; };
  }, []);
  // A failed chunk still enables Begin: the scene and the keyboard keep working.
  useEffect(() => {
    if (hydrated) void loadTouch().then(m => setTouchControls(() => m.default)).catch(() => {}).finally(() => setTouchReady(true));
  }, [hydrated]);
  // Warm the blaster HUD chunk after hydration so the first aim never waits on it; with the blaster off nothing is requested.
  useEffect(() => { if (hydrated && state.shooter) void loadHud().catch(() => {}); }, [hydrated, state.shooter]);
  useEffect(() => { if (state.started) { void loadPanel().catch(() => {}); void loadPause().catch(() => {}); } }, [state.started]);
  useEffect(() => {
    if (hydrated && lab !== 'standard' && !LabControls) void loadLab().then(m => setLabControls(() => m.default)).catch(() => labFault(LAB_LOAD_FAILED));
  }, [hydrated, lab, LabControls]);
  // html[data-controls]: CSS hides the crosshair while a lab scheme is on.
  useEffect(() => {
    const html = document.documentElement;
    if (lab === 'standard') delete html.dataset.controls; else html.dataset.controls = lab;
    return () => { delete html.dataset.controls; };
  }, [lab]);
  // html[data-touch-blast]: Standard, blaster on, classic one thumb. With html[data-input=touch] the CSS hides the crosshair (the
  // finger aims: tap a drone) and moves the hit marker to the tap, as the lab does. A desktop with the same save keeps its reticle.
  const touchBlast = lab === 'standard' && state.shooter && state.touchScheme === 'classic';
  useEffect(() => {
    const html = document.documentElement;
    if (touchBlast) html.dataset.touchBlast = ''; else delete html.dataset.touchBlast;
    return () => { delete html.dataset.touchBlast; };
  }, [touchBlast]);
  // html dataset.labBar: while the header bar shows, the bands under the header move down by --lab-row (Experience.module.css).
  const bar = state.started && !failed;
  useEffect(() => {
    const html = document.documentElement;
    if (bar) html.dataset.labBar = ''; else delete html.dataset.labBar;
    return () => { delete html.dataset.labBar; };
  }, [bar]);
  useInput(); useAudio(); useShooterInput({ unlock: unlockBlasterAudio }); usePlayGuard();
  const failure = useCallback(() => { setFailed(true); pause(); }, []);
  // Begin/Resume is an activation gesture: it unlocks blaster audio (a no-op while the blaster is off or muted), and it refuses to
  // start while the page is pinch-zoomed (the controls would sit off screen), showing how to recover instead.
  const enter = () => {
    if (!onPlayGesture()) { useGame.setState({ zoomNote: true }); return; }
    useGame.setState({ zoomNote: false }); unlockBlasterAudio(); resume(); main.current?.focus();
  };
  const closePanel = () => { state.set({ panel: false }); if (state.started && state.ready && !failed) enter(); };
  const closeGuide = () => { state.set({ journal: false }); if (state.started && state.ready && !failed) enter(); };
  // A rejected suit-asset load stays cached under its URL, so a bare remount would rethrow the same failure. The
  // clear is imported here rather than at module scope to keep three.js out of the landing page's first load.
  const retry = async () => {
    pause();
    const [{ useLoader }, { GLTFLoader }, { SUIT_URL }] = await Promise.all([
      import('@react-three/fiber'), import('three/addons/loaders/GLTFLoader.js'), import('@/world/Suit')]);
    useLoader.clear(GLTFLoader, SUIT_URL);
    setFailed(false); setSceneKey(v => v + 1); state.set({ ready: false, flying: false, landing: false });
  };
  const fallback = <div className={styles.recovery} role="alert"><h2>The world needs a moment.</h2><p>Your field guide remains available. Reload the scene to continue from your saved landing.</p><button className={styles.primary} onClick={retry}>Reload scene</button></div>;
  const standard = lab === 'standard', playing = state.started && !state.paused, twin = state.touchScheme === 'twin';
  const ready = state.ready && touchReady && (standard || !!LabControls);
  const seriesOpen = twin && !state.tapControls && state.hintProgress.touch < HINT_STEPS.touch;
  const reticle = <Reticle />;
  const pill = standard && trackpadPill({ steering: state.trackpadSteering, shooter: state.shooter, cruising: state.trackpadFlying, flying: state.flying, canLand: state.canLand });
  const flightHint = state.message || (state.flying && state.canLand ? 'SURFACE IN REACH · LAND' : state.limitCue && state.limitCue !== 'solid' ? state.limitHint : state.flying && state.descendBlocked ? 'NO LANDING BELOW · MOVE TO OPEN GROUND' : state.limitHint);
  useEffect(() => {
    if (!state.message) return;
    const id = setTimeout(() => useGame.setState({ message: '' }), 4000); return () => clearTimeout(id);
  }, [state.message]);
  useEffect(() => {
    if (state.started || !ready || failed || state.journal || state.panel) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' || (e.target as Element | null)?.closest?.('button,a,input,select,textarea,dialog')) return;
      e.preventDefault(); enter();
    };
    window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey);
  }, [state.started, ready, failed, state.journal, state.panel]);
  return <>
    <a className="skip" href="#field-guide" onClick={() => { pause(); state.set({ journal: true }); }}>Skip to text field guide</a>
    <main id="expedition" ref={main} className={styles.experience} tabIndex={-1} aria-label="Halaverga expedition"
      onContextMenu={e => { if (!(e.target as Element).closest('dialog')) e.preventDefault(); }}>
      <div className={styles.world} data-ready={ready && !failed ? '' : undefined}>
        {hydrated && !failed && <Boundary key={sceneKey} fallback={null} onError={failure}><Scene onLoss={failure} /></Boundary>}
      </div>
      <div className={styles.vignette} data-intro={!state.started && !failed ? '' : undefined} data-paused={state.started && state.paused && !state.panel && !state.journal && !failed ? '' : undefined} aria-hidden="true" />
      <header className={styles.header} data-bar={bar ? '' : undefined}>
        {state.started && <div className={styles.brand}><svg viewBox="0 0 32 32" aria-hidden="true"><path d="M5 26V6h5v8h12V6h5v20h-5v-8H10v8Z" fill="currentColor" /></svg><span>HALAVERGA<small>RETURN TO EARTH</small></span></div>}
        {bar && <div className={styles.barSlot}><Optional><ControlsEntry part="trigger" /></Optional></div>}
        <div className={styles.headerActions}>
          <button id="field-guide" onClick={() => { pause(); state.set({ journal: true }); }}>Field guide</button>
          {state.started && <button onClick={() => { pause(); state.set({ panel: true }); }} aria-label="Flight settings">⚙</button>}
          {playing && <button onClick={pause} aria-label="Pause expedition">Ⅱ</button>}
        </div>
      </header>
      {(state.started || failed) && <h1 className="sr-only">Halaverga — Return to Earth</h1>}
      {failed && fallback}
      {!failed && <section className={styles.intro} data-out={state.started ? '' : undefined} aria-hidden={state.started || undefined} inert={state.started || undefined} aria-label="Begin expedition">
        <p className={styles.eyebrow}>MERIDIAN · 2113 <span>//</span> {state.shooter ? 'DRONE GRID ACTIVE' : 'SECTOR 04'}</p>
        <h1 className={styles.heroTitle}>HALAVERGA</h1>
        <p className={styles.subtitle}><i aria-hidden="true" />RETURN TO EARTH</p>
        <p className={styles.introCopy}>Drop into the ash. {state.shooter ? 'Take down a rogue drone over the canal.' : 'Skim the flooded boulevard.'}</p>
        <button className={styles.primary} disabled={!ready} onClick={enter}><span aria-hidden="true">▸</span><b>{ready ? 'Begin expedition' : 'Loading suit…'}</b>{ready && <kbd aria-hidden="true">ENTER</kbd>}</button>
        {(state.zoomNote || !ready) && <p className={styles.introHint} role="status">{state.zoomNote ? 'Pinch out to normal size, then tap Begin.' : 'Syncing suit · Sector 04…'}</p>}
        <Optional><ControlsEntry part="note" /></Optional>
      </section>}
      {!failed && <footer className={styles.introFooter} data-out={state.started ? '' : undefined} aria-hidden={state.started || undefined}>
        <span><b>AIM</b> POINTER <i>·</i> <b>FIRE</b> LMB / C <i>·</i> <b>CRUISE</b> RMB <i>·</i> <b>SPEED</b> SCROLL <i>·</i> <b>KEYS</b> WASD + ARROWS</span>
        <span>PLAYTEST <b>2113</b></span>
      </footer>}
      {state.started && <>
        {/* A fresh mount per pause state, as on main: the desktop trackpad hooks keep per-session refs (capture, strokes) that
            must reset on resume. inputEpoch moves only in desktop mode; touch controls re-anchor themselves on rotation. */}
        {standard ? TouchControls && <TouchControls key={`${state.paused}-${state.inputEpoch}`} />
          : playing && LabControls && <LabControls key={`${lab}-${state.inputEpoch}`} scheme={lab as LabProps['scheme']} onError={() => labFault(LAB_FAILED)} />}
        {playing && <>
          {state.tapControls && <TapControls key={state.inputEpoch} />}
          {state.shooter ? <Boundary fallback={reticle} onError={() => shooterFault('hud', null)}><ShooterHud /></Boundary> : reticle}
          {!state.shooter && standard && twin && touchMode() && <Boundary fallback={null} onError={() => {}}><ControlsHint coarse /></Boundary>}
          {flightHint && <p className={styles.flightHint} data-shooter={String(state.shooter)}>{flightHint}</p>}
          <Telemetry />
          {/* Twin touch: the cluster's Rise/Descend replace Lift/Land, so CSS hides this under html[data-input=touch]. */}
          {/* In a lab scheme Lift/Land is always shown (data-twin false): the lab has no Rise/Descend. */}
          <div className={styles.actions} data-ghost-avoid="" data-shooter={String(state.shooter)} data-twin={String(twin && standard)}>
            {/* A mouse click activates Lift/Land without focusing it, so the next Space still reaches flight (Tab + Space works). */}
            <button className={styles.action} onMouseDown={e => { if (!touchMode()) e.preventDefault(); }} onClick={() => { runtime.lift = true; }}><span aria-hidden="true">{state.flying ? '↓' : '↑'}</span>{state.landing ? 'Cancel landing' : state.flying ? 'Land' : 'Lift'}</button>
          </div>
          {state.nearTerminal && <button className={styles.discovery} onClick={() => { pause(); state.set({ discovered: true, journal: true }); persistGame(); }}>◇ Municipal record <span>Read ↗</span></button>}
          {/* One instruction at a time: the drag hint waits for any controls hint and for an unfinished twin touch series; blaster-on
              tap players never get drag advice. */}
          {standard && !state.flying && !state.hintVisible && !seriesOpen && !(state.shooter && state.tapControls) && <div className={styles.touchHint} aria-hidden="true">{twin ? 'LEFT THUMB MOVES · RIGHT THUMB LOOKS' : 'ONE THUMB TO FLY · TWO TO MOVE + LOOK'}</div>}
          {standard && state.desktopMode === 'trackpad' && state.trackpadSteering === 'flow' && <FlowHud />}
          {standard && state.desktopMode === 'trackpad' && state.trackpadSteering === 'simple' && <SimpleTrackpadHud />}
          {/* One message at a time: a limit cue owns the pill while it shows. */}
          {state.desktopMode === 'trackpad' && pill && !state.limitHint && <div className={styles.trackpadHint}>{pill}</div>}
        </>}
        {state.paused && !state.panel && !state.journal && !failed && <PauseCard ready={ready} onEnter={enter} />}
      </>}
      <div className="sr-only" aria-live="polite">{state.message}</div>
      {state.journal && <FieldGuide onClose={closeGuide} />}
      {state.panel && <TestPanel onClose={closePanel} />}
      {state.started && !failed && standard && state.desktopMode === 'trackpad' && state.trackpadSteering === 'flow' && !state.flowIntroSeen && !state.panel && !state.journal && <FlowWelcome />}
    </main>
  </>;
}
