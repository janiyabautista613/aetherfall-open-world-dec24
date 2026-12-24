// input.js — keyboard and mouse for Aetherfall. WASD/arrows move, Shift
// sprints, E interacts, M opens the atlas, Tab/C the codex, J the journal,
// Space casts a spark bolt toward the mouse, wheel zooms the camera.

export function attachInput(canvas, state, handlers) {
  const pressed = new Set(); // keys that went down this frame (edge trigger)
  state.pressed = pressed;

  window.addEventListener('keydown', (e) => {
    const key = e.key.toLowerCase();
    if (['tab', ' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(key)) e.preventDefault();
    if (!e.repeat) pressed.add(key);
    state.keys.add(key);
    handlers.onKey?.(key, e);
  });
  window.addEventListener('keyup', (e) => state.keys.delete(e.key.toLowerCase()));
  window.addEventListener('blur', () => state.keys.clear());

  canvas.addEventListener('mousemove', (e) => {
    const rect = canvas.getBoundingClientRect();
    state.mouse.x = (e.clientX - rect.left) * (canvas.width / rect.width);
    state.mouse.y = (e.clientY - rect.top) * (canvas.height / rect.height);
  });
  canvas.addEventListener('mousedown', (e) => {
    state.mouse.down = true;
    state.mouse.clicked = true;
    state.mouse.button = e.button;
    handlers.onClick?.(state.mouse.x, state.mouse.y, e.button);
  });
  window.addEventListener('mouseup', () => { state.mouse.down = false; });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    handlers.onWheel?.(e.deltaY);
  }, { passive: false });
}

export function movementVector(state) {
  const k = state.keys;
  let x = 0, y = 0;
  if (k.has('a') || k.has('arrowleft')) x -= 1;
  if (k.has('d') || k.has('arrowright')) x += 1;
  if (k.has('w') || k.has('arrowup')) y -= 1;
  if (k.has('s') || k.has('arrowdown')) y += 1;
  const len = Math.hypot(x, y);
  return len > 0 ? { x: x / len, y: y / len } : { x: 0, y: 0 };
}

export const sprinting = (state) => state.keys.has('shift');
export const wasPressed = (state, key) => state.pressed?.has(key);
export function endFrameInput(state) {
  state.pressed?.clear();
  state.mouse.clicked = false;
}
