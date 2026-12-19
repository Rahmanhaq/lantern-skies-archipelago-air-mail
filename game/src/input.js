// LANTERN SKIES input: one clear job — turn keyboard and mouse into the
// pitch / roll / throttle / brake the flight model consumes, plus UI clicks.
export function createInput(canvas, onAction) {
  const keys = new Set();
  const mouse = { down: false, x: 0, y: 0, hoverId: null };
  const GAME_KEYS = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'];

  addEventListener('keydown', (e) => {
    if (GAME_KEYS.includes(e.code)) e.preventDefault();
    if (!e.repeat) onAction({ type: 'key', code: e.code });
    keys.add(e.code);
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', () => keys.clear());

  const pos = (e) => {
    const r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) * (canvas.width / r.width), y: (e.clientY - r.top) * (canvas.height / r.height) };
  };
  canvas.addEventListener('pointermove', (e) => {
    const p = pos(e); mouse.x = p.x; mouse.y = p.y;
    onAction({ type: 'hover', ...p });
  });
  canvas.addEventListener('pointerdown', (e) => {
    const p = pos(e); mouse.down = true; mouse.x = p.x; mouse.y = p.y;
    onAction({ type: 'click', ...p });
  });
  addEventListener('pointerup', () => { mouse.down = false; });

  // Sampled once per simulation step. Mouse steering only while held, so a
  // parked cursor never fights the keyboard.
  function sample(W, H, steering) {
    let roll = 0, pitch = 0, throttleDelta = 0;
    if (keys.has('ArrowLeft') || keys.has('KeyA')) roll -= 1;
    if (keys.has('ArrowRight') || keys.has('KeyD')) roll += 1;
    if (keys.has('ArrowUp') || keys.has('KeyW')) pitch += 1;
    if (keys.has('ArrowDown') || keys.has('KeyS')) pitch -= 1;
    if (keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('Equal')) throttleDelta += 1;
    if (keys.has('ControlLeft') || keys.has('ControlRight') || keys.has('Minus')) throttleDelta -= 1;
    if (steering && mouse.down) {
      roll += Math.max(-1, Math.min(1, (mouse.x - W / 2) / (W * 0.28)));
      pitch += Math.max(-1, Math.min(1, (H * 0.52 - mouse.y) / (H * 0.30)));
    }
    return {
      roll: Math.max(-1, Math.min(1, roll)),
      pitch: Math.max(-1, Math.min(1, pitch)),
      throttleDelta: Math.max(-1, Math.min(1, throttleDelta)),
      brake: keys.has('Space'),
    };
  }
  return { sample, mouse };
}
