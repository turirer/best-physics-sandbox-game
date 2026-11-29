// Tumblelab drawing: everything the player sees, painted on a 2D canvas
// from the world's state. Bodies get procedural material textures —
// wood grain, metal rivets, rubber stripes, hazard paint on barrels —
// so weight and material read at a glance. The room is a blueprint-lab
// wall with a measuring grid; explosions flash and shake the frame.

import { VIEW } from './settings.js';

const FLOOR = VIEW.floorY;

export function drawWorld(ctx, world, ui) {
  ctx.save();
  if (world.shake > 0) {
    const s = world.shake * 10;
    ctx.translate((Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
  }
  drawRoom(ctx, world);
  drawPins(ctx, world);
  for (const b of world.bodies) drawBody(ctx, b, world);
  drawParticles(ctx, world);
  if (world.grab && world.grab.body) drawGrabLine(ctx, world);
  ctx.restore();
  drawHud(ctx, world, ui);
}

function drawRoom(ctx, world) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  grad.addColorStop(0, '#16283f');
  grad.addColorStop(0.7, '#1d3553');
  grad.addColorStop(1, '#243f5f');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);

  // Blueprint grid.
  ctx.strokeStyle = 'rgba(140,190,255,0.10)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 0; x <= VIEW.width; x += 40) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, FLOOR);
  }
  for (let y = 0; y <= FLOOR; y += 40) {
    ctx.moveTo(0, y);
    ctx.lineTo(VIEW.width, y);
  }
  ctx.stroke();

  // Height ruler on the left wall.
  ctx.fillStyle = 'rgba(190,220,255,0.55)';
  ctx.font = '11px system-ui, sans-serif';
  ctx.textAlign = 'left';
  for (let m = 1; m <= 6; m += 1) {
    const y = FLOOR - m * 100;
    ctx.fillRect(VIEW.wallLeft, y, 14, 2);
    ctx.fillText(`${m} m`, VIEW.wallLeft + 18, y + 4);
  }

  // Floor: steel plate with hazard edge.
  ctx.fillStyle = '#2c3e55';
  ctx.fillRect(0, FLOOR, VIEW.width, VIEW.height - FLOOR);
  ctx.fillStyle = '#3a5170';
  ctx.fillRect(0, FLOOR, VIEW.width, 6);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, FLOOR + 6, VIEW.width, 10);
  ctx.clip();
  ctx.fillStyle = '#d9a521';
  for (let x = -20; x < VIEW.width + 20; x += 36) {
    ctx.beginPath();
    ctx.moveTo(x, FLOOR + 16);
    ctx.lineTo(x + 18, FLOOR + 6);
    ctx.lineTo(x + 30, FLOOR + 6);
    ctx.lineTo(x + 12, FLOOR + 16);
    ctx.fill();
  }
  ctx.restore();
  // Rivets along the plate.
  ctx.fillStyle = '#54708f';
  for (let x = 30; x < VIEW.width; x += 90) {
    ctx.beginPath();
    ctx.arc(x, FLOOR + 40, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  // Challenge guide line.
  if (world.challenge && world.challenge.kind === 'topple' && world.challengeState === 'playing') {
    ctx.strokeStyle = 'rgba(255,90,90,0.65)';
    ctx.setLineDash([10, 8]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(VIEW.wallLeft, world.challenge.line);
    ctx.lineTo(VIEW.wallRight, world.challenge.line);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(255,120,120,0.8)';
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.fillText('TOPPLE LINE', VIEW.wallRight - 92, world.challenge.line - 8);
  }
}

function drawPins(ctx, world) {
  for (const pin of world.pins) {
    const a = pin.a;
    const ca = Math.cos(a.angle);
    const sa = Math.sin(a.angle);
    const ax = a.x + pin.ax * ca - pin.ay * sa;
    const ay = a.y + pin.ax * sa + pin.ay * ca;
    let bx;
    let by;
    if (pin.b) {
      const cb = Math.cos(pin.b.angle);
      const sb = Math.sin(pin.b.angle);
      bx = pin.b.x + pin.bx * cb - pin.by * sb;
      by = pin.b.y + pin.bx * sb + pin.by * cb;
    } else {
      bx = pin.bx;
      by = pin.by;
    }
    if (pin.length > 0) {
      // A chain: dashed line with links.
      ctx.strokeStyle = '#9fb6cc';
      ctx.lineWidth = 3;
      ctx.setLineDash([7, 5]);
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.fillStyle = '#e8f2ff';
    ctx.beginPath();
    ctx.arc(ax, ay, 4, 0, Math.PI * 2);
    ctx.arc(bx, by, 4, 0, Math.PI * 2);
    ctx.fill();
  }
}

function materialColors(b) {
  switch (b.material) {
    case 'wood': return { base: '#b07a3f', dark: '#8a5a2b', light: '#cf9a58' };
    case 'metal': return { base: '#7d8fa3', dark: '#5a6b7e', light: '#a7b9cb' };
    case 'rubber': return { base: `hsl(${b.hue} 65% 45%)`, dark: `hsl(${b.hue} 65% 32%)`, light: `hsl(${b.hue} 70% 60%)` };
    case 'stone': return { base: '#6b7684', dark: '#4c5563', light: '#8b96a5' };
    case 'barrel': return { base: '#b3392e', dark: '#8c2a21', light: '#d35447' };
    case 'gold': return { base: '#e3b505', dark: '#b58f04', light: '#ffd94d' };
    default: return { base: '#888', dark: '#666', light: '#aaa' };
  }
}

function drawBody(ctx, b, world) {
  if (b.tag === 'floor' || b.tag === 'wall') return; // the room draws those
  const col = materialColors(b);
  ctx.save();
  ctx.translate(b.x, b.y);
  ctx.rotate(b.angle);
  if (b.type === 'circle') drawBall(ctx, b, col);
  else drawBox(ctx, b, col);
  if (b.flash > 0) {
    ctx.globalAlpha = b.flash * 0.55;
    ctx.fillStyle = '#fff3c4';
    if (b.type === 'circle') {
      ctx.beginPath();
      ctx.arc(0, 0, b.r, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillRect(-b.w / 2, -b.h / 2, b.w, b.h);
    }
    ctx.globalAlpha = 1;
  }
  ctx.restore();
  if (world.grab && world.grab.body === b) {
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    const rad = b.type === 'circle' ? b.r + 5 : Math.hypot(b.w, b.h) / 2 + 4;
    ctx.arc(b.x, b.y, rad, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawBall(ctx, b, col) {
  const grad = ctx.createRadialGradient(-b.r * 0.35, -b.r * 0.35, b.r * 0.15, 0, 0, b.r);
  grad.addColorStop(0, col.light);
  grad.addColorStop(1, col.dark);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, b.r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 2;
  ctx.stroke();
  if (b.tag === 'wheel') {
    ctx.strokeStyle = col.dark;
    ctx.lineWidth = 4;
    for (let i = 0; i < 3; i += 1) {
      const a = (i / 3) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * b.r * 0.8, Math.sin(a) * b.r * 0.8);
      ctx.stroke();
    }
    ctx.fillStyle = '#e8f2ff';
    ctx.beginPath();
    ctx.arc(0, 0, 5, 0, Math.PI * 2);
    ctx.fill();
  } else if (b.material === 'rubber') {
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, b.r * 0.62, 0.4, 2.4);
    ctx.stroke();
  } else if (b.gold) {
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = `bold ${Math.round(b.r)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('★', 0, 1);
  }
}

function drawBox(ctx, b, col) {
  const hw = b.w / 2;
  const hh = b.h / 2;
  const grad = ctx.createLinearGradient(0, -hh, 0, hh);
  grad.addColorStop(0, col.light);
  grad.addColorStop(0.5, col.base);
  grad.addColorStop(1, col.dark);
  ctx.fillStyle = grad;
  ctx.fillRect(-hw, -hh, b.w, b.h);
  ctx.strokeStyle = 'rgba(0,0,0,0.4)';
  ctx.lineWidth = 2;
  ctx.strokeRect(-hw, -hh, b.w, b.h);

  if (b.material === 'wood') {
    // Grain lines and a cross brace on crates.
    ctx.strokeStyle = 'rgba(90,55,20,0.45)';
    ctx.lineWidth = 1.5;
    const rows = Math.max(1, Math.floor(b.h / 14));
    for (let i = 1; i <= rows; i += 1) {
      const y = -hh + (b.h / (rows + 1)) * i;
      ctx.beginPath();
      ctx.moveTo(-hw + 3, y);
      ctx.bezierCurveTo(-hw / 2, y + 2, hw / 2, y - 2, hw - 3, y);
      ctx.stroke();
    }
    if (Math.abs(b.w - b.h) < 6 && b.w > 30) {
      ctx.strokeStyle = 'rgba(90,55,20,0.6)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-hw + 4, -hh + 4);
      ctx.lineTo(hw - 4, hh - 4);
      ctx.moveTo(hw - 4, -hh + 4);
      ctx.lineTo(-hw + 4, hh - 4);
      ctx.stroke();
    }
  } else if (b.material === 'metal' || b.material === 'stone') {
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    const inset = 7;
    for (const [x, y] of [[-hw + inset, -hh + inset], [hw - inset, -hh + inset], [-hw + inset, hh - inset], [hw - inset, hh - inset]]) {
      ctx.beginPath();
      ctx.arc(x, y, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (b.material === 'barrel') {
    ctx.fillStyle = '#f2c230';
    ctx.fillRect(-hw, -hh + 6, b.w, 7);
    ctx.fillRect(-hw, hh - 13, b.w, 7);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('✸', 0, 0);
  }
  if (b.domino) {
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.arc(0, -hh + 12, 3, 0, Math.PI * 2);
    ctx.arc(0, hh - 12, 3, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawParticles(ctx, world) {
  for (const p of world.particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawGrabLine(ctx, world) {
  const b = world.grab.body;
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 2;
  ctx.setLineDash([5, 5]);
  ctx.beginPath();
  ctx.moveTo(b.x, b.y);
  ctx.lineTo(world.grab.x, world.grab.y);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(world.grab.x, world.grab.y, 4, 0, Math.PI * 2);
  ctx.fill();
}

function drawHud(ctx, world, ui) {
  // Top strip: name, body count, gravity, challenge state.
  ctx.fillStyle = 'rgba(10,20,36,0.72)';
  ctx.fillRect(0, 0, VIEW.width, 44);
  ctx.fillStyle = '#e8f2ff';
  ctx.font = 'bold 19px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('TUMBLELAB — physics sandbox', 18, 23);
  ctx.font = '14px system-ui, sans-serif';
  ctx.textAlign = 'right';
  const dyn = world.bodies.filter((b) => !b.static).length;
  ctx.fillText(`bodies ${dyn}   ·   gravity ${ui.gravityName}   ·   tool ${ui.toolLabel}${ui.paused ? '   ·   PAUSED' : ''}`, VIEW.width - 18, 23);
  ctx.textAlign = 'left';

  if (world.messageTimer > 0 && world.message) {
    ctx.fillStyle = world.challengeState === 'won' ? 'rgba(30,110,60,0.85)' : 'rgba(20,40,70,0.85)';
    const w = Math.min(VIEW.width - 200, 24 + world.message.length * 8.2);
    ctx.fillRect((VIEW.width - w) / 2, 56, w, 34);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(world.message, VIEW.width / 2, 74);
    ctx.textAlign = 'left';
  }
}

export function burst(world, x, y, colors, count, speed) {
  for (let i = 0; i < count; i += 1) {
    const a = Math.random() * Math.PI * 2;
    const v = (0.3 + Math.random() * 0.7) * speed;
    world.particles.push({
      x, y,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v - speed * 0.3,
      life: 0.5 + Math.random() * 0.7,
      maxLife: 1.2,
      size: 2 + Math.random() * 4,
      color: colors[Math.floor(Math.random() * colors.length)],
    });
  }
}

export function stepParticles(world, dt) {
  for (const p of world.particles) {
    p.life -= dt;
    p.vy += world.gravity * 0.35 * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }
  world.particles = world.particles.filter((p) => p.life > 0);
  if (world.shake > 0) world.shake = Math.max(0, world.shake - dt * 2.2);
  if (world.messageTimer > 0) world.messageTimer -= dt;
}
