// gather.js — gathering in Ember Hollow: chop pines and oaks for wood,
// crack boulders for stone, pick berry bushes for emberberries and fibre.
// A node takes a few hits, yields on every hit, then rests and regrows.

export const GATHER_RANGE = 92;

const YIELDS = {
  tree: { wood: 2 },
  rock: { stone: 2 },
  bush: { berry: 2, fibre: 1 },
};

const NODE_NAMES = { tree: 'pine', rock: 'boulder', bush: 'berry bush' };

/** The nearest living node within reach of the player, or null. */
export function nearestNode(game) {
  const p = game.player;
  let best = null, bestD = GATHER_RANGE;
  for (const node of game.nodes) {
    if (node.hp <= 0) continue;
    const d = Math.hypot(node.x - p.x, node.y - p.y);
    if (d < bestD) { best = node; bestD = d; }
  }
  return best;
}

/**
 * One hit on the nearest node. Returns the yield and a message, or null
 * when nothing is in reach. A depleted node regrows after a minute.
 */
export function gatherHit(game) {
  const node = nearestNode(game);
  if (!node) return null;
  node.hp -= 1;
  const yield_ = { ...YIELDS[node.kind] };
  for (const [k, v] of Object.entries(yield_)) game.player.inv[k] += v;
  game.player.swingT = 0.28;
  game.player.swingCooldown = 0.45;
  let message;
  if (node.hp <= 0) {
    node.regrowAt = game.dayTime + 60;
    message = `The ${NODE_NAMES[node.kind]} is spent — it will regrow.`;
  } else {
    message = `+${yieldText(yield_)} from the ${NODE_NAMES[node.kind]} (${node.hp}/${node.maxHp} left)`;
  }
  return { node, yield: yield_, message };
}

export function yieldText(yield_) {
  return Object.entries(yield_).map(([k, v]) => `${v} ${k}`).join(', ');
}

/** Bring spent nodes back after their rest. */
export function regrowNodes(game) {
  for (const node of game.nodes) {
    if (node.hp <= 0 && node.regrowAt !== undefined && game.dayTime >= node.regrowAt) {
      node.hp = node.maxHp;
      node.regrowAt = undefined;
    }
  }
}
