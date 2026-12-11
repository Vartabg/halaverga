import { describe, expect, it } from 'vitest';
import { Box3, BufferGeometry, MeshStandardMaterial, ShaderLib, Vector3, type DataTexture, type WebGLProgramParametersWithUniforms, type WebGLRenderer } from 'three';
import { DRONE_EYE_OFFSET, DRONE_NODES, ROTOR_OFFSETS, extractDroneParts, minWorldSize } from '../src/world/droneMesh';
import { droneAssetMeta, droneBytes, droneJson, loadDrone } from './load-drone';

const tris = (g: BufferGeometry) => (g.index ? g.index.count : g.attributes.position.count) / 3;
const alphaAt = (tex: DataTexture, x: number, y: number) => (tex.image.data as Uint8Array)[(y * tex.image.width + x) * 4 + 3];
const rOf = (x: number) => Math.abs((x + .5) / 32 - 1);

describe('drone GLB asset', async () => {
  const gltf = await loadDrone();
  const json = droneJson();
  const meta = droneAssetMeta();
  const { geo, mat } = extractDroneParts(gltf.scene);

  it('stays under 900 KB with 4 embedded textures and required named nodes', () => {
    const bytes = droneBytes().byteLength;
    expect(bytes).toBeGreaterThan(20_000);
    expect(bytes).toBeLessThanOrEqual(900_000);
    expect(json.images).toHaveLength(4);
    for (const name of Object.values(DRONE_NODES)) {
      expect(gltf.scene.getObjectByName(name), `missing node ${name}`).toBeTruthy();
    }
    expect(meta.bytes).toBe(bytes);
    expect(meta.rotorOffsets).toEqual(ROTOR_OFFSETS.map(o => [...o]));
    expect(meta.eyeOffset).toEqual([...DRONE_EYE_OFFSET]);
  });

  it('keeps assembled triangle count within budget and proportions matched to combat scale', () => {
    const total = tris(geo.body) + tris(geo.plate) + tris(geo.eye) + tris(geo.blade) * 4;
    expect(total).toBeGreaterThan(2_000);
    expect(total).toBeLessThanOrEqual(20_000);
    expect(meta.triangles_assembled).toBe(total);

    const bodyBox = new Box3().setFromBufferAttribute(geo.body.attributes.position as never);
    const widthX = bodyBox.max.x - bodyBox.min.x;
    expect(widthX).toBeGreaterThanOrEqual(1.70);
    expect(widthX).toBeLessThanOrEqual(2.10);

    const bladeBox = new Box3().setFromBufferAttribute(geo.blade.attributes.position as never);
    const bladeR = Math.max(Math.abs(bladeBox.min.x), Math.abs(bladeBox.max.x), Math.abs(bladeBox.min.z), Math.abs(bladeBox.max.z));
    expect(bladeR).toBeLessThanOrEqual(meta.duct_inner_radius_m);

    const eyeBox = new Box3().setFromBufferAttribute(geo.eye.attributes.position as never);
    const eyeR = Math.max(Math.abs(eyeBox.min.x), Math.abs(eyeBox.max.x), Math.abs(eyeBox.min.y), Math.abs(eyeBox.max.y));
    expect(eyeR).toBeGreaterThanOrEqual(.13);
    expect(eyeR).toBeLessThanOrEqual(.25);
    expect(eyeBox.getCenter(new Vector3()).x).toBeCloseTo(0, 4);
  });

  it('injects flash, damage, and rim uniforms into cloned PBR hull materials with a stable cache key', () => {
    for (const m of [mat.body, mat.plate, mat.blade]) {
      expect(m).toBeInstanceOf(MeshStandardMaterial);
      expect(m.map).toBeTruthy();
      expect(typeof m.onBeforeCompile).toBe('function');
      expect(m.customProgramCacheKey()).toBe(mat.body.customProgramCacheKey());
      const shader = { uniforms: {}, vertexShader: ShaderLib.standard.vertexShader,
        fragmentShader: ShaderLib.standard.fragmentShader } as unknown as WebGLProgramParametersWithUniforms;
      m.onBeforeCompile(shader, null as unknown as WebGLRenderer);
      expect(shader.vertexShader).toContain('attribute float aFlash;');
      expect(shader.vertexShader).toContain('attribute float aDamage;');
      expect(shader.fragmentShader).toContain('totalEmissiveRadiance += vec3(vFlash) * 1.6');
      expect(shader.uniforms.uRim).toBeDefined();
    }
    const rim = (m: MeshStandardMaterial) => {
      const shader = { uniforms: {} as Record<string, { value: { r: number } }>, vertexShader: '', fragmentShader: '' };
      m.onBeforeCompile(shader as unknown as WebGLProgramParametersWithUniforms, null as unknown as WebGLRenderer);
      return shader.uniforms.uRim.value.r;
    };
    expect(rim(mat.body) / rim(mat.plate)).toBeCloseTo(.35 / .25, 5);
    expect(mat.eye.toneMapped).toBe(false);
    for (const glow of [mat.halo, mat.ring]) {
      expect(glow.transparent).toBe(true); expect(glow.depthWrite).toBe(false);
      expect(glow.toneMapped).toBe(false); expect(glow.fog).toBe(false);
    }
  });

  it('builds 64x64 halo and ring textures and disposes all cloned materials and procedural textures', () => {
    const t = mat.haloTexture, r = mat.ringTexture;
    expect(t.image.width).toBe(64); expect(alphaAt(t, 31, 31)).toBeGreaterThan(230);
    for (const [x, y] of [[0, 0], [63, 0], [0, 63], [63, 63]]) expect(alphaAt(t, x, y)).toBe(0);
    expect(alphaAt(r, 31, 31)).toBe(0);
    let best = 0, bestX = 0;
    for (let x = 32; x < 64; x++) if (alphaAt(r, x, 31) > best) { best = alphaAt(r, x, 31); bestX = x; }
    expect(best).toBeGreaterThan(240);
    expect(rOf(bestX)).toBeGreaterThan(.8); expect(rOf(bestX)).toBeLessThan(.92);

    const fresh = extractDroneParts(gltf.scene), seen = new Set<unknown>();
    const all = [fresh.mat.body, fresh.mat.plate, fresh.mat.blade, fresh.mat.eye, fresh.mat.halo, fresh.mat.ring, fresh.mat.rotor,
      fresh.mat.haloTexture, fresh.mat.ringTexture, fresh.mat.rotorTexture];
    all.forEach(o => o.addEventListener('dispose', () => seen.add(o)));
    fresh.mat.dispose();
    Object.values(fresh.geo).forEach(g => g.dispose());
    expect(seen.size).toBe(all.length);
  });
});

describe('minWorldSize', () => {
  it('converts a CSS pixel floor to world units at distance and vertical FOV', () => {
    expect(minWorldSize(10, 50, 65, 800)).toBeCloseTo(10 * 50 * 2 * Math.tan(65 * Math.PI / 360) / 800, 6);
    expect(minWorldSize(10, 100, 65, 800)).toBeCloseTo(minWorldSize(10, 50, 65, 800) * 2, 6);
  });
});
