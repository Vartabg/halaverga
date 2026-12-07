'use client';
import { useEffect, useId, useRef } from 'react';
import type { ControlFamily } from '@/game/controlTypes';
import ControlList from './ControlList';
import { useKeysPref } from './keysPref';
import styles from './ControlsPicker.module.css';

/** The 'Number keys 1-8 switch controls' checkbox (desktop). One shared preference, so every copy on the page agrees. */
export function KeysToggle() {
  const [on, set] = useKeysPref();
  return <label className={styles.check}>
    <input type="checkbox" checked={on} onChange={e => set(e.target.checked)} />Number keys 1-8 switch controls
  </label>;
}

/**
 * The non-modal controls sheet under the header (a dialog that does not trap focus or block the world). The list scrolls; the
 * footer stays put, so Done stays reachable in a short landscape window. Escape and the backdrop are the picker's.
 */
export default function ControlsSheet({ family, onClose }: { family: ControlFamily; onClose: () => void }) {
  const id = useId(), ref = useRef<HTMLDivElement>(null);
  useEffect(() => { ref.current?.querySelector<HTMLInputElement>('input:checked')?.focus({ preventScroll: true }); }, []);
  return <div ref={ref} role="dialog" aria-modal="false" aria-labelledby={`${id}h`} className={styles.sheet} data-testid="controls-sheet" data-family={family} data-scroll-ok="">
    <h2 id={`${id}h`} className={styles.title}>Controls</h2>
    <div className={styles.sheetBody}>
      <ControlList family={family} name="controls-sheet" onPicked={(_, how) => { if (how.touch) onClose(); }} />
    </div>
    <div className={styles.foot}>
      {family === 'desktop' && <KeysToggle />}
      <div className={styles.buttons}>
        <button type="button" className={`${styles.action} ${styles.primary}`} data-testid="controls-done" onClick={onClose}>Done</button>
      </div>
    </div>
  </div>;
}
