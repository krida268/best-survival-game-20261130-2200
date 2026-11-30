// world.js — Ember Hollow's clearing: terrain, resource nodes and decor.
// Everything here is invented for this game: a pine clearing called Ember
// Hollow, ringed by old forest, with a still pond in its north-west corner.

export const WORLD_W = 2600;
export const WORLD_H = 1800;

/** A tiny seeded RNG so the clearing is the same every visit. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function scatter(rng, n, margin, avoid) {
  const out = [];
  let guard = 0;
  while (out.length < n && guard++ < n * 40) {
    const x = margin + rng() * (WORLD_W - margin * 2);
    const y = margin + rng() * (WORLD_H - margin * 2);
    if (avoid && avoid(x, y)) continue;
    if (out.some((p) => (p.x - x) ** 2 + (p.y - y) ** 2 < 90 * 90)) continue;
    out.push({ x, y });
  }
  return out;
}

/**
 * Build the clearing. Nodes are the things Pip can gather from: pine and
 * oak trees (wood), boulders (stone) and berry bushes (berries + fibre).
 * Decor (grass tufts, wildflowers, mushrooms) is drawn but not gathered.
 */
export function createWorld(seed = 20261130) {
  const rng = mulberry32(seed);
  const pond = { x: 420, y: 330, rx: 260, ry: 150 };
  const inPond = (x, y) => {
    const dx = (x - pond.x) / pond.rx, dy = (y - pond.y) / pond.ry;
    return dx * dx + dy * dy < 1.15;
  };
  const nearSpawn = (x, y) => (x - 1300) ** 2 + (y - 900) ** 2 < 220 * 220;

  const trees = scatter(rng, 96, 90, (x, y) => inPond(x, y) || nearSpawn(x, y)).map((p, i) => ({
    kind: 'tree', id: `tree-${i}`, x: p.x, y: p.y,
    pine: rng() < 0.55, size: 0.85 + rng() * 0.5,
    hp: 3, maxHp: 3, sway: rng() * Math.PI * 2,
  }));
  const rocks = scatter(rng, 42, 90, (x, y) => inPond(x, y) || nearSpawn(x, y)).map((p, i) => ({
    kind: 'rock', id: `rock-${i}`, x: p.x, y: p.y,
    size: 0.7 + rng() * 0.7, hp: 3, maxHp: 3,
  }));
  const bushes = scatter(rng, 30, 90, (x, y) => inPond(x, y) || nearSpawn(x, y)).map((p, i) => ({
    kind: 'bush', id: `bush-${i}`, x: p.x, y: p.y,
    size: 0.8 + rng() * 0.45, hp: 2, maxHp: 2,
  }));
  const grass = scatter(rng, 320, 40, inPond).map((p) => ({
    x: p.x, y: p.y, sway: rng() * Math.PI * 2, tall: 0.7 + rng() * 0.8,
  }));
  const flowers = scatter(rng, 90, 60, inPond).map((p) => ({
    x: p.x, y: p.y,
    color: ['#e86a8a', '#f2c14e', '#c9a7ff', '#ffffff'][Math.floor(rng() * 4)],
  }));
  const mushrooms = scatter(rng, 24, 120, inPond).map((p) => ({ x: p.x, y: p.y, size: 0.7 + rng() * 0.6 }));

  return {
    seed, pond, trees, rocks, bushes, grass, flowers, mushrooms,
    nodes: [...trees, ...rocks, ...bushes],
  };
}

/** The solid things the player cannot walk through (trees and boulders). */
export function solidRadius(node) {
  if (node.kind === 'tree') return 20 * node.size;
  if (node.kind === 'rock') return 24 * node.size;
  return 0;
}
