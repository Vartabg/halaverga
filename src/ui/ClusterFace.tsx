import type { TouchButton } from '@/game/touchLayout';
import styles from './TouchControls.module.css';

const used = new Set<TouchButton>();
export function markUsed(b: TouchButton): boolean { if (used.has(b)) return false; used.add(b); return true; }
export const labelShown = (b: TouchButton, cue: boolean) => cue || !used.has(b);
export function resetUsed() { used.clear(); }

export function ClusterFace({ b, text, label }: { b: TouchButton; text: string; label: boolean }) {
  return <>
    <Glyph b={b} text={text} />
    {label && <span className={styles.label} aria-hidden="true">{text}</span>}
  </>;
}

function Glyph({ b, text }: { b: TouchButton; text: string }) {
  // Sword blade for Strike, shield crest for Guard, arrows with ground line for Take off / Land.
  if (b === 'fire') return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 3l3 3-9.5 9.5-3-3L18 3ZM7 14l3 3-2 2-3-3 2-2ZM4 20l2-2" /></svg>;
  if (b === 'aim') return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l7 3v5c0 4.5-3 8.2-7 10-4-1.8-7-5.5-7-10V6l7-3Z" /></svg>;
  const landing = text === 'Land' || text === 'Take off';
  const path = b === 'rise' ? 'M12 19V6M6 11l6-6 6 6' : 'M12 5v13M6 13l6 6 6-6';
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d={path} />{landing && <path d="M4 22h16" />}</svg>;
}
