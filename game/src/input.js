// Starfall Frontier: keyboard and mouse input. Keys are stored lowercased so
// 'ArrowUp' and 'arrowup' can never disagree. The docked trade panel is driven
// by keys 1-7 and by mouse clicks on its buttons (the renderer reports which
// button rectangle was clicked through the `click` queue).
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;
export const ACTION_RESTART = 8;
export const ACTION_INTERACT = 16;
export const ACTION_DOCK_MENU = 32;

export function createInput(canvas) {
  const keys = new Set();
  const actions = { bits: 0 };
  const clicks = [];

  function down(event) {
    const key = event.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) event.preventDefault();
    if (event.repeat) return;
    keys.add(key);
    if (key === 'enter' || key === ' ') actions.bits |= ACTION_CONFIRM;
    if (key === 'p' || key === 'escape') actions.bits |= ACTION_PAUSE;
    if (key === 'm') actions.bits |= ACTION_MUTE;
    if (key === 'r') actions.bits |= ACTION_RESTART;
    if (key === 'e') actions.bits |= ACTION_INTERACT;
    if (['1', '2', '3', '4', '5', '6', '7', '8', '9'].includes(key)) actions.bits |= ACTION_DOCK_MENU;
  }
  function up(event) {
    keys.delete(event.key.toLowerCase());
  }
  function blur() {
    keys.clear();
  }
  function click(event) {
    const rect = canvas.getBoundingClientRect();
    clicks.push({ x: event.clientX - rect.left, y: event.clientY - rect.top });
  }
  window.addEventListener('keydown', down);
  window.addEventListener('keyup', up);
  window.addEventListener('blur', blur);
  canvas.addEventListener('mousedown', click);

  return {
    /** One-shot actions since the last call, as a bit mask. */
    takeActions() {
      const bits = actions.bits;
      actions.bits = 0;
      return bits;
    },
    /** Mouse clicks since the last call, in canvas pixels. */
    takeClicks() {
      return clicks.splice(0, clicks.length);
    },
    /** Steering: -1 left, +1 right, from A/D or the arrow keys. */
    steer() {
      const left = keys.has('a') || keys.has('arrowleft') ? 1 : 0;
      const right = keys.has('d') || keys.has('arrowright') ? 1 : 0;
      return right - left;
    },
    /** Thrust: 1 while W or Up is held. */
    thrust() {
      return keys.has('w') || keys.has('arrowup') ? 1 : 0;
    },
    /** Brake: 1 while S or Down is held. */
    brake() {
      return keys.has('s') || keys.has('arrowdown') ? 1 : 0;
    },
    /** Interact held: E for scanning and mining. */
    interactHeld() {
      return keys.has('e');
    },
    /** The digit key just pressed on the docked panel, or ''. */
    dockKey() {
      for (const digit of ['1', '2', '3', '4', '5', '6', '7', '8', '9']) {
        if (keys.has(digit)) return digit;
      }
      return '';
    },
    destroy() {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
      canvas.removeEventListener('mousedown', click);
    },
  };
}
