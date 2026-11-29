// Pointer and keyboard input for Tumblelab. The mouse drives the tools
// (drag with a spring, spawn, boom, erase); keys switch tools, gravity
// and presets. Input only records intent — main.js applies it to the
// world so the simulation stays in one place.

export function makeInput(canvas, view) {
  const input = {
    pointer: { x: 0, y: 0, down: false, pressed: false, released: false, shift: false },
    keysPressed: new Set(),
    keysHeld: new Set(),
  };

  function toWorld(ev) {
    const rect = canvas.getBoundingClientRect();
    const sx = view.width / rect.width;
    const sy = view.height / rect.height;
    input.pointer.x = (ev.clientX - rect.left) * sx;
    input.pointer.y = (ev.clientY - rect.top) * sy;
  }

  canvas.addEventListener('pointerdown', (ev) => {
    toWorld(ev);
    input.pointer.down = true;
    input.pointer.pressed = true;
    input.pointer.shift = ev.shiftKey;
    canvas.setPointerCapture(ev.pointerId);
  });
  canvas.addEventListener('pointermove', (ev) => {
    toWorld(ev);
    input.pointer.shift = ev.shiftKey;
  });
  canvas.addEventListener('pointerup', (ev) => {
    toWorld(ev);
    input.pointer.down = false;
    input.pointer.released = true;
  });
  canvas.addEventListener('pointercancel', () => {
    input.pointer.down = false;
    input.pointer.released = true;
  });

  window.addEventListener('keydown', (ev) => {
    if (ev.repeat) return;
    input.keysPressed.add(ev.code);
    input.keysHeld.add(ev.code);
    if (ev.code === 'Space') ev.preventDefault();
  });
  window.addEventListener('keyup', (ev) => {
    input.keysHeld.delete(ev.code);
  });

  return input;
}

export function endFrame(input) {
  input.pointer.pressed = false;
  input.pointer.released = false;
  input.keysPressed.clear();
}
