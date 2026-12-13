// Every graphic in the game is drawn with code on a <canvas>.
// No image files are needed, and everything stays sharp on any screen.

export const SKINS = {
  ruby:     { name: 'Ruby',     main: '#ef3b5d', dark: '#a61e3c', accent: '#ffd166', hat: '#ffd166', price: 0 },
  sapphire: { name: 'Sapphire', main: '#3a86ff', dark: '#1d4fb8', accent: '#ffffff', hat: '#8ecae6', price: 150 },
  emerald:  { name: 'Emerald',  main: '#1fb58f', dark: '#0d6e57', accent: '#ffe066', hat: '#ff8fab', price: 300 },
  golden:   { name: 'Golden',   main: '#f7b500', dark: '#b07800', accent: '#fff4b8', hat: '#ffffff', glow: '#ffd84d', price: 600 },
  neon:     { name: 'Neon',     main: '#ff2bd6', dark: '#8a0f78', accent: '#00f5d4', hat: '#00f5d4', glow: '#00f5d4', price: 1000 },
};

export const THEMES = {
  fire: { top: '#1d0820', wallA: '#d7264f', wallB: '#ffe9d6', crowd: ['#5b1a35', '#7a2442', '#3f1027', '#962f4f'], barrier: '#2b0c25', floorA: '#f2c27b', floorB: '#d99a52', light: '255,214,150' },
  wire: { top: '#0b0a26', wallA: '#6a35a8', wallB: '#efe2ff', crowd: ['#2a1d52', '#3a2a6b', '#1e1540', '#4b3787'], barrier: '#150f33', floorA: '#3a2f6b', floorB: '#251d4a', light: '190,170,255' },
  ball: { top: '#06202a', wallA: '#0f9a9c', wallB: '#fff3d6', crowd: ['#0c3a44', '#14505c', '#082a32', '#1d6370'], barrier: '#06252c', floorA: '#ffd36e', floorB: '#e8a93c', light: '170,255,240' },
};

const TAU = Math.PI * 2;

// ---------------- helpers ----------------
function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function hash(n) { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); }

export function flame(ctx, x, y, size, t, seed) {
  const f = 0.75 + 0.35 * Math.sin(t * 18 + seed * 7) + 0.15 * Math.sin(t * 31 + seed * 3);
  const layers = [['#ff3d00', 1], ['#ff9500', 0.7], ['#ffe66d', 0.42]];
  for (const [c, k] of layers) {
    const s = size * k;
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.moveTo(x, y - s * 2.1 * f);
    ctx.quadraticCurveTo(x + s * 1.05, y - s * 0.4, x + s * 0.55, y + s * 0.35);
    ctx.quadraticCurveTo(x, y + s * 0.7, x - s * 0.55, y + s * 0.35);
    ctx.quadraticCurveTo(x - s * 1.05, y - s * 0.4, x, y - s * 2.1 * f);
    ctx.fill();
  }
}

// ---------------- background ----------------
let vignetteCache = { w: 0, h: 0, g: null };

export function drawBackground(ctx, W, H, camX, t, stage, ground) {
  const th = THEMES[stage];

  // dark dome
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, th.top);
  g.addColorStop(0.55, th.barrier);
  g.addColorStop(1, th.top);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // tent stripes (far parallax)
  const sw = 70, off = -((camX * 0.12) % (sw * 2));
  const wallTop = 46, wallBot = 300;
  for (let x = off - sw * 2; x < W + sw * 2; x += sw * 2) {
    ctx.fillStyle = th.wallA;
    ctx.beginPath();
    ctx.moveTo(x, wallBot); ctx.lineTo(x + sw * 0.15, wallTop); ctx.lineTo(x + sw * 0.85, wallTop); ctx.lineTo(x + sw, wallBot);
    ctx.fill();
    ctx.fillStyle = th.wallB;
    ctx.globalAlpha = 0.9;
    ctx.beginPath();
    ctx.moveTo(x + sw, wallBot); ctx.lineTo(x + sw * 1.15, wallTop); ctx.lineTo(x + sw * 1.85, wallTop); ctx.lineTo(x + sw * 2, wallBot);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  // shade the wall so it sits in the dark
  const sg = ctx.createLinearGradient(0, wallTop, 0, wallBot);
  sg.addColorStop(0, 'rgba(0,0,0,0.55)');
  sg.addColorStop(1, 'rgba(0,0,0,0.25)');
  ctx.fillStyle = sg;
  ctx.fillRect(0, wallTop, W, wallBot - wallTop);

  // scalloped drape across the top
  ctx.fillStyle = th.wallA;
  ctx.fillRect(0, 0, W, wallTop);
  const sc = 48, soff = -((camX * 0.12) % sc);
  for (let x = soff - sc; x < W + sc; x += sc) {
    ctx.beginPath();
    ctx.arc(x + sc / 2, wallTop, sc / 2, 0, Math.PI);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.fillRect(0, wallTop - 6, W, 3);

  // string lights
  const lsp = 160, loff = -((camX * 0.2) % lsp);
  for (let x = loff - lsp; x < W + lsp; x += lsp) {
    ctx.strokeStyle = 'rgba(0,0,0,0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, 70);
    ctx.quadraticCurveTo(x + lsp / 2, 120, x + lsp, 70);
    ctx.stroke();
    for (let k = 1; k < 6; k++) {
      const u = k / 6;
      const bx = x + lsp * u;
      const by = 70 + 2 * u * (1 - u) * 50;
      const idx = Math.round((x - loff) / lsp) * 6 + k;
      const on = Math.sin(t * 3 + idx * 1.7) > -0.3;
      const col = ['#ffd166', '#ff6b9d', '#6bf3ff', '#b8ff6b'][idx & 3];
      ctx.fillStyle = on ? col : 'rgba(80,80,80,0.6)';
      ctx.beginPath(); ctx.arc(bx, by + 4, 4, 0, TAU); ctx.fill();
      if (on) {
        ctx.globalAlpha = 0.25;
        ctx.beginPath(); ctx.arc(bx, by + 4, 10, 0, TAU); ctx.fill();
        ctx.globalAlpha = 1;
      }
    }
  }

  // crowd (mid parallax)
  const rows = [{ y: 268, s: 0.3, r: 11 }, { y: 300, s: 0.38, r: 12.5 }, { y: 334, s: 0.46, r: 14 }];
  rows.forEach((row, ri) => {
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(0, row.y + row.r * 0.6, W, row.r * 1.6);
    const sp = row.r * 2.3;
    const start = Math.floor((camX * row.s) / sp) - 1;
    for (let i = start; i < start + W / sp + 3; i++) {
      const x = i * sp - camX * row.s;
      const h = hash(i * 3.1 + ri * 17);
      const bob = Math.max(0, Math.sin(t * (3 + h * 3) + i)) * (h > 0.7 ? 6 : 2);
      ctx.fillStyle = th.crowd[Math.floor(h * 4)];
      ctx.beginPath();
      ctx.arc(x, row.y - bob, row.r, 0, TAU);
      ctx.fill();
      ctx.fillRect(x - row.r * 1.05, row.y - bob + row.r * 0.6, row.r * 2.1, row.r * 1.6);
      if (h > 0.86) { // waving arm
        ctx.strokeStyle = th.crowd[Math.floor(h * 4)];
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(x + row.r * 0.8, row.y - bob + row.r);
        ctx.lineTo(x + row.r * 1.4 + Math.sin(t * 8 + i) * 4, row.y - bob - row.r * 1.3);
        ctx.stroke();
      }
    }
  });

  // arena barrier
  const by = 360;
  ctx.fillStyle = th.barrier;
  ctx.fillRect(0, by, W, 26);
  const pw = 120, poff = -((camX * 0.6) % pw);
  for (let x = poff - pw; x < W + pw; x += pw) {
    ctx.fillStyle = th.wallA;
    rr(ctx, x + 6, by + 4, pw - 12, 18, 5); ctx.fill();
    ctx.fillStyle = '#ffd166';
    star(ctx, x + pw / 2, by + 13, 6, 2.6);
  }

  // floor
  if (stage === 'wire') {
    // deep floor far below + safety net
    const fg = ctx.createLinearGradient(0, by + 26, 0, H);
    fg.addColorStop(0, th.floorB); fg.addColorStop(1, '#0a0820');
    ctx.fillStyle = fg;
    ctx.fillRect(0, by + 26, W, H - by - 26);
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 1;
    const ns = 22, noff = -((camX * 0.9) % ns);
    ctx.beginPath();
    for (let x = noff - ns; x < W + ns; x += ns) { ctx.moveTo(x, H - 40); ctx.lineTo(x + 30, H); ctx.moveTo(x + 30, H - 40); ctx.lineTo(x, H); }
    ctx.stroke();
    // wire posts every 1400px
    const post = 1400;
    const ps = Math.floor(camX / post);
    for (let i = ps; i < ps + 3; i++) {
      const x = i * post - camX + 60;
      ctx.fillStyle = '#c9c9d9';
      ctx.fillRect(x - 5, ground, 10, H - ground);
      ctx.fillStyle = '#ffd166';
      ctx.fillRect(x - 12, ground - 6, 24, 8);
    }
    // the wire
    ctx.strokeStyle = '#e8e8f0';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(0, ground + 1); ctx.lineTo(W, ground + 1); ctx.stroke();
    ctx.strokeStyle = 'rgba(0,0,0,0.4)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(0, ground + 3); ctx.lineTo(W, ground + 3); ctx.stroke();
  } else {
    const fg = ctx.createLinearGradient(0, by + 26, 0, H);
    fg.addColorStop(0, th.floorB); fg.addColorStop(0.3, th.floorA); fg.addColorStop(1, th.floorB);
    ctx.fillStyle = fg;
    ctx.fillRect(0, by + 26, W, H - by - 26);
    // ring curb
    ctx.fillStyle = th.wallA;
    ctx.fillRect(0, by + 26, W, 10);
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    const cw = 40, coff = -(camX % cw);
    for (let x = coff - cw; x < W + cw; x += cw * 2) ctx.fillRect(x, by + 26, cw, 10);
    // sawdust specks
    ctx.fillStyle = 'rgba(90,50,10,0.18)';
    const cell = 60, cs = Math.floor(camX / cell);
    for (let i = cs; i < cs + W / cell + 2; i++) {
      for (let k = 0; k < 3; k++) {
        const sx = i * cell - camX + hash(i * 7 + k) * cell;
        const sy = by + 44 + hash(i * 13 + k * 5) * (H - by - 50);
        ctx.fillRect(sx, sy, 3, 2);
      }
    }
  }

  // sweeping spotlights
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 2; i++) {
    const cx = W * (i === 0 ? 0.25 : 0.75) + Math.sin(t * 0.6 + i * 2) * W * 0.18;
    const sx = W * (i === 0 ? 0.1 : 0.9);
    const lg = ctx.createLinearGradient(0, 0, 0, H);
    lg.addColorStop(0, `rgba(${th.light},0.14)`);
    lg.addColorStop(1, `rgba(${th.light},0.02)`);
    ctx.fillStyle = lg;
    ctx.beginPath();
    ctx.moveTo(sx - 10, 0); ctx.lineTo(sx + 10, 0); ctx.lineTo(cx + 120, ground + 20); ctx.lineTo(cx - 120, ground + 20);
    ctx.fill();
    ctx.fillStyle = `rgba(${th.light},0.10)`;
    ctx.beginPath(); ctx.ellipse(cx, ground + 14, 130, 18, 0, 0, TAU); ctx.fill();
  }
  ctx.restore();
}

export function drawVignette(ctx, W, H) {
  if (vignetteCache.w !== W || vignetteCache.h !== H) {
    const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, W * 0.75);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,0.55)');
    vignetteCache = { w: W, h: H, g };
  }
  ctx.fillStyle = vignetteCache.g;
  ctx.fillRect(0, 0, W, H);
}

export function star(ctx, x, y, r, ir, rot = -Math.PI / 2) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 ? ir : r;
    const a = rot + (i * Math.PI) / 5;
    ctx.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad);
  }
  ctx.closePath();
  ctx.fill();
}

// ---------------- the hero: Pip the acrobat ----------------
// (x, y) = point where the feet touch. pose: 'run' | 'ride' | 'wire' | 'ball' | 'cheer'
export function drawAcrobat(ctx, x, y, o) {
  const skin = SKINS[o.skin] || SKINS.ruby;
  const t = o.t || 0;
  const ph = o.phase || 0;
  const air = o.air || false;
  ctx.save();
  ctx.translate(x, y);
  if (o.scale) ctx.scale(o.scale, o.scale);
  if (o.tilt) ctx.rotate(o.tilt);

  if (skin.glow) { ctx.shadowColor = skin.glow; ctx.shadowBlur = 14; }

  // legs
  ctx.lineCap = 'round';
  ctx.lineWidth = 7;
  ctx.strokeStyle = skin.dark;
  if (o.pose === 'ride') {
    ctx.beginPath();
    ctx.moveTo(-3, -24); ctx.lineTo(10, -16); ctx.lineTo(8, -4);
    ctx.moveTo(3, -24); ctx.lineTo(-8, -14); ctx.lineTo(-10, -4);
    ctx.stroke();
  } else {
    const swing = air ? 0.5 : Math.sin(ph) * 0.55;
    for (const s of [1, -1]) {
      const a = swing * s;
      const kx = Math.sin(a) * 13, ky = -28 + Math.cos(a) * 13;
      const fx = kx + Math.sin(a * (air ? -1 : 0.6)) * 12, fy = air ? ky + 10 : -1;
      ctx.beginPath(); ctx.moveTo(0, -28); ctx.lineTo(kx, ky); ctx.lineTo(fx, fy); ctx.stroke();
      ctx.fillStyle = '#222';
      ctx.beginPath(); ctx.ellipse(fx + 3, fy, 5, 3, 0, 0, TAU); ctx.fill();
    }
  }

  // body (leotard)
  ctx.fillStyle = skin.main;
  rr(ctx, -12, -54, 24, 30, 9); ctx.fill();
  ctx.fillStyle = skin.accent;
  ctx.beginPath(); ctx.moveTo(0, -50); ctx.lineTo(6, -39); ctx.lineTo(0, -28); ctx.lineTo(-6, -39); ctx.closePath(); ctx.fill();
  ctx.fillStyle = skin.dark;
  ctx.fillRect(-12, -30, 24, 5);

  // arms
  ctx.lineWidth = 6;
  ctx.strokeStyle = skin.main;
  let armA;
  if (o.pose === 'cheer' || air) armA = [-2.4, -0.7];
  else if (o.pose === 'wire' || o.pose === 'ball') armA = [-2.9 + Math.sin(t * 3) * 0.12, -0.25 + Math.sin(t * 3) * 0.12];
  else if (o.pose === 'ride') armA = [-2.6, -0.5 + Math.sin(t * 6) * 0.2];
  else armA = [2.2 + Math.sin(ph) * 0.5, 0.9 - Math.sin(ph) * 0.5];
  const hands = [];
  for (const a of armA) {
    const hx = Math.cos(a) * 20, hy = -48 + Math.sin(a) * 20;
    ctx.beginPath(); ctx.moveTo(0, -48); ctx.lineTo(hx, hy); ctx.stroke();
    hands.push([hx, hy]);
  }
  ctx.fillStyle = '#fff';
  for (const [hx, hy] of hands) { ctx.beginPath(); ctx.arc(hx, hy, 3.6, 0, TAU); ctx.fill(); }

  // balance pole on the wire
  if (o.pose === 'wire') {
    ctx.strokeStyle = '#f5e6c8'; ctx.lineWidth = 3;
    const [l, r] = hands;
    const dx = r[0] - l[0], dy = r[1] - l[1];
    ctx.beginPath(); ctx.moveTo(l[0] - dx * 1.4, l[1] - dy * 1.4); ctx.lineTo(r[0] + dx * 1.4, r[1] + dy * 1.4); ctx.stroke();
    ctx.fillStyle = skin.accent;
    ctx.beginPath(); ctx.arc(l[0] - dx * 1.4, l[1] - dy * 1.4, 4, 0, TAU); ctx.arc(r[0] + dx * 1.4, r[1] + dy * 1.4, 4, 0, TAU); ctx.fill();
  }

  ctx.shadowBlur = 0;

  // ruffle collar
  ctx.fillStyle = '#fff';
  for (let i = 0; i < 7; i++) {
    const a = Math.PI + (i / 6) * Math.PI;
    ctx.beginPath(); ctx.arc(Math.cos(a) * 11, -53 + Math.sin(a) * -1 + 2, 4.5, 0, TAU); ctx.fill();
  }

  // head
  ctx.fillStyle = '#ffd7b5';
  ctx.beginPath(); ctx.arc(0, -66, 12, 0, TAU); ctx.fill();
  ctx.fillStyle = '#ff9a9a';
  ctx.globalAlpha = 0.7;
  ctx.beginPath(); ctx.arc(7, -62, 3.2, 0, TAU); ctx.arc(-5, -62, 3.2, 0, TAU); ctx.fill();
  ctx.globalAlpha = 1;
  // eyes (blink)
  ctx.fillStyle = '#1b1b2f';
  const blink = Math.sin(t * 2.3) > 0.97;
  if (blink) { ctx.fillRect(1, -68, 5, 1.6); ctx.fillRect(-6, -68, 4, 1.6); }
  else { ctx.beginPath(); ctx.arc(4, -67, 2, 0, TAU); ctx.arc(-3, -67, 2, 0, TAU); ctx.fill(); }
  // smile
  ctx.strokeStyle = '#1b1b2f'; ctx.lineWidth = 1.6;
  ctx.beginPath();
  if (o.hurt) ctx.arc(1, -58, 4, Math.PI + 0.4, -0.4); // frown
  else ctx.arc(1, -63, 4, 0.2, Math.PI - 0.2);         // smile
  ctx.stroke();
  // hair tuft
  ctx.fillStyle = '#5a3a22';
  ctx.beginPath(); ctx.arc(-9, -70, 5, 0, TAU); ctx.arc(-11, -64, 4, 0, TAU); ctx.fill();

  // pointed hat + pompom
  ctx.fillStyle = skin.hat;
  ctx.beginPath(); ctx.moveTo(-11, -74); ctx.lineTo(11, -74); ctx.lineTo(4, -98); ctx.closePath(); ctx.fill();
  ctx.fillStyle = skin.main;
  ctx.beginPath(); ctx.moveTo(-7, -82); ctx.lineTo(8, -82); ctx.lineTo(7, -86); ctx.lineTo(-5, -86); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.arc(4 + Math.sin(t * 8) * 1.5, -99, 4.5, 0, TAU); ctx.fill();

  ctx.restore();
}

// ---------------- mounts ----------------
export function drawLion(ctx, x, y, ph, air) {
  ctx.save();
  ctx.translate(x, y);
  const legSwing = air ? 0.7 : Math.sin(ph * 1.2);
  // tail
  ctx.strokeStyle = '#d98a2b'; ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-40, -40); ctx.quadraticCurveTo(-62, -50 + Math.sin(ph) * 6, -60, -66 + Math.sin(ph) * 8); ctx.stroke();
  ctx.fillStyle = '#7a3e12';
  ctx.beginPath(); ctx.arc(-60, -68 + Math.sin(ph) * 8, 6, 0, TAU); ctx.fill();
  // legs
  ctx.strokeStyle = '#c87420'; ctx.lineWidth = 9;
  const legs = [[-28, 1], [-18, -1], [22, -1], [32, 1]];
  for (const [lx, s] of legs) {
    const a = legSwing * 0.55 * s;
    ctx.beginPath(); ctx.moveTo(lx, -30); ctx.lineTo(lx + Math.sin(a) * 22, -30 + Math.cos(a) * 22 + (air ? -6 : 0)); ctx.stroke();
  }
  // body
  const bg = ctx.createLinearGradient(0, -60, 0, -20);
  bg.addColorStop(0, '#f6b04a'); bg.addColorStop(1, '#d9862a');
  ctx.fillStyle = bg;
  ctx.beginPath(); ctx.ellipse(0, -40, 44, 20, 0, 0, TAU); ctx.fill();
  // saddle blanket
  ctx.fillStyle = '#7b2cbf';
  rr(ctx, -16, -60, 30, 16, 4); ctx.fill();
  ctx.fillStyle = '#ffd166';
  ctx.fillRect(-16, -48, 30, 3);
  // mane
  ctx.fillStyle = '#8a3f10';
  ctx.beginPath();
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * TAU;
    const r = i % 2 ? 19 : 25;
    ctx.lineTo(44 + Math.cos(a) * r, -54 + Math.sin(a) * r);
  }
  ctx.closePath(); ctx.fill();
  // face
  ctx.fillStyle = '#f6b04a';
  ctx.beginPath(); ctx.arc(46, -54, 14, 0, TAU); ctx.fill();
  ctx.fillStyle = '#fbe3b8';
  ctx.beginPath(); ctx.ellipse(52, -48, 8, 6, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#3b1d0a';
  ctx.beginPath(); ctx.arc(50, -58, 2, 0, TAU); ctx.arc(42, -58, 2, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.moveTo(53, -52); ctx.lineTo(58, -52); ctx.lineTo(55.5, -49); ctx.fill();
  ctx.restore();
}

export function drawBigBall(ctx, x, y, angle) {
  const r = 32;
  ctx.save();
  ctx.translate(x, y - r);
  ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.clip();
  ctx.fillStyle = '#fff';
  ctx.fillRect(-r, -r, r * 2, r * 2);
  const cols = ['#ef3b5d', '#3a86ff', '#ffd166', '#1fb58f'];
  for (let i = 0; i < 8; i++) {
    const a = angle + (i / 8) * TAU;
    ctx.fillStyle = cols[i % 4];
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, r, a, a + TAU / 16);
    ctx.fill();
  }
  const hg = ctx.createRadialGradient(-10, -12, 2, 0, 0, r);
  hg.addColorStop(0, 'rgba(255,255,255,0.6)');
  hg.addColorStop(0.4, 'rgba(255,255,255,0)');
  hg.addColorStop(1, 'rgba(0,0,0,0.35)');
  ctx.fillStyle = hg;
  ctx.fillRect(-r, -r, r * 2, r * 2);
  ctx.restore();
}

// ---------------- obstacles ----------------
// Fire ring drawn in two halves so the hero passes *through* it.
export function drawRing(ctx, x, cy, ry, t, seed, half) {
  const rx = 22;
  const a0 = half === 'back' ? Math.PI / 2 : -Math.PI / 2;
  const a1 = a0 + Math.PI;
  ctx.lineWidth = 7;
  ctx.strokeStyle = half === 'back' ? '#9a6a12' : '#ffcf4d';
  ctx.beginPath(); ctx.ellipse(x, cy, rx, ry, 0, a0, a1); ctx.stroke();
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const n = 14;
  for (let i = 0; i <= n; i++) {
    const a = a0 + (i / n) * Math.PI;
    const fx = x + Math.cos(a) * rx, fy = cy + Math.sin(a) * ry;
    flame(ctx, fx, fy, half === 'back' ? 7 : 9, t, seed + i);
  }
  ctx.restore();
}

export function drawPot(ctx, x, y, t, seed) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = '#3b3f58';
  ctx.beginPath(); ctx.moveTo(-18, -30); ctx.lineTo(18, -30); ctx.lineTo(12, 0); ctx.lineTo(-12, 0); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#6c7398';
  rr(ctx, -22, -36, 44, 9, 4); ctx.fill();
  ctx.fillStyle = '#ffd166';
  ctx.fillRect(-14, -20, 28, 3);
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 4; i++) flame(ctx, -12 + i * 8, -36, 9 + (i % 2) * 3, t, seed + i);
  ctx.restore();
}

export function drawMonkey(ctx, x, y, t, ph, blue) {
  const fur = blue ? '#3d6fe0' : '#8a5a2e';
  const furD = blue ? '#24439a' : '#5e3a1b';
  const face = blue ? '#cfe1ff' : '#f2cfa0';
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(-1, 1); // faces left, toward the hero
  // tail
  ctx.strokeStyle = furD; ctx.lineWidth = 4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-10, -18); ctx.quadraticCurveTo(-28, -20, -26, -38); ctx.quadraticCurveTo(-24, -48, -16, -44); ctx.stroke();
  // legs
  ctx.lineWidth = 6; ctx.strokeStyle = furD;
  const s = Math.sin(ph * 2) * 0.6;
  ctx.beginPath(); ctx.moveTo(-4, -14); ctx.lineTo(-4 + Math.sin(s) * 10, 0); ctx.moveTo(6, -14); ctx.lineTo(6 - Math.sin(s) * 10, 0); ctx.stroke();
  // body
  ctx.fillStyle = fur;
  ctx.beginPath(); ctx.ellipse(1, -22, 13, 12, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = face;
  ctx.beginPath(); ctx.ellipse(3, -20, 7, 8, 0, 0, TAU); ctx.fill();
  // little vest
  ctx.fillStyle = blue ? '#ffd166' : '#ef3b5d';
  ctx.fillRect(-10, -30, 6, 14);
  // arms
  ctx.strokeStyle = fur; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(8, -26); ctx.lineTo(18, -34 + Math.sin(ph * 2) * 4); ctx.stroke();
  // head
  ctx.fillStyle = fur;
  ctx.beginPath(); ctx.arc(4, -40, 11, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.arc(-6, -42, 4.5, 0, TAU); ctx.arc(14, -42, 4.5, 0, TAU); ctx.fill();
  ctx.fillStyle = face;
  ctx.beginPath(); ctx.ellipse(6, -38, 7, 6, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#1b1b2f';
  ctx.beginPath(); ctx.arc(4, -40, 1.6, 0, TAU); ctx.arc(9, -40, 1.6, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#1b1b2f'; ctx.lineWidth = 1.3;
  ctx.beginPath(); ctx.arc(7, -36, 2.5, 0.2, Math.PI - 0.2); ctx.stroke();
  // tiny fez
  ctx.fillStyle = blue ? '#ffd166' : '#ef3b5d';
  ctx.fillRect(0, -54, 8, 5);
  ctx.restore();
}

export function drawDrum(ctx, x, y, angle) {
  const r = 26;
  ctx.save();
  ctx.translate(x, y - r);
  ctx.rotate(angle);
  ctx.fillStyle = '#ef3b5d';
  ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.arc(0, 0, r - 6, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 3;
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU;
    ctx.moveTo(Math.cos(a) * (r - 6), Math.sin(a) * (r - 6));
    ctx.lineTo(Math.cos(a + 0.5) * (r - 6), Math.sin(a + 0.5) * (r - 6));
  }
  ctx.stroke();
  ctx.fillStyle = '#3a86ff';
  star(ctx, 0, 0, 8, 3.5);
  ctx.restore();
}

export function drawHurdle(ctx, x, y, h, t) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = '#e9e9f2';
  ctx.fillRect(-16, -h, 6, h);
  ctx.fillRect(10, -h, 6, h);
  // striped bar
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = i % 2 ? '#fff' : '#3a86ff';
    ctx.fillRect(-20 + i * 7, -h - 4, 7, 10);
  }
  // juggling pins on top
  for (const px of [-12, 0, 12]) {
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.ellipse(px, -h - 14, 4, 9, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ef3b5d';
    ctx.fillRect(px - 4, -h - 16, 8, 3);
  }
  // pennant
  ctx.fillStyle = '#ffd166';
  ctx.beginPath(); ctx.moveTo(16, -h - 4); ctx.lineTo(30 + Math.sin(t * 6) * 3, -h + 2); ctx.lineTo(16, -h + 8); ctx.fill();
  ctx.restore();
}

export function drawBounceBall(ctx, x, y, angle) {
  const r = 20;
  ctx.save();
  ctx.translate(x, y - r);
  ctx.rotate(angle);
  ctx.fillStyle = '#7b2cbf';
  ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fill();
  ctx.fillStyle = '#ffd166';
  star(ctx, 0, 0, r * 0.75, r * 0.32);
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.beginPath(); ctx.arc(-6, -7, 6, 0, TAU); ctx.fill();
  ctx.restore();
}

export function drawCoin(ctx, x, y, t) {
  const s = Math.cos(t * 5 + x * 0.01);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(Math.max(0.15, Math.abs(s)), 1);
  ctx.fillStyle = '#b88400';
  ctx.beginPath(); ctx.arc(0, 0, 11, 0, TAU); ctx.fill();
  ctx.fillStyle = s > 0 ? '#ffd23f' : '#ffc107';
  ctx.beginPath(); ctx.arc(0, 0, 9, 0, TAU); ctx.fill();
  ctx.fillStyle = '#fff3b0';
  star(ctx, 0, 0, 5.5, 2.4);
  ctx.restore();
}

export function drawBag(ctx, x, y, t) {
  ctx.save();
  ctx.translate(x, y + Math.sin(t * 4) * 3);
  ctx.fillStyle = '#c98b2b';
  ctx.beginPath(); ctx.ellipse(0, 4, 13, 12, 0, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.moveTo(-6, -8); ctx.lineTo(6, -8); ctx.lineTo(3, -2); ctx.lineTo(-3, -2); ctx.fill();
  ctx.fillStyle = '#ffd23f';
  star(ctx, 0, 5, 6, 2.6);
  ctx.restore();
}

export function drawShieldPickup(ctx, x, y, t) {
  ctx.save();
  ctx.translate(x, y + Math.sin(t * 3) * 5);
  const g = ctx.createRadialGradient(-4, -5, 2, 0, 0, 16);
  g.addColorStop(0, 'rgba(255,255,255,0.9)');
  g.addColorStop(0.5, 'rgba(120,220,255,0.5)');
  g.addColorStop(1, 'rgba(60,140,255,0.35)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(0, 0, 16, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(200,245,255,0.9)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#fff';
  star(ctx, 0, 0, 6, 2.5, t * 2);
  ctx.restore();
}

export function drawShieldBubble(ctx, x, y, w, h, t) {
  ctx.save();
  ctx.globalAlpha = 0.5 + 0.15 * Math.sin(t * 6);
  ctx.strokeStyle = '#9be7ff';
  ctx.lineWidth = 3;
  ctx.fillStyle = 'rgba(120,210,255,0.15)';
  ctx.beginPath(); ctx.ellipse(x, y - h / 2, w / 2 + 14, h / 2 + 12, 0, 0, TAU); ctx.fill(); ctx.stroke();
  ctx.restore();
}

export function drawPodium(ctx, x, y, t) {
  ctx.save();
  ctx.translate(x, y);
  // platform
  ctx.fillStyle = '#ef3b5d';
  rr(ctx, -70, -28, 140, 28, 6); ctx.fill();
  ctx.fillStyle = '#ffd166';
  ctx.fillRect(-70, -28, 140, 6);
  ctx.fillStyle = '#fff';
  for (let i = 0; i < 5; i++) star(ctx, -48 + i * 24, -11, 6, 2.6);
  // flag poles
  for (const px of [-62, 62]) {
    ctx.fillStyle = '#ddd';
    ctx.fillRect(px - 2, -150, 4, 122);
    const wv = Math.sin(t * 5 + px) * 4;
    for (let r = 0; r < 4; r++) for (let c = 0; c < 6; c++) {
      ctx.fillStyle = (r + c) % 2 ? '#111' : '#fff';
      ctx.fillRect(px + 2 + c * 6, -150 + r * 6 + Math.sin(c * 0.9 + t * 6) * 2 + wv * (c / 6), 6, 6);
    }
  }
  // banner
  ctx.fillStyle = '#7b2cbf';
  rr(ctx, -56, -138, 112, 30, 8); ctx.fill();
  ctx.fillStyle = '#ffd166';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('FINISH', 0, -122);
  ctx.restore();
}

export function drawMarker(ctx, x, y, text) {
  ctx.save();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  rr(ctx, x - 24, y + 14, 48, 20, 6); ctx.fill();
  ctx.fillStyle = '#3b1d4a';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y + 24);
  ctx.restore();
}

export function heart(ctx, x, y, s, filled) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.beginPath();
  ctx.moveTo(0, 4);
  ctx.bezierCurveTo(-10, -4, -6, -12, 0, -6);
  ctx.bezierCurveTo(6, -12, 10, -4, 0, 4);
  ctx.closePath();
  ctx.fillStyle = filled ? '#ff4d6d' : 'rgba(255,255,255,0.18)';
  ctx.fill();
  if (filled) { ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.beginPath(); ctx.arc(-3.5, -5, 1.6, 0, TAU); ctx.fill(); }
  ctx.restore();
}

export { rr };
