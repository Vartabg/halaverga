'use client';

import { Suspense, useCallback, useLayoutEffect, useMemo, useRef, type RefObject } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { ACESFilmicToneMapping, PerspectiveCamera } from 'three';
import Boundary from '@/ui/Boundary';
import { EXPOSURE, FAR_PLANE } from '@/world/atmospherePalette';
import CrossingActors, { clearCrossingModels } from './CrossingActors';
import CrossingLandscape from './CrossingLandscape';
import { crossingCamera } from './crossingCamera';
import type { WalkSurface } from './crossingSurface';
import { WALK_END } from './crossingWalk';
import { stepCrossing, type Crossing, type CrossingInput, type Phase } from './flight';
import { cueFor, type FlightCue } from './objective';
import { createWatcherMarker } from './watcherMarker';
import { warningBeat, type WarningBeat } from './warning';
import SignalFires from './SignalFires';

type Props = {
  flight: Crossing; input: CrossingInput; marker: RefObject<HTMLDivElement | null>; paused: boolean; reduced: boolean;
  onReady: () => void; onLoss: () => void; onChange: (phase: Phase, inReach: boolean, beat: WarningBeat, cue: FlightCue | null) => void;
};

function Frame({ flight, input, marker, paused, reduced, onReady, onChange, surface }: Props & { surface: WalkSurface }) {
  const invalidate = useThree(s => s.invalidate);
  const aim = useMemo(crossingCamera, []);
  const mark = useMemo(createWatcherMarker, []);
  const stage = useRef<HTMLElement | null>(null);
  const lastSample = useRef(-1);
  const last = useRef<{ phase?: Phase; inReach?: boolean; beat?: WarningBeat; cue?: FlightCue | null; stopped: boolean }>({ stopped: true });
  const requestedPhase = flight.phase;
  useLayoutEffect(() => { onReady(); invalidate(); }, [onReady, invalidate]);
  useLayoutEffect(() => { invalidate(); }, [requestedPhase, paused, reduced, invalidate]);
  useFrame(({ camera, size, gl }, delta) => {
    const memo = last.current;
    const launch = flight.phase === 'flight' && memo.phase !== 'flight' && memo.phase !== 'strike';
    if (!paused) {
      stepCrossing(flight, input, memo.stopped || launch ? 0 : delta);
      input.strike = false;
    }
    // Expose a sampled pose for input and accessibility playtests without putting motion into React state.
    if (!stage.current) stage.current = gl.domElement.closest('main');
    const clock = flight.time + flight.after;
    if (stage.current && (clock < lastSample.current || clock - lastSample.current >= .05 || memo.phase !== flight.phase)) {
      const el = stage.current, p = flight.player, v = flight.velocity;
      el.dataset.position = JSON.stringify([+p.x.toFixed(2), +p.y.toFixed(2), +p.z.toFixed(2)]);
      el.dataset.heading = flight.yaw.toFixed(3); el.dataset.pitch = flight.pitch.toFixed(3);
      el.dataset.speed = Math.hypot(v.x, v.y, v.z).toFixed(2);
      el.dataset.departed = String(flight.departed);
      lastSample.current = clock;
    }
    if (camera instanceof PerspectiveCamera) {
      aim(camera, flight, size.width, size.height, reduced, surface);
      mark(marker.current, camera, flight, size.width, size.height);
    }
    const beat = warningBeat(flight), cue = cueFor(flight);
    if (memo.phase !== flight.phase || memo.inReach !== flight.inReach || memo.beat !== beat || memo.cue !== cue) onChange(flight.phase, flight.inReach, beat, cue);
    memo.beat = beat; memo.cue = cue;
    memo.phase = flight.phase; memo.inReach = flight.inReach; memo.stopped = paused || flight.phase === 'ready';
    if (!memo.stopped && flight.after < WALK_END) invalidate();
  }, -40);
  return null;
}

export default function CrossingWorld(props: Props) {
  const { onLoss } = props;
  const attach = useCallback((canvas: HTMLCanvasElement | null) => {
    if (!canvas) return;
    const lost = (event: Event) => { event.preventDefault(); onLoss(); };
    canvas.addEventListener('webglcontextlost', lost);
    canvas.addEventListener('webglcontextcreationerror', lost);
    return () => {
      canvas.removeEventListener('webglcontextlost', lost);
      canvas.removeEventListener('webglcontextcreationerror', lost);
    };
  }, [onLoss]);
  const assetFailure = useCallback(() => { clearCrossingModels(); onLoss(); }, [onLoss]);
  return <Canvas ref={attach} role="img" aria-label="Two shepherds, a Watcher and the signal fires on Mount Hermon at dawn."
    frameloop="demand" dpr={[1, 1.5]} camera={{ position: [22.65, 16, -6.2], near: .12, far: FAR_PLANE, fov: 65 }}
    gl={{ antialias: true, alpha: false, stencil: false, powerPreference: 'high-performance' }}
    onCreated={({ gl }) => { gl.toneMapping = ACESFilmicToneMapping; gl.toneMappingExposure = EXPOSURE; }}>
    <CrossingLandscape flight={props.flight} reduced={props.reduced}>{surface =>
      <Boundary fallback={null} onError={assetFailure}><Suspense fallback={null}>
        <CrossingActors flight={props.flight} paused={props.paused} reduced={props.reduced} surface={surface} />
        <SignalFires flight={props.flight} reduced={props.reduced} surface={surface} />
        <Frame {...props} surface={surface} />
      </Suspense></Boundary>}
    </CrossingLandscape>
  </Canvas>;
}
