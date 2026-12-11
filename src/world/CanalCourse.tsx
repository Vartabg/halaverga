import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { BoxGeometry, BufferAttribute, Color, type Mesh } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { canal, GATE, ROOF, resetRun, stepRun } from '@/game/canalRun';
import { runtime } from '@/game/runtime';
import { useGame } from '@/game/store';

// Stationary signal lights, batched by destination. No colliders, depth overrides or camera changes.
const amber = '#ffae32', lamp = '#fff2b6', iron = '#372b1a';
function signal(roof: boolean) {
  const parts: BoxGeometry[] = [];
  function bar(x: number, y: number, z: number, w: number, h: number, d: number, tint: string, roll = 0) {
    const box = new BoxGeometry(w, h, d).rotateZ(roll).translate(x, y, z);
    const colors = new Float32Array(box.attributes.position.count * 3);
    const color = new Color(tint);
    for (let i = 0; i < colors.length; i += 3) color.toArray(colors, i);
    box.setAttribute('color', new BufferAttribute(colors, 3));
    parts.push(box);
  }
  for (const side of [-1, 1]) {
    if (roof) {
      for (const end of [-1, 1]) {
        const x = side * ROOF.half, z = end * ROOF.half;
        bar(x, .08, z - end, .22, .07, 2, amber);
        bar(x - side, .08, z, 2, .07, .22, amber);
        bar(x, .65, z, .14, 1.3, .14, lamp);
      }
      // A pair of descending chevrons sits above the painted cross. Leave the landing ray clear.
      for (const height of [3.4, 4.7]) bar(side * .88, height, 0, 2.15, .29, .25, amber, side * .56);
    } else {
      const x = side * GATE.half;
      bar(x, GATE.top / 2, 0, .38, GATE.top, .38, iron);
      bar(x, 6, 0, .19, 10, .41, amber);
      for (const y of [2, 6, 10]) bar(x, y, 0, .47, .4, .47, lamp);
      bar(x - side * 1.2, GATE.top, 0, 2.8, .36, .38, iron);
      bar(x - side * 1.2, GATE.top, 0, 2.8, .2, .42, amber);
      for (const end of [-1, 1]) {
        bar(x, .45, end * 2, .28, .3, 4.5, amber);
        bar(x, .45, end * 6, .28, .3, 1.8, lamp);
      }
    }
  }
  const merged = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  return merged;
}

export const cancelCourse = () => resetRun(canal, 'waiting', runtime.shooter.stats.kills);

export default function CanalCourse() {
  const gate = useRef<Mesh>(null), roof = useRef<Mesh>(null);
  const beams = useMemo(() => [signal(false), signal(true)], []);
  const failed = useRef(false);
  useEffect(() => () => {
    cancelCourse();
    beams.forEach(geometry => geometry.dispose());
  }, [beams]);
  // Player has advanced the capsule, Shooter has accounted for hits and CameraRig has updated elapsed.
  useFrame(() => {
    if (!gate.current || !roof.current || failed.current) return;
    try {
      stepRun(canal, useGame.getState(), runtime);
      gate.current.visible = canal.stage === 'gate';
      roof.current.visible = canal.stage === 'roof';
    } catch {
      failed.current = true;
      gate.current.visible = roof.current.visible = false;
      cancelCourse();
    }
  }, -8);
  return <>
    <mesh ref={gate} visible={false} geometry={beams[0]} position={[GATE.x, 0, GATE.z]}>
      <meshBasicMaterial vertexColors toneMapped={false} fog={false} />
    </mesh>
    <mesh ref={roof} visible={false} geometry={beams[1]} position={[ROOF.x, ROOF.y, ROOF.z]}>
      <meshBasicMaterial vertexColors toneMapped={false} fog={false} />
    </mesh>
  </>;
}
