// Screenshot staging for Tumblelab, behind ?shot=collapse|build|domino|title.
// Each scene loads a real preset, plays the real physics forward for a
// fixed number of steps, then flags window.__shotReady so the driver
// can capture the frame. Deterministic: no wall clock, no randomness
// beyond the fixed scene setup.

import { stepWorld } from './physics.js';
import { loadPreset } from './world.js';
import { PHYS } from './settings.js';

export function stageShot(world, name) {
  if (name === 'title') {
    loadPreset(world, 'tower');
    runSteps(world, 30);
    return 'title';
  }
  if (name === 'collapse') {
    loadPreset(world, 'wrecking');
    // Let the wrecking ball swing into the tower and catch it mid-fall.
    // (The live loop adds a few more steps before the capture lands.)
    runSteps(world, 60);
    return 'play';
  }
  if (name === 'build') {
    loadPreset(world, 'cart');
    // Put the cart on the ramp, rolling down toward the barrel.
    const deck = world.bodies.find((b) => b.type === 'box' && !b.static && b.w === 230);
    const wheels = world.bodies.filter((b) => b.tag === 'wheel');
    const crate = world.bodies.find((b) => b.type === 'box' && !b.static && b.w === 46);
    const ballB = world.bodies.find((b) => b.type === 'circle' && b.material === 'rubber');
    if (deck && wheels.length === 2) {
      deck.x = 770; deck.y = 648 - 80; deck.vx = 180;
      wheels[0].x = 700; wheels[0].y = 648 - 52; wheels[0].vx = 180;
      wheels[1].x = 840; wheels[1].y = 648 - 29; wheels[1].vx = 180;
      if (crate) { crate.x = 770; crate.y = 648 - 112; crate.vx = 180; }
      if (ballB) { ballB.x = 770; ballB.y = 648 - 150; ballB.vx = 180; }
    }
    runSteps(world, 55);
    return 'play';
  }
  if (name === 'domino') {
    loadPreset(world, 'domino');
    const first = world.bodies.find((b) => b.domino);
    if (first) first.va = 2.4;
    runSteps(world, 95);
    return 'play';
  }
  return null;
}

function runSteps(world, count) {
  const dt = PHYS.step / PHYS.substeps;
  for (let i = 0; i < count * PHYS.substeps; i += 1) {
    stepWorld(world, dt, null);
  }
}
