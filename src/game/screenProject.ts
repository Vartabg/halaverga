import type { Vec } from './motion';

export type ScreenPoint = { x: number; y: number };
export type ScreenRect = { left: number; top: number; width: number; height: number };
export type AimFrame = {
  origin: Vec; dir: Vec; right: Vec; up: Vec;
  fov: number; aspect: number; left: number; top: number; width: number; height: number; t: number;
};
type AimLike = { origin: Vec; dir: Vec; right: Vec; up: Vec; fov: number };

const DEG = Math.PI / 180;
const cp = (o: Vec, a: Vec) => { o.x = a.x; o.y = a.y; o.z = a.z; };

export function createAimFrame(): AimFrame {
  return {
    origin: { x: 0, y: 0, z: 0 }, dir: { x: 0, y: 0, z: -1 },
    right: { x: 1, y: 0, z: 0 }, up: { x: 0, y: 1, z: 0 },
    fov: 65, aspect: 1, left: 0, top: 0, width: 1, height: 1, t: 0,
  };
}

export function aimFrameFrom(aim: AimLike, rect: ScreenRect, t: number, out: AimFrame): AimFrame {
  cp(out.origin, aim.origin); cp(out.dir, aim.dir); cp(out.right, aim.right); cp(out.up, aim.up);
  out.fov = aim.fov; out.left = rect.left; out.top = rect.top;
  out.width = rect.width > 0 ? rect.width : 1; out.height = rect.height > 0 ? rect.height : 1;
  out.aspect = out.width / out.height; out.t = t;
  return out;
}

/** World point -> screen px. Returns false (out untouched) when the point is at or behind the camera plane. */
export function project(f: AimFrame, p: Vec, out: ScreenPoint): boolean {
  const x = p.x - f.origin.x, y = p.y - f.origin.y, z = p.z - f.origin.z;
  const depth = x * f.dir.x + y * f.dir.y + z * f.dir.z;
  if (!(depth > 1e-6)) return false;
  const th = Math.tan(f.fov * DEG / 2);
  const nx = (x * f.right.x + y * f.right.y + z * f.right.z) / (depth * th * f.aspect);
  const ny = (x * f.up.x + y * f.up.y + z * f.up.z) / (depth * th);
  out.x = f.left + (nx + 1) / 2 * f.width;
  out.y = f.top + (1 - ny) / 2 * f.height;
  return true;
}
