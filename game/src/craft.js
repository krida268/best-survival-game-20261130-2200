// craft.js — building in Ember Hollow: a campfire to hold back the night,
// a lean-to shelter to rest under, and a pine torch to carry the light.
// Every recipe spends what gathering earned, so the player chooses what a
// resource is for: warmth, safety, or light.

export const RECIPES = {
  campfire: {
    name: 'Campfire', cost: { wood: 5, stone: 3 },
    hint: 'Firelight holds the hollow wolves back and warms Pip.',
    key: '1',
  },
  shelter: {
    name: 'Lean-to shelter', cost: { wood: 8, fibre: 4 },
    hint: 'A roof of pine and fibre. Resting near it mends Pip.',
    key: '2',
  },
  torch: {
    name: 'Pine torch', cost: { wood: 2, fibre: 1 },
    hint: 'Carry light into the dark. One torch, held aloft.',
    key: '3',
  },
};

/** Whether the player can afford a recipe right now. */
export function canAfford(player, kind) {
  const cost = RECIPES[kind].cost;
  return Object.entries(cost).every(([k, v]) => player.inv[k] >= v);
}

export function costText(kind) {
  return Object.entries(RECIPES[kind].cost).map(([k, v]) => `${v} ${k}`).join(' + ');
}

/**
 * Spend the cost and raise the building beside Pip. Campfires and shelters
 * stand in the world; a torch is carried (one at a time) and lights Pip's
 * way. Returns a message for the log, or an error message.
 */
export function build(game, kind) {
  const player = game.player;
  const recipe = RECIPES[kind];
  if (!recipe) return { ok: false, message: 'Nothing to build.' };
  if (!canAfford(player, kind)) {
    return { ok: false, message: `Need ${costText(kind)} for a ${recipe.name}.` };
  }
  for (const [k, v] of Object.entries(recipe.cost)) player.inv[k] -= v;
  if (kind === 'torch') {
    player.torches = 1;
    return { ok: true, message: 'Pip lights a pine torch. The dark steps back.' };
  }
  const angle = Math.random() * Math.PI * 2;
  const structure = {
    kind,
    x: player.x + Math.cos(angle) * 70,
    y: player.y + Math.sin(angle) * 70,
    builtAt: game.dayTime,
  };
  game.structures.push(structure);
  return { ok: true, message: `Built a ${recipe.name.toLowerCase()}! ${recipe.hint}` };
}

/** A campfire's light radius; it flickers, so the radius breathes a little. */
export function campfireLight(structure, now) {
  return 215 + Math.sin(now * 3.1 + structure.x) * 14;
}
