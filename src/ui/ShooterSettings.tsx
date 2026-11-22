import { resetShooterFeel } from '@/game/combat';
import { runtime } from '@/game/runtime';
import { clearShooterFault } from '@/game/shooterFault';
import { persistGame, useGame } from '@/game/store';
import { unlockBlasterAudio } from './audioUnlock';
import styles from './Experience.module.css';

type Patch = Parameters<ReturnType<typeof useGame.getState>['set']>[0];
const save = (patch: Patch) => { useGame.setState(patch); persistGame(); };

const COARSE_NOTE = 'Strike dives at the Watcher ahead; hold Guard to block incoming darts and open wardens to a counter.';
const FINE_NOTE = 'Left-click or F dives at a visible Watcher with the sword; press again for each cut in the 3-cut chain. Hold Right-click or V to raise the shield; press 1 to rebuke.';

export default function ShooterSettings({ coarse }: { coarse: boolean }) {
  const shooter = useGame(s => s.shooter), autoFire = useGame(s => s.autoFire);
  return <fieldset><legend>The fight</legend>
    <label className={styles.check}><input type="checkbox" checked={shooter} onChange={e => {
      if (e.target.checked) { clearShooterFault(); save({ shooter: true }); unlockBlasterAudio(); }
      else { resetShooterFeel(runtime.shooter); save({ shooter: false }); }
    }} /> The fight (Watchers and the sword)</label>
    {shooter && <>
      {coarse && <label className={styles.check}><input type="checkbox" checked={autoFire} onChange={e => save({ autoFire: e.target.checked })} /> Auto-strike assist on touch screens</label>}
      <p className={styles.muted}>{coarse ? COARSE_NOTE : FINE_NOTE}</p>
    </>}
  </fieldset>;
}
