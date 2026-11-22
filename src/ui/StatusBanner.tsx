'use client';
import { useEffect } from 'react';
import { useGame } from '@/game/store';
import { pause } from './useInput';
import styles from './Experience.module.css';

/** Auto-clears transient status messages after 4 s. */
export function useMessageClock() {
  const message = useGame(s => s.message);
  useEffect(() => {
    if (!message) return;
    const id = setTimeout(() => {
      if (useGame.getState().message === message) useGame.setState({ message: '' });
    }, 4000);
    return () => clearTimeout(id);
  }, [message]);
}

/** Single top status slot: boundary warning, nearby tablet Read action, or transient feedback toast. */
export default function StatusBanner() {
  const limitHint = useGame(s => s.limitHint);
  const nearTerminal = useGame(s => s.nearTerminal);
  const message = useGame(s => s.message);
  const openTablet = () => { pause(); useGame.setState({ journal: true }); };

  if (limitHint) {
    return <div className={styles.hint} role="status" data-testid="limit-hint"><span>{limitHint}</span></div>;
  }
  if (nearTerminal) {
    return <div className={styles.hint} role="status" data-testid="tablet-hint">
      <span>Tablet record nearby</span>
      <button type="button" className={styles.hintAction} onClick={openTablet}>Read <kbd>E</kbd></button>
    </div>;
  }
  if (message) {
    return <div className={styles.hint} role="status" data-testid="status-message"><span>{message}</span></div>;
  }
  return null;
}
