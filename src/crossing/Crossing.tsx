'use client';

import dynamic from 'next/dynamic';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import Boundary from '@/ui/Boundary';
import { usePilotPad } from '@/ui/usePilotPad';
import { createCrossing, idleCrossingInput, launchCrossing, type Phase } from './flight';
import { cueFor, cueWords, type FlightCue } from './objective';
import { useCrossingInput } from './useCrossingInput';
import { account, warningBeat, warningWords, type WarningBeat } from './warning';
import styles from './Crossing.module.css';

const World = dynamic(() => import('./CrossingWorld'), { ssr: false });

type View = { phase: Phase; inReach: boolean; beat: WarningBeat; cue: FlightCue | null };

export default function Crossing() {
  const [flight] = useState(createCrossing);
  const [input] = useState(idleCrossingInput);
  const [view, setView] = useState<View>(
    () => ({ phase: flight.phase, inReach: false, beat: warningBeat(flight), cue: cueFor(flight) }));
  const [ready, setReady] = useState(false), [fault, setFault] = useState(false);
  const [usingPad, setUsingPad] = useState(false);
  const [paused, setPaused] = useState(false), [reduced, setReduced] = useState(false);
  const stage = useRef<HTMLElement>(null), primary = useRef<HTMLButtonElement>(null);
  const marker = useRef<HTMLDivElement>(null);
  const airborne = view.phase === 'flight' || view.phase === 'strike';
  const opening = view.phase === 'ready', safe = view.phase === 'safe', late = view.phase === 'late';
  const ending = safe || late;
  const panel = opening || paused || ending || fault;
  const canStrike = useCallback(() => flight.phase === 'flight' && flight.inReach, [flight]);
  const controls = useCrossingInput(input, view.phase === 'flight' && !paused && !fault, canStrike);
  const { clear } = controls;
  const { reset: resetPad } = usePilotPad({
    onConnectionChange: setUsingPad,
    onAxes: axes => {
      if (!usingPad && (axes.forward || axes.horizontal || axes.vertical || axes.turn || axes.look)) setUsingPad(true);
      controls.setPad(axes);
    },
    onConfirm: () => { setUsingPad(true); if (ready && !fault && panel) enter(!paused); },
    onStrike: () => { setUsingPad(true); controls.strike(); },
    onPause: () => { setUsingPad(true); if (airborne && !paused && !fault) onPause(); },
  });
  const onReady = useCallback(() => setReady(true), []);
  const onPause = useCallback(() => { clear(); resetPad(); setPaused(true); }, [clear, resetPad]);
  const onLoss = useCallback(() => { onPause(); setFault(true); }, [onPause]);
  const onChange = useCallback((phase: Phase, inReach: boolean, beat: WarningBeat, cue: FlightCue | null) => {
    setView(current => current.phase === phase && current.inReach === inReach && current.beat === beat && current.cue === cue
      ? current : { phase, inReach, beat, cue });
  }, []);
  useLayoutEffect(() => { resetPad(); }, [view.phase, paused, fault, resetPad]);

  useEffect(() => {
    const preference = matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduced(preference.matches);
    update(); preference.addEventListener('change', update);
    return () => preference.removeEventListener('change', update);
  }, []);
  useEffect(() => {
    if (!airborne || paused || fault) return;
    const hide = () => { if (document.hidden) onPause(); };
    const orient = matchMedia('(orientation: portrait)');
    document.addEventListener('visibilitychange', hide);
    window.addEventListener('blur', onPause);
    orient.addEventListener('change', onPause);
    return () => {
      document.removeEventListener('visibilitychange', hide);
      window.removeEventListener('blur', onPause);
      orient.removeEventListener('change', onPause);
    };
  }, [airborne, paused, fault, onPause]);
  useEffect(() => {
    if (fault || (ready && (!airborne || paused))) primary.current?.focus({ preventScroll: true });
  }, [airborne, ready, paused, fault]);

  function enter(fresh: boolean) {
    clear();
    resetPad();
    if (fresh) { launchCrossing(flight); onChange(flight.phase, flight.inReach, warningBeat(flight), cueFor(flight)); }
    setPaused(false);
    stage.current?.focus({ preventScroll: true });
  }

  const title = fault ? 'The scene stopped' : paused ? 'Flight paused' : opening ? account.title
    : safe ? 'The travelers cross.' : 'The travelers turn back.';
  const cue = usingPad && view.cue === 'depart' ? 'Push the left stick forward to leave the ridge.'
    : view.cue ? cueWords[view.cue] : '';

  return <main ref={stage} className={styles.stage} tabIndex={-1} aria-label="The Cloven Arch flight"
    aria-describedby="crossing-description" data-phase={view.phase} data-in-reach={view.inReach} data-story-beat={view.beat}
    onPointerDownCapture={() => { if (usingPad && !panel) setUsingPad(false); }}
    onKeyDown={event => {
      if (usingPad && !panel && !event.repeat) setUsingPad(false);
      if (event.code !== 'Escape' || event.repeat || !airborne || fault) return;
      event.preventDefault();
      if (paused) enter(false); else onPause();
    }}>
    <span id="crossing-description" className="sr-only">The Watcher flies low on the left, then rises to the right near the stone arch.
      Fly with W, A, S, and D. Climb with R and descend with F. Look with the arrow keys. Strike with Space or C when the Watcher is in reach.</span>
    {!fault && <Boundary fallback={null} onError={onLoss}>
      <World flight={flight} input={input} marker={marker} paused={paused} reduced={reduced} onChange={onChange} onReady={onReady} onLoss={onLoss} />
    </Boundary>}
    {!panel && <>
      <div className={styles.surface} data-testid="crossing-surface" aria-hidden="true" {...controls.surface} />
      {view.phase === 'flight' && <div className={styles.marker} ref={marker} hidden aria-hidden="true"><i />Watcher</div>}
      <button className={styles.pause} onClick={onPause}>Pause</button>
      {view.phase === 'flight' && <button className={styles.strike} data-reach={view.inReach} aria-disabled={!view.inReach}
        aria-label="Strike the Watcher" onClick={controls.strike}>
        <span>Strike</span>
      </button>}
    </>}
    {panel && <section className={styles.panel} data-opening={opening && !fault} data-ending={ending && !paused && !fault} aria-labelledby="crossing-title">
      {opening && !fault && <p className={styles.place}>Mount Hermon · Fiction after 1 Enoch 6</p>}
      <h1 id="crossing-title">{title}</h1>
      {fault ? <p>The flight needs to reload. You can start again at the ridge.</p>
        : opening ? <><p>{account.opening}</p>
          <p>Dive left into the snow hollow, or stay high along the right shoulder.</p>
          <p className={styles.hint}>{usingPad ? 'A to take wing. Left stick to fly, right stick to look. Bumpers change height. X strikes.'
            : <><span className={styles.keyControls}>WASD to fly. R/F to climb or descend. Arrows to look. Space to strike.</span>
              <span className={styles.thumbControls}>Hold to fly. Drag to steer. Tap Strike when in reach.</span></>}</p></>
        : paused && usingPad ? <p className={styles.hint}>Press A to resume.</p>
        : ending && !paused ? <><p className={styles.afterword}>{warningWords[view.beat]}</p>
          {late && <p className={styles.hint}>Try the low route. Hold forward and angle left and down into the hollow.</p>}</> : null}
      <div className={styles.actions}>
      {fault ? <button className={styles.primary} ref={primary} onClick={() => window.location.reload()}>Reload flight</button>
        : <button className={styles.primary} ref={primary} disabled={!ready} onClick={() => enter(!paused)}>
          {!ready ? 'Preparing the flight…' : paused ? 'Resume flight' : ending ? 'Fly again' : 'Take wing'}
        </button>}
        <a href="/crossing/account">Story &amp; source</a>
      </div>
    </section>}
    <p className={!panel && view.cue ? styles.voice : 'sr-only'} role="status" aria-atomic="true" data-cue={!panel && view.cue || undefined}>
      {fault || paused ? '' : ending ? title + ' ' + warningWords[view.beat] : cue}
    </p>
  </main>;
}
