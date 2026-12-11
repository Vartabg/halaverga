import { canal, formatTime, resetRun } from '@/game/canalRun';
import { runtime } from '@/game/runtime';
import { useGame } from '@/game/store';
import styles from './Canal.module.css';

export default function CanalMenu({ onEnter, ready }: { onEnter: () => void; ready: boolean }) {
  if (canal.stage === 'waiting' && !Number.isFinite(canal.best)) return null;
  const active = canal.stage === 'gate' || canal.stage === 'roof' || canal.stage === 'drone';
  const label = active ? 'Leave canal run' : 'Replay canal run';
  return <section className={styles.menu} aria-label="Canal run">
    <div>
      <strong>Canal run</strong>
      {Number.isFinite(canal.best) && <span>Last {formatTime(canal.last)} · Best {formatTime(canal.best)}</span>}
    </div>
    <button type="button" disabled={!ready} onClick={() => {
      onEnter();
      // The existing zoom guard can refuse to resume. Preserve the run in that case.
      if (!useGame.getState().paused) resetRun(canal, active ? 'free' : 'drone', runtime.shooter.stats.kills);
    }}>{label}</button>
  </section>;
}
