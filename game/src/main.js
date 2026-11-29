// Tumblelab boot and main loop. Fixed-step physics at 60 Hz with two
// substeps; the renderer paints every animation frame. Screens: title
// (with how-to-play), play, and pause. Tools and presets are HTML
// buttons wired here; the canvas itself is pure simulation + art.

import { stepWorld, explode, pointInBody } from './physics.js';
import { makeWorld, loadPreset, spawnAt, boltWheel, clearDynamics, checkChallenge } from './world.js';
import { drawWorld, burst, stepParticles } from './art.js';
import { makeInput, endFrame } from './input.js';
import { stageShot } from './shots.js';
import { ensureAudio, thud, boing, boom, click, chime, setMuted, isMuted } from './audio.js';
import { VIEW, PHYS, GRAVITIES, SPAWNS, TOOLS } from './settings.js';

const canvas = document.getElementById('game');
canvas.width = VIEW.width;
canvas.height = VIEW.height;
const ctx = canvas.getContext('2d');

const world = makeWorld();
const input = makeInput(canvas, VIEW);

const ui = {
  screen: 'title',
  tool: 'drag',
  spawnKind: 'ball',
  gravityIdx: 2,
  gravityName: GRAVITIES[2].name,
  toolLabel: 'Drag',
  paused: false,
  preset: 'tower',
};

const $ = (id) => document.getElementById(id);
const screens = {
  title: $('screen-title'),
  pause: $('screen-pause'),
  help: $('screen-help'),
};

function showScreen(name) {
  ui.screen = name;
  for (const [key, el] of Object.entries(screens)) {
    if (el) el.classList.toggle('hidden', key !== name);
  }
}

// ---- toolbar wiring ----------------------------------------------------

function markActive(selector, attr, value) {
  document.querySelectorAll(selector).forEach((el) => {
    el.classList.toggle('active', el.dataset[attr] === value);
  });
}

function setTool(tool) {
  ui.tool = tool;
  ui.toolLabel = TOOLS.find((t) => t.id === tool)?.label ?? tool;
  markActive('.tool-btn', 'tool', tool);
  if (tool !== 'drag') world.grab = null;
}

function setSpawn(kind) {
  ui.spawnKind = kind;
  markActive('.spawn-btn', 'spawn', kind);
  setTool('spawn');
}

function setGravity(idx) {
  ui.gravityIdx = ((idx % GRAVITIES.length) + GRAVITIES.length) % GRAVITIES.length;
  world.gravity = GRAVITIES[ui.gravityIdx].value;
  ui.gravityName = GRAVITIES[ui.gravityIdx].name;
  markActive('.grav-btn', 'grav', String(ui.gravityIdx));
  for (const b of world.bodies) {
    b.sleeping = false;
    b.sleepTimer = 0;
  }
}

function startPreset(name) {
  ui.preset = name;
  loadPreset(world, name);
  showScreen('play');
  click();
}

document.querySelectorAll('.tool-btn').forEach((el) => {
  el.addEventListener('click', () => { ensureAudio(); setTool(el.dataset.tool); click(); });
});
document.querySelectorAll('.spawn-btn').forEach((el) => {
  el.addEventListener('click', () => { ensureAudio(); setSpawn(el.dataset.spawn); click(); });
});
document.querySelectorAll('.preset-btn').forEach((el) => {
  el.addEventListener('click', () => { ensureAudio(); startPreset(el.dataset.preset); });
});
document.querySelectorAll('.grav-btn').forEach((el) => {
  el.addEventListener('click', () => { ensureAudio(); setGravity(Number(el.dataset.grav)); click(); });
});
$('btn-play').addEventListener('click', () => { ensureAudio(); startPreset('tower'); });
$('btn-help').addEventListener('click', () => { ensureAudio(); showScreen('help'); click(); });
$('btn-help-back').addEventListener('click', () => { showScreen(ui.screen === 'help' ? 'title' : ui.screen); click(); });
$('btn-pause').addEventListener('click', () => togglePause());
$('btn-resume').addEventListener('click', () => togglePause());
$('btn-clear').addEventListener('click', () => { clearDynamics(world); world.message = 'Cleared. Spawn something!'; world.messageTimer = 3; click(); });
$('btn-mute').addEventListener('click', (ev) => {
  ensureAudio();
  setMuted(!isMuted());
  ev.currentTarget.textContent = isMuted() ? '🔇 Sound off' : '🔊 Sound on';
});

function togglePause() {
  if (ui.screen === 'play') {
    ui.paused = true;
    showScreen('pause');
  } else if (ui.screen === 'pause') {
    ui.paused = false;
    showScreen('play');
  }
  click();
}

// ---- explosions ----------------------------------------------------------

function detonate(x, y, power = 520) {
  const moved = explode(world, x, y, 210, power);
  burst(world, x, y, ['#ffb347', '#ff7847', '#ffe9a8', '#8a93a3'], 42, 420);
  world.shake = Math.min(1, world.shake + 0.7);
  boom();
  return moved;
}

function detonateBarrels(events) {
  for (const ev of events) {
    for (const b of [ev.a, ev.b]) {
      if (b.explosive && ev.strength > 420 && world.bodies.includes(b)) {
        world.bodies = world.bodies.filter((x) => x !== b);
        world.pins = world.pins.filter((p) => p.a !== b && p.b !== b);
        detonate(b.x, b.y, 560);
      }
    }
  }
}

// ---- pointer tools -------------------------------------------------------

function bodyAt(x, y) {
  for (let i = world.bodies.length - 1; i >= 0; i -= 1) {
    const b = world.bodies[i];
    if (b.tag === 'floor' || b.tag === 'wall') continue;
    if (pointInBody(b, x, y)) return b;
  }
  return null;
}

function handlePointer() {
  const p = input.pointer;
  if (world.grab) {
    world.grab.x = p.x;
    world.grab.y = p.y;
  }
  if (p.released) world.grab = null;
  if (!p.pressed) return;
  ensureAudio();
  const hit = bodyAt(p.x, p.y);
  if (ui.tool === 'drag') {
    if (hit && !hit.static) {
      if (p.shift && hit.tag === 'wheel') {
        if (boltWheel(world, hit)) {
          world.message = 'Wheel bolted on! Drag the deck to drive.';
          world.messageTimer = 3;
          click();
        }
      } else {
        world.grab = { body: hit, x: p.x, y: p.y };
        hit.sleeping = false;
        hit.sleepTimer = 0;
      }
    }
  } else if (ui.tool === 'spawn') {
    if (world.bodies.filter((b) => !b.static).length < PHYS.maxBodies) {
      spawnAt(world, ui.spawnKind, p.x, p.y);
      click();
    }
  } else if (ui.tool === 'boom') {
    if (hit && hit.explosive) {
      world.bodies = world.bodies.filter((x) => x !== hit);
      detonate(hit.x, hit.y, 560);
    } else {
      detonate(p.x, p.y, 460);
    }
  } else if (ui.tool === 'erase') {
    if (hit && hit.tag !== 'floor' && hit.tag !== 'wall') {
      world.bodies = world.bodies.filter((x) => x !== hit);
      world.pins = world.pins.filter((pin) => pin.a !== hit && pin.b !== hit);
      burst(world, hit.x, hit.y, ['#cfe3ff'], 10, 140);
      click();
    }
  }
}

function handleKeys() {
  const pressed = input.keysPressed;
  if (pressed.has('Space') || pressed.has('KeyP')) togglePause();
  if (pressed.has('KeyM')) {
    setMuted(!isMuted());
    $('btn-mute').textContent = isMuted() ? '🔇 Sound off' : '🔊 Sound on';
  }
  if (ui.screen !== 'play') return;
  if (pressed.has('KeyC')) { clearDynamics(world); click(); }
  if (pressed.has('KeyR')) startPreset(ui.preset);
  if (pressed.has('KeyG')) setGravity(ui.gravityIdx + 1);
  for (const t of TOOLS) {
    if (pressed.has(`Key${t.key}`)) setTool(t.id);
  }
  for (const s of SPAWNS) {
    if (pressed.has(`Digit${s.key}`)) setSpawn(s.id);
  }
}

// ---- sound from physics events -------------------------------------------

function playEvents(events) {
  let loudest = null;
  for (const ev of events) {
    if (!loudest || ev.strength > loudest.strength) loudest = ev;
  }
  if (!loudest) return;
  const rubber = loudest.a.material === 'rubber' || loudest.b.material === 'rubber';
  if (rubber && loudest.strength > 160) boing(loudest.strength);
  else thud(loudest.strength);
  if (loudest.strength > 260) {
    burst(world, loudest.x, loudest.y, ['#d8e6f5', '#9fb6cc'], 6, 160);
  }
}

// ---- boot / shot staging ---------------------------------------------------

const params = new URLSearchParams(location.search);
const shotName = params.get('shot');
let shotMode = false;
if (shotName) {
  const screen = stageShot(world, shotName);
  if (screen) {
    shotMode = true;
    ui.preset = shotName === 'collapse' ? 'wrecking' : shotName === 'build' ? 'cart' : shotName === 'domino' ? 'domino' : 'tower';
    showScreen(screen);
    window.__shotReady = true;
  }
}
if (!shotMode) {
  loadPreset(world, 'tower');
  showScreen('title');
}

// Debug hook for the screenshot / play-check driver.
window.__tumblelab = {
  state() {
    return {
      screen: ui.screen,
      bodies: world.bodies.filter((b) => !b.static).length,
      gravity: world.gravity,
      tool: ui.tool,
      challenge: world.challengeState,
      paused: ui.paused,
    };
  },
  world,
  ui,
  spawnAt: (kind, x, y) => spawnAt(world, kind, x, y),
  detonate,
  startPreset,
  setGravity,
  setTool,
};

// ---- the loop --------------------------------------------------------------

let last = performance.now();
let accumulator = 0;

function frame(now) {
  requestAnimationFrame(frame);
  const elapsed = Math.min(0.1, (now - last) / 1000);
  last = now;

  handleKeys();
  if (ui.screen === 'play' && !ui.paused) {
    handlePointer();
    accumulator += elapsed;
    const dt = PHYS.step / PHYS.substeps;
    while (accumulator >= PHYS.step) {
      const events = [];
      for (let s = 0; s < PHYS.substeps; s += 1) {
        stepWorld(world, dt, s === 0 ? events : null);
      }
      detonateBarrels(events);
      playEvents(events);
      if (checkChallenge(world) === 'won') chime();
      accumulator -= PHYS.step;
    }
    stepParticles(world, elapsed);
  }

  drawWorld(ctx, world, ui);
  endFrame(input);
}

requestAnimationFrame(frame);
