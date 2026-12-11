import { describe, expect, it } from 'vitest';
import { Box3, ShaderLib, Vector3, type WebGLProgramParametersWithUniforms, type WebGLRenderer } from 'three';
import { PHASE, createShooter, mulberry32, type Vec3 } from '../src/game/combat';
import { advanceDrones, createDroneContext, createDroneSim, damageDrone } from '../src/game/drones';
import { DRONE } from '../src/game/droneDodge';
import { avoid, reconcileDodger, separate, syncAlerts } from '../src/game/droneSteer';
import { ROTOR_OFFSETS, extractDroneParts } from '../src/world/droneMesh';
import { VOICES, live } from '../src/ui/blasterVoices';
import { loadDrone } from './load-drone';

const clear = () => true;
const set = (o: Vec3, x: number, y: number, z: number) => { o.x = x; o.y = y; o.z = z; };
const dist = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const rig = () => {
  const s = createShooter(), sim = createDroneSim(s), ctx = createDroneContext();
  ctx.dt = 1 / 60; ctx.tier = 'mouse';
  return { s, sim, ctx, f: s.drones };
};

describe('drone rotor geometry, materials, and exposed-core shader', () => {
  it('provides quad rotor geometry/offsets inside each shroud, disposes rotor resources, and injects aDamage', async () => {
    const gltf = await loadDrone(), { geo: g, mat: m } = extractDroneParts(gltf.scene);
    expect(ROTOR_OFFSETS).toHaveLength(4);
    for (const [x, , z] of ROTOR_OFFSETS) {
      expect(Math.abs(x)).toBeGreaterThanOrEqual(.6);
      expect(Math.abs(z)).toBeGreaterThanOrEqual(.35);
    }
    const box = new Box3().setFromBufferAttribute(g.rotor.attributes.position as never);
    expect(box.max.x).toBeLessThanOrEqual(.22 + 1e-6); expect(box.max.z).toBeLessThanOrEqual(.22 + 1e-6);
    const shader = { uniforms: {}, vertexShader: ShaderLib.standard.vertexShader,
      fragmentShader: ShaderLib.standard.fragmentShader } as unknown as WebGLProgramParametersWithUniforms;
    m.body.onBeforeCompile(shader, null as unknown as WebGLRenderer);
    expect(shader.vertexShader).toContain('attribute float aDamage;');
    expect(shader.fragmentShader).toContain('vDamage');
    const seen = new Set<unknown>();
    [m.blade, m.rotor, m.rotorTexture].forEach(o => o.addEventListener('dispose', () => seen.add(o)));
    m.dispose();
    expect(seen.size).toBe(3);
    Object.values(g).forEach(geo => geo.dispose());
  });
});

describe('drone alert proximity, hit wake-up, dodge safety, avoidance, and separation', () => {
  it('picks the 3 closest visible patrols, swaps in much nearer threats, and protects dodging drones', () => {
    const r = rig(); set(r.ctx.player, 0, 30, 0);
    const xs = [60, 55, 22, 18, 14];
    for (let i = 0; i < r.f.count; i++) { r.f.phase[i] = PHASE.patrol; r.f.los[i] = 1; set(r.f.pos[i], xs[i], 30, 0); }
    syncAlerts(r.f, r.ctx.player);
    const alerts = () => Array.from({ length: r.f.count }, (_, i) => i).filter(i => r.f.phase[i] >= PHASE.alert && r.f.phase[i] <= PHASE.punish);
    expect(alerts()).toEqual([2, 3, 4]);
    set(r.f.pos[0], 5, 30, 0); r.f.phase[2] = PHASE.dodge;
    syncAlerts(r.f, r.ctx.player); // 2 is dodging, 3 (18 m) is only 13 m farther than 5 m -> no swap
    expect(alerts()).toEqual([2, 3, 4]);
    set(r.f.pos[3], 35, 30, 0);
    syncAlerts(r.f, r.ctx.player); // 2 stays dodging, 3 (35 m) swaps out for 0 (5 m)
    expect(alerts()).toEqual([0, 2, 4]);
    expect(alerts().length).toBeLessThanOrEqual(DRONE.maxAlert);
  });

  it('alerts a patrolling drone on hit and clears stale sim.dodger indices', () => {
    const r = rig();
    for (let i = 0; i < r.f.count; i++) if (i !== 1) { r.f.phase[i] = PHASE.dead; r.sim.respawnAt[i] = Infinity; }
    expect(r.f.phase[1]).toBe(PHASE.patrol);
    expect(damageDrone(r.s, r.sim, 1, false, { x: 0, y: 0, z: -1 })).toBe('hit');
    expect(r.f.phase[1]).toBe(PHASE.alert);
    r.sim.dodger = 1;
    expect(reconcileDodger(r.f, r.sim.dodger)).toBe(-1);
    r.f.phase[1] = PHASE.dodge;
    expect(reconcileDodger(r.f, r.sim.dodger)).toBe(1);
  });

  it('deflects avoid() away from a blocking wall and separates close peers except during punish', () => {
    const wallZ = -3, noWall = (a: Vec3, b: Vec3) => a.z > wallZ && b.z > wallZ;
    const p: Vec3 = { x: 0, y: 30, z: 0 }, goal: Vec3 = { x: 0, y: 30, z: 0 };
    avoid(goal, p, { x: 0, y: 30, z: 5 }, { x: 0, y: 30, z: 10 }, 0, false, noWall);
    expect(goal.z).toBeGreaterThan(wallZ);
    expect(Math.abs(goal.x) + Math.abs(goal.y - 30)).toBeGreaterThan(1);
    const r = rig();
    for (let i = 0; i < r.f.count; i++) if (i !== 1 && i !== 2) { r.f.phase[i] = PHASE.dead; r.sim.respawnAt[i] = Infinity; }
    set(r.f.pos[1], 0, 30, 0); set(r.f.pos[2], 1.8, 30, 0); Object.assign(r.sim.prev[1], r.f.pos[1]);
    const g1: Vec3 = { x: 0, y: 30, z: 0 };
    separate(g1, r.f, 1, clear);
    expect(g1.x).toBeLessThan(-.5);
    r.f.phase[1] = PHASE.punish; r.f.phaseT[1] = 0; set(r.ctx.player, 0, 30, 20); set(r.ctx.camera, 0, 30, 25);
    for (let k = 0; k < 5; k++) { r.s.clock += r.ctx.dt; advanceDrones(r.s, r.sim, r.ctx, clear); }
    expect(dist(r.f.pos[1], { x: 0, y: 30, z: 0 })).toBeLessThan(1e-6);
  });
});

describe('chain-pitched kill burst audio', () => {
  const mockCtx = () => {
    const oscs: number[] = [];
    const param = (track?: boolean) => ({
      setValueAtTime: (v: number) => { if (track) oscs.push(v); },
      exponentialRampToValueAtTime: () => {},
    });
    const node = () => ({ type: '', buffer: null, frequency: param(false), Q: param(false), gain: param(false),
      connect() { return this; }, disconnect() {}, start() {}, stop() {} });
    const ctx = { currentTime: 0, createGain: node, createBufferSource: node, createBiquadFilter: node,
      createOscillator: () => ({ ...node(), frequency: param(true) }) } as unknown as BaseAudioContext;
    return { ctx, oscs, dest: node() as unknown as AudioNode, noise: { duration: 1 } as AudioBuffer };
  };
  it('raises burst oscillator pitch by chain semitones capped at +5 without changing kill oscillators', () => {
    const run = (voice: 'burst' | 'kill', chain: number) => {
      const m = mockCtx(); VOICES[voice](m.ctx, m.dest, m.noise, mulberry32(7), { chain }); live.length = 0; return m.oscs;
    };
    const b1 = run('burst', 1), b3 = run('burst', 3), b6 = run('burst', 6), b9 = run('burst', 9);
    expect(b1).toEqual([180, 90]);
    b3.forEach((f, i) => expect(f / b1[i]).toBeCloseTo(2 ** (2 / 12), 9));
    b6.forEach((f, i) => expect(f / b1[i]).toBeCloseTo(2 ** (5 / 12), 9));
    expect(b9).toEqual(b6);
    expect(run('kill', 1)).toEqual([2000, 90]);
  });
});
