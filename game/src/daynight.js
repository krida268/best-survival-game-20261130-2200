// daynight.js — Ember Hollow's clock: one full day lasts DAY_LENGTH seconds.
// Dawn 06:00, noon 12:00, dusk 18:00, deep night 00:00. Light is a single
// number 0..1 the renderer turns into sky colour and darkness; rain is a
// separate weather roll that can arrive at any hour.

export const DAY_LENGTH = 150; // seconds per full day
export const DAY_START_HOUR = 8; // the game opens in the morning

/** Advance the clock by dt seconds; returns true when a new day begins. */
export function advanceClock(game, dt) {
  game.hour = (game.hour + (dt / DAY_LENGTH) * 24) % 24;
  game.dayTime += dt;
  // A new day starts when the clock wraps past midnight.
  if (game.hour < game.prevHour) {
    game.day += 1;
    game.prevHour = game.hour;
    return true;
  }
  game.prevHour = game.hour;
  return false;
}

/** 0 = pitch dark, 1 = bright noon. Smooth through dawn and dusk. */
export function daylight(hour) {
  // Sun is up 06:00–18:00; full light 09:00–15:00.
  if (hour >= 9 && hour <= 15) return 1;
  if (hour >= 6 && hour < 9) return (hour - 6) / 3;
  if (hour > 15 && hour <= 18) return 1 - (hour - 15) / 3;
  if (hour > 18 && hour <= 19.5) return Math.max(0, 1 - (hour - 18) / 1.5) * 0.25;
  if (hour >= 4.5 && hour < 6) return ((hour - 4.5) / 1.5) * 0.25;
  return 0.08; // moonlight
}

export function isNight(hour) {
  return hour >= 18.5 || hour < 5.5;
}

export function phaseName(hour) {
  if (hour >= 5.5 && hour < 9) return 'Dawn';
  if (hour >= 9 && hour < 15) return 'Day';
  if (hour >= 15 && hour < 18.5) return 'Dusk';
  if (hour >= 18.5 && hour < 22) return 'Night';
  if (hour >= 22 || hour < 1) return 'Deep night';
  return 'Night';
}

/** "Day 2 · 14:05" style clock text for the HUD. */
export function clockText(game) {
  const h = Math.floor(game.hour);
  const m = Math.floor((game.hour - h) * 60);
  return `Day ${game.day} · ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/** Roll weather: rain comes in showers, each lasting a while, then clears. */
export function updateWeather(game, dt) {
  game.weatherTimer -= dt;
  if (game.weatherTimer <= 0) {
    if (game.raining) {
      game.raining = false;
      game.weatherTimer = 45 + Math.random() * 60; // clear spell
    } else if (Math.random() < 0.45) {
      game.raining = true;
      game.rainStrength = 0.5 + Math.random() * 0.5;
      game.weatherTimer = 20 + Math.random() * 30; // a shower
    } else {
      game.weatherTimer = 30 + Math.random() * 40;
    }
  }
}
