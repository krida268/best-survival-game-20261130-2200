// audio.js — Ember Hollow's sounds, all synthesized with WebAudio: no
// audio files, nothing loaded over the network. Birds by day, crickets by
// night, wind in the rain, and small blips for every pickup and hit.

let ctx = null;
let master = null;
let muted = false;
let ambientNodes = null;

export function ensureAudio() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume();
    return;
  }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
  } catch {
    ctx = null;
  }
}

export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}

export function isMuted() {
  return muted;
}

function tone(freq, dur, type = 'sine', vol = 0.2, slideTo = null, delay = 0) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
  gain.gain.setValueAtTime(0, t0);
  gain.gain.linearRampToValueAtTime(vol, t0 + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  osc.connect(gain);
  gain.connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

function noiseBurst(dur, vol, lowFreq) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime;
  const len = Math.floor(ctx.sampleRate * dur);
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = lowFreq;
  const gain = ctx.createGain();
  gain.gain.value = vol;
  src.connect(filter);
  filter.connect(gain);
  gain.connect(master);
  src.start(t0);
}

export const sfx = {
  pickup() { tone(660, 0.09, 'sine', 0.16); tone(990, 0.12, 'sine', 0.14, null, 0.06); },
  chop() { noiseBurst(0.09, 0.25, 900); tone(140, 0.08, 'triangle', 0.2, 70); },
  crack() { noiseBurst(0.12, 0.3, 500); tone(90, 0.1, 'square', 0.12, 50); },
  craft() { tone(523, 0.12, 'triangle', 0.18); tone(659, 0.12, 'triangle', 0.18, null, 0.09); tone(784, 0.2, 'triangle', 0.18, null, 0.18); },
  eat() { tone(420, 0.08, 'sine', 0.16, 520); tone(520, 0.1, 'sine', 0.14, 620, 0.08); },
  hurt() { tone(220, 0.22, 'sawtooth', 0.22, 90); noiseBurst(0.15, 0.2, 400); },
  swing() { noiseBurst(0.1, 0.14, 1800); },
  hitWolf() { tone(180, 0.12, 'square', 0.2, 90); noiseBurst(0.08, 0.2, 1200); },
  wolfDown() { tone(320, 0.35, 'sawtooth', 0.16, 70); },
  howl() { tone(620, 0.9, 'sine', 0.07, 880); tone(620, 0.7, 'sine', 0.05, 760, 0.15); },
  fire() { noiseBurst(0.4, 0.05, 700); },
  dawn() { tone(392, 0.3, 'triangle', 0.12); tone(523, 0.3, 'triangle', 0.12, null, 0.2); tone(659, 0.4, 'triangle', 0.12, null, 0.4); },
  gameOver() { tone(330, 0.5, 'triangle', 0.18, 220); tone(220, 0.8, 'triangle', 0.18, 130, 0.4); },
};

/** Start the quiet ambient bed: wind always, birds by day, crickets by night. */
export function startAmbient() {
  ensureAudio();
  if (!ctx || ambientNodes) return;
  const wind = ctx.createBufferSource();
  const len = ctx.sampleRate * 2;
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    last = last * 0.98 + (Math.random() * 2 - 1) * 0.02;
    data[i] = last * 3;
  }
  wind.buffer = buffer;
  wind.loop = true;
  const windFilter = ctx.createBiquadFilter();
  windFilter.type = 'lowpass';
  windFilter.frequency.value = 320;
  const windGain = ctx.createGain();
  windGain.gain.value = 0.05;
  wind.connect(windFilter);
  windFilter.connect(windGain);
  windGain.connect(master);
  wind.start();
  ambientNodes = { windGain };
}

/** Shift the ambient bed with the hour and the weather. Called each frame. */
export function updateAmbient(game) {
  if (!ctx || !ambientNodes || muted) return;
  const night = game.hour >= 18.5 || game.hour < 5.5;
  const target = game.raining ? 0.12 : night ? 0.035 : 0.05;
  ambientNodes.windGain.gain.setTargetAtTime(target, ctx.currentTime, 1.5);
  // A cricket chirp now and then after dark; a bird chirp by day.
  if (Math.random() < (night ? 0.012 : 0.006)) {
    const base = night ? 4200 : 2400 + Math.random() * 1200;
    tone(base, 0.07, 'sine', 0.03, base * 1.2);
    tone(base * 1.1, 0.06, 'sine', 0.025, base * 1.3, 0.09);
  }
}
