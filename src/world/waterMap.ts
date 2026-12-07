import { DataTexture, Euler, LinearFilter, NoColorSpace, Quaternion, RGBAFormat, ClampToEdgeWrapping, UnsignedByteType, Vector3 } from 'three';
import type { Solid } from './kit';

/** World-space bounds and height normalization covered by the static water-reflection / shoreline-AO map. */
export const WATER_MAP = {
  size: 512,
  minX: -440,
  maxX: 440,
  minZ: -450,
  maxZ: 320,
  waterY: 0.1,
  maxH: 85,
} as const;

const WIDTH = WATER_MAP.maxX - WATER_MAP.minX;
const DEPTH = WATER_MAP.maxZ - WATER_MAP.minZ;
const qScratch = new Quaternion();
const eScratch = new Euler();
const vScratch = new Vector3();

/** Two-pass sliding-window separable 1D box blur (tent/near-Gaussian falloff), in-place on a single Float32 grid. */
function blurField(src: Float32Array, tmp: Float32Array, size: number, radius: number, passes = 2) {
  const span = radius * 2 + 1;
  const inv = 1 / span;
  for (let pass = 0; pass < passes; pass++) {
    for (let y = 0; y < size; y++) {
      const row = y * size;
      let sum = src[row] * (radius + 1);
      for (let i = 1; i <= radius; i++) sum += src[row + Math.min(size - 1, i)];
      for (let x = 0; x < size; x++) {
        tmp[row + x] = sum * inv;
        sum += src[row + Math.min(size - 1, x + radius + 1)] - src[row + Math.max(0, x - radius)];
      }
    }
    for (let x = 0; x < size; x++) {
      let sum = tmp[x] * (radius + 1);
      for (let i = 1; i <= radius; i++) sum += tmp[Math.min(size - 1, i) * size + x];
      for (let y = 0; y < size; y++) {
        src[y * size + x] = sum * inv;
        sum += tmp[Math.min(size - 1, y + radius + 1) * size + x] - tmp[Math.max(0, y - radius) * size + x];
      }
    }
  }
}

/**
 * Pure, Node-safe rasterizer encoding near-water solid footprints across WORLD into an RGBA8 grid:
 * - R: normalized height above water (`0..maxH` m) for ripple-distorted building reflections
 * - G: soft shoreline contact mask (for dark wet waterline AO + clinging scum against walls & piers)
 * - B: broad ambient occlusion mask (includes low overhangs like the ruptured viaduct)
 * - A: reflection opacity (`255` opaque mass, `115` bare ruin steel frames)
 */
export function buildWaterMapData(solids: readonly Solid[], size: number = WATER_MAP.size): Uint8Array {
  const count = size * size;
  const height = new Float32Array(count);
  const opacity = new Float32Array(count);
  const shore = new Float32Array(count);
  const ambient = new Float32Array(count);
  const invW = size / WIDTH;
  const invD = size / DEPTH;

  for (let i = 0; i < solids.length; i++) {
    const s = solids[i];
    const [px, py, pz] = s.position;
    const [hx, hy, hz] = s.size;
    const [rx, ry, rz] = s.rotation;
    const isFrame = s.kind === 'frame';
    const hasTilt = Math.abs(rx) > 1e-4 || Math.abs(rz) > 1e-4;
    const hasYaw = Math.abs(ry) > 1e-4;

    let minX = px - hx, maxX = px + hx, minY = py - hy, maxY = py + hy, minZ = pz - hz, maxZ = pz + hz;
    let cosY = 1, sinY = 0;
    if (hasTilt) {
      eScratch.set(rx, ry, rz, 'XYZ');
      qScratch.setFromEuler(eScratch);
      minX = minY = minZ = Infinity;
      maxX = maxY = maxZ = -Infinity;
      for (let sx = -1; sx <= 1; sx += 2) {
        for (let sy = -1; sy <= 1; sy += 2) {
          for (let sz = -1; sz <= 1; sz += 2) {
            vScratch.set(sx * hx, sy * hy, sz * hz).applyQuaternion(qScratch);
            const wx = px + vScratch.x, wy = py + vScratch.y, wz = pz + vScratch.z;
            if (wx < minX) minX = wx; if (wx > maxX) maxX = wx;
            if (wy < minY) minY = wy; if (wy > maxY) maxY = wy;
            if (wz < minZ) minZ = wz; if (wz > maxZ) maxZ = wz;
          }
        }
      }
    } else if (hasYaw) {
      cosY = Math.cos(ry);
      sinY = Math.sin(ry);
      const ex = Math.abs(cosY) * hx + Math.abs(sinY) * hz;
      const ez = Math.abs(sinY) * hx + Math.abs(cosY) * hz;
      minX = px - ex; maxX = px + ex; minZ = pz - ez; maxZ = pz + ez;
    }

    const top = maxY - WATER_MAP.waterY;
    const bot = minY - WATER_MAP.waterY;
    if (top <= 0.15) continue;

    const x0 = Math.max(0, Math.floor((minX - WATER_MAP.minX) * invW));
    const x1 = Math.min(size - 1, Math.floor((maxX - WATER_MAP.minX) * invW));
    const z0 = Math.max(0, Math.floor((minZ - WATER_MAP.minZ) * invD));
    const z1 = Math.min(size - 1, Math.floor((maxZ - WATER_MAP.minZ) * invD));
    if (x0 > x1 || z0 > z1) continue;

    const hNorm = Math.min(1, top / WATER_MAP.maxH);
    const op = isFrame ? 0.45 : 1;
    const touchesWater = bot < 2.4;
    const shoreW = touchesWater ? (isFrame ? 0.45 : 1) : 0;
    const ambW = bot < 16 ? (touchesWater ? (isFrame ? 0.4 : 1) : 0.62) : 0;

    for (let iz = z0; iz <= z1; iz++) {
      const wz = WATER_MAP.minZ + (iz + 0.5) / invD;
      const dz = wz - pz;
      const row = iz * size;
      for (let ix = x0; ix <= x1; ix++) {
        if (hasYaw && !hasTilt) {
          const wx = WATER_MAP.minX + (ix + 0.5) / invW;
          const dx = wx - px;
          const lx = dx * cosY - dz * sinY;
          const lz = dx * sinY + dz * cosY;
          if (Math.abs(lx) > hx + 0.4 || Math.abs(lz) > hz + 0.4) continue;
        }
        const idx = row + ix;
        if (hNorm > height[idx]) height[idx] = hNorm;
        if (op > opacity[idx]) opacity[idx] = op;
        if (shoreW > shore[idx]) shore[idx] = shoreW;
        if (ambW > ambient[idx]) ambient[idx] = ambW;
      }
    }
  }

  const tmp = new Float32Array(count);
  blurField(shore, tmp, size, Math.max(1, Math.round(size / 140)), 2);
  blurField(ambient, tmp, size, Math.max(2, Math.round(size / 85)), 2);

  const out = new Uint8Array(count * 4);
  for (let i = 0; i < count; i++) {
    const o = i * 4;
    out[o] = Math.round(height[i] * 255);
    out[o + 1] = Math.min(255, Math.round(shore[i] * 255));
    out[o + 2] = Math.min(255, Math.round(ambient[i] * 255));
    out[o + 3] = Math.round(opacity[i] * 255);
  }
  return out;
}

export function createWaterMapTexture(data: Uint8Array, size: number = WATER_MAP.size): DataTexture {
  const tex = new DataTexture(data, size, size, RGBAFormat, UnsignedByteType);
  tex.wrapS = tex.wrapT = ClampToEdgeWrapping;
  tex.magFilter = tex.minFilter = LinearFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

type Layer = 'city' | 'field';
const layers: Partial<Record<Layer, readonly Solid[]>> = {};
const listeners = new Set<() => void>();

/** Registers static solid lists from City and RuinField so Water builds its reflection map once without rebuilding geometry. */
export function setWaterMapLayer(layer: Layer, solids: readonly Solid[] | null) {
  if (solids) layers[layer] = solids;
  else delete layers[layer];
  listeners.forEach(fn => fn());
}

export function readWaterMapSolids(): Solid[] {
  const out: Solid[] = [];
  if (layers.city) out.push(...layers.city);
  if (layers.field) out.push(...layers.field);
  return out;
}

export function subscribeWaterMap(fn: () => void): () => void {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}
