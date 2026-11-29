// The Tumblelab world: the list of bodies and pins, the room they live
// in, the spawn palette's recipes, the preset scenes and the little
// challenges that give free play a goal. Rendering and input live in
// their own files; this one only builds and describes the scene.

import { makeBody } from './physics.js';
import { MATERIALS, VIEW } from './settings.js';

const FLOOR = VIEW.floorY;
let hueSeed = 0;

function nextHue() {
  hueSeed = (hueSeed + 47) % 360;
  return hueSeed;
}

function box(x, y, w, h, material, extra = {}) {
  const m = MATERIALS[material];
  return makeBody({
    type: 'box', x, y, w, h, material,
    density: m.density, friction: m.friction, restitution: m.restitution,
    hue: nextHue(), ...extra,
  });
}

function ball(x, y, r, material, extra = {}) {
  const m = MATERIALS[material];
  return makeBody({
    type: 'circle', x, y, r, material,
    density: m.density, friction: m.friction, restitution: m.restitution,
    hue: nextHue(), ...extra,
  });
}

export function makeWorld() {
  const world = {
    bodies: [],
    pins: [],
    gravity: 980,
    grab: null,
    particles: [],
    shake: 0,
    challenge: null,
    challengeState: 'idle',
    message: '',
    messageTimer: 0,
  };
  buildRoom(world);
  return world;
}

function buildRoom(world) {
  const floor = box(VIEW.width / 2, FLOOR + 40, VIEW.width + 200, 80, 'stone', { static: true, tag: 'floor' });
  const left = box(VIEW.wallLeft - 40, VIEW.height / 2, 80, VIEW.height * 2, 'stone', { static: true, tag: 'wall' });
  const right = box(VIEW.wallRight + 40, VIEW.height / 2, 80, VIEW.height * 2, 'stone', { static: true, tag: 'wall' });
  world.bodies.push(floor, left, right);
}

export function clearDynamics(world) {
  world.bodies = world.bodies.filter((b) => b.static && (b.tag === 'floor' || b.tag === 'wall'));
  world.pins = [];
  world.grab = null;
  world.particles = [];
  world.challenge = null;
  world.challengeState = 'idle';
}

// ---- spawn palette -----------------------------------------------------

export function spawnAt(world, kind, x, y) {
  const bodies = [];
  if (kind === 'ball') {
    bodies.push(ball(x, y, 20 + Math.random() * 8, 'rubber'));
  } else if (kind === 'box') {
    bodies.push(box(x, y, 46, 46, 'wood'));
  } else if (kind === 'plank') {
    bodies.push(box(x, y, 170, 16, 'wood'));
  } else if (kind === 'wheel') {
    bodies.push(ball(x, y, 24, 'metal', { tag: 'wheel' }));
  } else if (kind === 'barrel') {
    bodies.push(box(x, y, 34, 52, 'barrel', { explosive: true }));
  } else if (kind === 'ramp') {
    bodies.push(box(x, y, 190, 16, 'metal', { static: true, angle: -0.42, tag: 'ramp' }));
  }
  for (const b of bodies) world.bodies.push(b);
  return bodies;
}

// Pin the nearest wheel to the nearest plank/box so carts can be built:
// click a wheel while holding Shift and it bolts itself to the closest
// body it overlaps, free to spin around the bolt.
export function boltWheel(world, wheel) {
  let best = null;
  let bestDist = Infinity;
  for (const b of world.bodies) {
    if (b === wheel || b.static) continue;
    const d = Math.hypot(b.x - wheel.x, b.y - wheel.y);
    if (d < bestDist) {
      bestDist = d;
      best = b;
    }
  }
  if (!best || bestDist > 160) return false;
  const c = Math.cos(-best.angle);
  const s = Math.sin(-best.angle);
  const dx = wheel.x - best.x;
  const dy = wheel.y - best.y;
  world.pins.push({
    a: best,
    b: wheel,
    ax: dx * c - dy * s,
    ay: dx * s + dy * c,
    bx: 0,
    by: 0,
    length: 0,
  });
  return true;
}

// ---- preset scenes -----------------------------------------------------

// A stepped pyramid of square crates: each row one crate narrower
// than the one below. Square crates stack dead-still in this solver
// (long thin planks lean), so preset towers stand until wrecked.
function tower(world, cx, baseY, rows) {
  const s = 46;
  for (let row = 0; row < rows; row += 1) {
    const n = rows - row;
    for (let i = 0; i < n; i += 1) {
      const x = cx + (i - (n - 1) / 2) * (s + 1);
      const y = baseY - s / 2 - row * (s + 0.5);
      world.bodies.push(box(x, y, s, s, 'wood'));
    }
  }
}

export function loadPreset(world, name) {
  clearDynamics(world);
  if (name === 'tower') {
    tower(world, 880, FLOOR, 5);
    tower(world, 1100, FLOOR, 4);
    world.bodies.push(box(640, FLOOR - 8, 420, 16, 'metal', { static: true, tag: 'ramp', angle: -0.18 }));
    world.bodies.push(ball(300, 220, 30, 'stone'));
    world.bodies.push(ball(220, 160, 22, 'rubber'));
    world.bodies.push(box(480, FLOOR - 26, 34, 52, 'barrel', { explosive: true }));
    setChallenge(world, 'topple', 'Challenge: knock every tower block below the red line!');
  } else if (name === 'domino') {
    for (let i = 0; i < 12; i += 1) {
      const x = 240 + i * 62;
      const step = i > 7 ? (i - 7) * 26 : 0;
      const y = FLOOR - step - 46;
      world.bodies.push(box(x, y, 14, 92, 'wood', { domino: true }));
      if (step > 0) world.bodies.push(box(x, FLOOR - step / 2, 56, step, 'stone', { static: true, tag: 'step' }));
    }
    world.bodies.push(ball(150, FLOOR - 30, 26, 'metal'));
    setChallenge(world, 'domino', 'Challenge: topple every domino with one push!');
  } else if (name === 'seesaw') {
    const fulcrum = box(640, FLOOR - 26, 52, 52, 'stone', { static: true, tag: 'fulcrum' });
    world.bodies.push(fulcrum);
    world.bodies.push(box(640, FLOOR - 60, 420, 16, 'wood', { angle: 0.1 }));
    world.bodies.push(ball(460, FLOOR - 140, 26, 'rubber'));
    world.bodies.push(ball(830, FLOOR - 120, 20, 'metal'));
    world.bodies.push(box(1020, FLOOR - 23, 46, 46, 'wood'));
    world.bodies.push(box(1020, FLOOR - 69, 46, 46, 'wood'));
    setChallenge(world, 'launch', 'Challenge: launch the rubber ball over the tower!');
  } else if (name === 'wrecking') {
    tower(world, 810, FLOOR, 5);
    const anchorX = 560;
    const anchorY = 90;
    const bob = ball(anchorX - 300, anchorY + 308, 34, 'metal', { tag: 'wrecker', vx: 300 });
    world.bodies.push(bob);
    world.pins.push({ a: bob, b: null, ax: 0, ay: 0, bx: anchorX, by: anchorY, length: Math.hypot(300, 308) });
    world.bodies.push(box(anchorX, anchorY - 14, 120, 16, 'stone', { static: true, tag: 'beam' }));
    setChallenge(world, 'topple', 'Challenge: swing the wrecker and flatten the tower!');
  } else if (name === 'cart') {
    const deck = box(420, FLOOR - 70, 230, 18, 'wood');
    const w1 = ball(350, FLOOR - 26, 26, 'metal', { tag: 'wheel' });
    const w2 = ball(490, FLOOR - 26, 26, 'metal', { tag: 'wheel' });
    world.bodies.push(deck, w1, w2);
    world.pins.push({ a: deck, b: w1, ax: -70, ay: 18, bx: 0, by: 0, length: 0 });
    world.pins.push({ a: deck, b: w2, ax: 70, ay: 18, bx: 0, by: 0, length: 0 });
    world.bodies.push(box(420, FLOOR - 102, 46, 46, 'wood'));
    world.bodies.push(ball(420, FLOOR - 140, 20, 'rubber'));
    world.bodies.push(box(760, FLOOR - 8, 300, 16, 'metal', { static: true, tag: 'ramp', angle: 0.16 }));
    world.bodies.push(box(1050, FLOOR - 26, 34, 52, 'barrel', { explosive: true }));
    setChallenge(world, 'bin', 'Challenge: roll the cart down the ramp into the barrel!');
  } else if (name === 'gold') {
    world.bodies.push(box(980, FLOOR - 30, 16, 60, 'metal', { static: true, tag: 'bin' }));
    world.bodies.push(box(1090, FLOOR - 30, 16, 60, 'metal', { static: true, tag: 'bin' }));
    world.bodies.push(box(1035, FLOOR - 4, 126, 8, 'metal', { static: true, tag: 'bin' }));
    world.bodies.push(ball(300, 180, 24, 'gold', { gold: true }));
    world.bodies.push(box(560, FLOOR - 8, 340, 16, 'wood', { static: true, tag: 'ramp', angle: 0.22 }));
    tower(world, 760, FLOOR, 3);
    setChallenge(world, 'bin', 'Challenge: get the golden ball into the bin!');
  }
}

function setChallenge(world, kind, text) {
  world.challenge = { kind, text, line: FLOOR - 190 };
  world.challengeState = 'playing';
  world.message = text;
  world.messageTimer = 6;
}

// Returns 'won' the first frame a challenge completes, else null.
export function checkChallenge(world) {
  if (!world.challenge || world.challengeState !== 'playing') return null;
  const kind = world.challenge.kind;
  let won = false;
  if (kind === 'topple') {
    const blocks = world.bodies.filter((b) => b.type === 'box' && !b.static && b.material === 'wood');
    won = blocks.length > 0 && blocks.every((b) => b.y > world.challenge.line);
  } else if (kind === 'domino') {
    const ds = world.bodies.filter((b) => b.domino);
    won = ds.length > 0 && ds.every((b) => Math.abs(Math.sin(b.angle)) > 0.55 || b.y > FLOOR - 40);
  } else if (kind === 'bin') {
    const gold = world.bodies.find((b) => b.gold);
    const barrel = world.bodies.find((b) => b.explosive);
    if (gold) won = gold.x > 990 && gold.x < 1080 && gold.y > FLOOR - 70;
    else if (barrel) won = barrel.flash > 0.4;
  } else if (kind === 'launch') {
    const rubber = world.bodies.find((b) => b.type === 'circle' && b.material === 'rubber');
    won = Boolean(rubber && rubber.y < 200 && rubber.x > 900);
  }
  if (won) {
    world.challengeState = 'won';
    world.message = 'Challenge complete! Build something else, or press R to replay.';
    world.messageTimer = 8;
    return 'won';
  }
  return null;
}
