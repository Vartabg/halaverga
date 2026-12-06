import type { Crossing } from './flight';

export const cueWords = {
  depart: 'Fly forward from the ridge to start the pursuit.',
  'face-left': 'Turn left toward the arch.',
  'face-right': 'Turn right toward the arch.',
  level: 'Level your nose toward the arch.',
  forward: 'Fly forward to meet the Watcher.',
  hollow: 'Dive left into the snow hollow.',
  'dive-left': 'Dive to the left to line up.',
  'dive-right': 'Dive to the right to line up.',
  'climb-left': 'Climb to the left to line up.',
  'climb-right': 'Climb to the right to line up.',
  left: 'Bank left to line up with the Watcher.',
  right: 'Bank right to line up with the Watcher.',
  dive: 'Drop lower to meet the Watcher.',
  climb: 'Climb to meet the Watcher.',
  'hold-low': 'Fly forward through the hollow.',
  'hold-high': 'Fly forward along the shoulder.',
  strike: 'Strike now.',
  follow: 'Follow the Watcher to the arch.',
  intercepting: 'Intercepting the Watcher.',
} as const;
export type FlightCue = keyof typeof cueWords;

type Pose = Pick<Crossing, 'phase' | 'elapsed' | 'player' | 'velocity' | 'inReach' | 'yaw' | 'pitch' | 'departed'>;

/** Aim for the low pass or the shoulder updraft. Allow for the distance the pilot coasts after releasing the stick. */
export function cueFor(s: Pose): FlightCue | null {
  if (s.phase === 'strike') return 'intercepting';
  if (s.phase !== 'flight') return null;
  if (s.inReach) return 'strike';

  const bearing = Math.atan2(s.player.x, s.player.z);
  const turn = Math.atan2(Math.sin(bearing - s.yaw), Math.cos(bearing - s.yaw));
  if (Math.abs(turn) > .72) return turn > 0 ? 'face-left' : 'face-right';
  if (Math.abs(s.pitch) > .77) return 'level';
  if (!s.departed && Math.abs(s.velocity.z) < 2) return 'depart';
  if (s.departed && Math.hypot(s.velocity.x, s.velocity.z) < 1) return 'forward';

  const x = s.player.x + .22 * s.velocity.x, y = s.player.y + .14 * s.velocity.y;
  const low = s.elapsed < 2.5 ? x < 2 : x < -8 && s.elapsed < 4.9;
  const dx = (low ? -23 : 22) - x;
  const dy = (low ? 15 : 34) - y;
  // Past the hollow, only send a pilot across if there's still room to line up on the right.
  // The high pass is near 6.7 s. A bank covers about 11 m/s after the initial turn.
  const lead = Math.max(0, 6.7 - s.elapsed - .25);
  if (!low && (Math.abs(dx) > 6 + 11 * lead || Math.abs(dy) > 7 + 8 * lead || s.elapsed > 7.3)) return 'follow';

  if (low && dx < -4 && dy < -4) return 'hollow';
  if (dy < -4) return dx < -4 ? 'dive-left' : dx > 4 ? 'dive-right' : 'dive';
  if (dy > 4) return dx < -4 ? 'climb-left' : dx > 4 ? 'climb-right' : 'climb';
  if (dx < -4) return 'left';
  if (dx > 4) return 'right';
  return low ? 'hold-low' : 'hold-high';
}
