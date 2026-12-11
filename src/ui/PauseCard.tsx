import { useEffect, useRef, useState } from 'react';
import { persistGame, useGame } from '@/game/store';
import { clearInput, runtime } from '@/game/runtime';
import { touchMode } from '@/game/pointerMode';
import { computeLayout } from '@/game/touchLayout';
import { headerBand, readInsets, viewportBox } from './touchInsets';
import { isStandalone, keepPlaying, leaveGame, releaseWakeLock } from './playSession';
import LazyControls from './LazyControls';
import dynamic from 'next/dynamic';
import Boundary from './Boundary';
import styles from './Experience.module.css';
const CanalMenu = dynamic(() => import('./CanalMenu'), { ssr: false });
type Props = { ready: boolean; onEnter: () => void };
// Would the touch cluster fit this screen? The same pure layout the controls use, from the visual viewport and the safe areas.
function crampedNow(probe: HTMLElement | null): boolean {
  if (!probe || !touchMode()) return false;
  const s = useGame.getState(), box = viewportBox(), insets = readInsets(probe);
  const top = headerBand(box, insets.top);
  const prefs = { size: s.controlSize, flip: s.flipSides, fire: s.shooter, aim: s.shooter && s.aimButton && !s.tapControls, tapPad: s.tapControls };
  return computeLayout(box.w, box.h, insets, top, prefs).cramped;
}
function quitToTitle() {
  persistGame();
  clearInput(true);
  releaseWakeLock();
  if (document.pointerLockElement) document.exitPointerLock();
  useGame.setState({ started: false, paused: true, landing: false, panel: false, journal: false, leavePrompt: false, message: '' });
  document.getElementById('expedition')?.focus({ preventScroll: true });
}
/** The pause card, the "Leave the game?" card (a back swipe during touch play) and the notes that explain a refused Resume. */
export default function PauseCard({ ready, onEnter }: Props) {
  const leave = useGame(s => s.leavePrompt), zoomNote = useGame(s => s.zoomNote), shooter = useGame(s => s.shooter);
  const flying = useGame(s => s.flying), tipSeen = useGame(s => s.homeTipSeen);
  const probe = useRef<HTMLDivElement>(null);
  const [cramped, setCramped] = useState(false), [tip, setTip] = useState(false);
  useEffect(() => {
    const update = () => { setCramped(crampedNow(probe.current)); setTip(touchMode() && !isStandalone()); };
    update();
    const vv = window.visualViewport;
    vv?.addEventListener('resize', update); window.addEventListener('resize', update);
    return () => { vv?.removeEventListener('resize', update); window.removeEventListener('resize', update); };
  }, []);
  const probeNode = <div ref={probe} className={styles.insetProbe} aria-hidden="true" />;
  if (leave) return <section className={styles.pauseCard} aria-label="Leave the game">
    {probeNode}
    <p className={styles.eyebrow}>CONFIRM <span>//</span> EXIT</p>
    <h2>Leave the game?</h2>
    <p className={styles.subtitle}><i aria-hidden="true" />PROGRESS SAVED LOCALLY</p>
    <button className={styles.primary} autoFocus disabled={!ready} onClick={() => { useGame.setState({ leavePrompt: false }); keepPlaying(); onEnter(); }}><span aria-hidden="true">▸</span><b>Keep playing</b></button>
    <button className={styles.secondary} onClick={leaveGame}>Leave</button>
  </section>;
  const st = runtime.shooter.stats;
  const alt = Math.round(runtime.altitude), spd = Math.round(runtime.speed);
  const acc = st.shots ? `${Math.round((st.hits / st.shots) * 100)}%` : '—';
  const gotIt = () => { useGame.setState({ homeTipSeen: true }); persistGame(); };
  return <section className={styles.pauseCard} aria-label="Expedition paused">
    {probeNode}
    <p className={styles.eyebrow}>SECTOR 04 <span>//</span> HOLD</p>
    <h2>Paused</h2>
    <p className={styles.subtitle}><i aria-hidden="true" />SUIT HOLDING POSITION</p>
    <dl>
      <div><dt>ALT</dt><dd>{alt} m</dd></div>
      {shooter
        ? <><div><dt>KILLS</dt><dd>{st.kills}</dd></div><div><dt>ACC</dt><dd>{acc}</dd></div></>
        : <><div><dt>SPEED</dt><dd>{spd} m/s</dd></div><div><dt>STATE</dt><dd>{flying ? 'AIR' : 'GROUND'}</dd></div></>}
    </dl>
    <p className={styles.note} role="status">{zoomNote ? 'Pinch out to normal size, then tap Resume.' : cramped ? 'Screen too short for touch controls. Zoom out or turn the phone.' : ''}</p>
    <button className={styles.primary} disabled={!ready} onClick={onEnter}><span aria-hidden="true">▸</span><b>{ready ? 'Resume flight' : 'Restoring your suit…'}</b></button>
    <div data-actions="">
      <button className={styles.secondary} onClick={() => useGame.setState({ panel: true })}>Adjust flight settings</button>
      <button className={styles.secondary} data-quit="" onClick={quitToTitle}>Quit to title</button>
    </div>
    <LazyControls name="control-pause" />
    {shooter && <Boundary fallback={null} onError={() => {}}><CanalMenu ready={ready} onEnter={onEnter} /></Boundary>}
    <p className={styles.portraitLine}>Best played sideways.</p>
    {tip && !tipSeen && <div className={styles.homeTip}><p>Tip: Share › Add to Home Screen for full screen.</p><button className={styles.secondary} onClick={gotIt}>Got it</button></div>}
  </section>;
}
