import { DRONE_RADIUS, PHASE, droneAlive, type DroneField, type ShooterState, type Vec3 } from './combat';
import { settleAngle } from './presentation';
import { DRONE } from './droneDodge';
// Steering, alert selection and avoidance helpers for the drone brain (drones.ts). Pure and allocation-free per frame.
const ALERT_SWAP_MARGIN = 15, SEP_RADIUS = 3.2, SEP_GAIN = .65;
const probe: Vec3 = { x: 0, y: 0, z: 0 }, cand: Vec3 = { x: 0, y: 0, z: 0 };
const dist = (a: Vec3, b: Vec3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

/** Clears a stale dodger index if that drone is no longer in telegraph, dodge or punish. */
export function reconcileDodger(f: DroneField, dodger: number) {
  return dodger >= 0 && dodger < f.count && f.phase[dodger] >= PHASE.telegraph && f.phase[dodger] <= PHASE.punish ? dodger : -1;
}
function promote(f: DroneField, i: number) {
  const p = f.pos[i];
  f.phase[i] = PHASE.alert; f.phaseT[i] = 0; f.unseenT[i] = 0;
  f.anchor[i].x = f.home[i].x = p.x; f.anchor[i].y = f.home[i].y = p.y; f.anchor[i].z = f.home[i].z = p.z;
}
export function countAlert(f: DroneField) {
  let n = 0;
  for (let i = 0; i < f.count; i++) if (f.phase[i] >= PHASE.alert && f.phase[i] <= PHASE.punish) n++;
  return n;
}
export function alertOnHit(f: DroneField, i: number) {
  if (f.hp[i] > 0 && f.phase[i] === PHASE.patrol && countAlert(f) < DRONE.maxAlert) promote(f, i);
}
/** Fills alert slots with the nearest visible patrol drones and swaps in much nearer threats without displacing dodging drones. */
export function syncAlerts(f: DroneField, player: Vec3) {
  let alert = countAlert(f);
  for (let step = 0; step < DRONE.maxAlert; step++) {
    let best = -1, bestD: number = DRONE.alertRange;
    for (let i = 0; i < f.count; i++) {
      if (f.phase[i] !== PHASE.patrol || !f.los[i]) continue;
      const d = dist(f.pos[i], player);
      if (d <= bestD && (best < 0 || d < bestD)) { best = i; bestD = d; }
    }
    if (best < 0) return;
    if (alert < DRONE.maxAlert) { promote(f, best); alert++; continue; }
    let worst = -1, worstD = -1;
    for (let i = 0; i < f.count; i++) {
      if (f.phase[i] !== PHASE.alert) continue;
      const d = dist(f.pos[i], player);
      if (d > worstD) { worst = i; worstD = d; }
    }
    if (worst < 0 || bestD + ALERT_SWAP_MARGIN >= worstD) return;
    f.phase[worst] = PHASE.patrol; f.phaseT[worst] = 0; f.dwell[worst] = 0; f.unseenT[worst] = 0;
    promote(f, best);
  }
}

export function face(s: ShooterState, i: number, x: number, y: number, z: number, dt: number) {
  const f = s.drones, h = Math.hypot(x, z);
  if (h + Math.abs(y) < 1e-6) return;
  f.yaw[i] = slew(f.yaw[i], settleAngle(f.yaw[i], Math.atan2(-x, -z), DRONE.eyeRate, dt), dt);
  f.pitch[i] = slew(f.pitch[i], settleAngle(f.pitch[i], Math.atan2(y, h), DRONE.eyeRate, dt), dt);
}
/** The eye turns at most DRONE.eyeSlew rad/s: a drone flown through no longer whips its eye about (16 rad/s before). */
const slew = (from: number, to: number, dt: number) => { const m = DRONE.eyeSlew * Math.min(dt, .05); return from + Math.max(-m, Math.min(m, to - from)); };
/** Caps the frame velocity change of a followed drone at DRONE.accelMax (m/s^2) by shortening this frame's step (p was moved from q). */
export function limitAccel(prev: Vec3, p: Vec3, qx: number, qy: number, qz: number, dt: number) {
  const dx = (p.x - qx) / dt - prev.x, dy = (p.y - qy) / dt - prev.y, dz = (p.z - qz) / dt - prev.z, change = Math.hypot(dx, dy, dz), max = DRONE.accelMax * dt;
  if (change <= max) return;
  const k = max / change;
  p.x = qx + (prev.x + dx * k) * dt; p.y = qy + (prev.y + dy * k) * dt; p.z = qz + (prev.z + dz * k) * dt;
}

function pathClear(p: Vec3, to: Vec3, clear: (a: Vec3, b: Vec3) => boolean) {
  const dx = to.x - p.x, dy = to.y - p.y, dz = to.z - p.z, d = Math.hypot(dx, dy, dz);
  if (d <= 1e-6) return true;
  const s = (d + DRONE_RADIUS + .7) / d;
  probe.x = p.x + dx * s; probe.y = p.y + dy * s; probe.z = p.z + dz * s;
  return clear(p, probe);
}

/**
 * Pushes goal away from whatever the drone must clear: the hero, or the chase camera 1.5 m behind it (the nearer of the two).
 * When clear is supplied and the radial push hits solid ruins, deflects sideways or upward instead of clipping into geometry.
 */
export function avoid(goal: Vec3, p: Vec3, player: Vec3, camera: Vec3, speed: number, near: boolean, clear?: (a: Vec3, b: Vec3) => boolean) {
  const toPlayer = Math.hypot(p.x - player.x, p.y - player.y, p.z - player.z), toCamera = Math.hypot(p.x - camera.x, p.y - camera.y, p.z - camera.z);
  const viaCamera = !near && toCamera - 1.5 < toPlayer, from = viaCamera ? camera : player, d = viaCamera ? toCamera : toPlayer, reach = viaCamera ? d - 1.5 : d;
  const radius = near ? DRONE.avoidNear : DRONE.avoid + DRONE.avoidLead * speed;
  if (reach >= radius || d <= 1e-6) return;
  const gx = goal.x, gy = goal.y, gz = goal.z, push = (near ? 1 : DRONE.avoidGain) * (radius - reach) / d;
  const ox = (p.x - from.x) * push, oy = (p.y - from.y) * push, oz = (p.z - from.z) * push;
  goal.x = gx + ox; goal.y = gy + oy; goal.z = gz + oz;
  if (near || !clear || pathClear(p, goal, clear)) return;
  const upY = gy + Math.max(0, oy);
  goal.x = gx - oz; goal.y = upY; goal.z = gz + ox;
  if (pathClear(p, goal, clear)) return;
  goal.x = gx + oz; goal.y = upY; goal.z = gz - ox;
  if (pathClear(p, goal, clear)) return;
  goal.x = gx; goal.y = gy + Math.hypot(ox, oy, oz); goal.z = gz;
  if (pathClear(p, goal, clear)) return;
  goal.x = p.x; goal.y = p.y + 2; goal.z = p.z;
  if (pathClear(p, goal, clear)) return;
  goal.x = p.x; goal.y = p.y; goal.z = p.z;
}

/** Soft peer separation so live quad-rotor drones keep shroud clearance without pushing into solid ruins. */
export function separate(goal: Vec3, f: DroneField, i: number, clear?: (a: Vec3, b: Vec3) => boolean) {
  const p = f.pos[i];
  let sx = 0, sy = 0, sz = 0;
  for (let j = 0; j < f.count; j++) {
    if (j === i || !droneAlive(f, j) || f.phase[j] === PHASE.arriving) continue;
    const pj = f.pos[j], dx = p.x - pj.x, dy = p.y - pj.y, dz = p.z - pj.z, d = Math.hypot(dx, dy, dz);
    if (d >= SEP_RADIUS) continue;
    if (d <= 1e-6) { sx += (i < j ? -1 : 1) * SEP_RADIUS * SEP_GAIN; continue; }
    const w = (SEP_RADIUS - d) * SEP_GAIN / d;
    sx += dx * w; sy += dy * w * .5; sz += dz * w;
  }
  if (sx === 0 && sy === 0 && sz === 0) return;
  cand.x = goal.x + sx; cand.y = goal.y + sy; cand.z = goal.z + sz;
  if (!clear || pathClear(p, cand, clear)) { goal.x = cand.x; goal.y = cand.y; goal.z = cand.z; }
}
