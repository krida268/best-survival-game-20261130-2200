// input.js — keyboard and mouse for Ember Hollow. WASD or arrows to walk,
// E to gather, Space or click to swing the stick, 1/2/3 to build, Q to eat
// an emberberry, M to mute, R to start again after the end.

export function createInput(canvas) {
  const input = {
    up: false, down: false, left: false, right: false,
    mouseX: 640, mouseY: 360, mouseDown: false,
    pressed: new Set(), // keys pressed since the last frame was read
    clicked: false, // a mouse click since the last frame was read
  };

  const keyMap = {
    KeyW: 'up', ArrowUp: 'up',
    KeyS: 'down', ArrowDown: 'down',
    KeyA: 'left', ArrowLeft: 'left',
    KeyD: 'right', ArrowRight: 'right',
  };

  window.addEventListener('keydown', (e) => {
    if (keyMap[e.code] !== undefined) {
      input[keyMap[e.code]] = true;
      e.preventDefault();
    }
    if (!e.repeat) input.pressed.add(e.code);
    if (e.code === 'Space') e.preventDefault();
  });
  window.addEventListener('keyup', (e) => {
    if (keyMap[e.code] !== undefined) input[keyMap[e.code]] = false;
  });
  window.addEventListener('blur', () => {
    input.up = input.down = input.left = input.right = false;
  });

  canvas.addEventListener('mousemove', (e) => {
    const rect = canvas.getBoundingClientRect();
    input.mouseX = ((e.clientX - rect.left) / rect.width) * canvas.width;
    input.mouseY = ((e.clientY - rect.top) / rect.height) * canvas.height;
  });
  canvas.addEventListener('mousedown', (e) => {
    input.mouseDown = true;
    input.clicked = true;
    const rect = canvas.getBoundingClientRect();
    input.mouseX = ((e.clientX - rect.left) / rect.width) * canvas.width;
    input.mouseY = ((e.clientY - rect.top) / rect.height) * canvas.height;
  });
  window.addEventListener('mouseup', () => { input.mouseDown = false; });

  return input;
}

/** Was this key pressed since the last frame? Consumes the press. */
export function wasPressed(input, code) {
  if (input.pressed.has(code)) {
    input.pressed.delete(code);
    return true;
  }
  return false;
}

/** Was the mouse clicked since the last frame? Consumes the click. */
export function wasClicked(input) {
  if (input.clicked) {
    input.clicked = false;
    return true;
  }
  return false;
}

/** Clear the frame's one-shot presses (called at the end of each update). */
export function endFrame(input) {
  input.pressed.clear();
  input.clicked = false;
}
