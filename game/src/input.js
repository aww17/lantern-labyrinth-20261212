// Keyboard and pointer input. Held direction keys drive continuous movement; one-shot presses
// (confirm, pause, restart, hint) and pointer clicks are queued and taken once by the loop, so a
// press between two frames is never lost or counted twice. Pointer coordinates are converted into
// the logical 1280x720 space by the caller-supplied mapper.

export const ACTION_CONFIRM = 1 << 0;
export const ACTION_PAUSE = 1 << 1;
export const ACTION_RESTART = 1 << 2;
export const ACTION_HINT = 1 << 3;

const KEY_DIR = {
  ArrowUp: 'n',
  KeyW: 'n',
  ArrowDown: 's',
  KeyS: 's',
  ArrowLeft: 'w',
  KeyA: 'w',
  ArrowRight: 'e',
  KeyD: 'e',
};
const CONFIRM = new Set(['Enter', 'Space']);
const PAUSE = new Set(['KeyP', 'Escape']);
const RESTART = new Set(['KeyR']);
const HINT = new Set(['KeyH']);

/**
 * `toLogical` maps client (CSS pixel) coordinates to logical canvas coordinates. It returns null
 * when the point is outside the logical canvas.
 */
export function createInput(target, toLogical) {
  const held = { n: false, s: false, e: false, w: false };
  const heldOrder = [];
  let actions = 0;
  const clicks = [];

  function pressDir(dir) {
    if (held[dir]) return;
    held[dir] = true;
    heldOrder.push(dir);
  }

  function releaseDir(dir) {
    if (!held[dir]) return;
    held[dir] = false;
    const at = heldOrder.indexOf(dir);
    if (at !== -1) heldOrder.splice(at, 1);
  }

  window.addEventListener('keydown', (event) => {
    const dir = KEY_DIR[event.code];
    if (dir) {
      pressDir(dir);
    } else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (RESTART.has(event.code)) {
      if (!event.repeat) actions |= ACTION_RESTART;
    } else if (HINT.has(event.code)) {
      if (!event.repeat) actions |= ACTION_HINT;
    } else {
      return;
    }
    event.preventDefault();
  });

  window.addEventListener('keyup', (event) => {
    const dir = KEY_DIR[event.code];
    if (dir) releaseDir(dir);
  });

  // A tab hidden mid-hold never sends keyup: drop everything on blur.
  window.addEventListener('blur', () => {
    for (const dir of Object.keys(held)) held[dir] = false;
    heldOrder.length = 0;
  });

  function pointerAt(event) {
    const point = toLogical(event.clientX, event.clientY);
    if (point !== null) clicks.push(point);
  }

  target.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    pointerAt(event);
  });

  return {
    /** The most recently pressed still-held direction, or null. */
    direction() {
      return heldOrder.length > 0 ? heldOrder[heldOrder.length - 1] : null;
    },
    /** Take the one-shot presses since the last call. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** Take the queued logical-space clicks since the last call. */
    takeClicks() {
      const taken = clicks.slice();
      clicks.length = 0;
      return taken;
    },
    clearClicks() {
      clicks.length = 0;
    },
  };
}
