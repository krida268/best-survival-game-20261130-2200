// render.js — drawing Ember Hollow: the clearing, the pond, the pines,
// the campfire's glow, the wolves, Pip, the rain, the night itself, and a
// HUD drawn in the same wood-and-ember art as the world.

import { daylight, phaseName, clockText } from './daynight.js';
import { campfireLight } from './craft.js';
import { nearestNode } from './gather.js';
import { WORLD_W, WORLD_H } from './world.js';

const W = 1280, H = 720;

function bar(ctx, x, y, w, h, frac, fill, label, text) {
  ctx.save();
  ctx.fillStyle = 'rgba(12,18,10,0.78)';
  roundRect(ctx, x - 2, y - 2, w + 4, h + 4, 7);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  roundRect(ctx, x, y, w, h, 5);
  ctx.fill();
  ctx.fillStyle = fill;
  if (frac > 0.01) {
    roundRect(ctx, x, y, Math.max(8, w * frac), h, 5);
    ctx.fill();
  }
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 15px "Trebuchet MS", Verdana, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + 8, y + h / 2 + 0.5);
  ctx.textAlign = 'right';
  ctx.fillText(text, x + w - 8, y + h / 2 + 0.5);
  ctx.restore();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h) {
  ctx.save();
  ctx.fillStyle = 'rgba(12,18,10,0.72)';
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(242,193,78,0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();
}

/** The whole frame: world, light, weather, HUD, and any screen over it. */
export function render(game) {
  const ctx = game.ctx;
  const cam = game.camera;
  const light = daylight(game.hour);
  ctx.clearRect(0, 0, W, H);

  drawGround(ctx, game, cam, light);
  drawPond(ctx, game, cam, light);
  drawDecor(ctx, game, cam, light);
  drawNodes(ctx, game, cam, light);
  drawStructures(ctx, game, cam, light);
  drawWolves(ctx, game, cam, light);
  drawPlayer(ctx, game, cam, light);
  drawLighting(ctx, game, light);
  if (game.raining) drawRain(ctx, game);
  drawHud(ctx, game, light);
  if (game.state === 'title') drawTitle(ctx, game);
  else if (game.state === 'over') drawGameOver(ctx, game);
  drawMessages(ctx, game);
}

function groundColor(light) {
  // The grass warms by day and cools to blue-green by night.
  const r = Math.round(58 + light * 42);
  const g = Math.round(86 + light * 62);
  const b = Math.round(52 + light * 18);
  return `rgb(${r},${g},${b})`;
}

function drawGround(ctx, game, cam, light) {
  ctx.fillStyle = groundColor(light);
  ctx.fillRect(0, 0, W, H);
  // Soft mottled patches so the grass is never flat.
  ctx.save();
  ctx.translate(-cam.x, -cam.y);
  for (let i = 0; i < 90; i++) {
    const px = ((i * 379) % WORLD_W) - 40;
    const py = ((i * 211) % WORLD_H) - 40;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,220,0.05)';
    ctx.beginPath();
    ctx.ellipse(px, py, 120 + (i % 5) * 22, 70 + (i % 3) * 18, i, 0, Math.PI * 2);
    ctx.fill();
  }
  // The world's edge: a ring of dark old forest.
  ctx.strokeStyle = 'rgba(16,32,18,0.9)';
  ctx.lineWidth = 46;
  ctx.strokeRect(23, 23, WORLD_W - 46, WORLD_H - 46);
  ctx.restore();
}

function drawPond(ctx, game, cam, light) {
  const { pond } = game.world;
  const sx = pond.x - cam.x, sy = pond.y - cam.y;
  if (sx < -pond.rx - 40 || sx > W + pond.rx + 40 || sy < -pond.ry - 40 || sy > H + pond.ry + 40) return;
  ctx.save();
  ctx.translate(sx, sy);
  const grad = ctx.createRadialGradient(0, 0, 10, 0, 0, pond.rx);
  const sky = light > 0.5 ? '#7fb8d8' : '#2c4a66';
  grad.addColorStop(0, sky);
  grad.addColorStop(1, light > 0.5 ? '#3f7d9e' : '#16283c');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(0, 0, pond.rx, pond.ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(220,240,220,0.5)';
  ctx.lineWidth = 3;
  ctx.stroke();
  // Ripples.
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 3; i++) {
    // The modulo is wrapped so a (virtual-time) clock that steps backwards
    // can never hand ellipse() a negative radius and kill the frame.
    const t = (((game.dayTime * 0.25 + i / 3) % 1) + 1) % 1;
    ctx.beginPath();
    ctx.ellipse(0, 0, Math.max(1, pond.rx * t * 0.8), Math.max(1, pond.ry * t * 0.8), 0, 0, Math.PI * 2);
    ctx.globalAlpha = 0.35 * (1 - t);
    ctx.stroke();
  }
  ctx.restore();
}

function drawDecor(ctx, game, cam, light) {
  ctx.save();
  ctx.translate(-cam.x, -cam.y);
  const night = light < 0.35;
  for (const g of game.world.grass) {
    if (!onScreen(g, cam)) continue;
    const sway = Math.sin(game.dayTime * 1.4 + g.sway) * 3;
    ctx.strokeStyle = night ? '#2c4a2c' : '#4d7a35';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(g.x, g.y);
    ctx.quadraticCurveTo(g.x + sway, g.y - 12 * g.tall, g.x + sway * 1.6, g.y - 18 * g.tall);
    ctx.stroke();
  }
  for (const f of game.world.flowers) {
    if (!onScreen(f, cam)) continue;
    ctx.fillStyle = f.color;
    ctx.beginPath();
    ctx.arc(f.x, f.y, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f2c14e';
    ctx.beginPath();
    ctx.arc(f.x, f.y, 1.6, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const m of game.world.mushrooms) {
    if (!onScreen(m, cam)) continue;
    ctx.fillStyle = '#e8ddc0';
    ctx.fillRect(m.x - 2, m.y - 4, 4, 8);
    ctx.fillStyle = '#c94f43';
    ctx.beginPath();
    ctx.arc(m.x, m.y - 4, 7 * m.size, Math.PI, 0);
    ctx.fill();
  }
  ctx.restore();
}

function onScreen(p, cam) {
  return p.x > cam.x - 60 && p.x < cam.x + W + 60 && p.y > cam.y - 60 && p.y < cam.y + H + 60;
}

function drawNodes(ctx, game, cam, light) {
  ctx.save();
  ctx.translate(-cam.x, -cam.y);
  const sorted = [...game.nodes].sort((a, b) => a.y - b.y);
  for (const node of sorted) {
    if (!onScreen(node, cam)) continue;
    if (node.kind === 'tree') drawTree(ctx, node, game, light);
    else if (node.kind === 'rock') drawRock(ctx, node, game, light);
    else drawBush(ctx, node, game, light);
    if (node.hp < node.maxHp && node.hp > 0) {
      // A small wear mark above a half-gathered node.
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(node.x - 16, node.y - 62 * node.size, 32, 5);
      ctx.fillStyle = '#f2c14e';
      ctx.fillRect(node.x - 16, node.y - 62 * node.size, 32 * (node.hp / node.maxHp), 5);
    }
  }
  ctx.restore();
}

function drawTree(ctx, node, game, light) {
  const s = node.size;
  const sway = Math.sin(game.dayTime * 0.9 + node.sway) * 2.5;
  ctx.fillStyle = '#5a3d24';
  ctx.fillRect(node.x - 5 * s, node.y - 26 * s, 10 * s, 30 * s);
  const green = node.pine ? (light > 0.5 ? '#2e6b34' : '#1c4526') : (light > 0.5 ? '#3f7d33' : '#244d24');
  ctx.fillStyle = green;
  if (node.pine) {
    for (let i = 0; i < 3; i++) {
      const w = (44 - i * 11) * s;
      const y = node.y - (26 + i * 22) * s;
      ctx.beginPath();
      ctx.moveTo(node.x + sway - w / 2, y + 18 * s);
      ctx.lineTo(node.x + sway, y - 16 * s);
      ctx.lineTo(node.x + sway + w / 2, y + 18 * s);
      ctx.closePath();
      ctx.fill();
    }
  } else {
    ctx.beginPath();
    ctx.arc(node.x + sway, node.y - 52 * s, 30 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(node.x + sway - 20 * s, node.y - 38 * s, 20 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(node.x + sway + 20 * s, node.y - 38 * s, 20 * s, 0, Math.PI * 2);
    ctx.fill();
  }
  if (node.hp <= 0) {
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.arc(node.x, node.y - 30 * s, 26 * s, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawRock(ctx, node, game, light) {
  const s = node.size;
  ctx.fillStyle = light > 0.5 ? '#8d8d94' : '#565660';
  ctx.beginPath();
  ctx.moveTo(node.x - 26 * s, node.y + 8);
  ctx.lineTo(node.x - 16 * s, node.y - 20 * s);
  ctx.lineTo(node.x + 8 * s, node.y - 26 * s);
  ctx.lineTo(node.x + 26 * s, node.y - 6);
  ctx.lineTo(node.x + 20 * s, node.y + 10);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.beginPath();
  ctx.moveTo(node.x - 16 * s, node.y - 20 * s);
  ctx.lineTo(node.x + 8 * s, node.y - 26 * s);
  ctx.lineTo(node.x + 2 * s, node.y - 8);
  ctx.closePath();
  ctx.fill();
  if (node.hp <= 0) {
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(node.x, node.y, 22 * s, 10 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawBush(ctx, node, game, light) {
  const s = node.size;
  ctx.fillStyle = light > 0.5 ? '#2f6b2a' : '#1c4420';
  ctx.beginPath();
  ctx.arc(node.x, node.y - 10 * s, 22 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(node.x - 16 * s, node.y - 4 * s, 14 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(node.x + 16 * s, node.y - 4 * s, 14 * s, 0, Math.PI * 2);
  ctx.fill();
  if (node.hp > 0) {
    ctx.fillStyle = '#e84a5f';
    const spots = [[-8, -18], [6, -22], [12, -10], [-14, -8], [0, -6]];
    for (const [ox, oy] of spots) {
      ctx.beginPath();
      ctx.arc(node.x + ox * s, node.y + oy * s, 4.2 * s, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawStructures(ctx, game, cam, light) {
  ctx.save();
  ctx.translate(-cam.x, -cam.y);
  for (const s of game.structures) {
    if (s.kind === 'campfire') drawCampfire(ctx, s, game, light);
    else drawShelter(ctx, s, game, light);
  }
  ctx.restore();
}

function drawCampfire(ctx, s, game, light) {
  const flick = Math.sin(game.dayTime * 7 + s.x) * 3 + Math.sin(game.dayTime * 13) * 2;
  ctx.strokeStyle = '#6b4a26';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(s.x - 16, s.y + 8);
  ctx.lineTo(s.x + 16, s.y - 8);
  ctx.moveTo(s.x + 16, s.y + 8);
  ctx.lineTo(s.x - 16, s.y - 8);
  ctx.stroke();
  ctx.fillStyle = '#5a5a5e';
  ctx.beginPath();
  ctx.ellipse(s.x, s.y + 6, 24, 9, 0, 0, Math.PI * 2);
  ctx.fill();
  const flameH = 34 + flick;
  ctx.fillStyle = '#e8702a';
  ctx.beginPath();
  ctx.moveTo(s.x - 12, s.y);
  ctx.quadraticCurveTo(s.x - 14, s.y - flameH * 0.7, s.x, s.y - flameH);
  ctx.quadraticCurveTo(s.x + 14, s.y - flameH * 0.7, s.x + 12, s.y);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#f2c14e';
  ctx.beginPath();
  ctx.moveTo(s.x - 6, s.y);
  ctx.quadraticCurveTo(s.x - 7, s.y - flameH * 0.45, s.x, s.y - flameH * 0.62);
  ctx.quadraticCurveTo(s.x + 7, s.y - flameH * 0.45, s.x + 6, s.y);
  ctx.closePath();
  ctx.fill();
  // Embers rising.
  ctx.fillStyle = 'rgba(242,150,60,0.8)';
  for (let i = 0; i < 3; i++) {
    const t = (game.dayTime * 0.7 + i / 3) % 1;
    ctx.beginPath();
    ctx.arc(s.x + Math.sin(i * 9 + game.dayTime) * 8, s.y - t * 55, 2.2, 0, Math.PI * 2);
    ctx.globalAlpha = 0.8 * (1 - t);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawShelter(ctx, s, game, light) {
  ctx.fillStyle = '#7a5a30';
  ctx.beginPath();
  ctx.moveTo(s.x - 46, s.y + 14);
  ctx.lineTo(s.x - 34, s.y - 34);
  ctx.lineTo(s.x + 34, s.y - 34);
  ctx.lineTo(s.x + 46, s.y + 14);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#4a3418';
  ctx.lineWidth = 3;
  for (let i = -2; i <= 2; i++) {
    ctx.beginPath();
    ctx.moveTo(s.x + i * 16, s.y - 34 + Math.abs(i) * 9);
    ctx.lineTo(s.x + i * 16, s.y + 14);
    ctx.stroke();
  }
  ctx.fillStyle = '#2c1f10';
  ctx.beginPath();
  ctx.moveTo(s.x - 16, s.y + 14);
  ctx.lineTo(s.x, s.y - 18);
  ctx.lineTo(s.x + 16, s.y + 14);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = light > 0.5 ? '#3f7d33' : '#244d24';
  ctx.beginPath();
  ctx.moveTo(s.x - 50, s.y - 30);
  ctx.lineTo(s.x, s.y - 52);
  ctx.lineTo(s.x + 50, s.y - 30);
  ctx.closePath();
  ctx.fill();
}

function drawWolves(ctx, game, cam, light) {
  ctx.save();
  ctx.translate(-cam.x, -cam.y);
  for (const wolf of game.wolves) {
    if (!onScreen(wolf, cam)) continue;
    const dir = wolf.x < game.player.x ? 1 : -1;
    const bob = Math.sin(game.dayTime * 8 + wolf.seed) * 2;
    ctx.fillStyle = wolf.hurtT > 0 ? '#b8b8c0' : '#6e6e78';
    // Body, head, ears, tail, legs.
    ctx.beginPath();
    ctx.ellipse(wolf.x, wolf.y + bob, 26, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(wolf.x + dir * 26, wolf.y - 6 + bob, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(wolf.x + dir * 20, wolf.y - 16 + bob);
    ctx.lineTo(wolf.x + dir * 24, wolf.y - 26 + bob);
    ctx.lineTo(wolf.x + dir * 30, wolf.y - 15 + bob);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(wolf.x - dir * 24, wolf.y + bob);
    ctx.quadraticCurveTo(wolf.x - dir * 40, wolf.y - 8 + bob, wolf.x - dir * 34, wolf.y - 18 + bob);
    ctx.lineWidth = 6;
    ctx.strokeStyle = wolf.hurtT > 0 ? '#b8b8c0' : '#6e6e78';
    ctx.stroke();
    // Snout and glowing eyes — the threat reads even in the dark.
    ctx.fillStyle = '#55555e';
    ctx.beginPath();
    ctx.ellipse(wolf.x + dir * 36, wolf.y - 4 + bob, 8, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = wolf.state === 'circle' ? '#f2c14e' : '#ff5a3c';
    ctx.beginPath();
    ctx.arc(wolf.x + dir * 28, wolf.y - 9 + bob, 2.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(wolf.x + dir * 22, wolf.y - 9 + bob, 2.2, 0, Math.PI * 2);
    ctx.fill();
    if (wolf.hp < wolf.maxHp) {
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(wolf.x - 16, wolf.y - 34, 32, 4);
      ctx.fillStyle = '#ff5a3c';
      ctx.fillRect(wolf.x - 16, wolf.y - 34, 32 * (wolf.hp / wolf.maxHp), 4);
    }
  }
  ctx.restore();
}

function drawPlayer(ctx, game, cam, light) {
  const p = game.player;
  ctx.save();
  ctx.translate(p.x - cam.x, p.y - cam.y);
  const bob = p.moving ? Math.abs(Math.sin(p.walkPhase)) * 3 : Math.sin(game.dayTime * 2) * 1;
  if (p.hurtT > 0 && Math.floor(game.dayTime * 16) % 2 === 0) ctx.globalAlpha = 0.45;
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(0, 14, 16, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  // Legs.
  ctx.strokeStyle = '#4a3421';
  ctx.lineWidth = 6;
  const legSwing = p.moving ? Math.sin(p.walkPhase) * 7 : 0;
  ctx.beginPath();
  ctx.moveTo(-4, 2);
  ctx.lineTo(-4 + legSwing, 14);
  ctx.moveTo(4, 2);
  ctx.lineTo(4 - legSwing, 14);
  ctx.stroke();
  // Tunic and hood — Pip the forager, in moss green and ember orange.
  ctx.fillStyle = '#4d7a35';
  roundRect(ctx, -13, -14 - bob, 26, 22, 8);
  ctx.fill();
  ctx.fillStyle = '#f2c14e';
  ctx.fillRect(-13, -2 - bob, 26, 4);
  // Backpack.
  ctx.fillStyle = '#8a6a3a';
  roundRect(ctx, p.facing === 1 ? -18 : 6, -12 - bob, 12, 16, 4);
  ctx.fill();
  // Hood and face.
  ctx.fillStyle = '#3c6128';
  ctx.beginPath();
  ctx.arc(0, -22 - bob, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e8c39a';
  ctx.beginPath();
  ctx.arc(p.facing * 4, -21 - bob, 7.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2c1f10';
  ctx.beginPath();
  ctx.arc(p.facing * 7, -22 - bob, 1.8, 0, Math.PI * 2);
  ctx.fill();
  // Walking stick, swung when gathering or fighting.
  const swing = p.swingT > 0 ? Math.sin((0.28 - p.swingT) / 0.28 * Math.PI) * -1.2 : 0;
  ctx.save();
  ctx.translate(p.facing * 12, -6 - bob);
  ctx.rotate(p.facing * 0.5 + swing * p.facing);
  ctx.strokeStyle = '#6b4a26';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(0, 12);
  ctx.lineTo(0, -18);
  ctx.stroke();
  ctx.restore();
  // Torch glow in hand when carried.
  if (p.torches > 0) {
    ctx.fillStyle = '#f2c14e';
    ctx.beginPath();
    ctx.arc(p.facing * 16, -30 - bob, 4 + Math.sin(game.dayTime * 9) * 1, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawLighting(ctx, game, light) {
  // Night falls as a blue veil; lights are cut out of it. The veil lives on
  // its own layer: punching a hole with destination-out must erase only the
  // veil, never the world drawn beneath it.
  const darkness = Math.max(0, 0.82 - light * 0.82);
  if (darkness <= 0.01) return;
  if (!game.lightCanvas) {
    game.lightCanvas = document.createElement('canvas');
    game.lightCanvas.width = W;
    game.lightCanvas.height = H;
  }
  const lc = game.lightCanvas.getContext('2d');
  lc.clearRect(0, 0, W, H);
  lc.globalCompositeOperation = 'source-over';
  lc.fillStyle = `rgba(8,14,38,${darkness.toFixed(3)})`;
  lc.fillRect(0, 0, W, H);
  lc.globalCompositeOperation = 'destination-out';
  const cam = game.camera;
  const holes = [];
  holes.push([game.player.x - cam.x, game.player.y - cam.y, game.player.torches > 0 ? 190 : 130]);
  for (const s of game.structures) {
    if (s.kind === 'campfire') holes.push([s.x - cam.x, s.y - cam.y, campfireLight(s, game.dayTime)]);
  }
  for (const [x, y, r] of holes) {
    const grad = lc.createRadialGradient(x, y, r * 0.25, x, y, r);
    grad.addColorStop(0, 'rgba(0,0,0,1)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    lc.fillStyle = grad;
    lc.beginPath();
    lc.arc(x, y, r, 0, Math.PI * 2);
    lc.fill();
  }
  ctx.save();
  ctx.drawImage(game.lightCanvas, 0, 0);
  ctx.restore();
  // Warm tint around the fires, drawn back over the dark.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const cam2 = game.camera;
  for (const s of game.structures) {
    if (s.kind !== 'campfire') continue;
    const x = s.x - cam2.x, y = s.y - cam2.y;
    const r = campfireLight(s, game.dayTime) * 0.9;
    const grad = ctx.createRadialGradient(x, y, 4, x, y, r);
    grad.addColorStop(0, 'rgba(242,150,60,0.20)');
    grad.addColorStop(1, 'rgba(242,150,60,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawRain(ctx, game) {
  ctx.save();
  ctx.strokeStyle = 'rgba(190,210,235,0.4)';
  ctx.lineWidth = 1.5;
  const strength = game.rainStrength || 0.7;
  const n = Math.floor(90 * strength);
  for (let i = 0; i < n; i++) {
    const x = ((i * 137 + game.dayTime * 420) % (W + 60)) - 30;
    const y = ((i * 251 + game.dayTime * 900) % (H + 60)) - 30;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - 6, y + 18);
    ctx.stroke();
  }
  ctx.restore();
}

function drawHud(ctx, game, light) {
  const p = game.player;
  // Top-left: health and hunger, big and numbered.
  panel(ctx, 16, 14, 300, 96);
  bar(ctx, 28, 26, 276, 22, p.hp / p.maxHp, p.hp < 30 ? '#e84a3c' : '#58c96b', '♥ HEALTH', `${Math.ceil(p.hp)}`);
  bar(ctx, 28, 56, 276, 22, p.hunger / p.maxHunger, p.hunger < 30 ? '#e8a13c' : '#f2c14e', 'HUNGER', `${Math.ceil(p.hunger)}`);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 15px "Trebuchet MS", Verdana, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`Pip · Day ${game.day}`, 28, 98);

  // Top-centre: clock, phase, weather.
  panel(ctx, W / 2 - 150, 14, 300, 52);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 20px "Trebuchet MS", Verdana, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(clockText(game), W / 2, 34);
  ctx.font = '15px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillStyle = '#f2c14e';
  const weather = game.raining ? ' · 🌧 Rain' : light > 0.6 ? ' · ☀ Clear' : ' · 🌙 Dark';
  ctx.fillText(`${phaseName(game.hour)}${weather}`, W / 2, 56);

  // Top-right: inventory slots.
  drawInventory(ctx, game);

  // Bottom-left: what Pip can do right now.
  const node = nearestNode(game);
  const hints = [];
  if (node) hints.push(`[E] Gather ${node.kind === 'tree' ? 'wood' : node.kind === 'rock' ? 'stone' : 'berries'}`);
  hints.push('[1] Campfire  [2] Shelter  [3] Torch');
  hints.push('[Q] Eat berry  [Space] Swing stick');
  panel(ctx, 16, H - 88, 330, 74);
  ctx.fillStyle = '#e8e8d8';
  ctx.font = '15px "Trebuchet MS", Verdana, sans-serif';
  ctx.textAlign = 'left';
  hints.forEach((h, i) => ctx.fillText(h, 28, H - 64 + i * 22));

  // Bottom-right: score.
  panel(ctx, W - 216, H - 56, 200, 42);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 16px "Trebuchet MS", Verdana, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`Wolves driven off: ${game.wolvesSlain}`, W - 116, H - 30);

  // A gather prompt floats over the nearest node.
  if (node && game.state === 'playing') {
    const sx = node.x - game.camera.x, sy = node.y - game.camera.y;
    ctx.save();
    ctx.font = 'bold 16px "Trebuchet MS", Verdana, sans-serif';
    ctx.textAlign = 'center';
    const label = node.kind === 'tree' ? 'E — Chop wood' : node.kind === 'rock' ? 'E — Crack stone' : 'E — Pick berries';
    const tw = ctx.measureText(label).width + 20;
    ctx.fillStyle = 'rgba(12,18,10,0.8)';
    roundRect(ctx, sx - tw / 2, sy - 96, tw, 28, 8);
    ctx.fill();
    ctx.fillStyle = '#f2c14e';
    ctx.fillText(label, sx, sy - 76);
    ctx.restore();
  }
}

const INV_SLOTS = [
  { key: 'wood', label: 'Wood' },
  { key: 'stone', label: 'Stone' },
  { key: 'berry', label: 'Berry' },
  { key: 'fibre', label: 'Fibre' },
];

/** Inventory icons drawn with the canvas, never an emoji font: the icons
 * must read the same in every browser, headless or not. */
function drawInvIcon(ctx, key, cx, cy) {
  ctx.save();
  ctx.translate(cx, cy);
  if (key === 'wood') {
    ctx.fillStyle = '#8a5a28';
    roundRect(ctx, -13, -6, 26, 12, 6);
    ctx.fill();
    ctx.fillStyle = '#c99a5a';
    ctx.beginPath();
    ctx.arc(11, 0, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#8a5a28';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(11, 0, 3, 0, Math.PI * 2);
    ctx.stroke();
  } else if (key === 'stone') {
    ctx.fillStyle = '#9a9aa2';
    ctx.beginPath();
    ctx.moveTo(-11, 8);
    ctx.lineTo(-7, -9);
    ctx.lineTo(5, -11);
    ctx.lineTo(12, 2);
    ctx.lineTo(8, 9);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath();
    ctx.moveTo(-7, -9);
    ctx.lineTo(5, -11);
    ctx.lineTo(1, -2);
    ctx.closePath();
    ctx.fill();
  } else if (key === 'berry') {
    ctx.fillStyle = '#2f6b2a';
    ctx.beginPath();
    ctx.ellipse(0, -8, 7, 3.5, -0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e84a5f';
    for (const [ox, oy] of [[-7, 3], [6, 4], [0, 8]]) {
      ctx.beginPath();
      ctx.arc(ox, oy, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (key === 'fibre') {
    ctx.strokeStyle = '#58c96b';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    for (const [dx, lean] of [[-8, -4], [0, 0], [8, 4]]) {
      ctx.beginPath();
      ctx.moveTo(dx, 10);
      ctx.quadraticCurveTo(dx + lean, -2, dx + lean * 2, -10);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawInventory(ctx, game) {
  const p = game.player;
  const slotW = 62, gap = 8;
  const w = INV_SLOTS.length * slotW + (INV_SLOTS.length - 1) * gap + 20;
  const x0 = W - 16 - w, y0 = 14;
  panel(ctx, x0, y0, w, 86);
  ctx.textAlign = 'center';
  INV_SLOTS.forEach((slot, i) => {
    const x = x0 + 10 + i * (slotW + gap);
    const y = y0 + 8;
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    roundRect(ctx, x, y, slotW, 58, 8);
    ctx.fill();
    drawInvIcon(ctx, slot.key, x + slotW / 2, y + 26);
    ctx.font = 'bold 17px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillStyle = '#fff';
    ctx.fillText(String(p.inv[slot.key]), x + slotW / 2, y + 52);
    ctx.font = '11px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillStyle = '#cfd8c8';
    ctx.fillText(slot.label, x + slotW / 2, y + 76);
  });
  // Torch carried?
  if (p.torches > 0) {
    ctx.font = 'bold 14px "Trebuchet MS", Verdana, sans-serif';
    ctx.fillStyle = '#f2c14e';
    ctx.textAlign = 'right';
    ctx.fillText('🔥 Torch lit', x0 + w, y0 + 116);
  }
}

function drawMessages(ctx, game) {
  const now = game.dayTime;
  const lines = game.messages.filter((m) => now - m.at < 5);
  ctx.save();
  ctx.font = '15px "Trebuchet MS", Verdana, sans-serif';
  ctx.textAlign = 'left';
  lines.slice(-3).forEach((m, i) => {
    const alpha = Math.min(1, (5 - (now - m.at)) / 1.5);
    ctx.globalAlpha = alpha;
    const tw = ctx.measureText(m.text).width + 20;
    ctx.fillStyle = 'rgba(12,18,10,0.75)';
    roundRect(ctx, 16, H - 150 - i * 26, tw, 22, 8);
    ctx.fill();
    ctx.fillStyle = m.good ? '#a8e6a0' : '#f2c14e';
    ctx.fillText(m.text, 26, H - 134 - i * 26);
  });
  ctx.restore();
}

function drawTitle(ctx, game) {
  ctx.save();
  ctx.fillStyle = 'rgba(8,14,10,0.55)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f2c14e';
  ctx.font = 'bold 74px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillText('EMBER HOLLOW', W / 2, 200);
  ctx.fillStyle = '#fff';
  ctx.font = '24px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillText('A tiny survival game — gather by day, survive the wolves by night.', W / 2, 248);
  ctx.font = '19px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillStyle = '#d8e0cc';
  const lines = [
    'WASD / arrows — walk      E — gather wood, stone, berries',
    '1 — build a campfire (5 wood + 3 stone)      2 — build a shelter (8 wood + 4 fibre)',
    '3 — light a torch (2 wood + 1 fibre)      Q — eat an emberberry      Space / click — swing your stick',
    'Firelight holds the hollow wolves back. Hunger falls faster at night and in the rain.',
    '',
    'Click or press Enter to begin',
  ];
  lines.forEach((l, i) => ctx.fillText(l, W / 2, 320 + i * 30));
  ctx.restore();
}

function drawGameOver(ctx, game) {
  ctx.save();
  ctx.fillStyle = 'rgba(8,10,14,0.62)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#e84a3c';
  ctx.font = 'bold 64px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillText('THE HOLLOW KEEPS YOU', W / 2, 280);
  ctx.fillStyle = '#fff';
  ctx.font = '24px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillText(
    `Pip survived ${game.day} day${game.day === 1 ? '' : 's'} and drove off ${game.wolvesSlain} ${game.wolvesSlain === 1 ? 'wolf' : 'wolves'}.`,
    W / 2, 340,
  );
  ctx.fillStyle = '#d8e0cc';
  ctx.font = '20px "Trebuchet MS", Verdana, sans-serif';
  ctx.fillText('Press R or click to try again — the hollow is patient.', W / 2, 400);
  ctx.restore();
}
