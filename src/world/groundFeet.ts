import { Vector3, type Object3D } from 'three';
import { BONE_COUNT } from './suitSkeleton';

/**
 * Calibrated local sole points below the archangel's foot and toe bones (measured on public/models/archangel.glb:
 * foot_l/r bind Y = -0.9551 m, toe_l/r bind Y = -1.0243 m, lowest sandal sole = -1.0416 m).
 */
export const SOLE_SAMPLES: readonly (readonly [index: number, offsetY: number])[] = [
  [17, -0.0865], // foot_l
  [18, -0.0865], // foot_r
  [19, -0.0173], // toe_l
  [20, -0.0173], // toe_r
];

/**
 * Capsule bottom below anchor (half 0.6 + radius 0.4 + margin 0.04 = 1.04 m) minus thin 1.5 cm stone court finish
 * so sandals sit cleanly on top of the visible terrace stone without sinking or visibly floating.
 */
export const FLOOR_OFFSET = 1.025;

const probe = new Vector3();

/** Lowest world Y of the four sandal sole sample points for the currently posed rig. */
export function lowestSoleY(root: Object3D, joints: readonly Object3D[]): number | null {
  if (joints.length < BONE_COUNT) return null;
  root.updateMatrixWorld(true);
  let lowest = Infinity;
  for (const [index, offsetY] of SOLE_SAMPLES) {
    const bone = joints[index];
    if (!bone) continue;
    probe.set(0, offsetY, 0);
    bone.localToWorld(probe);
    if (probe.y < lowest) lowest = probe.y;
  }
  return Number.isFinite(lowest) ? lowest : null;
}

/**
 * Plants the archangel's lowest sandal sole flush onto `floorY` weighted by `groundWeight` (0 in flight, 1 grounded).
 * Run AFTER followBody(springs) so spring-damped poses and mocap pelvis drops never push sandals beneath the floor.
 */
export function groundFeet(root: Object3D, joints: readonly Object3D[], floorY: number, groundWeight: number): number {
  if (!(groundWeight > 0.001) || joints.length < BONE_COUNT) return 0;
  const soleY = lowestSoleY(root, joints);
  if (soleY === null) return 0;
  const lift = (floorY - soleY) * Math.min(1, groundWeight);
  root.position.y += lift;
  root.updateMatrixWorld(true);
  return lift;
}
