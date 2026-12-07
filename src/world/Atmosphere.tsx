import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { DataTexture, Mesh, ShaderMaterial, UniformsLib, UniformsUtils, Vector2, Vector3 } from 'three';
import { useGame } from '@/game/store';
import { runtime } from '@/game/runtime';
import { SUN_DIRECTION } from './atmospherePalette';
import { cloudLink, fallbackCloudTexture } from './cloudLink';
import { buildWaterMapData, createWaterMapTexture, readWaterMapSolids, subscribeWaterMap, WATER_MAP } from './waterMap';
import { waterFragment, waterVertex } from './waterShader';
export { Sky } from './Sky';

/** The sea. The plane follows the camera on x and z (wave phases use world position, so they do not slide); its far edge enters
 * scene fog so it lands on HAZE without a seam. Reflects Sky's drifting clouds plus baked solid footprints for walls and ruins. */
export function Water() {
  const material = useRef<ShaderMaterial>(null), mesh = useRef<Mesh>(null);
  const mapTex = useRef<DataTexture | null>(null);
  const emptyMap = useMemo(() => createWaterMapTexture(new Uint8Array(4), 1), []);
  const uniforms = useMemo(() => {
    const merged = UniformsUtils.merge([UniformsLib.fog, {
      time: { value: 0 },
      uSun: { value: new Vector3(...SUN_DIRECTION) },
      uClouds: { value: null },
      uWind: { value: new Vector2() },
      uMap: { value: null },
      wake: { value: new Vector2() },
      wakeDir: { value: new Vector2(0, -1) },
      wakeStrength: { value: 0 },
      wakeSpeed: { value: 0 },
    }]);
    // Assign textures after merge so UniformsUtils.clone never allocates cloned DataTexture instances.
    merged.uClouds.value = cloudLink.texture ?? fallbackCloudTexture();
    merged.uMap.value = emptyMap;
    return merged;
  }, [emptyMap]);

  useEffect(() => {
    let cancelled = false, queued = false;
    const rebuild = () => {
      queued = false;
      if (cancelled) return;
      const solids = readWaterMapSolids();
      if (!solids.length) { uniforms.uMap.value = emptyMap; return; }
      const data = buildWaterMapData(solids, WATER_MAP.size);
      if (!mapTex.current) mapTex.current = createWaterMapTexture(data, WATER_MAP.size);
      else { mapTex.current.image.data = data; mapTex.current.needsUpdate = true; }
      uniforms.uMap.value = mapTex.current;
    };
    const schedule = () => { if (!queued) { queued = true; queueMicrotask(rebuild); } };
    schedule();
    const unsub = subscribeWaterMap(schedule);
    return () => {
      cancelled = true;
      unsub();
      mapTex.current?.dispose();
      mapTex.current = null;
      emptyMap.dispose();
    };
  }, [uniforms, emptyMap]);

  useFrame(({ camera }, dt) => {
    mesh.current?.position.set(camera.position.x, .1, camera.position.z);
    if (cloudLink.texture && uniforms.uClouds.value !== cloudLink.texture) uniforms.uClouds.value = cloudLink.texture;
    uniforms.uWind.value.copy(cloudLink.wind);
    const { started, paused, reduced, journal, panel } = useGame.getState();
    const liveTitle = !started && !journal && !panel;
    if (material.current && (!paused || liveTitle)) {
      const step = Math.min(dt, .04);
      if (!reduced) material.current.uniforms.time.value += step;
      if (paused) return;
      uniforms.wake.value.set(runtime.position.x, runtime.position.z);
      const vx = runtime.velocity.x, vz = runtime.velocity.z;
      const hSpeed = Math.hypot(vx, vz);
      if (hSpeed > 0.6) {
        const tx = vx / hSpeed, tz = vz / hSpeed;
        const blend = 1 - Math.exp(-8 * step);
        const nx = uniforms.wakeDir.value.x + (tx - uniforms.wakeDir.value.x) * blend;
        const nz = uniforms.wakeDir.value.y + (tz - uniforms.wakeDir.value.y) * blend;
        const nl = Math.hypot(nx, nz);
        if (nl > 1e-4) uniforms.wakeDir.value.set(nx / nl, nz / nl);
      }
      const alt = Math.max(0, runtime.position.y - 1.7);
      const speedNorm = Math.min(1, hSpeed / 14);
      uniforms.wakeSpeed.value += (speedNorm - uniforms.wakeSpeed.value) * (1 - Math.exp(-6 * step));
      // Visible both during low-altitude canal skims (up to ~8.5 m) and gentle hover downwash near the surface.
      const hoverFactor = Math.exp(-alt * .72) * .45;
      const skimFactor = Math.exp(-alt * .32) * Math.min(1, hSpeed / 8);
      uniforms.wakeStrength.value = Math.min(1, Math.max(hoverFactor, skimFactor));
    }
  });

  return <mesh ref={mesh} rotation={[-Math.PI / 2, 0, 0]} position={[0, .1, 0]}>
    <planeGeometry args={[1400, 1400]} />
    <shaderMaterial ref={material} uniforms={uniforms} vertexShader={waterVertex} fragmentShader={waterFragment} fog />
  </mesh>;
}
