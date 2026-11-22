import { flightFeel } from '@/game/flightFeel';
import type { PointerEvent } from 'react';
import { useRef } from 'react';
import { useGame } from '@/game/store';
import styles from './Experience.module.css';
import { useDesktopLook } from './useDesktopLook';
import { useTwinStick } from './useTwinStick';
import { useTouchCapable } from './useTouchCapable';
import { touchCapable } from '@/game/pointerMode';
import TwinStickOverlay from './TwinStickOverlay';
import TouchCluster from './TouchCluster';

/** Single unified play surface: Option-A 3rd-person look on mouse/trackpad, twin-stick on touch. */
export default function TouchControls() {
  const surface = useRef<HTMLDivElement>(null);
  const desktop = useDesktopLook();
  const paused = useGame(s => s.paused);
  const capable = useTouchCapable();
  const twin = useTwinStick(surface, capable);
  if (paused) return null;

  const isDesktop = (e: PointerEvent<HTMLDivElement>) => e.pointerType === 'mouse' || !touchCapable();
  const start = (e: PointerEvent<HTMLDivElement>) => {
    if (isDesktop(e)) { if (!twin.busy()) desktop.start(e); return; }
    desktop.cancel();
    twin.start(e);
  };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    if (isDesktop(e)) desktop.move(e); else twin.move(e);
  };
  const end = (e: PointerEvent<HTMLDivElement>) => {
    if (isDesktop(e)) desktop.end(e); else twin.end(e);
  };
  const cancel = (e: PointerEvent<HTMLDivElement>) => {
    if (e.type === 'pointercancel') { flightFeel.brake = true; flightFeel.serial++; }
    if (!isDesktop(e)) { twin.cancel(e); return; }
    desktop.cancel();
  };

  const o = twin.overlay;
  return <>
    <div ref={surface} className={styles.flightSurface} aria-hidden="true" data-testid="flight-surface" data-play-surface=""
      data-control-mode="idle" data-fire-held="false" data-boost="false" data-cruise="false"
      data-layout={o.view?.layout.variant ?? 'normal'}
      onPointerDown={start} onPointerMove={move} onPointerUp={end} onPointerCancel={cancel} onLostPointerCapture={cancel} />
    {capable && <TwinStickOverlay {...o}>
      {o.view && <TouchCluster layout={o.view.layout} onChange={twin.sync} onDescend={twin.cancelCruise} />}
    </TwinStickOverlay>}
  </>;
}
