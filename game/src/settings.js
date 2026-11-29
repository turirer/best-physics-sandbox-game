// Tumblelab tuning: every number the engine, world and renderer share,
// kept in one place so the feel of the sandbox is easy to reason about.

export const VIEW = {
  width: 1280,
  height: 720,
  floorY: 648,
  wallLeft: 24,
  wallRight: 1256,
};

export const PHYS = {
  step: 1 / 60,
  substeps: 2,
  solverIterations: 10,
  linearDamping: 0.9995,
  angularDamping: 0.996,
  restitutionSlop: 90, // px/s: slower impacts than this do not bounce
  sleepSpeed: 14, // px/s
  sleepTime: 0.4, // s of near-stillness before a body sleeps
  restSpeed: 26, // px/s: below this, contact damping applies
  restDamping: 0.82,
  springK: 26,
  springDamp: 7,
  maxBodies: 220,
};

export const GRAVITIES = [
  { name: 'Zero-G', value: 0 },
  { name: 'Moon', value: 260 },
  { name: 'Earth', value: 980 },
  { name: 'Jupiter', value: 1900 },
  { name: 'Reverse', value: -620 },
];

// Material presets: density is relative, friction and restitution feed
// the solver, and the renderer paints each one differently.
export const MATERIALS = {
  wood: { density: 0.0016, friction: 0.62, restitution: 0.18 },
  metal: { density: 0.0042, friction: 0.34, restitution: 0.28 },
  rubber: { density: 0.0011, friction: 0.85, restitution: 0.82 },
  stone: { density: 0.0032, friction: 0.78, restitution: 0.08 },
  barrel: { density: 0.0018, friction: 0.5, restitution: 0.22 },
  gold: { density: 0.005, friction: 0.4, restitution: 0.35 },
};

// What the spawn palette can drop into the world.
export const SPAWNS = [
  { id: 'ball', label: 'Ball', key: '1' },
  { id: 'box', label: 'Crate', key: '2' },
  { id: 'plank', label: 'Plank', key: '3' },
  { id: 'wheel', label: 'Wheel', key: '4' },
  { id: 'barrel', label: 'Barrel', key: '5' },
  { id: 'ramp', label: 'Ramp', key: '6' },
];

export const TOOLS = [
  { id: 'drag', label: 'Drag', key: 'Q' },
  { id: 'spawn', label: 'Spawn', key: 'W' },
  { id: 'boom', label: 'Boom', key: 'E' },
  { id: 'erase', label: 'Erase', key: 'R' },
];
