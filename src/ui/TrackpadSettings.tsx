import { useState } from 'react';
import { persistGame, useGame } from '@/game/store';
import { gestureLog, gestureRecording, startGestureLog } from '@/game/gestureLog';
import styles from './Experience.module.css';
export default function TrackpadSettings() {
  const state = useGame(), [recording, setRecording] = useState(gestureLog.enabled);
  const save = (patch: Parameters<typeof state.set>[0]) => { state.set(patch); persistGame(); };
  const edge = state.sustainedEdges ? 'Turning continues while the pointer stays at an edge, or after it slides off the side of the window (default).' : 'Edge turns fade when pointer movement stops.';
  // Free cursor with the blaster on: Star Fox / Freelancer-style cursor-aimed shooting with gentle flight drift.
  const freeShooter = 'Point anywhere to aim the reticle and left-click (or hold) to shoot directly at the cursor, whether hovering or cruising. Right-click toggles cruise and hover; right-drag looks around. While cruising, moving the pointer outside the centre gently steers your flight and scroll adjusts speed. Space lifts or lands, W cruises, Arrow keys snap the reticle to centre for keyboard play, hold C to fire through the reticle, and ' + (state.aimToggle ? 'press Q to toggle aim' : 'hold Q to aim') + '. Blaster sound starts off; turn on Suit and wind audio below. Escape pauses.';
  return <fieldset><legend>Trackpad controls</legend>
    <p className={styles.muted}>{state.trackpadSteering === 'simple' ? state.shooter ? `Click the scene to look freely (that click never fires or lifts). Slide to look · click to fire (hold for auto) · ${state.aimToggle ? 'Q toggles' : 'hold Q to'} aim · WASD fly · Space lift/land · Esc pause.` : 'Click the scene to lift into hover, then slide one finger to look. Hold WASD to move; release to hover. R/F rise and descend, Shift toggles Surge, Space lands. Click again to stop and free the pointer; Escape pauses. Scrolling does not control flight.' : state.trackpadSteering === 'flow' ? 'Slide to look, stroke to glide, press to hover. Looking stays free when you stop. Two-finger click releases the pointer for buttons; Escape pauses.' : state.trackpadSteering === 'free' ? state.shooter ? freeShooter : `Click to cruise, move to steer, and scroll for speed. Click again to hover. ${edge}` : state.shooter ? 'Click to lock for unlimited turning (ideal for trackball or mouse). Left-click fires, right-click toggles cruise and hover, scroll adjusts speed, Escape releases and pauses.' : 'Click to cruise with unlimited turning. The pointer hides during flight. Click again to brake and release it; then use any button normally. Escape pauses.'}</p>
    {['simple', 'flow', 'captured', 'free'].includes(state.trackpadSteering) &&
      <label className={styles.setting}>Looking sensitivity · {state.lookSensitivity.toFixed(1)}×<input type="range" min=".5" max="2" step=".1" value={state.lookSensitivity} onChange={e => save({ lookSensitivity: e.target.valueAsNumber })} /></label>
    }
    {state.trackpadSteering === 'flow' && <button className={styles.secondary} onClick={() => save({ flowIntroSeen: false })}>Show Flow introduction on resume</button>}
    {state.trackpadSteering === 'free' && <label className={styles.check}><input type="checkbox" checked={state.sustainedEdges} onChange={e => save({ sustainedEdges: e.target.checked })} /> Keep turning while the pointer stays at an edge</label>}
    {state.trackpadSteering !== 'simple' && <label className={styles.check}><input type="checkbox" checked={state.reverseScroll} onChange={e => save({ reverseScroll: e.target.checked })} /> Reverse scroll direction</label>}
    {['free', 'captured'].includes(state.trackpadSteering) && <label className={styles.setting}>Starting cruise speed (m/s)<input type="number" min="3" max="34" step="1" value={state.cruiseSpeed} onChange={e => {
      const value = e.target.valueAsNumber; if (Number.isFinite(value)) save({ cruiseSpeed: Math.max(3, Math.min(34, value)) });
    }} /></label>}
    <p className={styles.muted}>Two-finger scroll sets cruise speed; pinch zoom stops flight. One finger + keyboard needs no multi-finger gesture. Prefer one hand? {state.shooter ? 'Enable tap controls under More controls below.' : 'Enable the tap controls below.'}</p>
    <details><summary>Local gesture recording</summary>
      <p>Record a few real trackpad strokes, then return here to download them. Input stays in this browser; recording keeps the latest 6,000 events.</p>
      <button className={styles.secondary} aria-pressed={recording} onClick={() => {
        if (recording) gestureLog.enabled = false; else startGestureLog(); setRecording(!recording);
      }}>{recording ? 'Stop recording gestures' : 'Start a new gesture recording'}</button>
      <button className={styles.secondary} onClick={() => {
        const url = URL.createObjectURL(new Blob([JSON.stringify(gestureRecording(), null, 2)], { type: 'application/json' }));
        const link = document.createElement('a'); link.href = url; link.download = 'halaverga-gestures.json'; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
      }}>Download gesture recording</button>
    </details>
  </fieldset>;
}
