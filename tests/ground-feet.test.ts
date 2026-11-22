import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { FOOT, START } from '../src/game/motion';
import { bindAngelClips } from '../src/world/angelClips';
import { createAngelMotion, stepAngelMotion } from '../src/world/angelMotion';
import { FLOOR_OFFSET, groundFeet, lowestSoleY } from '../src/world/groundFeet';
import { buildSuitRig } from '../src/world/suitRig';
import { courtGeometry } from '../src/world/villageCourt';
import { loadSuit } from './load-suit';

let angel: Awaited<ReturnType<typeof loadSuit>>;
beforeAll(async () => { angel = await loadSuit('archangel'); });

describe('archangel ground contact & oath court geometry', () => {
  it('keeps every decorative oath-court stone patch flush with the walkable collider', () => {
    const geom = courtGeometry();
    const pos = geom.getAttribute('position');
    let maxY = -Infinity, minY = Infinity;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      if (y > maxY) maxY = y;
      if (y < minY) minY = y;
    }
    geom.dispose();
    const floor = START.y - FOOT;
    expect(minY).toBeGreaterThanOrEqual(floor);
    expect(maxY).toBeLessThanOrEqual(floor + 0.02);
  });

  it('plants posed archangel sandals flush on floorY when grounded, even after mocap idle drops the pelvis', () => {
    const rig = buildSuitRig(angel.scene.clone(true));
    const clips = bindAngelClips(angel.animations);
    const moves = createAngelMotion();
    const floorY = START.y - FLOOR_OFFSET;

    // Simulate settled grounded standing + mocap idle clip (which drops pelvis & flexes knees).
    rig.root.position.set(START.x, START.y, START.z);
    for (let i = 0; i < 12; i++) {
      stepAngelMotion(moves, clips, rig.joints, {
        dt: 1 / 60, paused: false, flying: false, ground: 1, speed: 0,
        sword: false, reduced: false, lean: 0, travel: 0, epoch: 0,
      });
    }
    const before = lowestSoleY(rig.root, rig.joints);
    expect(before).not.toBeNull();
    const lift = groundFeet(rig.root, rig.joints, floorY, 1);
    const after = lowestSoleY(rig.root, rig.joints)!;

    expect(Math.abs(after - floorY)).toBeLessThan(0.005);
    expect(after).toBeCloseTo(before! + lift, 5);

    // Airborne (groundWeight = 0) never alters root height.
    const airY = rig.root.position.y;
    expect(groundFeet(rig.root, rig.joints, floorY, 0)).toBe(0);
    expect(rig.root.position.y).toBe(airY);
    rig.dispose();
  });

  afterAll(() => {
    // GLTF scene references are released when rig disposes.
  });
});
