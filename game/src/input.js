// input.js — keyboard + mouse + touch. One clear job: turning presses into intents.
// W/Up thrust, A/D or Left/Right rotate, S brake, E scan, Space hold-to-mine,
// M map, U upgrade panel, P pause, R restart, click = nav target / scan / mine.
// The autopilot writes the same input object, so a human and the bot play alike.
export function newInput() {
  return {
    thrust: false, left: false, right: false, brake: false,
    mine: false, scan: false, map: false, upgrade: false, pause: false,
    navX: null, navY: null, // click-to-navigate target (world coords)
    clickX: null, clickY: null, // last click (screen coords) — for UI buttons
    clicked: false,
  };
}

// Bind DOM listeners. Returns the input object + a function to detach.
export function bindInput(canvas, input) {
  const keys = {};
  const onKey = (e) => {
    if (e.repeat) return;
    keys[e.code] = true;
    if (e.code === 'KeyW' || e.code === 'ArrowUp') input.thrust = true;
    if (e.code === 'KeyA' || e.code === 'ArrowLeft') input.left = true;
    if (e.code === 'KeyD' || e.code === 'ArrowRight') input.right = true;
    if (e.code === 'KeyS' || e.code === 'ArrowDown') input.brake = true;
    if (e.code === 'Space') { input.mine = true; e.preventDefault(); }
    if (e.code === 'KeyE') input.scan = true;
    if (e.code === 'KeyM') input.map = !input.map;
    if (e.code === 'KeyU') input.upgrade = !input.upgrade;
    if (e.code === 'KeyP') input.pause = !input.pause;
  };
  const onKeyUp = (e) => {
    keys[e.code] = false;
    if (e.code === 'KeyW' || e.code === 'ArrowUp') input.thrust = false;
    if (e.code === 'KeyA' || e.code === 'ArrowLeft') input.left = false;
    if (e.code === 'KeyD' || e.code === 'ArrowRight') input.right = false;
    if (e.code === 'KeyS' || e.code === 'ArrowDown') input.brake = false;
    if (e.code === 'Space') input.mine = false;
  };
  const onClick = (e) => {
    const rect = canvas.getBoundingClientRect();
    input.clickX = e.clientX - rect.left;
    input.clickY = e.clientY - rect.top;
    input.clicked = true;
    // Click on the world = set a nav target (the game converts screen->world).
    input._wantNav = true;
  };
  const onMouseDown = (e) => {
    if (e.button === 0) input.mine = true;
  };
  const onMouseUp = (e) => {
    if (e.button === 0) input.mine = false;
  };
  window.addEventListener('keydown', onKey);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('click', onClick);
  canvas.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);
  return () => {
    window.removeEventListener('keydown', onKey);
    window.removeEventListener('keyup', onKeyUp);
    canvas.removeEventListener('click', onClick);
    canvas.removeEventListener('mousedown', onMouseDown);
    window.removeEventListener('mouseup', onMouseUp);
  };
}

// Consume one-shot intents (scan / click) after the tick has read them.
export function consumeOneShots(input) {
  input.scan = false;
  input.clicked = false;
  input._wantNav = false;
  input.clickX = null; input.clickY = null;
}
