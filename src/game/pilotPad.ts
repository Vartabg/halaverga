export type PilotPadAxes = Readonly<{
  forward: number; horizontal: number; vertical: number; turn: number; look: number;
}>;

export const NEUTRAL_PILOT_PAD: PilotPadAxes = { forward: 0, horizontal: 0, vertical: 0, turn: 0, look: 0 };

const DEAD_ZONE = .18;
const CONFIRM = 0, STRIKE = 2, DESCEND = 4, RISE = 5, SHIELD = 6, MENU = 9;

type PadControls = Pick<Gamepad, 'axes' | 'buttons'>;

function readStick(x = 0, y = 0) {
  const length = Math.hypot(x, y);
  if (!Number.isFinite(length) || length <= DEAD_ZONE) return [0, 0] as const;
  const scale = (Math.min(1, length) - DEAD_ZONE) / ((1 - DEAD_ZONE) * length);
  return [x * scale, -y * scale] as const;
}

export function samePadAxes(a: PilotPadAxes, b: PilotPadAxes) {
  return a.forward === b.forward && a.horizontal === b.horizontal && a.vertical === b.vertical &&
    a.turn === b.turn && a.look === b.look;
}

export function createPilotPadReader() {
  let armed = false;
  let confirmHeld = false, strikeHeld = false, menuHeld = false;
  return {
    reset() {
      armed = false;
      confirmHeld = strikeHeld = menuHeld = false;
    },
    sample({ axes, buttons }: PadControls) {
      const [horizontal, forward] = readStick(axes[0], axes[1]);
      const [turn, look] = readStick(axes[2], axes[3]);
      const vertical = Number(Boolean(buttons[RISE]?.pressed)) - Number(Boolean(buttons[DESCEND]?.pressed));
      const intent = { forward, horizontal, vertical, turn, look };
      const stationary = samePadAxes(intent, NEUTRAL_PILOT_PAD);
      if (!armed) {
        if (stationary && !buttons.some(button => button.pressed)) armed = true;
        return null;
      }

      const confirm = Boolean(buttons[CONFIRM]?.pressed), strike = Boolean(buttons[STRIKE]?.pressed);
      const menu = Boolean(buttons[MENU]?.pressed);
      const sample = {
        axes: stationary ? NEUTRAL_PILOT_PAD : intent,
        confirm: confirm && !confirmHeld, strike: strike && !strikeHeld, pause: menu && !menuHeld,
        shield: Boolean(buttons[SHIELD]?.pressed),
      };
      confirmHeld = confirm; strikeHeld = strike; menuHeld = menu;
      return sample;
    },
  };
}
