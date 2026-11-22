import { MathUtils, PerspectiveCamera, Vector3 } from 'three';
import type { WalkSurface } from './crossingSurface';
import { clamp01, ease, travelerAt } from './crossingWalk';
import type { Crossing, Phase } from './flight';
import { passGroundAt } from './passGround';
import { frameCampReply } from './signalSites';

export function crossingCamera() {
  const eye = new Vector3(), aim = new Vector3(), gaze = new Vector3();
  const previousEye = new Vector3(), previousGaze = new Vector3(), first = new Vector3(), second = new Vector3();
  let previous: Phase | null = null, previousFov = 57;

  return (camera: PerspectiveCamera, flight: Crossing, width: number, height: number, reduced: boolean, surface: WalkSurface) => {
    const { phase, player: p, yaw, pitch } = flight;
    const narrow = clamp01((1.15 - width / height) / .7);
    const ending = phase === 'safe' || phase === 'late';
    let fov = 58 + narrow * 24, filmOffset = 0;

    if (phase === 'ready') {
      eye.set(-9 + narrow * 7, 45 + narrow * 5, 193 + narrow * 29);
      aim.set(-1 + narrow, 29 - narrow * 3, 48 + narrow * 18);
      fov = 51 + narrow * 24;
    } else if (ending) {
      if (phase !== previous) {
        previousEye.copy(camera.position); previousGaze.copy(gaze); previousFov = camera.fov;
      }
      travelerAt(flight, 0, first, surface); travelerAt(flight, 1, second, surface);
      aim.lerpVectors(first, second, .5);
      const direction = phase === 'safe' ? -1 : 1;
      const follow = Math.min(1.7, Math.abs(aim.x - 18.8) * .25);
      if (phase === 'late') eye.set(aim.x - 5.6, aim.y + 3.4, aim.z + 8.6 + narrow * 1.5);
      else eye.set(aim.x + 8.1 + follow, aim.y + 3.2, aim.z + 5.1 + narrow * 2.1);
      aim.x += direction * (.6 - follow); aim.y += .84;
      const delay = phase === 'safe' ? .29 : .07;
      const blend = reduced ? 1 : ease((flight.after - delay) / 1.38);
      eye.lerpVectors(previousEye, eye, blend); aim.lerpVectors(previousGaze, aim, blend);
      fov = MathUtils.lerp(previousFov, 53 + narrow * 11, blend);
      if (phase === 'safe') frameCampReply(eye, aim, flight.after, narrow);
      eye.y = Math.max(eye.y, surface(eye.x, eye.z) + 1.35);
      if (blend === 1) for (let i = 1; i <= 5; i++) {
        const t = i / 6, x = MathUtils.lerp(eye.x, aim.x, t), z = MathUtils.lerp(eye.z, aim.z, t);
        eye.y = Math.max(eye.y, (surface(x, z) + .15 - aim.y * t) / (1 - t));
      }
      filmOffset = -.29 * (1 - narrow) * blend * camera.getFilmWidth() * width / height * Math.tan(fov * Math.PI / 360);
    } else {
      // Orbit smoothly behind the pilot's real 360° yaw and pitch.
      const boom = 6.1 + narrow * 3.9, shoulder = .7 + narrow * .25;
      const cp = Math.cos(pitch), sp = Math.sin(pitch), sy = Math.sin(yaw), cy = Math.cos(yaw);
      const fx = -sy * cp, fy = sp, fz = -cy * cp;
      const rx = cy, rz = -sy;
      eye.set(
        p.x - fx * boom + rx * shoulder,
        p.y - fy * boom + 1.45 + narrow * .8,
        p.z - fz * boom + rz * shoulder,
      );
      eye.y = Math.max(eye.y, passGroundAt(eye.x, eye.z) + 1.15);
      aim.set(p.x + fx * 18, p.y + .75 + fy * 18, p.z + fz * 18);
    }

    if (camera.fov !== fov || camera.filmOffset !== filmOffset) {
      camera.fov = fov; camera.filmOffset = filmOffset; camera.updateProjectionMatrix();
    }
    camera.position.copy(eye); camera.lookAt(aim); gaze.copy(aim); previous = phase;
  };
}
