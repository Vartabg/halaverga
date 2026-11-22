import { useEffect, useState } from 'react';
import { flightFeel } from '@/game/flightFeel';
import { runtime, clearInput } from '@/game/runtime';
import { useGame } from '@/game/store';
import { secondFingerTap } from './secondFingerTap';
import styles from './FlightFeel.module.css';

/** Compact airborne speed/state readout with an accessible Brake button (KeyB is owned by useInput). */
export default function FlightFeel() {
  const flying = useGame(s => s.flying), paused = useGame(s => s.paused);
  const [sample, setSample] = useState({ speed: 0, status: 'Hover' });
  const brake = () => { clearInput(); flightFeel.brake = true; flightFeel.serial++; };

  useEffect(() => {
    const id = setInterval(() => {
      if (useGame.getState().paused) return;
      flightFeel.speed = runtime.speed; flightFeel.vertical = runtime.velocity.y;
      flightFeel.status = runtime.speed < .5 ? 'Hover' : flightFeel.brake ? 'Braking' : runtime.speed < 3 ? 'Hover' : runtime.velocity.y < -4 ? 'Diving' : runtime.velocity.y > 4 ? 'Climbing' : 'Flying';
      const next = { speed: Math.round(runtime.speed), status: flightFeel.status };
      setSample(old => old.speed === next.speed && old.status === next.status ? old : next);
    }, 100);
    return () => clearInterval(id);
  }, []);

  if (!flying || paused) return null;
  return <aside className={styles.panel} aria-label="Flight status">
    <span data-testid="momentum-readout">{sample.status} · {sample.speed} m/s</span>
    <div className={styles.actions}><button type="button" onClick={brake} onPointerUp={secondFingerTap(brake)} aria-label="Brake to hover">Brake <kbd>B</kbd></button></div>
    <small>Dive for speed · release to hover</small>
  </aside>;
}
