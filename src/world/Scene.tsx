'use client';
import { Suspense, useEffect, useRef } from 'react';
import { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Physics } from '@react-three/rapier';
import { ACESFilmicToneMapping, type DirectionalLight } from 'three';
import NearMassif from './NearMassif';
import OuterRanges from './OuterRanges';
import DistrictBoundary from './DistrictBoundary';
import { Water } from './Atmosphere';
import Backdrop from './Backdrop';
import EdgeRing from './EdgeRing';
import TerrainLayer from './TerrainLayer';
import Drift from './Drift';
import SealedGround from './SealedGround';
import FlightRush from './FlightRush';
import Battle from './Battle';
import Banishment from './Banishment';
import CounterCue from './CounterCue';
import FlamingSword from './FlamingSword';
import Suit, { ADVERSARY_URL } from './Suit';
import Player from '@/game/Player';
import CameraRig from '@/game/CameraRig';
import FlightPresentation from '@/game/FlightPresentation';
import Shooter from '@/game/Shooter';
import { shooterFault } from '@/game/shooterFault';
import Boundary from '@/ui/Boundary';
import Drones from './Drones';
import ShotFx from './ShotFx';
import ImpactFx from './ImpactFx';
import { useGame } from '@/game/store';
import { clearInput, runtime } from '@/game/runtime';
import { EXPOSURE, FAR_PLANE, FOG, HEMISPHERE, SUN_COLOR, SUN_INTENSITY, SUN_POSITION } from './atmospherePalette';
function GraphicsRecovery({ onLoss, sun }: { onLoss: () => void; sun: React.RefObject<DirectionalLight | null> }) {
  const { gl, invalidate } = useThree();
  const started = useGame(s => s.started);
  useEffect(() => {
    const canvas = gl.domElement;
    const lost = (e: Event) => { e.preventDefault(); clearInput(true); useGame.setState({ paused: true, ready: false }); onLoss(); };
    canvas.addEventListener('webglcontextlost', lost);
    invalidate(); return () => canvas.removeEventListener('webglcontextlost', lost);
  }, [gl, invalidate, onLoss]);
  // Returning to title resets runtime poseEpoch while paused: invalidate once so the camera/angel jump back to the dawn terrace immediately.
  useEffect(() => { invalidate(); }, [started, invalidate]);
  useFrame(() => {
    const l = sun.current; if (!l) return;
    const gx = Math.round(runtime.position.x / 8) * 8, gz = Math.round(runtime.position.z / 8) * 8;
    if (l.target.position.x === gx && l.target.position.z === gz) return;
    l.position.set(gx + SUN_POSITION[0], SUN_POSITION[1], gz + SUN_POSITION[2]);
    l.target.position.set(gx, 0, gz); l.target.updateMatrixWorld();
  });
  return null;
}
/** The fight: the Watchers, their attacks, the sword and the casting down, mounted only while the setting is on. */
function ShooterLayer() {
  const shooter = useGame(s => s.shooter);
  return shooter ? <ShooterAssets /> : null;
}
function ShooterAssets() {
  useLoader(GLTFLoader, ADVERSARY_URL);
  return <Boundary fallback={null} onError={() => shooterFault('render', null)}><Shooter /><Drones /><ShotFx /><ImpactFx /><Battle />
    <Banishment /><CounterCue /><FlamingSword /></Boundary>;
}
export default function Scene({ onLoss }: { onLoss: () => void }) {
  const paused = useGame(s => s.paused), quality = useGame(s => s.quality), sun = useRef<DirectionalLight>(null);
  return <Canvas aria-label="Three-dimensional Mount Hermon at dawn. A winged angel fights the host of the fallen Watchers. Text description and keyboard controls are available in the field guide."
    role="img" frameloop="demand" dpr={quality === 'high' ? [1, 1.5] : 1} shadows={quality === 'high' ? 'percentage' : false}
    camera={{ position: [0, 24, 72], fov: 65, near: .1, far: FAR_PLANE }}
    gl={{ antialias: true, alpha: false, powerPreference: 'high-performance', stencil: false }}
    onCreated={({ gl }) => { gl.toneMapping = ACESFilmicToneMapping; gl.toneMappingExposure = EXPOSURE; }}>
    <GraphicsRecovery onLoss={onLoss} sun={sun} />
    <fog attach="fog" args={[FOG.color, FOG.near, FOG.far]} />
    <hemisphereLight args={[HEMISPHERE.sky, HEMISPHERE.ground, HEMISPHERE.intensity]} />
    <directionalLight ref={sun} position={SUN_POSITION} color={SUN_COLOR} intensity={SUN_INTENSITY} castShadow={quality === 'high'}
      shadow-mapSize={[2048, 2048]} shadow-camera-left={-110} shadow-camera-right={110}
      shadow-camera-top={110} shadow-camera-bottom={-110} shadow-camera-far={380} shadow-bias={-.0002} shadow-normalBias={.09} />
    <Backdrop /><TerrainLayer /><Water /><EdgeRing /><Drift /><SealedGround /><FlightRush />
    <Suspense fallback={null}>
      <Physics paused={paused} timeStep={1 / 60} updatePriority={-50} gravity={[0, -22, 0]}>
        <NearMassif /><OuterRanges /><DistrictBoundary /><Player /><FlightPresentation /><Suit /><CameraRig />
        <ShooterLayer />
      </Physics>
    </Suspense>
  </Canvas>;
}
