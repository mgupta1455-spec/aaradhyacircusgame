// All sound is synthesized live with the Web Audio API.
// No audio files to download, so the game stays tiny and works offline.

let ctx = null;
let musicGain, sfxGain, noiseBuffer;
let musicOn = true;
let sfxOn = true;

const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

// Browsers only allow audio after a user gesture, so call this on the first tap/click/key.
export function initAudio() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume();
    return;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();

  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14;
  comp.ratio.value = 4;
  comp.connect(ctx.destination);

  musicGain = ctx.createGain();
  musicGain.gain.value = musicOn ? 0.32 : 0;
  musicGain.connect(comp);

  sfxGain = ctx.createGain();
  sfxGain.gain.value = sfxOn ? 0.75 : 0;
  sfxGain.connect(comp);

  // One second of white noise, reused for hits, drums and whooshes.
  noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = noiseBuffer.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

  if (pendingSong) startMusic(pendingSong);
}

export function suspendAudio() { if (ctx && ctx.state === 'running') ctx.suspend(); }
export function resumeAudio() { if (ctx && ctx.state === 'suspended') ctx.resume(); }

export function setMusic(on) {
  musicOn = on;
  if (musicGain) musicGain.gain.setTargetAtTime(on ? 0.32 : 0, ctx.currentTime, 0.05);
}
export function setSfx(on) {
  sfxOn = on;
  if (sfxGain) sfxGain.gain.setTargetAtTime(on ? 0.75 : 0, ctx.currentTime, 0.05);
}

// ---------- building blocks ----------
function tone(freq, start, dur, type = 'square', vol = 0.3, dest = sfxGain, slideTo = null) {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, start);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, start + dur);
  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(vol, start + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  o.connect(g);
  g.connect(dest);
  o.start(start);
  o.stop(start + dur + 0.05);
}

function noise(start, dur, vol, dest = sfxGain, freq = 1200, type = 'bandpass') {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, start);
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  src.connect(f); f.connect(g); g.connect(dest);
  src.start(start, Math.random() * 0.5);
  src.stop(start + dur + 0.05);
}

const now = () => ctx.currentTime + 0.005;

// ---------- sound effects ----------
export const sfx = {
  jump() { if (!ctx) return; const t = now(); tone(300, t, 0.2, 'square', 0.16, sfxGain, 760); },
  doubleJump() { if (!ctx) return; const t = now(); tone(520, t, 0.18, 'triangle', 0.25, sfxGain, 1250); tone(780, t + 0.05, 0.15, 'sine', 0.12, sfxGain, 1600); },
  land() { if (!ctx) return; noise(now(), 0.09, 0.25, sfxGain, 350, 'lowpass'); },
  coin() { if (!ctx) return; const t = now(); tone(1319, t, 0.07, 'square', 0.1); tone(1976, t + 0.065, 0.2, 'square', 0.1); },
  bag() { if (!ctx) return; const t = now(); [72, 76, 79, 84, 88].forEach((m, i) => tone(mtof(m + 12), t + i * 0.045, 0.12, 'square', 0.09)); },
  clear(combo = 1) { if (!ctx) return; const t = now(); tone(mtof(72 + Math.min(combo, 12)), t, 0.09, 'triangle', 0.2); },
  hit() {
    if (!ctx) return; const t = now();
    noise(t, 0.35, 0.6, sfxGain, 1600, 'lowpass');
    tone(240, t, 0.45, 'sawtooth', 0.25, sfxGain, 55);
  },
  shieldPop() { if (!ctx) return; const t = now(); noise(t, 0.2, 0.4, sfxGain, 3000, 'highpass'); tone(900, t, 0.25, 'sine', 0.2, sfxGain, 300); },
  powerup() { if (!ctx) return; const t = now(); [60, 64, 67, 72, 76, 79].forEach((m, i) => tone(mtof(m + 12), t + i * 0.05, 0.14, 'triangle', 0.18)); },
  click() { if (!ctx) return; tone(700, now(), 0.05, 'square', 0.08); },
  buy() { if (!ctx) return; const t = now(); tone(1047, t, 0.08, 'square', 0.1); tone(1568, t + 0.08, 0.08, 'square', 0.1); tone(2093, t + 0.16, 0.25, 'square', 0.1); },
  deny() { if (!ctx) return; const t = now(); tone(200, t, 0.12, 'square', 0.12); tone(150, t + 0.12, 0.2, 'square', 0.12); },
  win() {
    if (!ctx) return; const t = now();
    const seq = [[72, 0], [76, 0.12], [79, 0.24], [84, 0.36], [79, 0.52], [84, 0.64]];
    seq.forEach(([m, d]) => { tone(mtof(m), t + d, 0.22, 'square', 0.13); tone(mtof(m - 12), t + d, 0.22, 'triangle', 0.18); });
    [72, 76, 79, 84].forEach((m) => tone(mtof(m), t + 0.8, 0.9, 'sawtooth', 0.05));
    noise(t + 0.8, 0.6, 0.2, sfxGain, 6000, 'highpass');
  },
  lose() {
    if (!ctx) return; const t = now();
    [67, 66, 65, 64].forEach((m, i) => tone(mtof(m), t + i * 0.28, i === 3 ? 0.9 : 0.26, 'triangle', 0.25, sfxGain, i === 3 ? mtof(m - 5) : null));
  },
};

// ---------- music: an original circus-march loop ----------
// 8 bars of eighth notes (64 steps). null = rest.
const MELODY = [
  72, 76, 79, 76, 72, 76, 79, null,
  81, 79, 77, 76, 74, 76, 72, null,
  71, 74, 77, 74, 71, 74, 79, null,
  79, 77, 76, 74, 72, null, 72, null,
  77, 81, 84, 81, 77, 81, 84, null,
  84, 83, 81, 79, 76, 79, 72, null,
  74, 77, 79, 83, 81, 79, 77, 74,
  72, 76, 79, 84, 72, null, null, null,
];
// root, fifth, chord tones for each bar
const CHORDS = [
  [48, 55, [60, 64, 67]], [48, 55, [60, 64, 67]], [43, 50, [59, 62, 65]], [48, 55, [60, 64, 67]],
  [41, 48, [60, 65, 69]], [48, 55, [60, 64, 67]], [43, 50, [59, 62, 65]], [48, 55, [60, 64, 67]],
];

let timer = null, nextTime = 0, step = 0, song = null, pendingSong = null;
const SONGS = {
  game: { tempo: 152, drums: true, lead: 'square', transpose: 0 },
  menu: { tempo: 112, drums: false, lead: 'triangle', transpose: -5 },
};

function playStep(s, t) {
  const cfg = SONGS[song];
  const len = 60 / cfg.tempo / 2;
  const bar = Math.floor(s / 8) % 8;
  const i = s % 8;
  const tr = cfg.transpose;
  const n = MELODY[s];
  if (n) {
    tone(mtof(n + tr), t, len * 0.9, cfg.lead, 0.08, musicGain);
    tone(mtof(n + tr + 12), t, len * 0.5, 'sine', 0.025, musicGain);
  }
  const [root, fifth, triad] = CHORDS[bar];
  if (i === 0) tone(mtof(root + tr), t, len * 1.7, 'triangle', 0.32, musicGain);
  if (i === 4) tone(mtof(fifth + tr), t, len * 1.7, 'triangle', 0.3, musicGain);
  if (i === 2 || i === 6) triad.forEach((m) => tone(mtof(m + tr), t, len * 0.55, 'square', 0.022, musicGain));
  if (cfg.drums) {
    if (i === 0 || i === 4) tone(130, t, 0.12, 'sine', 0.45, musicGain, 45);
    if (i === 2 || i === 6) noise(t, 0.1, 0.18, musicGain, 2500, 'bandpass');
    if (i % 2 === 1) noise(t, 0.03, 0.06, musicGain, 8000, 'highpass');
  }
}

function scheduler() {
  const len = 60 / SONGS[song].tempo / 2;
  while (nextTime < ctx.currentTime + 0.15) {
    playStep(step, nextTime);
    nextTime += len;
    step = (step + 1) % 64;
  }
}

export function startMusic(kind = 'game') {
  pendingSong = kind;
  if (!ctx) return;          // will start after initAudio()
  if (song === kind && timer) return;
  stopMusic();
  pendingSong = kind;
  song = kind;
  step = 0;
  nextTime = ctx.currentTime + 0.08;
  timer = setInterval(scheduler, 30);
}

export function stopMusic() {
  if (timer) clearInterval(timer);
  timer = null;
  song = null;
  pendingSong = null;
}
