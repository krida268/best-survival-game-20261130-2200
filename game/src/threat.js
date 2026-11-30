// threat.js — the hollow wolves: grey shapes that slip out of the dark
// after dusk and hunt Pip. Firelight holds them at bay; a stick swing
// drives one off, and three solid hits send it yelping into the trees.

export const WOLF_BITE = 9;

export function createWolf(x, y, day) {
  return {
    x, y, r: 18,
    hp: 3, maxHp: 3,
    speed: 118 + Math.min(46, day * 7),
    biteCooldown: 0, hurtT: 0, howlT: 0,
    state: 'hunt', // 'hunt' | 'circle' | 'flee'
    seed: Math.random() * Math.PI * 2,
  };
}

/** How many wolves the night should hold: more each night Pip survives. */
export function wolvesWanted(day) {
  return Math.min(1 + day, 5);
}

/** Spawn a wolf just outside the camera's view, at a random bearing. */
export function spawnWolf(game) {
  const angle = Math.random() * Math.PI * 2;
  const dist = 760 + Math.random() * 160;
  const wolf = createWolf(
    game.player.x + Math.cos(angle) * dist,
    game.player.y + Math.sin(angle) * dist,
    game.day,
  );
  wolf.howlT = 0.4;
  game.wolves.push(wolf);
  return wolf;
}

function nearestFire(game, x, y) {
  let best = Infinity;
  for (const s of game.structures) {
    if (s.kind !== 'campfire') continue;
    best = Math.min(best, Math.hypot(s.x - x, s.y - y));
  }
  return best;
}

/**
 * Move every wolf: chase Pip, circle outside a campfire's glow, bite when
 * close, flee when hurt badly. Returns bite events for the log and sound.
 */
export function updateWolves(game, dt) {
  const p = game.player;
  const events = [];
  // The night keeps sending wolves until its number is met.
  if ((game.hour >= 18.5 || game.hour < 5.5) && game.wolves.length < wolvesWanted(game.day)) {
    game.spawnTimer -= dt;
    if (game.spawnTimer <= 0) {
      spawnWolf(game);
      game.spawnTimer = 6 + Math.random() * 6;
      events.push({ type: 'howl' });
    }
  }
  for (const wolf of game.wolves) {
    if (wolf.biteCooldown > 0) wolf.biteCooldown -= dt;
    if (wolf.hurtT > 0) wolf.hurtT -= dt;
    if (wolf.howlT > 0) wolf.howlT -= dt;
    const dx = p.x - wolf.x, dy = p.y - wolf.y;
    const d = Math.hypot(dx, dy) || 1;
    const fireDist = nearestFire(game, wolf.x, wolf.y);
    const repelled = fireDist < 210;
    if (wolf.hp <= 0) continue;
    if (wolf.state === 'flee') {
      wolf.x -= (dx / d) * wolf.speed * 1.4 * dt;
      wolf.y -= (dy / d) * wolf.speed * 1.4 * dt;
      // A wolf that runs clean off into the trees counts as driven off.
      if (d > 900) {
        wolf.hp = 0;
        game.wolvesSlain += 1;
      }
      continue;
    }
    if (repelled) {
      // Circle the firelight, snarling, waiting for it to die.
      const tx = p.x + Math.cos(wolf.seed + game.dayTime * 0.5) * 230;
      const ty = p.y + Math.sin(wolf.seed + game.dayTime * 0.5) * 230;
      const cx = tx - wolf.x, cy = ty - wolf.y;
      const cd = Math.hypot(cx, cy) || 1;
      wolf.x += (cx / cd) * wolf.speed * 0.55 * dt;
      wolf.y += (cy / cd) * wolf.speed * 0.55 * dt;
      continue;
    }
    wolf.x += (dx / d) * wolf.speed * dt;
    wolf.y += (dy / d) * wolf.speed * dt;
    if (d < p.r + wolf.r + 4 && wolf.biteCooldown <= 0) {
      wolf.biteCooldown = 1.1;
      p.hp = Math.max(0, p.hp - WOLF_BITE);
      p.hurtT = 0.5;
      // The bite shoves Pip backwards.
      p.x += (dx / d) * -26;
      p.y += (dy / d) * -26;
      events.push({ type: 'bite', damage: WOLF_BITE });
    }
  }
  // The dead are cleared, and dawn sends the living home.
  game.wolves = game.wolves.filter((w) => w.hp > 0);
  if (game.hour >= 6 && game.hour < 18) {
    for (const wolf of game.wolves) wolf.state = 'flee';
  }
  return events;
}

/**
 * Resolve Pip's stick swing: every wolf inside the swing's arc takes a hit
 * and is knocked back. Returns how many wolves were hit.
 */
export function resolveSwing(game) {
  const p = game.player;
  let hits = 0;
  const reach = 78;
  for (const wolf of game.wolves) {
    if (wolf.hp <= 0) continue;
    const dx = wolf.x - p.x, dy = wolf.y - p.y;
    const d = Math.hypot(dx, dy);
    if (d > reach + wolf.r) continue;
    // The swing covers the half of the world Pip faces.
    const facing = Math.atan2(dy, dx);
    const aim = p.facing === 1 ? 0 : Math.PI;
    let diff = Math.abs(facing - aim);
    if (diff > Math.PI) diff = Math.PI * 2 - diff;
    if (diff > Math.PI / 2 + 0.3) continue;
    wolf.hp -= 1;
    wolf.hurtT = 0.4;
    wolf.x += (dx / (d || 1)) * 46;
    wolf.y += (dy / (d || 1)) * 46;
    hits += 1;
    if (wolf.hp <= 0) game.wolvesSlain += 1;
    else if (wolf.hp === 1) wolf.state = 'flee';
  }
  return hits;
}
