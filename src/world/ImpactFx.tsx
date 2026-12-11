// Sparks, splashes, debris, fireball and smoke: 5 draw calls (sparks, additive sprites, alpha sprites, rings, debris).
import { useEffect, useMemo } from 'react';
import { useFrame, type RootState } from '@react-three/fiber';
import { Euler, Matrix4, type PerspectiveCamera, Quaternion, Vector3 } from 'three';
import { EVENT_RING, MAX_DRONES, WATER_LEVEL, droneAlive, flashGate, mulberry32, readEvents, type EventKind, type ShotEvent, type Vec3 } from '@/game/combat';
import { guarded } from '@/game/shooterFault';
import { runtime } from '@/game/runtime';
import { useGame } from '@/game/store';
import { CURVE_FLAT, CURVE_HOLD, PLUME, burstGain, claim, debrisAt, drawSparks, impactDelay, isShotKind, killSparkCount, lobeDir, makePuffs, makeSparks,
  puffFrame, puffU, shardGain, shardK, shardScale, shardTint, sparkParams, spawnPuff, spawnSpark, waterContactTime, type Ring } from './fxPools';
import { FX, commit, debrisPool, disposePool, drawPuffs, fxKit, place, retainFx, ringPool, sparkMinPx, sparkPool, spritePool, tint } from './fxMaterials';
// ALPHA holds the kill plume (6 x 1.8 s) beside up to 8 broken-drone smoke trails (about 6 live puffs each) without evicting them.
const SPARKS = 200, ADD = 32, ALPHA = 64, RINGS = 10, DEBRIS = 32, DB = 17, PD = 10, UP = { x: 0, y: 1, z: 0 }, HEAT_T = .6, EMBER_T = .55;
const TINTS = [FX.metal, FX.panel, FX.rust], m4 = new Matrix4(), q = new Quaternion(), eu = new Euler(), vp = new Vector3(), vs = new Vector3();

function createImpactFx() {
  const sparks = sparkPool(SPARKS), add = spritePool(ADD, true), alpha = spritePool(ALPHA, false), rings = ringPool(RINGS);
  const debris = debrisPool(DEBRIS), sp = makeSparks(SPARKS), addP = makePuffs(ADD), alphaP = makePuffs(ALPHA), ringP = makePuffs(RINGS);
  const heat = debris.geometry.attributes.aHeat.array as Float32Array, popHist = new Float64Array(3).fill(-Infinity);
  const sPos = sparks.geometry.attributes.position.array as Float32Array, sCol = sparks.geometry.attributes.color.array as Float32Array;
  // Debris per slot: born, end, p0 xyz, v0 xyz, spin xyz, rot0 xyz, scale, wet (ends on the water), hot (kill piece that glows).
  // Pending: spawnAt, point, normal.
  const db = new Float64Array(DEBRIS * DB), dbLive = new Uint8Array(DEBRIS), dbRing: Ring = { next: 0, size: DEBRIS };
  const pend = new Float64Array(EVENT_RING * PD), pendKind: EventKind[] = Array.from({ length: EVENT_RING }, () => 'miss');
  const pendLive = new Uint8Array(EVENT_RING), pendRing: Ring = { next: 0, size: EVENT_RING };
  const smokeAt = new Float64Array(MAX_DRONES), sparkAt = new Float64Array(MAX_DRONES), rng = mulberry32(0x1a2b3c);
  const cursor = { last: runtime.shooter.eventSerial }, p = { x: 0, y: 0, z: 0 }, n = { x: 0, y: 1, z: 0 }, dir = { x: 0, y: 0, z: 0 };
  const v = { x: 0, y: 0, z: 0 }, at = { x: 0, y: 0, z: 0 }, pos = { x: 0, y: 0, z: 0 }, col = { r: 0, g: 0, b: 0 }, size = { x: 0, y: 0 };
  const spark = { speed: 0, life: 0 }, sh = { x: 1, y: 1, z: 1 };
  const cam = { x: 0, y: 0, z: 0, fov: 65, h: 800 };
  let reduced = false, t = 0, emberGain = 1, emberUntil = 0, popAllowed = false, popPending = false;
  /** Burst size gain at a world point: the fireball keeps a readable on-screen size at range (see burstGain). */
  const gainAt = (c: Vec3) => burstGain(Math.hypot(c.x - cam.x, c.y - cam.y, c.z - cam.z), cam.fov, cam.h);
  /** Non-kill sparks reach at most 1.35 m, so they stay tight around the impact (the aim zone); the kill burst keeps its spray. */
  const burstSparks = (c: Vec3, nrm: Vec3, count: number, kill = false) => {
    for (let k = 0; k < count; k++) {
      lobeDir(nrm, rng(), rng(), dir); sparkParams(rng(), rng(), kill, spark); spawnSpark(sp, t, c, dir, spark.speed, spark.life);
    }
  };
  const ring = (x: number, z: number, when: number) => {
    at.x = x; at.y = WATER_LEVEL + .02; at.z = z; spawnPuff(ringP, when, at, 0, .8, .2, 1.6, 1, FX.water, FX.water, .8);
  };
  const addDebris = (c: Vec3, speed0: number, speed1: number, up: number, scale: number, hot = 0) => {
    const i = claim(dbRing), o = i * DB, a = 2 * Math.PI * rng(), el = (rng() - .3) * .9, s = speed0 + (speed1 - speed0) * rng();
    v.x = Math.cos(el) * Math.cos(a) * s; v.y = Math.sin(el) * s + up; v.z = Math.cos(el) * Math.sin(a) * s;
    const hit = waterContactTime(c, v, WATER_LEVEL), end = Math.min(2.5, hit);
    db[o] = t; db[o + 1] = end; db[o + 2] = c.x; db[o + 3] = c.y; db[o + 4] = c.z; db[o + 5] = v.x; db[o + 6] = v.y; db[o + 7] = v.z;
    for (let k = 0; k < 3; k++) { db[o + 8 + k] = (3 + 6 * rng()) * (rng() < .5 ? -1 : 1); db[o + 11 + k] = 2 * Math.PI * rng(); }
    db[o + 14] = scale; db[o + 15] = hit <= 2.5 ? 1 : 0; db[o + 16] = hot; dbLive[i] = 1; tint(debris, i, TINTS[shardTint(i)], 1);
  };
  const impact = (kind: EventKind, c: Vec3, nrm: Vec3) => {
    if (kind === 'water') {
      at.x = c.x; at.y = c.y + .3; at.z = c.z;
      spawnPuff(addP, t, at, 0, .3, .2, .26, 2.4, FX.water, FX.water, .9); ring(c.x, c.z, t);
      return;
    }
    burstSparks(c, nrm, reduced ? 4 : kind === 'weak' ? 10 : 6 + Math.floor(rng() * 5), kind === 'kill');
    if (kind === 'hit' || kind === 'weak' || kind === 'kill') {
      const eye = kind === 'weak', g = kind === 'kill' || eye ? gainAt(c) : 1;
      spawnPuff(addP, t, c, 0, .12, (eye ? .45 : .35) * g, (eye ? .82 : .6) * g, 1, eye ? FX.amber : FX.core, FX.spark, .85);
    }
  };
  const onEvent = (e: ShotEvent) => {
    if (e.kind === 'break') {
      const g = gainAt(e.point);
      addDebris(e.point, 2, 4, 2, shardK(.75, shardGain(gainAt(e.point)))); burstSparks(e.point, UP, reduced ? 4 : 8);
      spawnPuff(addP, t, e.point, 0, .28, .45 * g, 1.05 * g, 1, FX.pop, FX.blaze, .8, CURVE_HOLD);
      return;
    }
    if (e.kind === 'burst') {
      const c = e.point, g = gainAt(c), sg = shardGain(g);
      const pop = popPending ? popAllowed : !reduced && flashGate(popHist, 0, t); popPending = false;
      for (let k = 0; k < 9; k++) addDebris(c, 5, 11, 4, shardK(k < 3 ? 1.15 : .65 + .25 * rng(), sg), 1);
      emberGain = 1 + (g - 1) * .8; emberUntil = t + EMBER_T;
      // An 80 ms white-hot pop (its own 3-per-second flash gate; none under reduced motion), a hot centre, a flame core that holds its
      // brightness while it grows 1.4 -> 3.4 m and cools yellow -> orange -> ember, and a wide dim glow that outlasts the flying pieces.
      if (pop) {
        spawnPuff(addP, t, c, 0, .08, 5 * g, 5 * g, 1, FX.pop, FX.pop, 1, CURVE_FLAT);
        spawnPuff(ringP, t, c, 0, .34, 1.2 * g, 7.2 * g, 1, FX.pop, FX.blaze, .7, CURVE_HOLD);
      }
      spawnPuff(addP, t, c, 0, .3, .8 * g, 2 * g, 1, FX.pop, FX.flame, 1, CURVE_HOLD);
      spawnPuff(addP, t, c, 0, .5, 1.4 * g, 3.4 * g, 1, FX.flame, FX.blaze, 1, CURVE_HOLD);
      spawnPuff(addP, t + .1, c, 0, .7, 2.6 * g, 4.6 * g, 1, FX.blaze, FX.ember, .85, CURVE_HOLD);
      spawnPuff(addP, t, c, 0, .9, 3 * g, 6 * g, 1, FX.blaze, FX.ember, .4, CURVE_HOLD);
      // A dark alpha-blended core under the flame (the additive pool draws after it) so the flash reads over a bright sky.
      spawnPuff(alphaP, t, c, 0, .5, 1 * g, 2.8 * g, 1, FX.char, FX.char, .4, CURVE_HOLD);
      burstSparks(c, UP, reduced ? 8 : killSparkCount(rng()), true);
      // Smoke: a few offset puffs of different sizes that start 80 ms after the pop, rise at their own speeds and spread out to a pale grey,
      // so it climbs away instead of hanging as one dark smudge (reduced motion: two still puffs).
      for (let k = 0, n = reduced ? 2 : 4; k < n; k++) {
        const a = 2 * Math.PI * (k + rng()) / n, r = .5 + .5 * rng();
        at.x = c.x + Math.cos(a) * r; at.y = c.y + (rng() - .3) * .6; at.z = c.z + Math.sin(a) * r;
        v.x = Math.cos(a) * 3; v.y = 0; v.z = Math.sin(a) * 3;
        spawnPuff(alphaP, t + .08 + .04 * k, at, reduced ? 0 : PLUME.rise * (.7 + .6 * rng()), PLUME.life, PLUME.s0 * g * (.7 + .6 * rng()), PLUME.s1 * g, 1, FX.plume, FX.plumeEnd, PLUME.alpha, CURVE_HOLD, reduced ? null : v);
      }
      return;
    }
    if (!isShotKind(e.kind) || e.kind === 'miss') return;
    if (e.kind === 'kill') {
      const g = gainAt(e.point);
      popAllowed = !reduced && flashGate(popHist, 0, t); popPending = true;
      if (popAllowed) spawnPuff(addP, t, e.point, 0, .08, .5 * g, 1.8 * g, 1, FX.white, FX.pop, .9, CURVE_FLAT);
    }
    const i = claim(pendRing), o = i * PD, f = e.from, c = e.point;
    pend[o] = reduced ? e.t : e.t + impactDelay(Math.hypot(c.x - f.x, c.y - f.y, c.z - f.z));
    pend[o + 1] = c.x; pend[o + 2] = c.y; pend[o + 3] = c.z; pend[o + 4] = e.normal.x; pend[o + 5] = e.normal.y; pend[o + 6] = e.normal.z;
    pendKind[i] = e.kind; pendLive[i] = 1;
  };
  const drawDebris = () => {
    let top = 0, k = 0;
    for (let i = 0; i < DEBRIS; i++) {
      if (!dbLive[i]) continue;
      const o = i * DB, age = t - db[o];
      p.x = db[o + 2]; p.y = db[o + 3]; p.z = db[o + 4]; v.x = db[o + 5]; v.y = db[o + 6]; v.z = db[o + 7];
      if (age >= db[o + 1]) {
        if (db[o + 15]) { debrisAt(p, v, db[o + 1], at); ring(at.x, at.z, db[o] + db[o + 1]); }
        place(debris, i, 0, 0, 0, 0, 0, 0); heat[i] = 0; dbLive[i] = 0; continue;
      }
      heat[i] = db[o + 16] ? Math.max(0, 1 - age / HEAT_T) : 0;
      debrisAt(p, v, age, at);
      q.setFromEuler(eu.set(db[o + 11] + db[o + 8] * age, db[o + 12] + db[o + 9] * age, db[o + 13] + db[o + 10] * age));
      shardScale(i, sh); k = db[o + 14];
      debris.setMatrixAt(i, m4.compose(vp.set(at.x, at.y, at.z), q, vs.set(sh.x * k, sh.y * k, sh.z * k))); top = i + 1;
    }
    return top;
  };
  const drawRings = () => {
    let top = 0;
    for (let i = 0; i < RINGS; i++) {
      const u = puffU(ringP, i, t);
      if (u < 0) { if (ringP.shown[i]) { place(rings, i, 0, 0, 0, 0, 0, 0); ringP.shown[i] = 0; } continue; }
      const a = puffFrame(ringP, i, u, pos, col, size);
      place(rings, i, pos.x, pos.y, pos.z, size.x, 1, size.x); tint(rings, i, col, a); ringP.shown[i] = 1; top = i + 1;
    }
    return top;
  };
  const trail = () => {
    const f = runtime.shooter.drones;
    for (let i = 0; i < MAX_DRONES; i++) {
      if (!f.broken[i] || !droneAlive(f, i)) { smokeAt[i] = sparkAt[i] = 0; continue; }
      const c = f.pos[i], k = f.knock[i], critical = f.hp[i] <= 2;
      p.x = c.x + k.x; p.y = c.y + k.y; p.z = c.z + k.z;
      if (t >= smokeAt[i]) {
        if (critical) spawnPuff(alphaP, t, p, 1.3, 1.15, .55, 1.65, 1, FX.smoke, FX.smoke, .65);
        else spawnPuff(alphaP, t, p, 1.5, .9, .35, .95, 1, FX.smoke, FX.smoke, .45);
        smokeAt[i] = t + (critical ? .1 : .2);
      }
      if (t >= sparkAt[i]) { burstSparks(p, UP, critical && !reduced ? 2 : 1); sparkAt[i] = t + (critical ? .2 : .42); }
    }
  };
  const frame = (st: RootState) => {
    const s = runtime.shooter;
    sparkMinPx.value = 2 * st.gl.getPixelRatio();
    const pc = st.camera as PerspectiveCamera;
    cam.x = pc.position.x; cam.y = pc.position.y; cam.z = pc.position.z; cam.fov = pc.fov || 65; cam.h = st.size.height || 800;
    t = s.clock; reduced = useGame.getState().reduced;
    readEvents(s, cursor, onEvent);
    for (let i = 0; i < EVENT_RING; i++) {
      const o = i * PD;
      if (!pendLive[i] || t < pend[o]) continue;
      pendLive[i] = 0; p.x = pend[o + 1]; p.y = pend[o + 2]; p.z = pend[o + 3]; n.x = pend[o + 4]; n.y = pend[o + 5]; n.z = pend[o + 6];
      impact(pendKind[i], p, n);
    }
    trail();
    const top = drawSparks(sp, t, sPos, sCol, FX.pop, FX.blaze, FX.ember), g = sparks.geometry;
    g.setDrawRange(0, top); sparks.visible = top > 0;
    if (top) { g.attributes.position.needsUpdate = true; g.attributes.color.needsUpdate = true; }
    fxKit().spark.size = reduced ? .15 : .15 * (.8 + .4 * rng()) * (t < emberUntil ? 1.5 * emberGain : 1);
    commit(add, drawPuffs(add, addP, t)); commit(alpha, drawPuffs(alpha, alphaP, t));
    commit(rings, drawRings()); commit(debris, drawDebris());
  };
  add.renderOrder = sparks.renderOrder = 2;   // after the alpha smoke, so flames and embers are never dimmed by it
  return { meshes: [sparks, add, alpha, rings, debris], tick: guarded('ImpactFx', frame) };
}

export default function ImpactFx() {
  const fx = useMemo(createImpactFx, []);
  useEffect(() => {
    const release = retainFx();
    return () => { fx.meshes.forEach(disposePool); release(); };
  }, [fx]);
  useFrame(fx.tick, -5);
  return <>{fx.meshes.map((m, i) => <primitive key={i} object={m} />)}</>;
}
