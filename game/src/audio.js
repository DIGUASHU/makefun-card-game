// audio.js — every sound is synthesized with WebAudio: sonar pings, bubble
// arpeggios, hull groans. No files, no network. Starts on first input,
// as browsers demand; M mutes.

let ctx = null;
let master = null;
let muted = false;
let droneNodes = null;

export function audioReady() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.5;
  master.connect(ctx.destination);
  startDrone();
}

export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}
export function isMuted() { return muted; }

// The trench itself: two detuned sines an octave apart, breathing slowly
// through a lowpass. Quiet enough to forget, present enough to miss.
function startDrone() {
  const g = ctx.createGain(); g.gain.value = 0.035;
  const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 220;
  const o1 = ctx.createOscillator(); o1.type = 'sine'; o1.frequency.value = 55;
  const o2 = ctx.createOscillator(); o2.type = 'sine'; o2.frequency.value = 82.5;
  const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07;
  const lfoG = ctx.createGain(); lfoG.gain.value = 0.018;
  lfo.connect(lfoG); lfoG.connect(g.gain);
  o1.connect(f); o2.connect(f); f.connect(g); g.connect(master);
  o1.start(); o2.start(); lfo.start();
  droneNodes = { o1, o2 };
}

function tone(freq, dur, type = 'sine', vol = 0.2, slideTo = null, delay = 0) {
  if (!ctx) return;
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(master);
  o.start(t); o.stop(t + dur + 0.05);
}

function noise(dur, vol, freq, delay = 0) {
  if (!ctx) return;
  const t = ctx.currentTime + delay;
  const len = Math.floor(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource(); src.buffer = buf;
  const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 0.8;
  const g = ctx.createGain(); g.gain.value = vol;
  src.connect(f); f.connect(g); g.connect(master);
  src.start(t);
}

export const sfx = {
  // A sonar ping with its echo: the sound of the whole game.
  ping() { tone(1180, 0.5, 'sine', 0.12); tone(1180, 0.7, 'sine', 0.05, null, 0.28); },
  play() { tone(520, 0.18, 'triangle', 0.16, 880); noise(0.12, 0.05, 2400); },
  hit() { noise(0.22, 0.3, 300); tone(140, 0.3, 'sawtooth', 0.16, 55); },
  bigHit() { noise(0.4, 0.4, 200); tone(90, 0.55, 'sawtooth', 0.24, 38); tone(660, 0.3, 'square', 0.05, 220, 0.02); },
  block() { tone(240, 0.22, 'square', 0.1, 180); noise(0.1, 0.08, 900); },
  hurt() { tone(196, 0.4, 'sawtooth', 0.2, 98); noise(0.3, 0.22, 500); },
  crush() { tone(70, 0.8, 'sine', 0.35, 42); noise(0.7, 0.18, 160); },
  bubble() { tone(700 + Math.random() * 500, 0.14, 'sine', 0.1, 1500); },
  draw() { noise(0.09, 0.07, 3200); tone(880, 0.1, 'triangle', 0.06, 1170); },
  surge() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.32, 'triangle', 0.14, null, i * 0.07)); },
  vent() { noise(0.55, 0.16, 1400); tone(440, 0.5, 'sine', 0.1, 880); },
  enemy() { tone(164, 0.45, 'sawtooth', 0.14, 110); tone(110, 0.5, 'triangle', 0.16, 73, 0.05); },
  draft() { [392, 523, 659].forEach((f, i) => tone(f, 0.4, 'sine', 0.13, null, i * 0.1)); },
  win() { [392, 523, 659, 784, 1046].forEach((f, i) => tone(f, 0.7, 'triangle', 0.16, null, i * 0.13)); sfx.ping(); },
  lose() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.8, 'sine', 0.16, f * 0.94, i * 0.22)); noise(1.2, 0.12, 120, 0.2); },
  click() { tone(740, 0.07, 'triangle', 0.09); },
  deny() { tone(220, 0.16, 'square', 0.08, 185); },
};
