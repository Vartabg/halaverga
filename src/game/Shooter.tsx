import { useMemo, useRef, useEffect } from 'react';
import { useFrame, type RootState } from '@react-three/fiber';
import { useRapier } from '@react-three/rapier';
import { audioBus, type PlayOptions } from '@/ui/audioBus';
import { resetShooterFeel } from './combat';
import { COMMAND, requestCommand } from './commands';
import { runtime } from './runtime';
import { resetSlowMotion, stepSlowMotion } from './slowMotion';
import { resetCounter, settleCounter, tryCounter, updateCounterWindow } from './counter';
import { useGame } from './store';
import { presentation, CHASE_HEAD } from './presentation';
import { guarded } from './shooterFault';
import { createShooterWorld } from './shotResolve';
import { createDroneSim } from './drones';
import { createAssistMemory } from './aimAssist';
import { createStepContext, stepShooter, type AudioSink } from './shooterStep';
import { autoFire, resetAutoFire } from './autoFire';
import { banish, resetBanish, stepBanish } from './banish';
import { battle, resetBattle } from './celestialBattle';
import { commandKeyDown, commandKeyUp } from './commandKeys';
import { updateFlowPaths } from './combatFlow';
import { resetDroneWaves, stepWaves } from './waves';
// The suit blaster's frame loop (scene chunk): priority -25, after the flight presentation (-30) and before the suit (-20) and
// the camera rig (-10), which publishes the camera ray this step reads one frame later. Mounted only while the setting is on.
const options: PlayOptions = { pan: 0, gain: 1, chain: 0 };
/** Last trigger press turned into a command: every Fire path (click, C, the tap pad, twin sticks) now means 'the next step'. */
let lastPress = -1;
/** One stable sink: reuses one options object, so voicing a shot allocates nothing here. */
const sink: AudioSink = (kind, pan, gain, chain) => {
  options.pan = pan; options.gain = gain; options.chain = chain; audioBus.play(kind, options);
};

export default function Shooter() {
  const { world, rapier } = useRapier();
  const parts = useMemo(() => ({ world: createShooterWorld(world, rapier), sim: createDroneSim(runtime.shooter), mem: createAssistMemory(), ctx: createStepContext() }), [world, rapier]);
  const compiled = useRef(false);
  const frame = useMemo(() => guarded('Shooter', (state: RootState, delta: number) => {
    const game = useGame.getState(), p = runtime.position, h = presentation.position, ctx = parts.ctx;
    // Handle Restart / Exit to title unconditionally — even while paused on the title backdrop — so Wave 2/3 enemies clear immediately.
    if (banish.resetRequested) {
      resetDroneWaves(runtime.shooter, parts.sim);
      resetBattle(runtime.shooter.stats.kills);
      resetBanish(banish, runtime.shooter);
      resetSlowMotion();
      resetCounter();
      if (game.battleModal) useGame.setState({ battleModal: false });
    }
    // Slow motion after a counter (slowMotion.ts): game systems take scaled steps; input and the camera keep real time.
    const scaled = delta * stepSlowMotion(delta, game.paused, game.reduced);
    ctx.dt = scaled; ctx.realDt = delta; ctx.paused = game.paused; ctx.reduced = game.reduced; ctx.flying = game.flying;
    ctx.firstPerson = game.camera !== 'third'; ctx.strength = game.aimAssist; ctx.speed = runtime.speed;
    // Tap-to-blast replaces auto-fire in the lab schemes and on the classic one thumb (a tapped drone is the trigger there), so no
    // tap on Lift/Land or another control can arm it. Twin sticks keep the assist.
    // The fight: no bracer shots, so auto-fire never runs (docs/research/combat-texts.md); commands go through banish.ts.
    ctx.autoFire = false;
    ctx.player.x = p.x; ctx.player.y = p.y; ctx.player.z = p.z;
    ctx.head.x = h.x; ctx.head.y = h.y + CHASE_HEAD; ctx.head.z = h.z;
    if (game.paused) resetAutoFire(runtime.shooter, autoFire);
    // No bracer shots (docs/research/combat-texts.md): a trigger press becomes a context command on the crosshair demon and the
    // weapon never sees it, so nothing fires, heats or recoils.
    const input = runtime.shooter.input;
    if (lastPress < 0) lastPress = input.pressSerial;
    if (input.pressSerial !== lastPress) { lastPress = input.pressSerial; if (!game.paused) requestCommand(runtime.shooter, COMMAND.context); }
    input.fire = false; input.fireSource = 'none'; runtime.shooter.weapon.handledPress = input.pressSerial; runtime.shooter.weapon.pending = false;
    stepShooter(runtime.shooter, parts.sim, parts.mem, parts.world, ctx, sink);
    if (!game.paused) {
      updateFlowPaths(runtime.shooter, p, parts.world.lineClear, state.size); updateCounterWindow(runtime.shooter, p, delta, game.flying);
      tryCounter(runtime.shooter, p); stepBanish(banish, runtime.shooter, p, scaled); settleCounter(runtime.shooter, p);
      stepWaves(battle, banish, runtime.shooter, parts.sim, p, delta, false, parts.world.lineClear);
    }
    if (!compiled.current) {
      // Compile the pooled drone and effect programs now, so the first shot never stalls on a shader compile.
      compiled.current = true; state.gl.compile(state.scene, state.camera);
    }
  }), [parts]);
  useFrame(frame, -25);
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const g = useGame.getState();
      if (commandKeyDown(e, g.started && !g.paused, runtime.shooter)) e.preventDefault();
    };
    const up = (e: KeyboardEvent) => commandKeyUp(e.code, runtime.shooter);
    addEventListener('keydown', down); addEventListener('keyup', up);
    return () => { removeEventListener('keydown', down); removeEventListener('keyup', up); commandKeyUp('KeyV', runtime.shooter); };
  }, []);
  // Switching the setting off returns look, camera and pose to exact main behaviour.
  // This component owns the slow-motion clock, so leaving (the fight switched off, a scene reload) returns game time to normal: flight
  // reads counterState.scale and would otherwise stay slow with no clock left to ease it back.
  useEffect(() => { resetBanish(banish, runtime.shooter); resetSlowMotion(); resetCounter();
    return () => { resetAutoFire(runtime.shooter, autoFire); resetShooterFeel(runtime.shooter); resetBanish(banish, runtime.shooter); resetSlowMotion(); resetCounter(); }; }, []);
  return null;
}
