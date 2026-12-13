// Entry point: screen layout, input, menus and the game loop.
import { Game, LEVELS, STAGE_INFO, H } from './game.js';
import { save, persist, resetSave } from './storage.js';
import { initAudio, sfx, setMusic, setSfx, startMusic, stopMusic, suspendAudio, resumeAudio } from './audio.js';
import { renderShop } from './shop.js';

const $ = (id) => document.getElementById(id);
const canvas = $('game');
const ctx = canvas.getContext('2d');
const game = new Game(canvas);

const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
const isStandalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

setMusic(save.music);
setSfx(save.sfx);

// ---------------- responsive canvas ----------------
// Height is fixed at 540 game-units; width stretches to fit the screen shape.
function resize() {
  const vw = window.innerWidth, vh = window.innerHeight;
  const W = Math.round(Math.min(1400, Math.max(760, (H * vw) / vh)));
  const scale = Math.min(vw / W, vh / H);
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.style.width = `${Math.floor(W * scale)}px`;
  canvas.style.height = `${Math.floor(H * scale)}px`;
  canvas.width = Math.floor(W * scale * dpr);
  canvas.height = Math.floor(H * scale * dpr);
  ctx.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0);
  game.resize(W);
  checkOrientation();
}
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', () => setTimeout(resize, 200));

// ---------------- screens ----------------
const SCREENS = ['scr-menu', 'scr-levels', 'scr-shop', 'scr-settings', 'scr-pause', 'scr-result'];
function show(id) {
  for (const s of SCREENS) $(s).classList.toggle('hidden', s !== id);
  const inGame = id === null;
  $('btn-pause').classList.toggle('hidden', !inGame);
  $('touch').classList.toggle('hidden', !(inGame && isTouch));
  if (id === 'scr-menu') refreshMenu();
  if (id === 'scr-levels') renderLevels();
  if (id === 'scr-shop') renderShop($('shop-list'), currentTab, ui);
}

let rotateDismissed = false;
function checkOrientation() {
  const portrait = window.innerHeight > window.innerWidth;
  $('scr-rotate').classList.toggle('hidden', !(isTouch && portrait && !rotateDismissed));
}
$('btn-rotate-ok').onclick = () => { rotateDismissed = true; checkOrientation(); };

const ui = {
  toast(msg) {
    const t = $('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(ui._tt);
    ui._tt = setTimeout(() => t.classList.remove('show'), 1800);
  },
  updateCoins() {
    document.querySelectorAll('.coins-label').forEach((e) => { e.textContent = save.coins.toLocaleString(); });
  },
  modal({ title, body, actions }) {
    $('modal-title').textContent = title;
    $('modal-body').innerHTML = body;
    const box = $('modal-actions');
    box.innerHTML = '';
    for (const a of actions) {
      const b = document.createElement('button');
      b.className = `btn ${a.cls || ''}`;
      b.textContent = a.label;
      b.onclick = () => { $('modal').classList.add('hidden'); a.onClick && a.onClick(); };
      box.append(b);
    }
    $('modal').classList.remove('hidden');
  },
};

function refreshMenu() {
  ui.updateCoins();
  $('best-label').textContent = (save.best || 0).toLocaleString();
  const next = Math.min(save.unlocked, LEVELS.length) - 1;
  $('play-sub').textContent = `Level ${next + 1} · ${LEVELS[next].name}`;
}

function renderLevels() {
  const grid = $('level-grid');
  grid.innerHTML = '';
  LEVELS.forEach((L, i) => {
    const locked = i >= save.unlocked;
    const b = document.createElement('button');
    b.className = `level ${L.stage}${locked ? ' locked' : ''}`;
    const st = save.stars[i] || 0;
    b.innerHTML = `<span class="ico">${STAGE_INFO[L.stage].icon}</span>
      <span class="num">Level ${i + 1}</span>
      <span class="name">${L.name}</span>
      <span class="num">${STAGE_INFO[L.stage].label}</span>
      <span class="lstars">${'★'.repeat(st)}<span class="off">${'★'.repeat(3 - st)}</span></span>`;
    b.onclick = () => {
      if (locked) { sfx.deny(); ui.toast('Finish the previous show to unlock'); return; }
      play(i);
    };
    grid.append(b);
  });
}

// ---------------- game flow ----------------
function play(idx) {
  sfx.click();
  tryLandscape();
  show(null);
  game.startLevel(idx);
}

game.onComplete = (r) => {
  const prevStars = save.stars[r.levelIdx] || 0;
  save.stars[r.levelIdx] = Math.max(prevStars, r.stars);
  save.unlocked = Math.min(LEVELS.length, Math.max(save.unlocked, r.levelIdx + 2));
  save.coins += r.coins + r.bonus;
  const newBest = r.score > (save.best || 0);
  save.best = Math.max(save.best || 0, r.score);
  persist();
  showResult(r, newBest);
};

game.onGameOver = (r) => {
  save.coins += r.coins;
  const newBest = r.score > (save.best || 0);
  save.best = Math.max(save.best || 0, r.score);
  persist();
  showResult(r, newBest);
};

function showResult(r, newBest) {
  show('scr-result');
  const last = r.levelIdx >= LEVELS.length - 1;
  $('res-title').textContent = r.won ? (last ? 'Grand Finale!' : ['Bravo!', 'Magnificent!', 'Showstopper!'][r.stars - 1]) : 'Show’s over!';
  $('res-score').textContent = r.score.toLocaleString();
  $('res-coins').textContent = `+${r.coins + r.bonus}`;
  $('res-combo').textContent = `x${r.bestCombo}`;
  const notes = [];
  if (newBest) notes.push('🏆 New high score!');
  if (r.won && r.bonus) notes.push(`Includes ${r.bonus} bonus coins.`);
  if (!r.won) notes.push('Tip: hold jump for a higher leap, tap for a short hop.');
  if (r.won && last) notes.push('You conquered every act. Go for 3 stars on all of them!');
  $('res-note').textContent = notes.join(' ');
  const stars = $('res-stars').children;
  $('res-stars').classList.toggle('hidden', !r.won);
  for (let i = 0; i < 3; i++) {
    stars[i].classList.remove('on');
    if (i < r.stars) setTimeout(() => { stars[i].classList.add('on'); sfx.clear(i * 3 + 1); }, 350 + i * 300);
  }
  const next = $('btn-next');
  next.classList.toggle('hidden', !r.won || last);
  next.onclick = () => play(r.levelIdx + 1);
  $('btn-retry').onclick = () => play(r.levelIdx);
  $('btn-retry').classList.toggle('primary', !r.won);
}

function toMenu() {
  sfx.click();
  game.attract(LEVELS[Math.min(save.unlocked, LEVELS.length) - 1].stage);
  show('scr-menu');
}

function pauseGame() {
  if (!game.pause()) return;
  stopMusic();
  $('p-music').checked = save.music;
  $('p-sfx').checked = save.sfx;
  show('scr-pause');
}
function resumeGame() {
  sfx.click();
  show(null);
  game.resume();
  startMusic('game');
}

// ---------------- buttons ----------------
let currentTab = 'outfits';
$('btn-play').onclick = () => play(Math.min(save.unlocked, LEVELS.length) - 1);
$('btn-levels').onclick = () => { sfx.click(); show('scr-levels'); };
$('btn-shop').onclick = () => { sfx.click(); show('scr-shop'); };
$('btn-settings').onclick = () => {
  sfx.click();
  $('set-music').checked = save.music;
  $('set-sfx').checked = save.sfx;
  $('set-vibrate').checked = save.vibrate;
  show('scr-settings');
};
document.querySelectorAll('.back').forEach((b) => { b.onclick = () => { sfx.click(); show('scr-menu'); }; });
document.querySelectorAll('.tab').forEach((t) => {
  t.onclick = () => {
    sfx.click();
    currentTab = t.dataset.tab;
    document.querySelectorAll('.tab').forEach((x) => x.classList.toggle('active', x === t));
    renderShop($('shop-list'), currentTab, ui);
  };
});
$('btn-pause').onclick = () => { sfx.click(); pauseGame(); };
$('btn-resume').onclick = resumeGame;
$('btn-restart').onclick = () => play(game.levelIdx);
$('btn-quit').onclick = toMenu;
$('btn-menu').onclick = toMenu;

function bindToggle(el, key, apply) {
  el.onchange = () => {
    save[key] = el.checked;
    persist();
    apply && apply(el.checked);
    sfx.click();
  };
}
bindToggle($('set-music'), 'music', setMusic);
bindToggle($('set-sfx'), 'sfx', setSfx);
bindToggle($('set-vibrate'), 'vibrate', (on) => on && navigator.vibrate && navigator.vibrate(40));
bindToggle($('p-music'), 'music', setMusic);
bindToggle($('p-sfx'), 'sfx', setSfx);
$('btn-reset').onclick = () => ui.modal({
  title: 'Reset progress?',
  body: 'This deletes your coins, levels, stars and purchases on this device.',
  actions: [
    { label: 'Cancel' },
    { label: 'Reset', cls: 'danger', onClick: () => { resetSave(); setMusic(true); setSfx(true); ui.toast('Progress reset'); show('scr-menu'); } },
  ],
});

// ---------------- input ----------------
const keys = { left: false, right: false, kbJump: false, touchJump: false, tLeft: false, tRight: false };
function syncInput() {
  game.input.left = keys.left || keys.tLeft;
  game.input.right = keys.right || keys.tRight;
  game.input.jumpHeld = keys.kbJump || keys.touchJump;
}

window.addEventListener('keydown', (e) => {
  initAudio();
  const k = e.key;
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', ' ', 'Spacebar'].includes(k) && game.state === 'playing') e.preventDefault();
  if (k === 'ArrowLeft' || k === 'a' || k === 'A') keys.left = true;
  if (k === 'ArrowRight' || k === 'd' || k === 'D') keys.right = true;
  if (k === ' ' || k === 'ArrowUp' || k === 'w' || k === 'W') {
    if (!e.repeat) game.pressJump();
    keys.kbJump = true;
  }
  if ((k === 'p' || k === 'P' || k === 'Escape') && !e.repeat) {
    if (game.state === 'playing') pauseGame();
    else if (game.state === 'paused') resumeGame();
  }
  syncInput();
});
window.addEventListener('keyup', (e) => {
  const k = e.key;
  if (k === 'ArrowLeft' || k === 'a' || k === 'A') keys.left = false;
  if (k === 'ArrowRight' || k === 'd' || k === 'D') keys.right = false;
  if (k === ' ' || k === 'ArrowUp' || k === 'w' || k === 'W') keys.kbJump = false;
  syncInput();
});
window.addEventListener('blur', () => { Object.keys(keys).forEach((k) => { keys[k] = false; }); syncInput(); });

// Touch buttons support multi-touch: hold ▶ and tap JUMP at the same time.
function holdButton(el, onDown, onUp) {
  el.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    initAudio();
    el.setPointerCapture?.(e.pointerId);
    el.classList.add('down');
    onDown();
    syncInput();
  });
  const up = () => { el.classList.remove('down'); onUp(); syncInput(); };
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);
  el.addEventListener('lostpointercapture', up);
}
holdButton($('t-left'), () => { keys.tLeft = true; }, () => { keys.tLeft = false; });
holdButton($('t-right'), () => { keys.tRight = true; }, () => { keys.tRight = false; });
holdButton($('t-jump'), () => { keys.touchJump = true; game.pressJump(); }, () => { keys.touchJump = false; });

// Tap anywhere on the game to jump, too.
canvas.addEventListener('pointerdown', (e) => {
  initAudio();
  if (game.state !== 'playing') return;
  e.preventDefault();
  keys.touchJump = true;
  game.pressJump();
  syncInput();
});
window.addEventListener('pointerup', () => { if (keys.touchJump && !$('t-jump').classList.contains('down')) { keys.touchJump = false; syncInput(); } });
document.addEventListener('pointerdown', () => initAudio(), { capture: true });
document.addEventListener('contextmenu', (e) => e.preventDefault());

// Pause automatically when the app goes to the background.
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { pauseGame(); suspendAudio(); }
  else resumeAudio();
});

// ---------------- fullscreen + landscape on phones ----------------
async function tryLandscape() {
  if (!isTouch || isStandalone) return;
  try {
    if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
      await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    }
    await screen.orientation?.lock?.('landscape');
  } catch (e) { /* not supported (e.g. iPhone Safari) — that's fine */ }
}

// ---------------- install as an app (PWA) ----------------
let deferredPrompt = null;
const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredPrompt = e;
  $('btn-install').classList.remove('hidden');
});
window.addEventListener('appinstalled', () => {
  deferredPrompt = null;
  $('btn-install').classList.add('hidden');
  ui.toast('Installed! Find Big Top Bounce on your home screen.');
});
if (isIOS && !isStandalone) $('btn-install').classList.remove('hidden');
$('btn-install').onclick = async () => {
  sfx.click();
  if (deferredPrompt) {
    deferredPrompt.prompt();
    await deferredPrompt.userChoice;
    deferredPrompt = null;
    $('btn-install').classList.add('hidden');
  } else if (isIOS) {
    ui.modal({
      title: 'Install on iPhone / iPad',
      body: '1. Tap the <b>Share</b> button in Safari (square with an arrow).<br>2. Choose <b>Add to Home Screen</b>.<br>3. Tap <b>Add</b>. The game now opens full-screen and works offline.',
      actions: [{ label: 'Got it', cls: 'primary' }],
    });
  }
};

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}

// ---------------- main loop ----------------
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  game.update(dt);
  game.render();
  requestAnimationFrame(frame);
}

resize();
game.attract(LEVELS[Math.min(save.unlocked, LEVELS.length) - 1].stage);
show('scr-menu');
requestAnimationFrame(frame);

// Handy for debugging in the browser console: window.bigtop.game
window.bigtop = { game, save };
