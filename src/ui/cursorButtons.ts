import { endCursorFire, startCursorFire } from '@/game/cursorAim';
import { recordGesture } from '@/game/gestureLog';
import { look, runtime, startTrackpad, stopTrackpad } from '@/game/runtime';
import { useGame } from '@/game/store';
import { unlockBlasterAudio } from './audioUnlock';
import { HOVER } from './hoverPress';

const LEFT = 1, RIGHT = 2;
type RightDrag = { startX: number; startY: number; lastX: number; lastY: number; dragged: boolean };
export type CursorPress = { id: number; buttons: number; epoch: number; partialRelease: boolean; right: RightDrag | null };

/** A mouse reports intermediate button presses and releases as pointermove during a chord. */
export function updateCursorButtons(press: CursorPress, e: PointerEvent) {
  const down = e.buttons & ~press.buttons, up = press.buttons & ~e.buttons;
  press.buttons = e.buttons;
  press.partialRelease = up !== 0 && e.buttons !== 0;
  const x = e.clientX, y = e.clientY;
  const modified = e.ctrlKey || e.metaKey;

  if ((down & LEFT) && !modified) {
    unlockBlasterAudio();
    startCursorFire(Math.max(0, Math.min(x, innerWidth)), Math.max(0, Math.min(y, innerHeight)), runtime.shooter);
    recordGesture('press');
  }
  if (up & LEFT) endCursorFire(runtime.shooter);

  if ((down & RIGHT) && !modified) {
    e.preventDefault();
    press.right = { startX: x, startY: y, lastX: x, lastY: y, dragged: false };
  }
  const drag = press.right;
  if (!drag) return;
  if (Math.hypot(x - drag.startX, y - drag.startY) >= HOVER.dragPx) drag.dragged = true;
  if (drag.dragged && (x !== drag.lastX || y !== drag.lastY)) {
    const dx = x - drag.lastX, dy = y - drag.lastY;
    look(dx, dy, useGame.getState().lookSensitivity);
    recordGesture('steer', { deltaX: dx, deltaY: dy });
  }
  drag.lastX = x; drag.lastY = y;
  if (up & RIGHT) {
    press.right = null;
    if (drag.dragged) return;
    if (runtime.trackpad.active) { stopTrackpad(); recordGesture('brake'); }
    else { startTrackpad(); recordGesture('press'); }
  }
}
