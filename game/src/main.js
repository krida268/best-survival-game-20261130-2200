// main.js — Ember Hollow's glue: the game state, the loop, the camera,
// the screenshot presets (?shot=day|night|gather|storm), and the hooks the
// maker uses to play-test it headlessly (window.__ember).

import { createWorld, WORLD_W, WORLD_H } from './world.js';
import { createPlayer, updatePlayer, drainNeeds, eatBerry, startSwing, clamp } from './player.js';
import { gatherHit, regrowNodes, nearestNode } from './gather.js';
import { build, RECIPES } from './craft.js';
import { updateWolves, resolveSwing, spawnWolf } from './threat.js';
import { advanceClock, updateWeather, DAY_START_HOUR } from './daynight.js';
import { createInput, wasPressed, wasClicked, endFrame } from './input.js';
import { ensureAudio, startAmbient, updateAmbient, sfx, toggleMute } from './audio.js';
import { render } from './render.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot'); // day | night | gather | storm, or null

export function createGame() {
  const world = createWorld();
  return {
    ctx, canvas,
    world,
    nodes: world.nodes,
    player: createPlayer(),
    structures: [],
    wolves: [],
    wolvesSlain: 0,
    state: 'title', // 'title' | 'playing' | 'over'
    hour: DAY_START_HOUR,
    prevHour: DAY_START_HOUR,
    day: 1,
    dayTime: 0, // seconds since the game opened (drives animation)
    spawnTimer: 4,
    raining: false,
    rainStrength: 0.7,
    weatherTimer: 40 + Math.random() * 40,
    messages: [],
    camera: { x: 0, y: 0 },
    frame: 0,
  };
}

const game = createGame();
const input = createInput(canvas);

export function logMessage(game, text, good = true) {
  game.messages.push({ text, at: game.dayTime, good });
  if (game.messages.length > 8) game.messages.shift();
}

/**
 * Screenshot presets: the same game, started in a chosen moment, so the
 * maker's screenshots are real renders of this code. Nothing here edits the
 * world by hand — it only sets the clock, the pack and the hour's wolves.
 */
function applyShotPreset(game, shot) {
  if (!shot) return;
  game.state = 'playing';
  const p = game.player;
  if (shot === 'day') {
    game.hour = 11.5;
    p.inv = { wood: 12, stone: 8, berry: 6, fibre: 6 };
    p.x = WORLD_W / 2 - 40; p.y = WORLD_H / 2 + 30;
    game.structures.push(
      { kind: 'campfire', x: p.x + 90, y: p.y + 46, builtAt: 0 },
      { kind: 'shelter', x: p.x - 150, y: p.y - 60, builtAt: 0 },
    );
    p.torches = 1;
    logMessage(game, 'A fine morning in Ember Hollow. The fire is lit.', true);
  } else if (shot === 'night') {
    game.hour = 22.2;
    p.inv = { wood: 9, stone: 5, berry: 4, fibre: 3 };
    p.x = WORLD_W / 2; p.y = WORLD_H / 2;
    p.hp = 74; p.hunger = 58;
    game.structures.push({ kind: 'campfire', x: p.x + 80, y: p.y + 40, builtAt: 0 });
    p.torches = 1;
    for (let i = 0; i < 3; i++) {
      const wolf = spawnWolf(game);
      const a = -0.6 + i * 0.6;
      wolf.x = p.x + Math.cos(a) * 300;
      wolf.y = p.y + Math.sin(a) * 200;
    }
    logMessage(game, 'Wolves! Stay by the firelight!', false);
  } else if (shot === 'gather') {
    game.hour = 9.2;
    p.inv = { wood: 4, stone: 2, berry: 2, fibre: 1 };
    const tree = game.nodes.find((n) => n.kind === 'tree' && n.hp === 3);
    const bush = game.nodes.find((n) => n.kind === 'bush');
    if (tree) { p.x = tree.x - 60; p.y = tree.y + 20; p.facing = 1; }
    if (bush) { bush.x = p.x + 150; bush.y = p.y - 60; }
    game.structures.push({ kind: 'campfire', x: p.x + 220, y: p.y + 120, builtAt: 0 });
    logMessage(game, 'Chop the pine — press E to gather wood.', true);
  } else if (shot === 'storm') {
    game.hour = 15.5;
    game.raining = true;
    game.rainStrength = 0.9;
    game.weatherTimer = 60;
    p.inv = { wood: 10, stone: 6, berry: 5, fibre: 4 };
    p.x = WORLD_W / 2; p.y = WORLD_H / 2;
    game.structures.push(
      { kind: 'campfire', x: p.x + 100, y: p.y + 50, builtAt: 0 },
      { kind: 'shelter', x: p.x - 160, y: p.y - 40, builtAt: 0 },
    );
    logMessage(game, 'Rain over the hollow — the fire hisses, hunger bites.', false);
  }
  // Snap the camera onto Pip at once: a screenshot preset must frame the
  // player on the very first frame, not after the camera has drifted in.
  game.camera.x = clamp(p.x - 640, 0, WORLD_W - 1280);
  game.camera.y = clamp(p.y - 360, 0, WORLD_H - 720);
}

applyShotPreset(game, shot);

// The camera follows Pip, clamped to the clearing.
function updateCamera(game) {
  const p = game.player;
  const tx = Math.max(0, Math.min(WORLD_W - 1280, p.x - 640));
  const ty = Math.max(0, Math.min(WORLD_H - 720, p.y - 360));
  game.camera.x += (tx - game.camera.x) * 0.12;
  game.camera.y += (ty - game.camera.y) * 0.12;
}

function startGame() {
  if (game.state !== 'title') return;
  game.state = 'playing';
  ensureAudio();
  startAmbient();
  logMessage(game, 'Gather wood and stone before dark. The wolves come at night.', true);
}

function restartGame() {
  const fresh = createGame();
  Object.assign(game, fresh);
  applyShotPreset(game, shot);
  if (!shot) game.state = 'title';
}

function update(dt) {
  game.frame += 1;
  if (game.state === 'title') {
    updateCamera(game);
    if (wasPressed(input, 'Enter') || wasPressed(input, 'Space') || wasClicked(input)) startGame();
    endFrame(input);
    return;
  }
  if (game.state === 'over') {
    if (wasPressed(input, 'KeyR') || wasClicked(input)) restartGame();
    endFrame(input);
    return;
  }

  // Playing.
  const newDay = advanceClock(game, dt);
  if (newDay) {
    logMessage(game, `Day ${game.day} dawns over Ember Hollow.`, true);
    sfx.dawn();
  }
  updateWeather(game, dt);
  updatePlayer(game.player, input, game.world, dt);
  const starved = drainNeeds(game.player, game, dt);
  if (starved === 'starving' && game.frame % 120 === 0) logMessage(game, 'Pip is starving! Eat an emberberry (Q).', false);
  regrowNodes(game);

  const clicked = wasClicked(input);
  if (wasPressed(input, 'KeyE') || clicked) {
    const near = nearestNode(game);
    if (near) {
      const hit = gatherHit(game);
      if (hit) {
        if (hit.node.kind === 'tree') sfx.chop();
        else if (hit.node.kind === 'rock') sfx.crack();
        else sfx.pickup();
        logMessage(game, hit.message, true);
      }
    } else if (clicked || wasPressed(input, 'Space')) {
      if (startSwing(game.player)) {
        sfx.swing();
        const hits = resolveSwing(game);
        if (hits > 0) {
          sfx.hitWolf();
          logMessage(game, hits > 1 ? `The stick lands on ${hits} wolves!` : 'The stick lands — the wolf yelps!', true);
        }
      }
    }
  } else if (wasPressed(input, 'Space')) {
    if (startSwing(game.player)) {
      sfx.swing();
      const hits = resolveSwing(game);
      if (hits > 0) {
        sfx.hitWolf();
        logMessage(game, 'The stick lands — the wolf yelps!', true);
      }
    }
  }
  if (wasPressed(input, 'Digit1')) {
    const r = build(game, 'campfire');
    if (r.ok) sfx.craft(); else sfx.hurt();
    logMessage(game, r.message, r.ok);
  }
  if (wasPressed(input, 'Digit2')) {
    const r = build(game, 'shelter');
    if (r.ok) sfx.craft(); else sfx.hurt();
    logMessage(game, r.message, r.ok);
  }
  if (wasPressed(input, 'Digit3')) {
    const r = build(game, 'torch');
    if (r.ok) sfx.craft(); else sfx.hurt();
    logMessage(game, r.message, r.ok);
  }
  if (wasPressed(input, 'KeyQ')) {
    if (eatBerry(game.player)) {
      sfx.eat();
      logMessage(game, 'Pip eats an emberberry. Sweet and warm.', true);
    }
  }
  if (wasPressed(input, 'KeyM')) {
    const muted = toggleMute();
    logMessage(game, muted ? 'Sound off.' : 'Sound on.', true);
  }

  const events = updateWolves(game, dt);
  for (const e of events) {
    if (e.type === 'bite') {
      sfx.hurt();
      logMessage(game, `A wolf bites Pip! −${e.damage} health.`, false);
    } else if (e.type === 'howl') {
      sfx.howl();
      logMessage(game, 'A howl rolls out of the dark…', false);
    }
  }
  if (game.wolvesSlain > 0 && game.wolvesSlain !== game.lastSlain) {
    game.lastSlain = game.wolvesSlain;
    sfx.wolfDown();
    logMessage(game, 'The wolf flees into the trees!', true);
  }

  updateCamera(game);
  updateAmbient(game);
  if (game.player.hp <= 0) {
    game.state = 'over';
    sfx.gameOver();
  }
  endFrame(input);
}

let last = performance.now();
function loop(now) {
  // A virtual-time clock can step backwards; never let dt go negative.
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  try {
    update(dt);
    render(game);
  } catch (err) {
    // One bad frame must never kill the game: record it and keep playing.
    window.__emberError = String(err && err.message ? err.message : err);
  }
  requestAnimationFrame(loop);
}

// Headless hooks for the maker's play-test: state, errors, and a frame count.
window.__ember = { game, version: 'ember-hollow-1.0' };
window.__emberError = null;
window.addEventListener('error', (e) => { window.__emberError = String(e.message); });

updateCamera(game);
requestAnimationFrame(loop);
