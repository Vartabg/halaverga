import { useEffect, useMemo } from 'react';
import { useFrame, type RootState } from '@react-three/fiber';
import { Color, DynamicDrawUsage, Euler, InstancedBufferAttribute, InstancedMesh, Matrix4, Quaternion, Vector3,
  type BufferGeometry, type Camera, type Material, type PerspectiveCamera } from 'three';
import { MAX_DRONES, PHASE, droneAlive, eyeCenter, mulberry32, type Vec3 } from '@/game/combat';
import { DRONE } from '@/game/droneDodge';
import { guarded } from '@/game/shooterFault';
import { runtime } from '@/game/runtime';
import { useGame } from '@/game/store';
import { DRONE_COLORS, ROTOR_OFFSETS, buildDroneGeometry, createDroneMaterials, minWorldSize } from './droneMesh';

const HALO_RANGE = 85, TELEGRAPH = .22, DYING = .08, PULSE_HZ = 1.5, ROTOR_SIGNS = [1, -1, 1, -1] as const;
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const m4 = new Matrix4(), q = new Quaternion(), spinQ = new Quaternion(), rotorQ = new Quaternion(), e = new Euler();
const p = new Vector3(), bodyPos = new Vector3(), rotorOff = new Vector3(), s = new Vector3(), one = new Vector3(1, 1, 1);
const zero = new Vector3(0, 0, 0), eye: Vec3 = { x: 0, y: 0, z: 0 }, shake = new Vector3(), ringAt = new Vector3(), ringDir = new Vector3(), yAxis = new Vector3(0, 1, 0);
const idle = new Color(DRONE_COLORS.eyeIdle), alert = new Color(DRONE_COLORS.eyeAlert), tele = new Color(DRONE_COLORS.telegraph);
const white = new Color(DRONE_COLORS.flash), c = new Color(), glow = new Color(), rotorCol = new Color();
const rotorIdle = new Color('#8fa3ad'), rotorAlert = new Color('#ffae52'), rotorTele = new Color('#fff1cf'), rotorFail = new Color('#ff5a36');
const jitter = mulberry32(0xd40e);

function instanced(geometry: BufferGeometry, material: Material, colored: boolean, cap = MAX_DRONES) {
  const mesh = new InstancedMesh(geometry, material, cap);
  mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = false;
  mesh.instanceMatrix.setUsage(DynamicDrawUsage);
  if (colored) {
    for (let i = 0; i < cap; i++) mesh.setColorAt(i, idle);
    mesh.instanceColor!.setUsage(DynamicDrawUsage);
  }
  mesh.count = 0;
  return mesh;
}
const place = (mesh: InstancedMesh, i: number, at: Vector3, rot: Quaternion, scale: Vector3) => mesh.setMatrixAt(i, m4.compose(at, rot, scale));
const phaseColor = (ph: number) => ph === PHASE.telegraph ? tele : ph === PHASE.alert || ph === PHASE.dodge || ph === PHASE.punish ? alert : idle;

export default function Drones() {
  const parts = useMemo(() => {
    const geo = buildDroneGeometry(), mat = createDroneMaterials();
    const flash = new InstancedBufferAttribute(new Float32Array(MAX_DRONES), 1).setUsage(DynamicDrawUsage);
    const damage = new InstancedBufferAttribute(new Float32Array(MAX_DRONES), 1).setUsage(DynamicDrawUsage);
    for (const g of [geo.body, geo.plate]) { g.setAttribute('aFlash', flash); g.setAttribute('aDamage', damage); }
    const meshes = {
      body: instanced(geo.body, mat.body, false), plate: instanced(geo.plate, mat.plate, false), eye: instanced(geo.eye, mat.eye, true),
      rotors: instanced(geo.rotor, mat.rotor, true, MAX_DRONES * 4),
      halo: instanced(geo.halo, mat.halo, true), ring: instanced(geo.halo, mat.ring, true),
    };
    meshes.rotors.renderOrder = meshes.halo.renderOrder = meshes.ring.renderOrder = 1;
    return { geo, mat, flash, damage, meshes, rotorAngles: new Float32Array(MAX_DRONES * 4), lastClock: 0, list: Object.values(meshes) };
  }, []);
  useEffect(() => () => {
    parts.list.forEach(mesh => mesh.dispose());
    parts.geo.body.dispose(); parts.geo.plate.dispose(); parts.geo.eye.dispose(); parts.geo.halo.dispose(); parts.geo.rotor.dispose(); parts.mat.dispose();
  }, [parts]);
  const frame = useMemo(() => guarded('Drones', (state: RootState) => {
    const f = runtime.shooter.drones, { body, plate, eye: eyes, rotors, halo, ring } = parts.meshes;
    const flash = parts.flash.array as Float32Array, damage = parts.damage.array as Float32Array;
    const cam: Camera = state.camera, fov = (cam as PerspectiveCamera).isPerspectiveCamera ? (cam as PerspectiveCamera).fov : runtime.shooter.aim.fov;
    const h = state.gl.domElement.clientHeight || state.size.height || 1, t = runtime.shooter.clock, { reduced, paused } = useGame.getState();
    const simDt = Math.max(0, Math.min(.05, t - parts.lastClock)); parts.lastClock = t;
    const n = Math.min(f.count, MAX_DRONES);
    // Body, plate, eye and quad rotors stay indexed by drone (aFlash/aDamage are shared by index). Halo and ring are compacted.
    body.count = plate.count = eyes.count = n; rotors.count = n * 4;
    let hk = 0, rk = 0;
    for (let i = 0; i < n; i++) {
      const ph = f.phase[i], dead = ph === PHASE.dead, alive = droneAlive(f, i), pos = f.pos[i], kn = f.knock[i];
      const broken = alive && (f.broken[i] === 1 || f.hp[i] <= DRONE.breakAt), critical = alive && f.hp[i] <= 2;
      const pulse = Math.sin(2 * Math.PI * PULSE_HZ * t + i), wob = critical && !reduced ? 1 : 0;
      shake.set(0, 0, 0);
      if (ph === PHASE.dying) {
        const amp = .04 * Math.max(0, 1 - f.phaseT[i] / DYING);
        shake.set((jitter() * 2 - 1) * amp, (jitter() * 2 - 1) * amp, (jitter() * 2 - 1) * amp);
      }
      if (wob) shake.y -= .07 * (1 + Math.sin(2 * Math.PI * .7 * t + i));
      p.set(pos.x + kn.x, pos.y + kn.y, pos.z + kn.z).add(shake); bodyPos.copy(p);
      e.set(f.tiltX[i] + .5 * f.pitch[i] + .5 * f.wobble[i] + wob * .11 * Math.sin(2 * Math.PI * 1.3 * t + i), f.yaw[i],
        f.tiltZ[i] + f.wobble[i] + wob * .15 * Math.sin(2 * Math.PI * .9 * t + 2 * i), 'YXZ');
      q.setFromEuler(e);
      const scale = dead ? zero : one;
      place(body, i, bodyPos, q, scale);
      place(plate, i, bodyPos, q, f.broken[i] === 1 ? zero : scale);
      flash[i] = Math.max(f.flash[i], f.tint[i]);
      damage[i] = critical ? (reduced ? .85 : .72 + .28 * pulse) : broken ? .42 : 0;
      const baseSpin = ph === PHASE.dodge || ph === PHASE.telegraph ? 42 : ph === PHASE.arriving ? 32 : ph === PHASE.alert ? 26 : 19;
      for (let r = 0; r < 4; r++) {
        const slot = i * 4 + r;
        if (dead) { place(rotors, slot, bodyPos, q, zero); continue; }
        const sputter = critical && r === i % 4, spin = sputter ? baseSpin * .35 : baseSpin;
        if (!paused && !reduced) parts.rotorAngles[slot] = (parts.rotorAngles[slot] + spin * ROTOR_SIGNS[r] * simDt) % (Math.PI * 2);
        const off = ROTOR_OFFSETS[r];
        rotorOff.set(off[0], off[1], off[2]).applyQuaternion(q).add(bodyPos);
        rotorQ.copy(q).multiply(spinQ.setFromAxisAngle(yAxis, parts.rotorAngles[slot]));
        place(rotors, slot, rotorOff, rotorQ, one);
        if (sputter) rotorCol.copy(rotorFail).multiplyScalar(reduced ? .65 : .4 + .6 * smooth(-.2, .35, pulse));
        else rotorCol.copy(ph === PHASE.telegraph ? rotorTele : ph >= PHASE.alert && ph <= PHASE.punish ? rotorAlert : rotorIdle).lerp(white, Math.min(f.flash[i], .65));
        rotors.setColorAt(slot, rotorCol);
      }
      eyeCenter(f, i, eye);
      p.set(eye.x, eye.y, eye.z).add(shake);
      place(eyes, i, p, q, scale);
      c.copy(phaseColor(ph)).lerp(white, Math.min(f.flash[i], .6));
      if (critical) c.multiplyScalar(reduced ? .7 : .32 + .68 * smooth(-.25, .35, pulse));
      else if (broken) c.multiplyScalar(reduced ? .8 : .75 + .25 * pulse);
      eyes.setColorAt(i, c);
      const dist = p.distanceTo(cam.position);
      if (alive && dist <= HALO_RANGE) {
        const hot = ph >= PHASE.alert && ph <= PHASE.punish;
        place(halo, hk, p, cam.quaternion, s.setScalar(Math.max(hot ? 1.05 : .9, minWorldSize(hot ? 12 : 10, dist, fov, h))));
        halo.setColorAt(hk++, glow.copy(c).multiplyScalar(hot ? .82 : .58));
      } else if (ph === PHASE.dying && f.flash[i] > .99 && dist <= HALO_RANGE) {
        const u = Math.min(1, f.phaseT[i] / DYING);
        place(halo, hk, p, cam.quaternion, s.setScalar(Math.max(.9, minWorldSize(10, dist, fov, h)) * (1 + 1.6 * u)));
        halo.setColorAt(hk++, glow.copy(white).multiplyScalar(.6 + .6 * u));
      }
      if (alive && ph === PHASE.telegraph) {
        const k = Math.min(1, f.phaseT[i] / TELEGRAPH), base = Math.max(1, minWorldSize(14, dist, fov, h));
        const dx = f.to[i].x - f.from[i].x, dy = f.to[i].y - f.from[i].y, dz = f.to[i].z - f.from[i].z, dl = Math.hypot(dx, dy, dz);
        ringAt.copy(p);
        if (!reduced && dl > 1e-4) ringAt.addScaledVector(ringDir.set(dx / dl, dy / dl, dz / dl), .55 * k);
        place(ring, rk, ringAt, cam.quaternion, s.setScalar(base * (reduced ? 1.6 : 1 + 1.4 * k)));
        ring.setColorAt(rk++, glow.copy(white).multiplyScalar(1 - .6 * k));
      }
    }
    halo.count = hk; halo.visible = hk > 0; ring.count = rk; ring.visible = rk > 0;
    for (let k = 0; k < parts.list.length; k++) parts.list[k].instanceMatrix.needsUpdate = true;
    eyes.instanceColor!.needsUpdate = rotors.instanceColor!.needsUpdate = halo.instanceColor!.needsUpdate = ring.instanceColor!.needsUpdate = true;
    parts.flash.needsUpdate = true; parts.damage.needsUpdate = true;
  }), [parts]);
  useFrame(frame, -5);
  return <group>{parts.list.map((mesh, i) => <primitive key={i} object={mesh} dispose={null} />)}</group>;
}
