// player.js — Pip, the forager of Ember Hollow: movement, hunger, health,
// eating and swinging a walking stick. Pip starts at the clearing's centre.

import { WORLD_W, WORLD_H, solidRadius } from './world.js';

export function createPlayer() {
  return {
    name: 'Pip',
    x: WORLD_W / 2, y: WORLD_H / 2, r: 16,
    vx: 0, vy: 0, speed: 215,
    facing: 1, // 1 = right, -1 = left
    moving: false, walkPhase: 0,
    hp: 100, maxHp: 100,
    hunger: 100, maxHunger: 100,
    inv: { wood: 0, stone: 0, berry: 0, fibre: 0 },
    torches: 0,
    swingT: 0, swingCooldown: 0,
    hurtT: 0, eatCooldown: 0,
    daysSurvived: 0,
  };
}

/** Move with WASD/arrows, pushed out of trees and boulders and the edge. */
export function updatePlayer(player, input, world, dt) {
  let dx = 0, dy = 0;
  if (input.left) dx -= 1;
  if (input.right) dx += 1;
  if (input.up) dy -= 1;
  if (input.down) dy += 1;
  const len = Math.hypot(dx, dy);
  player.moving = len > 0;
  if (len > 0) {
    dx /= len; dy /= len;
    if (dx !== 0) player.facing = dx > 0 ? 1 : -1;
    player.walkPhase += dt * 11;
  }
  const step = player.speed * dt;
  player.x = clamp(player.x + dx * step, 40, WORLD_W - 40);
  player.y = clamp(player.y + dy * step, 40, WORLD_H - 40);
  for (const node of world.nodes) {
    const solid = solidRadius(node);
    if (solid <= 0 || node.hp <= 0) continue;
    const ox = player.x - node.x, oy = player.y - node.y;
    const d = Math.hypot(ox, oy), min = solid + player.r - 4;
    if (d > 0 && d < min) {
      player.x = node.x + (ox / d) * min;
      player.y = node.y + (oy / d) * min;
    }
  }
  if (player.swingT > 0) player.swingT -= dt;
  if (player.swingCooldown > 0) player.swingCooldown -= dt;
  if (player.hurtT > 0) player.hurtT -= dt;
  if (player.eatCooldown > 0) player.eatCooldown -= dt;
}

/**
 * Hunger falls all day; faster at night and in the rain, slower beside a
 * campfire. An empty belly eats health instead. Returns a note when the
 * player starves, for the message log.
 */
export function drainNeeds(player, game, dt) {
  const nearFire = game.structures.some(
    (s) => s.kind === 'campfire' && Math.hypot(s.x - player.x, s.y - player.y) < 260,
  );
  const nearShelter = game.structures.some(
    (s) => s.kind === 'shelter' && Math.hypot(s.x - player.x, s.y - player.y) < 200,
  );
  let rate = 100 / 260; // a full belly lasts about 260 seconds
  if (game.hour >= 18.5 || game.hour < 5.5) rate *= 1.35;
  if (game.raining) rate *= 1.2;
  if (nearFire) rate *= 0.55;
  player.hunger = Math.max(0, player.hunger - rate * dt);
  if (player.hunger <= 0) {
    player.hp = Math.max(0, player.hp - 2.2 * dt);
    return 'starving';
  }
  // Warmth and shelter slowly mend Pip.
  if (nearFire && player.hp < player.maxHp) player.hp = Math.min(player.maxHp, player.hp + 1.2 * dt);
  else if (nearShelter && player.hp < player.maxHp) player.hp = Math.min(player.maxHp, player.hp + 0.5 * dt);
  return null;
}

/** Eat one emberberry: +26 hunger, +4 health. Returns false with no berry. */
export function eatBerry(player) {
  if (player.inv.berry <= 0 || player.eatCooldown > 0) return false;
  player.inv.berry -= 1;
  player.hunger = Math.min(player.maxHunger, player.hunger + 26);
  player.hp = Math.min(player.maxHp, player.hp + 4);
  player.eatCooldown = 0.6;
  return true;
}

/** Start a stick swing; the swing itself is resolved by threat.js. */
export function startSwing(player) {
  if (player.swingCooldown > 0) return false;
  player.swingT = 0.28;
  player.swingCooldown = 0.45;
  return true;
}

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}
