// Synthesized sound for Tumblelab: no audio files, everything is made
// with WebAudio oscillators and filtered noise. Impacts thud harder
// the faster they hit, rubber boings, barrels boom, and a little chime
// marks a finished challenge. Sound starts on the first user gesture.

let ctx = null;
let master = null;
let muted = false;
let lastThudAt = 0;

export function ensureAudio() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume();
    return;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0.5;
  master.connect(ctx.destination);
}

export function setMuted(value) {
  muted = value;
  if (master) master.gain.value = muted ? 0 : 0.5;
}

export function isMuted() {
  return muted;
}

function noiseBuffer(seconds) {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
  return buf;
}

export function thud(strength) {
  if (!ctx || muted) return;
  const now = ctx.currentTime;
  if (now - lastThudAt < 0.045) return;
  lastThudAt = now;
  const gain = Math.min(0.6, strength / 900);
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(0.12);
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 220 + Math.min(500, strength * 0.6);
  const g = ctx.createGain();
  g.gain.setValueAtTime(gain, now);
  g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
  src.connect(filter).connect(g).connect(master);
  src.start();
}

export function boing(strength) {
  if (!ctx || muted) return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  const start = 180 + Math.min(240, strength * 0.4);
  osc.frequency.setValueAtTime(start, now);
  osc.frequency.exponentialRampToValueAtTime(start * 0.45, now + 0.18);
  const g = ctx.createGain();
  g.gain.setValueAtTime(Math.min(0.3, strength / 1400), now);
  g.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
  osc.connect(g).connect(master);
  osc.start();
  osc.stop(now + 0.22);
}

export function boom() {
  if (!ctx || muted) return;
  const now = ctx.currentTime;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(0.7);
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(900, now);
  filter.frequency.exponentialRampToValueAtTime(60, now + 0.65);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.85, now);
  g.gain.exponentialRampToValueAtTime(0.001, now + 0.7);
  src.connect(filter).connect(g).connect(master);
  src.start();
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(90, now);
  osc.frequency.exponentialRampToValueAtTime(34, now + 0.5);
  const og = ctx.createGain();
  og.gain.setValueAtTime(0.6, now);
  og.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
  osc.connect(og).connect(master);
  osc.start();
  osc.stop(now + 0.6);
}

export function click() {
  if (!ctx || muted) return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  osc.type = 'square';
  osc.frequency.value = 660;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.08, now);
  g.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
  osc.connect(g).connect(master);
  osc.start();
  osc.stop(now + 0.07);
}

export function chime() {
  if (!ctx || muted) return;
  const now = ctx.currentTime;
  [523.25, 659.25, 783.99].forEach((freq, i) => {
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.value = freq;
    const g = ctx.createGain();
    const t = now + i * 0.09;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.22, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
    osc.connect(g).connect(master);
    osc.start(t);
    osc.stop(t + 0.55);
  });
}
