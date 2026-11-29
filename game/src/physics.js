// Tumblelab physics core: a small hand-rolled 2D rigid-body engine.
// Bodies are circles and oriented boxes. Collisions are found with SAT
// (boxes) and closest-point tests (circles), then resolved with a
// sequential-impulse solver: restitution, Coulomb friction, positional
// correction, plus distance constraints for pinned wheels and wrecking
// balls. No libraries, no network: plain maths on plain objects.

import { PHYS } from './settings.js';

let nextId = 1;

export function makeBody(opts) {
  const type = opts.type;
  const density = opts.density ?? 1;
  let mass = 0;
  let inertia = 0;
  if (type === 'circle') {
    mass = Math.PI * opts.r * opts.r * density;
    inertia = 0.5 * mass * opts.r * opts.r;
  } else {
    mass = opts.w * opts.h * density;
    inertia = (mass * (opts.w * opts.w + opts.h * opts.h)) / 12;
  }
  const isStatic = Boolean(opts.static);
  const body = {
    id: nextId++,
    type,
    x: opts.x ?? 0,
    y: opts.y ?? 0,
    vx: opts.vx ?? 0,
    vy: opts.vy ?? 0,
    angle: opts.angle ?? 0,
    va: opts.va ?? 0,
    w: opts.w ?? 0,
    h: opts.h ?? 0,
    r: opts.r ?? 0,
    mass: isStatic ? 0 : mass,
    invMass: isStatic ? 0 : 1 / mass,
    inertia: isStatic ? 0 : inertia,
    invInertia: isStatic ? 0 : 1 / inertia,
    friction: opts.friction ?? 0.5,
    restitution: opts.restitution ?? 0.2,
    material: opts.material ?? 'wood',
    hue: opts.hue ?? 30,
    static: isStatic,
    sleeping: false,
    sleepTimer: 0,
    explosive: Boolean(opts.explosive),
    gold: Boolean(opts.gold),
    domino: Boolean(opts.domino),
    tag: opts.tag ?? '',
    flash: 0,
  };
  return body;
}

export function bodyCorners(b) {
  const hw = b.w / 2;
  const hh = b.h / 2;
  const c = Math.cos(b.angle);
  const s = Math.sin(b.angle);
  const local = [
    [-hw, -hh],
    [hw, -hh],
    [hw, hh],
    [-hw, hh],
  ];
  return local.map(([lx, ly]) => [b.x + lx * c - ly * s, b.y + lx * s + ly * c]);
}

export function bodyAabb(b) {
  if (b.type === 'circle') {
    return [b.x - b.r, b.y - b.r, b.x + b.r, b.y + b.r];
  }
  const cs = bodyCorners(b);
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const [x, y] of cs) {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  return [minX, minY, maxX, maxY];
}

export function pointInBody(b, px, py) {
  if (b.type === 'circle') {
    const dx = px - b.x;
    const dy = py - b.y;
    return dx * dx + dy * dy <= b.r * b.r;
  }
  const c = Math.cos(-b.angle);
  const s = Math.sin(-b.angle);
  const dx = px - b.x;
  const dy = py - b.y;
  const lx = dx * c - dy * s;
  const ly = dx * s + dy * c;
  return Math.abs(lx) <= b.w / 2 && Math.abs(ly) <= b.h / 2;
}

function cross(ax, ay, bx, by) {
  return ax * by - ay * bx;
}

function velAt(b, rx, ry) {
  return [b.vx - b.va * ry, b.vy + b.va * rx];
}

function applyImpulse(b, ix, iy, rx, ry) {
  b.vx += ix * b.invMass;
  b.vy += iy * b.invMass;
  b.va += cross(rx, ry, ix, iy) * b.invInertia;
  // Only a real shove wakes a sleeper: the tiny impulses that hold a
  // resting stack together must not reset its sleep timer, or nothing
  // in contact could ever fall asleep.
  if (b.invMass > 0 && Math.hypot(ix, iy) * b.invMass > 24) {
    b.sleeping = false;
    b.sleepTimer = 0;
  }
}

// ---- narrowphase -------------------------------------------------------

function circleCircle(a, b, out) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const rr = a.r + b.r;
  const d2 = dx * dx + dy * dy;
  if (d2 >= rr * rr) return;
  const d = Math.sqrt(d2) || 0.0001;
  const nx = dx / d;
  const ny = dy / d;
  out.push({
    a, b,
    px: a.x + nx * a.r,
    py: a.y + ny * a.r,
    nx, ny,
    pen: rr - d,
  });
}

function circleBox(circle, box, flip, out) {
  // Work in the box's local frame.
  const c = Math.cos(-box.angle);
  const s = Math.sin(-box.angle);
  const dx = circle.x - box.x;
  const dy = circle.y - box.y;
  const lx = dx * c - dy * s;
  const ly = dx * s + dy * c;
  const hw = box.w / 2;
  const hh = box.h / 2;
  const cx = Math.max(-hw, Math.min(hw, lx));
  const cy = Math.max(-hh, Math.min(hh, ly));
  let nlx;
  let nly;
  let pen;
  let px;
  let py;
  if (cx === lx && cy === ly) {
    // Centre inside the box: push out along the shallowest face.
    const ex = hw - Math.abs(lx);
    const ey = hh - Math.abs(ly);
    if (ex < ey) {
      nlx = Math.sign(lx) || 1;
      nly = 0;
      pen = circle.r + ex;
      px = box.x + (nlx * hw) * Math.cos(box.angle) - (ly) * Math.sin(box.angle);
      py = box.y + (nlx * hw) * Math.sin(box.angle) + (ly) * Math.cos(box.angle);
    } else {
      nlx = 0;
      nly = Math.sign(ly) || 1;
      pen = circle.r + ey;
      px = box.x + (lx) * Math.cos(box.angle) - (nly * hh) * Math.sin(box.angle);
      py = box.y + (lx) * Math.sin(box.angle) + (nly * hh) * Math.cos(box.angle);
    }
  } else {
    const ddx = lx - cx;
    const ddy = ly - cy;
    const d2 = ddx * ddx + ddy * ddy;
    if (d2 >= circle.r * circle.r) return;
    const d = Math.sqrt(d2) || 0.0001;
    nlx = ddx / d;
    nly = ddy / d;
    pen = circle.r - d;
    const bc = Math.cos(box.angle);
    const bs = Math.sin(box.angle);
    px = box.x + cx * bc - cy * bs;
    py = box.y + cx * bs + cy * bc;
  }
  // Local normal (box -> circle) back to world.
  const bc = Math.cos(box.angle);
  const bs = Math.sin(box.angle);
  let nx = nlx * bc - nly * bs;
  let ny = nlx * bs + nly * bc;
  // Contacts want the normal pointing from a to b.
  if (flip) {
    // a is the box, b is the circle: normal already box -> circle.
    out.push({ a: box, b: circle, px, py, nx, ny, pen });
  } else {
    out.push({ a: circle, b: box, px, py, nx: -nx, ny: -ny, pen });
  }
}

function projectOnto(corners, ax, ay) {
  let min = Infinity;
  let max = -Infinity;
  for (const [x, y] of corners) {
    const p = x * ax + y * ay;
    if (p < min) min = p;
    if (p > max) max = p;
  }
  return [min, max];
}

function clipSegment(points, nx, ny, offset) {
  // Keep the part of the segment with dot(p, n) <= offset.
  const out = [];
  if (points.length < 2) return points;
  const [p1, p2] = points;
  const d1 = p1[0] * nx + p1[1] * ny - offset;
  const d2 = p2[0] * nx + p2[1] * ny - offset;
  if (d1 <= 0) out.push(p1);
  if (d2 <= 0) out.push(p2);
  if (d1 * d2 < 0) {
    const t = d1 / (d1 - d2);
    out.push([p1[0] + (p2[0] - p1[0]) * t, p1[1] + (p2[1] - p1[1]) * t]);
  }
  return out;
}

function boxFace(box, corners, nx, ny) {
  // The face of `box` most facing (nx, ny): returns its two corners.
  let best = -Infinity;
  let bestIdx = 0;
  for (let i = 0; i < 4; i += 1) {
    const d = corners[i][0] * nx + corners[i][1] * ny;
    if (d > best) {
      best = d;
      bestIdx = i;
    }
  }
  const prev = corners[(bestIdx + 3) % 4];
  const next = corners[(bestIdx + 1) % 4];
  const cur = corners[bestIdx];
  // Pick the edge whose direction is most perpendicular to the normal.
  const dPrev = Math.abs((cur[0] - prev[0]) * nx + (cur[1] - prev[1]) * ny);
  const dNext = Math.abs((cur[0] - next[0]) * nx + (cur[1] - next[1]) * ny);
  return dPrev < dNext ? [prev, cur] : [cur, next];
}

function boxBox(a, b, out) {
  const ca = bodyCorners(a);
  const cb = bodyCorners(b);
  const axes = [];
  for (const box of [a, b]) {
    const c = Math.cos(box.angle);
    const s = Math.sin(box.angle);
    axes.push([c, s]);
    axes.push([-s, c]);
  }
  let minOverlap = Infinity;
  let bestAxis = null;
  let bestFromA = true;
  for (let i = 0; i < 4; i += 1) {
    let [ax, ay] = axes[i];
    // Orient the axis from a towards b.
    if ((b.x - a.x) * ax + (b.y - a.y) * ay < 0) {
      ax = -ax;
      ay = -ay;
    }
    const [minA, maxA] = projectOnto(ca, ax, ay);
    const [minB, maxB] = projectOnto(cb, ax, ay);
    const overlap = Math.min(maxA, maxB) - Math.max(minA, minB);
    if (overlap <= 0) return;
    if (overlap < minOverlap) {
      minOverlap = overlap;
      bestAxis = [ax, ay];
      bestFromA = i < 2;
    }
  }
  const [nx, ny] = bestAxis;
  // Reference face on the box that owns the axis, incident face on the other.
  const ref = bestFromA ? a : b;
  const inc = bestFromA ? b : a;
  const refCorners = bestFromA ? ca : cb;
  const incCorners = bestFromA ? cb : ca;
  const rn = bestFromA ? [nx, ny] : [-nx, -ny];
  const refFace = boxFace(ref, refCorners, rn[0], rn[1]);
  const incFace = boxFace(inc, incCorners, -rn[0], -rn[1]);
  // Clip the incident face by the reference face's side planes.
  const tx = refFace[1][0] - refFace[0][0];
  const ty = refFace[1][1] - refFace[0][1];
  const tLen = Math.hypot(tx, ty) || 1;
  const ux = tx / tLen;
  const uy = ty / tLen;
  let clipped = clipSegment(incFace, -ux, -uy, -(refFace[0][0] * ux + refFace[0][1] * uy));
  clipped = clipSegment(clipped, ux, uy, refFace[1][0] * ux + refFace[1][1] * uy);
  const refPlane = refFace[0][0] * rn[0] + refFace[0][1] * rn[1];
  let made = 0;
  for (const p of clipped) {
    const sep = p[0] * rn[0] + p[1] * rn[1] - refPlane;
    if (sep <= 0.5) {
      out.push({ a, b, px: p[0], py: p[1], nx, ny, pen: Math.max(0.1, -sep) });
      made += 1;
    }
  }
  if (made === 0) {
    // Fallback: midpoint between centres.
    out.push({ a, b, px: (a.x + b.x) / 2, py: (a.y + b.y) / 2, nx, ny, pen: minOverlap });
  }
}

export function findContacts(bodies) {
  const contacts = [];
  const n = bodies.length;
  const aabbs = bodies.map(bodyAabb);
  for (let i = 0; i < n; i += 1) {
    const a = bodies[i];
    const aa = aabbs[i];
    for (let j = i + 1; j < n; j += 1) {
      const b = bodies[j];
      if (a.invMass === 0 && b.invMass === 0) continue;
      const bb = aabbs[j];
      if (aa[2] < bb[0] || bb[2] < aa[0] || aa[3] < bb[1] || bb[3] < aa[1]) continue;
      if (a.type === 'circle' && b.type === 'circle') circleCircle(a, b, contacts);
      else if (a.type === 'circle') circleBox(a, b, false, contacts);
      else if (b.type === 'circle') circleBox(b, a, true, contacts);
      else boxBox(a, b, contacts);
    }
  }
  return contacts;
}

// ---- solver ------------------------------------------------------------

function solveContact(ct, events) {
  const { a, b } = ct;
  const rax = ct.px - a.x;
  const ray = ct.py - a.y;
  const rbx = ct.px - b.x;
  const rby = ct.py - b.y;
  const [vax, vay] = velAt(a, rax, ray);
  const [vbx, vby] = velAt(b, rbx, rby);
  const rvx = vbx - vax;
  const rvy = vby - vay;
  const vn = rvx * ct.nx + rvy * ct.ny;
  const raCrossN = cross(rax, ray, ct.nx, ct.ny);
  const rbCrossN = cross(rbx, rby, ct.nx, ct.ny);
  const denomN = a.invMass + b.invMass
    + a.invInertia * raCrossN * raCrossN
    + b.invInertia * rbCrossN * rbCrossN;
  if (denomN === 0) return;
  const e = Math.min(a.restitution, b.restitution);
  const restitution = vn < -PHYS.restitutionSlop ? e : 0;
  let jn = (-(1 + restitution) * vn) / denomN;
  if (jn < 0) jn = 0;
  if (jn > 0) {
    applyImpulse(a, -jn * ct.nx, -jn * ct.ny, rax, ray);
    applyImpulse(b, jn * ct.nx, jn * ct.ny, rbx, rby);
    if (events && vn < -60) events.push({ type: 'hit', a, b, strength: -vn, x: ct.px, y: ct.py });
  }
  // Friction along the tangent.
  const tx = -ct.ny;
  const ty = ct.nx;
  const [wax, way] = velAt(a, rax, ray);
  const [wbx, wby] = velAt(b, rbx, rby);
  const vt = (wbx - wax) * tx + (wby - way) * ty;
  const raCrossT = cross(rax, ray, tx, ty);
  const rbCrossT = cross(rbx, rby, tx, ty);
  const denomT = a.invMass + b.invMass
    + a.invInertia * raCrossT * raCrossT
    + b.invInertia * rbCrossT * rbCrossT;
  if (denomT === 0) return;
  const mu = Math.sqrt(a.friction * b.friction);
  let jt = -vt / denomT;
  const maxFriction = mu * jn;
  jt = Math.max(-maxFriction, Math.min(maxFriction, jt));
  if (jt !== 0) {
    applyImpulse(a, -jt * tx, -jt * ty, rax, ray);
    applyImpulse(b, jt * tx, jt * ty, rbx, rby);
  }
}

function positionalCorrection(ct) {
  const { a, b } = ct;
  const totalInv = a.invMass + b.invMass;
  if (totalInv === 0) return;
  const percent = 0.6;
  const slop = 0.5;
  const corr = (Math.max(ct.pen - slop, 0) / totalInv) * percent;
  a.x -= ct.nx * corr * a.invMass;
  a.y -= ct.ny * corr * a.invMass;
  b.x += ct.nx * corr * b.invMass;
  b.y += ct.ny * corr * b.invMass;
}

// A distance constraint: keeps two anchor points a fixed distance apart
// (a pinned wheel, a wrecking ball on its chain).
export function solvePin(pin) {
  const { a, b } = pin;
  const c = Math.cos(a.angle);
  const s = Math.sin(a.angle);
  const ax = a.x + pin.ax * c - pin.ay * s;
  const ay = a.y + pin.ax * s + pin.ay * c;
  let bx;
  let by;
  if (b) {
    const cb = Math.cos(b.angle);
    const sb = Math.sin(b.angle);
    bx = b.x + pin.bx * cb - pin.by * sb;
    by = b.y + pin.bx * sb + pin.by * cb;
  } else {
    bx = pin.bx;
    by = pin.by;
  }
  const dx = bx - ax;
  const dy = by - ay;
  const dist = Math.hypot(dx, dy) || 0.0001;
  const nx = dx / dist;
  const ny = dy / dist;
  const diff = dist - pin.length;
  if (Math.abs(diff) < 0.01) return;
  const rax = ax - a.x;
  const ray = ay - a.y;
  const [vax, vay] = velAt(a, rax, ray);
  let vbx = 0;
  let vby = 0;
  let rbx = 0;
  let rby = 0;
  if (b) {
    rbx = bx - b.x;
    rby = by - b.y;
    [vbx, vby] = velAt(b, rbx, rby);
  }
  const vn = (vbx - vax) * nx + (vby - vay) * ny;
  const raCrossN = cross(rax, ray, nx, ny);
  const rbCrossN = b ? cross(rbx, rby, nx, ny) : 0;
  const denom = a.invMass + (b ? b.invMass : 0)
    + a.invInertia * raCrossN * raCrossN
    + (b ? b.invInertia * rbCrossN * rbCrossN : 0);
  if (denom === 0) return;
  // Velocity impulse plus a gentle position pull so the link stays taut.
  const j = (-vn - diff * 6) / denom;
  applyImpulse(a, -j * nx, -j * ny, rax, ray);
  if (b) applyImpulse(b, j * nx, j * ny, rbx, rby);
  const totalInv = a.invMass + (b ? b.invMass : 0);
  if (totalInv > 0) {
    const pull = (diff * 0.5) / totalInv;
    a.x += nx * pull * a.invMass;
    a.y += ny * pull * a.invMass;
    if (b) {
      b.x -= nx * pull * b.invMass;
      b.y -= ny * pull * b.invMass;
    }
  }
}

// One fixed step of the whole world. `world` carries bodies, pins, the
// gravity strength and the pointer spring (the grabbed body).
export function stepWorld(world, dt, events) {
  const bodies = world.bodies;
  const g = world.gravity;
  for (const b of bodies) {
    if (b.invMass === 0 || b.sleeping) continue;
    b.vy += g * dt;
    b.vx *= PHYS.linearDamping;
    b.vy *= PHYS.linearDamping;
    b.va *= PHYS.angularDamping;
  }
  // The pointer spring: drag a body towards the cursor with a damped
  // spring so throws feel weighty rather than teleporty.
  const grab = world.grab;
  if (grab && grab.body && grab.body.invMass > 0) {
    const b = grab.body;
    const dx = grab.x - b.x;
    const dy = grab.y - b.y;
    const fx = (dx * PHYS.springK - b.vx * PHYS.springDamp) * b.mass;
    const fy = (dy * PHYS.springK - b.vy * PHYS.springDamp) * b.mass;
    b.vx += (fx * b.invMass) * dt;
    b.vy += (fy * b.invMass) * dt;
    b.sleeping = false;
    b.sleepTimer = 0;
  }
  for (const b of bodies) {
    if (b.invMass === 0 || b.sleeping) continue;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.angle += b.va * dt;
  }
  const contacts = findContacts(bodies);
  for (let i = 0; i < PHYS.solverIterations; i += 1) {
    for (const ct of contacts) solveContact(ct, i === 0 ? events : null);
    for (const pin of world.pins) solvePin(pin);
  }
  for (const ct of contacts) positionalCorrection(ct);
  // Sleep: bodies that have been nearly still for a while stop moving so
  // towers can stand. Any impulse wakes them again. Bodies resting in
  // contact get extra damping first, which kills the solver jitter that
  // would otherwise keep a stack awake forever.
  const inContact = new Set();
  for (const ct of contacts) {
    inContact.add(ct.a);
    inContact.add(ct.b);
  }
  for (const b of bodies) {
    if (b.invMass === 0) continue;
    const speed2 = b.vx * b.vx + b.vy * b.vy;
    // A body spinning in place (a tipping domino) has a still centre
    // but is very much awake: count its rim speed too.
    const rim = b.type === 'circle' ? b.r : Math.hypot(b.w, b.h) / 2;
    const effSpeed = Math.sqrt(speed2) + Math.abs(b.va) * rim;
    if (inContact.has(b) && effSpeed < PHYS.restSpeed) {
      b.vx *= PHYS.restDamping;
      b.vy *= PHYS.restDamping;
      b.va *= PHYS.restDamping;
    }
    if (speed2 < PHYS.sleepSpeed * PHYS.sleepSpeed && Math.abs(b.va) < 0.2) {
      b.sleepTimer += dt;
      if (b.sleepTimer > PHYS.sleepTime) {
        b.sleeping = true;
        b.vx = 0;
        b.vy = 0;
        b.va = 0;
      }
    } else {
      b.sleepTimer = 0;
    }
    if (b.flash > 0) b.flash = Math.max(0, b.flash - dt * 3);
  }
  return contacts;
}

// A radial blast: everything within `radius` gets pushed away from the
// centre, harder the closer it is. Returns how many bodies were moved.
export function explode(world, x, y, radius, power) {
  let moved = 0;
  for (const b of world.bodies) {
    if (b.invMass === 0) continue;
    const dx = b.x - x;
    const dy = b.y - y;
    const dist = Math.hypot(dx, dy);
    if (dist > radius) continue;
    const falloff = 1 - dist / radius;
    const d = dist || 1;
    const ix = (dx / d) * power * falloff * b.mass;
    const iy = (dy / d) * power * falloff * b.mass - power * 0.35 * falloff * b.mass;
    applyImpulse(b, ix, iy, 0, 0);
    b.va += (Math.random() - 0.5) * 8 * falloff;
    b.flash = 1;
    moved += 1;
  }
  return moved;
}
