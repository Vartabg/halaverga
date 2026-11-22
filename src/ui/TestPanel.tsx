import dynamic from 'next/dynamic';
import { Fragment, useEffect, useRef, useState } from 'react';
import { persistGame, useGame } from '@/game/store';
import { runtime } from '@/game/runtime';
import Modal from './Modal';
import styles from './Experience.module.css';
import TouchSettings from './TouchSettings';
import { touchMode } from '@/game/pointerMode';
import { readInsets } from './touchInsets';
import { isStandalone } from './playSession';
import { unlockBlasterAudio } from './audioUnlock';
import { BUILD_STAMP, DEPLOYMENT_URL } from './buildInfo';

const ShooterSettings = dynamic(() => import('./ShooterSettings'), { ssr: false, loading: () => null });

function measurements() {
  const frames = [...runtime.frames].sort((a, b) => a - b);
  const percentile = (p: number) => frames.length ? Math.round(frames[Math.floor((frames.length - 1) * p)] * 10) / 10 : 0;
  return {
    seconds: Math.round(runtime.elapsed), samples: frames.length, p50Ms: percentile(.5), p95Ms: percentile(.95),
    stallsOver50Ms: frames.filter(v => v > 50).length, browser: navigator.userAgent,
    viewport: [innerWidth, innerHeight], pixelRatio: devicePixelRatio, quality: useGame.getState().quality,
    camera: useGame.getState().camera, resources: runtime.resources, peakResources: runtime.peakResources,
    build: BUILD_STAMP, deployment: DEPLOYMENT_URL,
  };
}

type Reading = [label: string, value: string][];
const r1 = (n: number) => String(Math.round(n * 10) / 10);
function read(probe: HTMLElement | null): Reading {
  const vv = window.visualViewport, i = readInsets(probe);
  return [
    ['Inner size', `${innerWidth} × ${innerHeight}`],
    ['Visual size', vv ? `${r1(vv.width)} × ${r1(vv.height)}` : 'not available'],
    ['Scale', vv ? String(Math.round(vv.scale * 1000) / 1000) : 'not available'],
    ['Safe insets t/r/b/l', `${r1(i.top)} / ${r1(i.right)} / ${r1(i.bottom)} / ${r1(i.left)}`],
    ['Home Screen app', isStandalone() ? 'yes' : 'no'],
    ['Touch mode', touchMode() ? 'yes' : 'no'],
  ];
}
const PROBE = { position: 'fixed', inset: 0, visibility: 'hidden', pointerEvents: 'none',
  padding: 'env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)' } as const;

function ScreenDiagnostics() {
  const probe = useRef<HTMLDivElement>(null), [rows, setRows] = useState<Reading | null>(null);
  const refresh = () => setRows(read(probe.current));
  return <details data-testid="screen-diagnostics" onToggle={e => { if ((e.currentTarget as HTMLDetailsElement).open && !rows) refresh(); }}>
    <summary>Screen diagnostics</summary>
    <div ref={probe} aria-hidden="true" style={PROBE} />
    {rows && <dl className={styles.stats}>{rows.map(([k, v]) => <Fragment key={k}><dt>{k}</dt><dd>{v}</dd></Fragment>)}</dl>}
    <button className={styles.secondary} onClick={refresh}>Refresh</button>
  </details>;
}

const RANGE = { width: '100%', minHeight: 44, accentColor: 'var(--accent)' } as const;

export default function TestPanel({ onClose, onResume, ready }: { onClose: () => void; onResume: () => void; ready: boolean }) {
  const state = useGame(), [stats, setStats] = useState<ReturnType<typeof measurements> | null>(null);
  const [coarse] = useState(() => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches);
  const [anyCoarse] = useState(() => typeof matchMedia === 'function' && matchMedia('(any-pointer: coarse)').matches);
  useEffect(() => { setStats(measurements()); }, []);
  const save = (patch: Parameters<typeof state.set>[0]) => { state.set(patch); persistGame(); };

  return <Modal title="Flight settings" onClose={onClose}>
    <p className={styles.muted}>Mouse/trackpad looks 360° (drag or arrows if unlocked). WASD walks/flies, Space takes off/climbs, C descends/lands, Shift boosts, Click or F strikes, Right-click or V guards.</p>
    {coarse && <ShooterSettings coarse />}
    {coarse && <TouchSettings />}
    <fieldset><legend>Perspective</legend><div className={styles.segment}>
      <button aria-pressed={state.camera === 'third'} onClick={() => save({ camera: 'third' })}>Third person</button>
      <button aria-pressed={state.camera === 'first'} onClick={() => save({ camera: 'first' })}>First person</button>
    </div></fieldset>
    {!coarse && <label className={styles.setting}>Look sensitivity · {state.lookSensitivity.toFixed(2)}x
      <input type="range" min={.5} max={2} step={.05} value={state.lookSensitivity} style={RANGE}
        onChange={e => { const v = e.target.valueAsNumber; if (Number.isFinite(v)) save({ lookSensitivity: v }); }} />
    </label>}
    <label className={styles.check}><input type="checkbox" checked={state.heroPoses} onChange={e => save({ heroPoses: e.target.checked })} /> Expressive hero poses</label>
    <label className={styles.setting}>Graphics<select value={state.quality} onChange={e => save({ quality: e.target.value as 'high' | 'low' })}><option value="high">Full detail</option><option value="low">Lighter · lower resolution, no shadows</option></select></label>
    {!coarse && <ShooterSettings coarse={false} />}
    {!coarse && anyCoarse && <TouchSettings />}
    <label className={styles.check}><input type="checkbox" checked={state.reduced} onChange={e => save({ reduced: e.target.checked })} /> Reduced camera motion</label>
    <label className={styles.check}><input type="checkbox" checked={!state.muted} onChange={e => {
      save({ muted: !e.target.checked }); if (e.target.checked) unlockBlasterAudio();
    }} /> Celestial fire and wind audio</label>
    {anyCoarse && <ScreenDiagnostics />}
    <details><summary>Playtest measurements</summary>
      {stats && <dl className={styles.stats}><dt>Time sampled</dt><dd>{stats.seconds}s</dd><dt>Median frame</dt><dd>{stats.p50Ms}ms</dd><dt>95th percentile</dt><dd>{stats.p95Ms}ms</dd><dt>Frames above 50ms</dt><dd>{stats.stallsOver50Ms}</dd></dl>}
      <button className={styles.secondary} onClick={() => {
        const url = URL.createObjectURL(new Blob([JSON.stringify(measurements(), null, 2)], { type: 'application/json' }));
        const a = document.createElement('a'); a.href = url; a.download = 'halaverga-playtest.json'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
      }}>Download measurements</button>
    </details>
    <button className={styles.secondary} onClick={() => { runtime.reset = true; onClose(); }}>Return to summit altar</button>
    <div className={styles.modalFoot} data-testid="settings-foot"><button className={styles.primary} aria-label="Resume flight" disabled={!ready} onClick={onResume}>Resume</button></div>
  </Modal>;
}
