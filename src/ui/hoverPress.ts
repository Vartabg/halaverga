/** A combat press that stays within the threshold strikes once on release. */
export const HOVER = { dragPx: 6 } as const;

export type HoverEnv = { shooter: boolean; started: boolean; paused: boolean; desktopMode: 'trackpad' | 'mouse'; steering: string; touch: boolean };

/** True when a press on the open scene can request a strike. */
export function hoverFires(env: HoverEnv, cruising: boolean): boolean {
  return env.shooter && env.started && !env.paused && env.desktopMode === 'trackpad' && env.steering === 'free' && !env.touch && !cruising;
}
