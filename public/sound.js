// Âm thanh tạo bằng Web Audio API (không cần file âm thanh)
let ctx = null;
let master = null;
let musicGain = null;
let musicTimer = null;
const state = {
  sfx: localStorage.getItem('ctp_sfx') !== 'off',
  music: localStorage.getItem('ctp_music') === 'on',
};

function ac() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

// Trình duyệt chỉ cho phát âm thanh sau thao tác đầu tiên của người dùng
window.addEventListener('pointerdown', () => { ac(); if (state.music) startMusic(); }, { once: true });

function tone(freq, dur, { type = 'sine', vol = 0.3, delay = 0, slide = 0, dest } = {}) {
  const c = ac(); if (!c) return;
  const t = c.currentTime + delay;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(dest || master);
  o.start(t); o.stop(t + dur + 0.05);
}

function noise(dur, { vol = 0.3, delay = 0, freq = 2000 } = {}) {
  const c = ac(); if (!c) return;
  const t = c.currentTime + delay;
  const buf = c.createBuffer(1, Math.floor(c.sampleRate * dur), c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
  const src = c.createBufferSource();
  src.buffer = buf;
  const f = c.createBiquadFilter();
  f.type = 'bandpass'; f.frequency.value = freq;
  const g = c.createGain(); g.gain.value = vol;
  src.connect(f); f.connect(g); g.connect(master);
  src.start(t);
}

const SFX = {
  siren() { for (let k = 0; k < 6; k++) tone(k % 2 ? 960 : 700, 0.42, { type: 'sawtooth', vol: 0.07, delay: k * 0.42, slide: k % 2 ? -200 : 200 }); },
  badge() { [784, 988, 1175, 1568].forEach((f, k) => tone(f, 0.18, { type: 'triangle', vol: 0.18, delay: k * 0.09 })); },
  dice() { for (let k = 0; k < 7; k++) noise(0.05, { delay: k * 0.09 + Math.random() * 0.04, vol: 0.5, freq: 1500 + Math.random() * 1500 }); },
  step() { tone(520 + Math.random() * 60, 0.06, { type: 'triangle', vol: 0.12 }); },
  coin() { tone(988, 0.08, { type: 'square', vol: 0.12 }); tone(1319, 0.25, { type: 'square', vol: 0.12, delay: 0.08 }); },
  pay() { tone(440, 0.12, { type: 'triangle', vol: 0.2, slide: -200 }); },
  build() { [0, 0.15, 0.3].forEach(d => { noise(0.06, { delay: d, vol: 0.6, freq: 300 }); tone(140, 0.08, { delay: d, vol: 0.25 }); }); },
  card() { noise(0.25, { vol: 0.25, freq: 4000 }); tone(660, 0.15, { delay: 0.15, vol: 0.15 }); },
  jail() { [0, 0.18, 0.36].forEach((d, i) => tone(330 - i * 60, 0.25, { type: 'sawtooth', delay: d, vol: 0.12 })); },
  turn() { tone(784, 0.15, { vol: 0.25 }); tone(1175, 0.3, { vol: 0.25, delay: 0.12 }); },
  bid() { tone(880, 0.07, { type: 'square', vol: 0.1 }); },
  hammer() { noise(0.12, { vol: 0.8, freq: 500 }); tone(110, 0.2, { vol: 0.3 }); },
  trade() { tone(523, 0.12, { vol: 0.2 }); tone(659, 0.12, { vol: 0.2, delay: 0.1 }); tone(784, 0.2, { vol: 0.2, delay: 0.2 }); },
  event() { tone(392, 0.2, { type: 'triangle', vol: 0.2 }); tone(523, 0.2, { type: 'triangle', vol: 0.2, delay: 0.18 }); tone(659, 0.35, { type: 'triangle', vol: 0.2, delay: 0.36 }); },
  quake() { for (let k = 0; k < 14; k++) { noise(0.2, { delay: k * 0.12, vol: 0.7, freq: 80 + Math.random() * 60 }); } tone(55, 1.6, { type: 'sawtooth', vol: 0.15, slide: -20 }); },
  bigDie() { [0, 0.45, 0.85, 1.2].forEach((d, i) => { noise(0.18, { delay: d, vol: 0.9 - i * 0.15, freq: 160 }); tone(70, 0.25, { delay: d, vol: 0.35 }); }); },
  nag() { tone(620, 0.09, { type: 'square', vol: 0.12 }); tone(520, 0.09, { type: 'square', vol: 0.12, delay: 0.11 }); tone(620, 0.16, { type: 'square', vol: 0.12, delay: 0.22 }); },
  show() { [523, 659, 784, 659, 1046].forEach((f, k) => tone(f, 0.12, { type: 'square', vol: 0.1, delay: k * 0.1 })); },
  crack() { [0, 0.12, 0.26].forEach(d => noise(0.04, { delay: d, vol: 0.9, freq: 3500 })); },
  seize() { noise(0.12, { vol: 0.9, freq: 200 }); tone(110, 0.3, { type: 'square', vol: 0.15, delay: 0.35, slide: -40 }); noise(0.1, { vol: 0.9, freq: 300, delay: 0.4 }); },
  truck() { tone(90, 1.2, { type: 'sawtooth', vol: 0.08, slide: 30 }); tone(660, 0.15, { type: 'square', vol: 0.06, delay: 0.1 }); tone(660, 0.15, { type: 'square', vol: 0.06, delay: 0.4 }); },
  knock() { [0, 0.18, 0.36].forEach(d => noise(0.05, { delay: d, vol: 0.8, freq: 700 })); },
  croak() { tone(140, 0.12, { type: 'square', vol: 0.15, slide: -40 }); tone(120, 0.16, { type: 'square', vol: 0.15, delay: 0.14, slide: -30 }); },
  nom() { [0, 0.14, 0.28].forEach(d => { noise(0.07, { delay: d, vol: 0.5, freq: 500 }); tone(180, 0.07, { delay: d, vol: 0.2, slide: -60 }); }); },
  hic() { tone(420, 0.08, { type: 'triangle', vol: 0.3, slide: 500 }); },
  blech() { tone(300, 0.7, { type: 'sawtooth', vol: 0.12, slide: -220 }); noise(0.6, { vol: 0.5, freq: 400 }); },
  growl() { tone(70, 0.5, { type: 'sawtooth', vol: 0.12, slide: 20 }); tone(60, 0.5, { type: 'sawtooth', vol: 0.1, delay: 0.45, slide: -15 }); },
  snore() { noise(0.7, { vol: 0.22, freq: 260 }); tone(85, 0.7, { type: 'sawtooth', vol: 0.05, slide: -25 }); },
  bang() { noise(0.3, { vol: 1, freq: 1200 }); tone(180, 0.35, { type: 'square', vol: 0.25, slide: -140 }); },
  sob() { [0, 0.24, 0.48].forEach(d => tone(560, 0.18, { type: 'triangle', vol: 0.16, delay: d, slide: -220 })); },
  squeak() { tone(980, 0.07, { type: 'triangle', vol: 0.14, slide: 400 }); tone(1100, 0.08, { type: 'triangle', vol: 0.14, delay: 0.11, slide: 300 }); },
  whistle() { tone(2400, 0.12, { type: 'square', vol: 0.06 }); tone(2400, 0.3, { type: 'square', vol: 0.06, delay: 0.16, slide: 200 }); },
  clang() { tone(220, 0.5, { type: 'square', vol: 0.12, slide: -60 }); tone(660, 0.35, { type: 'triangle', vol: 0.1 }); noise(0.08, { vol: 0.8, freq: 2500 }); },
  creak() { tone(180, 0.7, { type: 'sawtooth', vol: 0.05, slide: 120 }); },
  dig() { [0, 0.15, 0.3].forEach(d => noise(0.08, { delay: d, vol: 0.6, freq: 900 })); },
  bop() { tone(160, 0.12, { vol: 0.4, slide: -80 }); noise(0.06, { vol: 0.6, freq: 900 }); },
  splat() { noise(0.18, { vol: 0.7, freq: 600 }); tone(220, 0.15, { type: 'triangle', vol: 0.2, slide: -150 }); },
  horn() { tone(392, 0.25, { type: 'square', vol: 0.12 }); tone(392, 0.35, { type: 'square', vol: 0.12, delay: 0.32 }); },
  alo() { tone(880, 0.18, { type: 'sawtooth', vol: 0.08, slide: -200 }); tone(700, 0.25, { type: 'sawtooth', vol: 0.08, delay: 0.2, slide: 150 }); },
  cry() { tone(700, 0.5, { type: 'triangle', vol: 0.12, slide: -300 }); tone(650, 0.6, { type: 'triangle', vol: 0.12, delay: 0.55, slide: -300 }); },
  drum() { [0, 0.2, 0.4, 0.5, 0.6].forEach((d, i) => { tone(i % 2 ? 180 : 90, 0.12, { delay: d, vol: 0.4, slide: -40 }); noise(0.05, { delay: d, vol: 0.3, freq: 300 }); }); },
  ring() { [0, 0.25].forEach(d => tone(1320, 0.18, { type: 'square', vol: 0.08, delay: d })); },
  emote() { tone(1046, 0.08, { vol: 0.12, slide: 400 }); },
  // Nhà "ăn tiền": nhai chóp chép rồi máy tính tiền kêu ka-ching
  chomp() {
    [0, 0.17, 0.34, 0.51].forEach(d => { noise(0.07, { delay: d, vol: 0.3, freq: 450 }); tone(150, 0.09, { delay: d, vol: 0.18, slide: -70 }); });
    tone(1568, 0.1, { type: 'square', vol: 0.06, delay: 0.75 }); tone(2093, 0.3, { type: 'square', vol: 0.06, delay: 0.85 });
  },
  tick() { tone(1200, 0.03, { type: 'square', vol: 0.06 }); },
  pop() { noise(0.25, { vol: 0.7, freq: 1800 }); tone(260, 0.2, { type: 'triangle', vol: 0.12, slide: -160 }); },
  party() {   // kèn tiệc + reo hò
    [523, 659, 784, 1046, 784, 1046].forEach((f, k) => tone(f, 0.14, { type: 'square', vol: 0.07, delay: k * 0.11 }));
    for (let k = 0; k < 10; k++) noise(0.15, { delay: 0.2 + k * 0.08, vol: 0.12, freq: 900 + Math.random() * 900 });
  },
  win() {
    const notes = [523, 659, 784, 1046, 784, 1046, 1319];
    notes.forEach((n, i) => tone(n, 0.3, { type: 'triangle', vol: 0.25, delay: i * 0.14 }));
    for (let k = 0; k < 8; k++) noise(0.15, { delay: 1 + k * 0.25 + Math.random() * 0.1, vol: 0.5, freq: 800 });
  },
};

export function play(name) {
  if (!state.sfx || !SFX[name]) return;
  try { SFX[name](); } catch (e) { /* bỏ qua lỗi âm thanh */ }
}

// Nhạc nền nhẹ: giai điệu ngũ cung kiểu dân gian, phát ngẫu nhiên
const SCALE = [392, 440, 523, 587, 659, 784, 880];
function startMusic() {
  const c = ac(); if (!c || musicTimer) return;
  musicGain = c.createGain();
  musicGain.gain.value = 0.18;
  musicGain.connect(master);
  let step = 0;
  let last = 2;
  musicTimer = setInterval(() => {
    if (c.state !== 'running') return;
    last = Math.max(0, Math.min(SCALE.length - 1, last + [-2, -1, -1, 0, 1, 1, 2][Math.floor(Math.random() * 7)]));
    if (Math.random() < 0.85) tone(SCALE[last], 0.55, { type: 'triangle', vol: 0.5, dest: musicGain });
    if (step % 4 === 0) tone(SCALE[[0, 2, 4][Math.floor(Math.random() * 3)]] / 2, 1.6, { type: 'sine', vol: 0.4, dest: musicGain });
    step++;
  }, 420);
}
function stopMusic() {
  clearInterval(musicTimer); musicTimer = null;
  if (musicGain) { musicGain.disconnect(); musicGain = null; }
}

export function toggleSfx() {
  state.sfx = !state.sfx;
  localStorage.setItem('ctp_sfx', state.sfx ? 'on' : 'off');
  return state.sfx;
}
export function toggleMusic() {
  state.music = !state.music;
  localStorage.setItem('ctp_music', state.music ? 'on' : 'off');
  if (state.music) startMusic(); else stopMusic();
  return state.music;
}
export const soundState = state;
