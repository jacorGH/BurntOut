// Tiny synthesized sound kit (no audio files, works offline).
let ctx = null, master = null, sfxBus = null, musicBus = null, noiseBuf = null;
let rainNode = null, musicTimer = null, musicStep = 0, nextNoteTime = 0, musicOn = false, muted = false;

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain(); master.gain.value = 0.7; master.connect(ctx.destination);
  sfxBus = ctx.createGain(); sfxBus.gain.value = 0.9; sfxBus.connect(master);
  musicBus = ctx.createGain(); musicBus.gain.value = 0.28; musicBus.connect(master);
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  startRain();
}
export function setMuted(m) { muted = m; if (master) master.gain.value = m ? 0 : 0.7; }
export function isMuted() { return muted; }

function noise(dur, type, freq, gain, q = 1, t0 = 0, bus = sfxBus) {
  if (!ctx) return;
  const t = ctx.currentTime + t0;
  const s = ctx.createBufferSource(); s.buffer = noiseBuf;
  const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const g = ctx.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  s.connect(f); f.connect(g); g.connect(bus);
  s.start(t, Math.random()); s.stop(t + dur + 0.05);
  return f;
}
function tone(f0, f1, dur, type, gain, t0 = 0, bus = sfxBus) {
  if (!ctx) return;
  const t = ctx.currentTime + t0;
  const o = ctx.createOscillator(); o.type = type;
  o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
  const g = ctx.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g); g.connect(bus); o.start(t); o.stop(t + dur + 0.05);
}
function startRain() {
  const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
  const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2400; f.Q.value = 0.4;
  const g = ctx.createGain(); g.gain.value = 0.05;
  s.connect(f); f.connect(g); g.connect(master); s.start();
  rainNode = g;
}

export const sfx = {
  shot() { noise(0.22, 'lowpass', 2600, 0.9); tone(160, 40, 0.18, 'square', 0.35); noise(0.5, 'lowpass', 500, 0.25, 1, 0.03); },
  click() { tone(1800, 1200, 0.03, 'square', 0.15); },
  empty() { tone(900, 700, 0.04, 'square', 0.12); },
  reload() { tone(1400, 1100, 0.04, 'square', 0.15); tone(1000, 900, 0.05, 'square', 0.15, 0.12); noise(0.06, 'highpass', 3000, 0.3, 1, 0.22); },
  ricochet() { tone(2400 + Math.random() * 800, 900, 0.18, 'sawtooth', 0.08); noise(0.05, 'highpass', 4000, 0.2); },
  hit() { noise(0.12, 'lowpass', 900, 0.6); tone(220, 90, 0.1, 'triangle', 0.3); },
  head() { noise(0.15, 'lowpass', 1400, 0.7); tone(520, 120, 0.14, 'square', 0.22); },
  shieldUp() { tone(180, 420, 0.25, 'sine', 0.25); noise(0.25, 'bandpass', 1800, 0.15, 3); },
  block() { tone(880, 330, 0.22, 'triangle', 0.35); noise(0.2, 'bandpass', 3000, 0.3, 4); },
  parry() { tone(1320, 1320, 0.35, 'sine', 0.3); tone(1980, 1980, 0.4, 'sine', 0.2, 0.04); noise(0.25, 'highpass', 5000, 0.3); },
  hurt() { tone(160, 50, 0.3, 'sawtooth', 0.4); noise(0.3, 'lowpass', 600, 0.5); },
  flare() { noise(0.6, 'bandpass', 900, 0.6, 0.7); tone(300, 700, 0.3, 'sawtooth', 0.12); },
  boom() { noise(0.9, 'lowpass', 400, 1.0); tone(90, 30, 0.6, 'sine', 0.6); },
  gale() { const f = noise(0.8, 'bandpass', 300, 0.8, 0.8); if (f) f.frequency.exponentialRampToValueAtTime(3000, ctx.currentTime + 0.6); },
  groan() { tone(110 + Math.random() * 40, 70, 0.7, 'sawtooth', 0.08); },
  shriek() { tone(900, 1700, 0.25, 'sawtooth', 0.07); tone(1300, 600, 0.3, 'square', 0.04, 0.05); },
  bolt() { tone(500, 200, 0.35, 'sine', 0.18); noise(0.3, 'bandpass', 700, 0.2, 2); },
  mist() { noise(0.5, 'highpass', 2500, 0.15); },
  die() { noise(0.5, 'lowpass', 700, 0.5); tone(200, 40, 0.5, 'triangle', 0.25); },
  ambush() { tone(110, 55, 1.0, 'sawtooth', 0.3); tone(116, 58, 1.0, 'sawtooth', 0.3); noise(0.8, 'lowpass', 300, 0.6); },
  clear() { [523, 659, 784, 1046].forEach((f, i) => tone(f, f, 0.3, 'square', 0.12, i * 0.1)); },
  pickup() { tone(880, 1760, 0.15, 'square', 0.12); tone(1320, 2640, 0.15, 'square', 0.1, 0.08); },
  talk() { tone(600 + Math.random() * 200, 500, 0.04, 'square', 0.05); },
  step() { noise(0.05, 'lowpass', 900, 0.08); },
  ward() { tone(220, 880, 1.5, 'sine', 0.3); noise(1.5, 'highpass', 3000, 0.2); },
  anchor() { noise(1.2, 'lowpass', 300, 1.0); [392, 523, 659].forEach((f, i) => tone(f, f, 0.6, 'triangle', 0.15, i * 0.12)); },
  burn() { noise(1.2, 'bandpass', 800, 0.5, 0.5); },
};

// Simple driving bassline for fights.
const BASS = [41, 41, 53, 41, 44, 41, 51, 48, 41, 41, 53, 41, 39, 39, 51, 46];
function mtof(m) { return 440 * Math.pow(2, (m - 69) / 12); }
function scheduleMusic() {
  while (nextNoteTime < ctx.currentTime + 0.2) {
    const st = musicStep % 16, t0 = nextNoteTime - ctx.currentTime;
    tone(mtof(BASS[st]), mtof(BASS[st]) * 0.99, 0.18, 'square', 0.22, t0, musicBus);
    if (st % 4 === 0) tone(120, 40, 0.15, 'sine', 0.6, t0, musicBus);
    if (st % 4 === 2) noise(0.12, 'bandpass', 1800, 0.25, 1, t0, musicBus);
    noise(0.03, 'highpass', 7000, 0.08, 1, t0, musicBus);
    if (musicStep % 32 === 0) { const r = mtof(BASS[st] + 24); tone(r, r, 1.6, 'triangle', 0.05, t0, musicBus); }
    nextNoteTime += 0.13; musicStep++;
  }
}
export function music(on) {
  if (!ctx || on === musicOn) return;
  musicOn = on;
  if (on) { musicStep = 0; nextNoteTime = ctx.currentTime + 0.05; musicTimer = setInterval(scheduleMusic, 50); }
  else { clearInterval(musicTimer); }
}
