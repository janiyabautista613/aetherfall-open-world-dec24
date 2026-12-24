// audio.js — all sound is synthesised with WebAudio oscillators: a slow
// pentatonic ambience that follows the time of day, plus small effects for
// discovery, bells, coins, splashes and spark bolts. No audio files.

let ctx = null;
let master = null;
let ambienceTimer = 0;
let noteIndex = 0;
const SCALE = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25];

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
  } catch { ctx = null; }
}

function tone(freq, dur, type = 'sine', gain = 0.12, when = 0, slideTo = null) {
  if (!ctx) return;
  const t0 = ctx.currentTime + when;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(gain, t0 + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(master);
  osc.start(t0); osc.stop(t0 + dur + 0.05);
}

export const sfx = {
  click: () => tone(660, 0.08, 'triangle', 0.06),
  discover: () => { tone(523.25, 0.5, 'sine', 0.12); tone(783.99, 0.7, 'sine', 0.1, 0.12); },
  coin: () => { tone(1318.5, 0.12, 'square', 0.04); tone(1760, 0.22, 'square', 0.035, 0.07); },
  quest: () => { [392, 523.25, 659.25].forEach((f, i) => tone(f, 0.45, 'triangle', 0.1, i * 0.11)); },
  bell: () => { tone(196, 2.6, 'sine', 0.22); tone(294, 2.1, 'sine', 0.12, 0.02); tone(392, 1.6, 'sine', 0.07, 0.04); tone(98, 3.2, 'sine', 0.16); },
  hurt: () => tone(160, 0.25, 'sawtooth', 0.08, 0, 90),
  splash: () => tone(300, 0.3, 'sine', 0.05, 0, 120),
  bolt: () => tone(880, 0.18, 'sawtooth', 0.045, 0, 240),
  mount: () => { tone(330, 0.2, 'triangle', 0.08); tone(440, 0.25, 'triangle', 0.08, 0.09); },
  eat: () => { tone(240, 0.12, 'triangle', 0.07); tone(300, 0.14, 'triangle', 0.07, 0.12); },
  gate: () => tone(1046.5, 0.3, 'sine', 0.1),
  fail: () => { tone(220, 0.5, 'triangle', 0.1); tone(174.61, 0.8, 'triangle', 0.1, 0.2); },
  victory: () => { [261.63, 329.63, 392, 523.25, 659.25, 783.99].forEach((f, i) => tone(f, 0.9, 'triangle', 0.11, i * 0.16)); },
};

// Gentle generative ambience; sparser and lower at night.
export function updateAmbience(state, dt) {
  if (!ctx || state.muted) return;
  ambienceTimer -= dt;
  if (ambienceTimer > 0) return;
  const night = state.clock < 6 || state.clock > 19;
  ambienceTimer = night ? 3.4 : 2.1;
  noteIndex = (noteIndex + [1, 2, -1, 3][Math.floor(Math.random() * 4)] + SCALE.length) % SCALE.length;
  const base = SCALE[noteIndex] * (night ? 0.5 : 1);
  tone(base, 2.4, 'sine', 0.035);
  tone(base * 1.5, 2.0, 'sine', 0.018, 0.3);
}

export function setMuted(muted) {
  if (master) master.gain.value = muted ? 0 : 0.5;
}
