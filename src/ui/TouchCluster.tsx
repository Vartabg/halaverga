import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react';
import { HEAT, pressFire, releaseFire, tapShot } from '@/game/combat';
import { SHIELD } from '@/game/commands';
import { runtime } from '@/game/runtime';
import { useGame } from '@/game/store';
import { touchLook } from '@/game/touchLook';
import type { TouchButton, TouchLayout } from '@/game/touchLayout';
import { unlockBlasterAudio } from './audioUnlock';
import { createNudges } from './nudges';
import { ClusterFace, labelShown, markUsed } from './ClusterFace';
import styles from './TouchControls.module.css';

type Props = { layout: TouchLayout; onChange: () => void; onDescend: () => void };
type Hold = { id: number; epoch: number; x: number; y: number; t: number; t0: number; travel: number; dead: boolean };
const ORDER: TouchButton[] = ['descend', 'rise', 'aim', 'fire'];
const LAND_TAP_MS = 250, NUDGE_MS = 400;
const empty = (): Record<TouchButton, Hold | null> => ({ fire: null, aim: null, rise: null, descend: null });

export default function TouchCluster({ layout, onChange, onDescend }: Props) {
  const flying = useGame(s => s.flying), canLand = useGame(s => s.canLand), nearGround = useGame(s => s.nearGround);
  const blocked = useGame(s => s.descendBlocked) && flying;
  const [guarding, setGuarding] = useState(false), [, setUses] = useState(0);
  const holds = useRef(empty()), fire = useRef<HTMLButtonElement>(null);
  const [nudges] = useState(() => createNudges((k, v) => { runtime.stick[k] = v; }, k => !!holds.current[k], NUDGE_MS));
  const noteUse = (b: TouchButton) => { if (markUsed(b)) setUses(n => n + 1); };
  const cb = useRef({ onChange, onDescend });
  useEffect(() => { cb.current = { onChange, onDescend }; });

  const release = useCallback((b: TouchButton, h: Hold) => {
    const s = runtime.shooter, st = runtime.stick;
    if (b === 'fire' && s.input.touchId === h.id) { releaseFire(s, 'touch'); s.input.touchId = null; }
    if (b === 'aim') { s.input.shield &= ~SHIELD.button; setGuarding(false); }
    if (b === 'rise') st.rise = 0;
    if (b === 'descend') { st.descend = 0; st.descendUsed = false; }
  }, []);

  const drop = useCallback((b: TouchButton, el: Element | null) => {
    const h = holds.current[b];
    if (!h) return;
    holds.current[b] = null;
    if (!h.dead) release(b, h);
    el?.removeAttribute('data-held');
    cb.current.onChange();
  }, [release]);

  useEffect(() => {
    for (const b of ORDER) if (!layout.buttons[b] && holds.current[b]) drop(b, null);
  }, [layout, drop]);
  useEffect(() => () => {
    for (const b of ORDER) drop(b, null);
    nudges.clear();
  }, [drop, nudges]);

  useEffect(() => {
    let raf = 0, heat = -1, locked: boolean | null = null;
    const tick = () => {
      const w = runtime.shooter.weapon, el = fire.current;
      const h = Math.round(Math.min(1, Math.max(0, w.heat / HEAT.max)) * 100) / 100, l = w.lock > 0;
      if (el && h !== heat) { heat = h; el.style.setProperty('--heat', String(h)); }
      if (el && l !== locked) { locked = l; el.toggleAttribute('data-locked', l); }
      if (!el) { heat = -1; locked = null; }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  const down = (b: TouchButton, e: PointerEvent<HTMLButtonElement>) => {
    if (holds.current[b] || e.pointerType === 'mouse') return;
    const g = useGame.getState(), s = runtime.shooter, st = runtime.stick;
    if (!g.started || g.paused || ((b === 'fire' || b === 'aim') && !g.shooter)) return;
    e.preventDefault();
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    const now = e.timeStamp;
    holds.current[b] = { id: e.pointerId, epoch: runtime.touchEpoch, x: e.clientX, y: e.clientY, t: now, t0: now, travel: 0, dead: false };
    e.currentTarget.setAttribute('data-held', ''); noteUse(b);
    s.input.lookSource = 'touch';
    if (b === 'fire') { s.input.touchId = e.pointerId; pressFire(s, 'touch'); }
    if (b === 'aim') { s.input.shield |= SHIELD.button; setGuarding(true); }
    if (b === 'rise') { st.rise = 1; st.climbs++; if (!g.flying) runtime.lift = true; }
    if (b === 'descend') { st.descend = 1; st.climbs++; st.cruise = false; cb.current.onDescend(); }
    cb.current.onChange();
  };

  const alive = (b: TouchButton, h: Hold, el: Element) => {
    if (h.dead) return false;
    const lost = b === 'fire' && runtime.shooter.input.touchId !== h.id;
    if (h.epoch === runtime.touchEpoch && !lost) return true;
    h.dead = true; release(b, h); el.removeAttribute('data-held'); cb.current.onChange();
    return false;
  };

  const move = (b: TouchButton, e: PointerEvent<HTMLButtonElement>) => {
    const h = holds.current[b];
    if (!h || h.id !== e.pointerId || !alive(b, h, e.currentTarget)) return;
    const list = e.nativeEvent.getCoalescedEvents?.() ?? [];
    let path = 0, px = h.x, py = h.y;
    for (const c of list.length ? list : [e.nativeEvent]) { path += Math.hypot(c.clientX - px, c.clientY - py); px = c.clientX; py = c.clientY; }
    const dx = e.clientX - h.x, dy = e.clientY - h.y, dt = Math.max(1, e.timeStamp - h.t);
    h.x = e.clientX; h.y = e.clientY; h.t = e.timeStamp; h.travel += path;
    if (dx || dy) touchLook(dx, dy, path / dt, innerWidth);
  };

  const up = (b: TouchButton, e: PointerEvent<HTMLButtonElement>) => {
    const h = holds.current[b];
    if (!h || h.id !== e.pointerId) return;
    const el = e.currentTarget, live = alive(b, h, el), held = e.timeStamp - h.t0;
    if (live && b === 'descend') {
      const g = useGame.getState();
      if (held < LAND_TAP_MS && g.flying && g.canLand && !g.nearGround) runtime.lift = true;
    }
    drop(b, el);
    unlockBlasterAudio();
  };

  const lost = (b: TouchButton, e: PointerEvent<HTMLButtonElement>) => {
    if (holds.current[b]?.id === e.pointerId) drop(b, e.currentTarget);
  };

  const press = (b: TouchButton) => {
    const g = useGame.getState(), st = runtime.stick;
    if (!g.started || g.paused) return;
    noteUse(b);
    if (b === 'fire' && g.shooter) tapShot(runtime.shooter);
    if (b === 'aim' && g.shooter) { runtime.shooter.input.shield |= SHIELD.button; setTimeout(() => { runtime.shooter.input.shield &= ~SHIELD.button; }, 500); }
    if (b === 'rise') { if (!g.flying) runtime.lift = true; else nudges.pulse('rise'); }
    if (b === 'descend') { if (g.flying && g.canLand) runtime.lift = true; else { st.cruise = false; cb.current.onDescend(); nudges.pulse('descend'); } }
  };

  const label = (b: TouchButton) => b === 'fire' ? 'Strike' : b === 'aim' ? 'Guard'
    : b === 'rise' ? (flying ? 'Climb' : 'Take off') : (nearGround || canLand ? 'Land' : blocked ? 'No landing' : 'Descend');

  return <>{ORDER.map(b => {
    const spot = layout.buttons[b];
    if (!spot) return null;
    const text = label(b), cue = b === 'descend' && blocked;
    return <button key={b} ref={b === 'fire' ? fire : undefined} type="button" data-hold-control="" data-testid={`${b}-button`}
      aria-label={cue ? 'Descend, no landing here' : text} aria-pressed={b === 'aim' ? guarding : undefined} className={`${styles.btn} ${styles[b]}`}
      data-blocked={cue ? '' : undefined}
      style={{ left: spot.x - spot.r, top: spot.y - spot.r, width: spot.r * 2, height: spot.r * 2, ['--vis' as string]: `${spot.visual}px` }}
      onPointerDown={e => down(b, e)} onPointerMove={e => move(b, e)} onPointerUp={e => up(b, e)}
      onPointerCancel={e => lost(b, e)} onLostPointerCapture={e => lost(b, e)}
      onClick={e => { if (e.detail === 0) press(b); }}>
      <ClusterFace b={b} text={text} label={labelShown(b, cue)} />
    </button>;
  })}</>;
}
