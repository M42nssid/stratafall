// Keyboard and mouse. WASD and the arrows walk, Space jumps, Shift runs, 1 to 4 choose a block,
// R restarts. A click on the world locks the pointer; while it is locked the mouse turns the head
// and left and right clicks mine and place. Losing the lock (Escape) is reported so the game can
// pause itself.

export function createInput(canvas, onLockChange) {
  const held = new Set();
  const buttons = new Set();
  const state = {
    locked: false,
    dx: 0,
    dy: 0,
    digClicks: 0,
    placeClicks: 0,
    slot: -1,
    restart: false,
    mute: false,
  };

  function lock() {
    if (document.pointerLockElement === canvas) return;
    const request = canvas.requestPointerLock?.({ unadjustedMovement: true }) ?? canvas.requestPointerLock?.();
    if (request && typeof request.catch === 'function') request.catch(() => canvas.requestPointerLock?.());
  }

  canvas.addEventListener('mousedown', (event) => {
    if (!state.locked) {
      lock();
      return;
    }
    event.preventDefault();
    buttons.add(event.button);
    if (event.button === 0) state.digClicks += 1;
    if (event.button === 2) state.placeClicks += 1;
  });

  window.addEventListener('mouseup', (event) => buttons.delete(event.button));
  window.addEventListener('blur', () => {
    held.clear();
    buttons.clear();
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  window.addEventListener('pointermove', (event) => {
    if (!state.locked) return;
    state.dx += event.movementX ?? 0;
    state.dy += event.movementY ?? 0;
  });

  document.addEventListener('pointerlockchange', () => {
    state.locked = document.pointerLockElement === canvas;
    if (!state.locked) buttons.clear();
    onLockChange?.(state.locked);
  });

  window.addEventListener('keydown', (event) => {
    if (event.code === 'Space' || event.code.startsWith('Arrow')) event.preventDefault();
    if (event.repeat) return;
    held.add(event.code);
    if (event.code === 'KeyR') state.restart = true;
    if (event.code === 'KeyM') state.mute = true;
    const digit = /^Digit([1-4])$/.exec(event.code);
    if (digit) state.slot = Number(digit[1]) - 1;
  });
  window.addEventListener('keyup', (event) => held.delete(event.code));

  return {
    state,
    lock,
    get locked() {
      return state.locked;
    },
    look() {
      const dx = state.dx;
      const dy = state.dy;
      state.dx = 0;
      state.dy = 0;
      return { dx, dy };
    },
    wish() {
      const forward = (held.has('KeyW') || held.has('ArrowUp') ? 1 : 0) - (held.has('KeyS') || held.has('ArrowDown') ? 1 : 0);
      const strafe = (held.has('KeyD') || held.has('ArrowRight') ? 1 : 0) - (held.has('KeyA') || held.has('ArrowLeft') ? 1 : 0);
      return { forward, strafe };
    },
    sprint() {
      return held.has('ShiftLeft') || held.has('ShiftRight');
    },
    jump() {
      return held.has('Space');
    },
    digHeld() {
      return buttons.has(0);
    },
    placeHeld() {
      return buttons.has(2);
    },
    takeDigClicks() {
      const n = state.digClicks;
      state.digClicks = 0;
      return n;
    },
    takePlaceClicks() {
      const n = state.placeClicks;
      state.placeClicks = 0;
      return n;
    },
    takeSlot() {
      const slot = state.slot;
      state.slot = -1;
      return slot;
    },
    takeMute() {
      const flag = state.mute;
      state.mute = false;
      return flag;
    },
    takeRestart() {
      const flag = state.restart;
      state.restart = false;
      return flag;
    },
    release() {
      document.exitPointerLock?.();
    },
  };
}
