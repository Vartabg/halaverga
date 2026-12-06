import { afterAll, describe, expect, it } from 'vitest';
import { PerspectiveCamera, Vector3 } from 'three';
import { crossingCamera } from '../src/crossing/crossingCamera';
import { cameraSpace } from '../src/crossing/course';
import { crossingSurface } from '../src/crossing/crossingSurface';
import { travelerAt, WALK_END } from '../src/crossing/crossingWalk';
import { createCrossing, launchCrossing } from '../src/crossing/flight';
import { CAMP_FIRE } from '../src/crossing/signalSites';
import { VALLEY_REPLY } from '../src/crossing/warning';
import { makeHermonArch } from '../src/world/hermonArch';

const arch = makeHermonArch().geometry, surface = crossingSurface(arch);
afterAll(() => arch.dispose());

it('follows a turn in hover and keeps the portrait boom outside the stone arch', () => {
  const camera = new PerspectiveCamera(65, 390 / 844, .12, 50000);
  const frame = crossingCamera(), pilot = createCrossing(), direction = new Vector3();
  launchCrossing(pilot);
  const initial = { ...pilot.player };
  for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    pilot.yaw = yaw; frame(camera, pilot, 390, 844, false, surface);
    camera.getWorldDirection(direction);
    expect(-direction.x * Math.sin(yaw) - direction.z * Math.cos(yaw)).toBeGreaterThan(.85);
    expect(pilot.player).toEqual(initial);
  }
  Object.assign(pilot.player, { x: 0, y: 11.6, z: 7 });
  for (const yaw of [Math.PI, 2.8, -2.8]) {
    pilot.yaw = yaw; frame(camera, pilot, 390, 844, false, surface);
    const eye = camera.position, p = pilot.player;
    for (let i = 1; i <= 20; i++) {
      const t = i / 20;
      expect(cameraSpace(p.x + (eye.x - p.x) * t, p.y + (eye.y - p.y) * t, p.z + (eye.z - p.z) * t)).toBe(true);
    }
  }
});

describe.each([[874, 292], [390, 844]])('outcome camera at %i × %i', (width, height) => {
  it.each(['late', 'safe'] as const)('keeps the %s camera above the playable mountain and the subjects in view', phase => {
    const camera = new PerspectiveCamera(65, width / height, .12, 50000), frame = crossingCamera();
    const flight = createCrossing(), subject = new Vector3();
    frame(camera, flight, width, height, false, surface);
    launchCrossing(flight);
    frame(camera, flight, width, height, false, surface);
    flight.phase = phase;
    for (let tick = 0; tick <= WALK_END * 4; tick++) {
      flight.after = tick / 4;
      frame(camera, flight, width, height, false, surface);
      const eye = camera.position;
      expect(eye.y - surface(eye.x, eye.z)).toBeGreaterThanOrEqual(1.3);
      if (flight.after < 2) continue;
      const camp = phase === 'safe' && flight.after >= VALLEY_REPLY - .65 && flight.after < VALLEY_REPLY + 4.6;
      if (camp) subject.set(CAMP_FIRE.x, surface(CAMP_FIRE.x, CAMP_FIRE.z) + 1, CAMP_FIRE.z);
      else { travelerAt(flight, 0, subject, surface); subject.y += 1; }
      camera.updateMatrixWorld();
      subject.project(camera);
      expect(Math.abs(subject.x)).toBeLessThan(.95);
      expect(Math.abs(subject.y)).toBeLessThan(.95);
      expect(subject.z).toBeGreaterThan(0);
      expect(subject.z).toBeLessThan(1);
      if (camp && width > height) expect(subject.x).toBeGreaterThan(.18);
    }
  });
});
