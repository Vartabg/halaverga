import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { makeCity } from '@/world/cityData';
import { makeField } from '@/world/fieldData';
import type { Solid } from '@/world/kit';
import { buildWaterMapData, WATER_MAP } from '@/world/waterMap';
import { waterFragment } from '@/world/waterShader';

function sampleTexel(data: Uint8Array, wx: number, wz: number, size = WATER_MAP.size) {
  const ix = Math.min(size - 1, Math.max(0, Math.floor((wx - WATER_MAP.minX) / (WATER_MAP.maxX - WATER_MAP.minX) * size)));
  const iz = Math.min(size - 1, Math.max(0, Math.floor((wz - WATER_MAP.minZ) / (WATER_MAP.maxZ - WATER_MAP.minZ) * size)));
  const o = (iz * size + ix) * 4;
  return { r: data[o], g: data[o + 1], b: data[o + 2], a: data[o + 3] };
}

describe('water footprint map', () => {
  it('encodes canal walls, open centre canal, shoreline AO, and overhanging viaduct occlusion across the full world', () => {
    const city = makeCity();
    const field = makeField();
    const all = [...city.solids, ...field.solids];
    const t0 = performance.now();
    const data = buildWaterMapData(all, WATER_MAP.size);
    const ms = performance.now() - t0;

    expect(data.length).toBe(WATER_MAP.size * WATER_MAP.size * 4);
    expect(ms).toBeLessThan(250);

    // Centre of the flooded boulevard is open water (height 0, low shoreline contact).
    const open = sampleTexel(data, 0, 22);
    expect(open.r).toBe(0);
    expect(open.a).toBe(0);

    // Directly beside the east canal wall (x = 14.6..17.4): wall itself carries height + full opacity, water edge has contact AO.
    const wall = sampleTexel(data, 16, 22);
    const edge = sampleTexel(data, 13.4, 22);
    expect(wall.r).toBeGreaterThan(0);
    expect(wall.a).toBe(255);
    expect(edge.g).toBeGreaterThan(open.g + 25);

    // Ruptured elevated viaduct deck overhangs at z = -1, x = ±12..±52: darkens ambient B channel below.
    const underDeck = sampleTexel(data, 11.5, -1);
    expect(underDeck.b).toBeGreaterThan(open.b + 40);

    city.geometry.dispose();
    field.geometries.forEach(g => g.dispose());
  });

  it('gives bare steel frames softer reflection opacity than opaque solids and handles yaw rotation accurately', () => {
    const solids: Solid[] = [
      { position: [0, 10, 0], size: [12, 10, 2], rotation: [0, Math.PI / 2, 0] }, // rotated: spans z = -12..12, x = -2..2
      { position: [40, 10, 0], size: [4, 10, 4], rotation: [0, 0, 0], kind: 'frame' },
    ];
    const data = buildWaterMapData(solids, 512);
    expect(sampleTexel(data, 0, 9).a).toBe(255);
    expect(sampleTexel(data, 9, 0).a).toBe(0);
    const steel = sampleTexel(data, 40, 0);
    expect(steel.r).toBeGreaterThan(0);
    expect(steel.a).toBeLessThan(160);
    expect(steel.a).toBeGreaterThan(80);
  });
});

describe('water shader craft & material program cache keys', () => {
  it('avoids multiplicative sine plaid and wires cloud reflection, footprint map, and velocity V-wake', () => {
    expect(waterFragment).not.toContain('sin(a) * sin(b)');
    for (const token of ['uClouds', 'uWind', 'uMap', 'wakeDir', 'wakeSpeed', 'ROT37', 'fwidth(d)', 'fwidth(e)']) {
      expect(waterFragment).toContain(token);
    }
  });

  it('assigns distinct customProgramCacheKey values so stone and calm concrete do not collide in Three.js cache', () => {
    const cityMats = readFileSync('src/world/cityMaterials.ts', 'utf8');
    expect(cityMats).toContain("'city-concrete-calm'");
    expect(cityMats).toContain("'city-concrete-stone'");
    expect(cityMats).toContain("'city-ground-ash'");
    expect(readFileSync('src/world/RuinField.tsx', 'utf8')).toContain('customProgramCacheKey');
    expect(readFileSync('src/world/Skyline.tsx', 'utf8')).toContain('customProgramCacheKey');
  });

  it('keeps all modified source modules at or under 200 lines', () => {
    const files = [
      'src/game/Player.tsx',
      'src/game/CameraRig.tsx',
      'src/world/Atmosphere.tsx',
      'src/world/Sky.tsx',
      'src/world/City.tsx',
      'src/world/RuinField.tsx',
      'src/world/Skyline.tsx',
      'src/world/cityMaterials.ts',
      'src/world/cloudLink.ts',
      'src/world/waterMap.ts',
      'src/world/waterShader.ts',
    ];
    for (const file of files) {
      const lines = readFileSync(file, 'utf8').trimEnd().split('\n').length;
      expect(lines, `${file} has ${lines} lines`).toBeLessThanOrEqual(200);
    }
  });
});
