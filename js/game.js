// The game engine: level generation, physics, collisions, particles and drawing.
import { save } from './storage.js';
import { sfx, startMusic, stopMusic } from './audio.js';
import * as art from './art.js';

export const H = 540;            // logical height; width adapts to the screen
export const GROUND = 440;       // y where feet touch the floor / wire
const PX = 230;                  // hero's x position on screen
const GRAV = 2500;
const JUMP_V = 900;              // max jump height = JUMP_V² / (2·GRAV) ≈ 162px
const FONT = '"Fredoka", system-ui, sans-serif';

// Three acts, each played three times with rising difficulty.
export const LEVELS = [
  { name: 'Ring of Fire',    stage: 'fire', speed: 260, length: 7500 },
  { name: 'High Wire',       stage: 'wire', speed: 240, length: 7500 },
  { name: 'Bounce Arena',    stage: 'ball', speed: 250, length: 8000 },
  { name: 'Blazing Hoops',   stage: 'fire', speed: 295, length: 9000 },
  { name: 'Monkey Business', stage: 'wire', speed: 275, length: 9000 },
  { name: 'Drum Roll',       stage: 'ball', speed: 285, length: 9500 },
  { name: 'Inferno',         stage: 'fire', speed: 335, length: 10500 },
  { name: 'Sky Walk',        stage: 'wire', speed: 315, length: 10500 },
  { name: 'Grand Finale',    stage: 'ball', speed: 325, length: 11500 },
];

export const STAGE_INFO = {
  fire: { icon: '🔥', label: 'Lion & fire rings' },
  wire: { icon: '🐒', label: 'Tightrope & monkeys' },
  ball: { icon: '🎈', label: 'Ball rolling' },
};

// Hero hitbox per act: half-width and height (slightly forgiving).
const HITBOX = { fire: { half: 36, h: 94 }, wire: { half: 13, h: 74 }, ball: { half: 22, h: 124 } };
const RING = { cy: GROUND - 175, ry: 118, thick: 7 };

// Small seeded random generator so every level is the same each time you play it.
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const overlap = (a, b) => a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t;

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.W = 960;
    this.t = 0;
    this.state = 'attract';
    this.levelIdx = 0;
    this.stage = 'fire';
    this.camX = 0;
    this.input = { left: false, right: false, jumpHeld: false };
    this.particles = [];
    this.popups = [];
    this.obstacles = [];
    this.coins = [];
    this.pickups = [];
    this.shake = 0;
    this.player = this.newPlayer();
    this.onComplete = () => {};
    this.onGameOver = () => {};
  }

  newPlayer() {
    return { y: GROUND, vy: 0, onGround: true, jumps: 0, coyote: 0, buffer: 0, invuln: 0, shield: false, phase: 0, hurt: 0 };
  }

  resize(W) { this.W = W; }

  // ---------- level setup ----------
  startLevel(idx) {
    this.levelIdx = idx;
    const L = LEVELS[idx];
    this.L = L;
    this.stage = L.stage;
    this.camX = 0;
    this.speed = L.speed;
    this.player = this.newPlayer();
    this.lives = 3 + (save.hearts || 0);
    this.maxLives = this.lives;
    this.score = 0;
    this.runCoins = 0;
    this.hits = 0;
    this.combo = 0;
    this.bestCombo = 0;
    this.particles = [];
    this.popups = [];
    this.timer = 0;
    this.finishT = 0;
    this.podiumX = 0;
    if (save.shields > 0) {
      save.shields--;
      this.player.shield = true;
    }
    this.generate();
    this.state = 'playing';
    startMusic('game');
  }

  generate() {
    const L = this.L;
    const rnd = mulberry32(9001 + this.levelIdx * 7919);
    const d = this.levelIdx / (LEVELS.length - 1);  // 0 → 1 difficulty
    const hb = HITBOX[this.stage];
    const lead = this.W + 80 - PX;                  // distance at which movers wake up
    this.obstacles = [];
    this.coins = [];
    this.pickups = [];
    const minGap = L.speed * (0.95 - 0.22 * d) + 140;
    let m = 900; // "meeting point": where the hero meets the obstacle
    while (m < L.length - 500) {
      const r = rnd();
      let o;
      if (this.stage === 'fire') {
        if (r < 0.62) o = { type: 'ring', w: 20, vx: -(50 + 70 * d), bag: rnd() < 0.3 };
        else o = { type: 'pot', w: 34, h: 40, vx: 0 };
      } else if (this.stage === 'wire') {
        const blue = rnd() < 0.22 + 0.4 * d;
        o = blue ? { type: 'bmonkey', w: 28, h: 48, vx: -(85 + 45 * d) } : { type: 'monkey', w: 28, h: 48, vx: -(35 + 35 * d) };
      } else {
        if (r < 0.42) o = { type: 'drum', w: 44, h: 48, vx: -(60 + 70 * d) };
        else if (r < 0.68) o = { type: 'hurdle', w: 28, h: 82, vx: 0 };
        else o = { type: 'bball', w: 34, h: 38, vx: -(30 + 40 * d) };
      }
      const v = Math.abs(o.vx);
      o.x = m + (lead * v) / (L.speed + v);   // start further away so it arrives at m
      o.ph = rnd() * Math.PI * 2;
      o.seed = rnd() * 100;
      o.active = false;
      o.passed = false;
      o.hit = false;
      o.angle = 0;
      this.obstacles.push(o);

      const gap = minGap * (1 + rnd() * 0.6) + (o.type === 'bball' ? 80 : 0);
      // coins
      const cr = rnd();
      if (o.type !== 'ring' && cr < 0.45) {
        // arc over the obstacle — rewards a clean jump
        for (let k = -2; k <= 2; k++) {
          const u = k / 2.5;
          this.coins.push({ x: m + k * 42, y: GROUND - hb.h * 0.55 - 110 * (1 - u * u), taken: false });
        }
      } else if (cr < 0.8 && gap > 360) {
        const n = 3 + Math.floor(rnd() * 3);
        const sx = m + gap * 0.5 - (n - 1) * 20;
        for (let k = 0; k < n; k++) this.coins.push({ x: sx + k * 40, y: GROUND - 38, taken: false });
      }
      if (rnd() < 0.05 + 0.03 * d) this.pickups.push({ type: 'shield', x: m + gap * 0.5, y: GROUND - 150, taken: false });
      m += gap;
    }
  }

  attract(stage = 'fire') {
    this.state = 'attract';
    this.stage = stage;
    this.player = this.newPlayer();
    this.obstacles = []; this.coins = []; this.pickups = []; this.popups = [];
    startMusic('menu');
  }

  pause() {
    if (this.state !== 'playing') return false;
    this.state = 'paused';
    return true;
  }

  resume() {
    if (this.state === 'paused') this.state = 'playing';
  }

  // ---------- input ----------
  pressJump() {
    if (this.state === 'playing') this.player.buffer = 0.13;
  }

  // ---------- update ----------
  update(dt) {
    this.t += dt;
    this.updateParticles(dt);
    if (this.state === 'attract') {
      this.camX += 150 * dt;
      this.player.phase += dt * 11;
      return;
    }
    if (this.state === 'paused' || this.state === 'idle') return;

    const p = this.player;
    const L = this.L;
    const hb = HITBOX[this.stage];

    // speed control
    let mult = 1;
    if (this.state === 'playing') {
      if (this.input.right && !this.input.left) mult = 1.4;
      else if (this.input.left && !this.input.right) mult = 0.6;
    } else if (this.state === 'finishing') {
      mult = Math.max(0, 1 - this.finishT);
    } else if (this.state === 'dying') {
      mult = 0;
    }
    const v = this.speed * mult;
    this.camX += v * dt;
    p.phase += dt * (v / 22);
    const worldPX = this.camX + PX;

    // jump buffering + coyote time make the controls feel responsive
    p.buffer -= dt;
    p.coyote = p.onGround ? 0.09 : p.coyote - dt;
    if (this.state === 'playing' && p.buffer > 0) {
      if (p.onGround || p.coyote > 0) {
        p.vy = -JUMP_V; p.onGround = false; p.jumps = 1; p.buffer = 0; p.coyote = 0;
        sfx.jump();
        this.dust(worldPX, GROUND, 8);
      } else if (save.doubleJump && p.jumps === 1) {
        p.vy = -JUMP_V * 0.82; p.jumps = 2; p.buffer = 0;
        sfx.doubleJump();
        this.burst(worldPX, p.y - hb.h / 2, 14, ['#9be7ff', '#ffffff', '#ffd166'], 220);
      }
    }
    if (this.state === 'finishing' && p.onGround && this.finishT > 0.9) {
      p.vy = -520; p.onGround = false;   // celebration hops
    }
    if (!this.input.jumpHeld && p.vy < 0 && this.state === 'playing') p.vy += GRAV * 1.6 * dt; // short hop
    p.vy += GRAV * dt;
    p.y += p.vy * dt;
    if (p.y >= GROUND) {
      if (!p.onGround) {
        p.onGround = true; p.jumps = 0;
        if (p.vy > 300) { sfx.land(); this.dust(worldPX, GROUND, 6); }
      }
      p.y = GROUND; p.vy = 0;
    }
    if (p.invuln > 0) p.invuln -= dt;
    if (p.hurt > 0) p.hurt -= dt;

    // hero hitbox
    const box = { l: worldPX - hb.half, r: worldPX + hb.half, t: p.y - hb.h, b: p.y - 4 };

    // obstacles
    for (const o of this.obstacles) {
      const sx = o.x - this.camX;
      if (sx < this.W + 80) o.active = true;
      if (!o.active) continue;
      if (sx < -300) continue;
      if (this.state !== 'dying') {
        o.x += o.vx * dt;
        o.ph += dt * (o.type === 'bball' ? 2.4 : o.type === 'bmonkey' ? 2.4 : 5);
        o.angle += (o.vx * dt) / 26; // rolling things spin as they move
      }
      if (o.type === 'ring' && Math.random() < dt * 6) this.ember(o.x + (Math.random() - 0.5) * 30, RING.cy - RING.ry + Math.random() * RING.ry * 2);
      if (o.type === 'pot' && Math.random() < dt * 8) this.ember(o.x + (Math.random() - 0.5) * 20, GROUND - 50);

      if (this.state === 'playing' && !o.hit) {
        if (this.collides(o, box)) this.handleHit(o);
        else if (o.bag && !o.bagTaken) {
          const bb = { l: o.x - 14, r: o.x + 14, t: RING.cy - 14, b: RING.cy + 14 };
          if (overlap(box, bb)) {
            o.bagTaken = true;
            this.runCoins += 5; this.score += 250;
            sfx.bag();
            this.popup(o.x, RING.cy - 20, '+5 🪙', '#ffd23f');
            this.burst(o.x, RING.cy, 16, ['#ffd23f', '#fff3b0'], 200);
          }
        }
      }
      if (!o.passed && o.x + o.w / 2 < box.l) {
        o.passed = true;
        if (!o.hit && this.state === 'playing') {
          this.combo++;
          this.bestCombo = Math.max(this.bestCombo, this.combo);
          const pts = 100 * Math.min(this.combo, 8);
          this.score += pts;
          sfx.clear(this.combo);
          this.popup(worldPX, p.y - hb.h - 16, this.combo > 1 ? `+${pts} x${this.combo}` : `+${pts}`, '#ffffff');
        }
      }
    }

    // coins (+ magnet upgrade)
    for (const c of this.coins) {
      if (c.taken) continue;
      const sx = c.x - this.camX;
      if (sx < -40 || sx > this.W + 40) continue;
      if (save.magnet && this.state === 'playing') {
        const dx = worldPX - c.x, dy = (p.y - hb.h / 2) - c.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 170) { c.x += (dx / dist) * 520 * dt; c.y += (dy / dist) * 520 * dt; }
      }
      if (this.state === 'playing' && overlap(box, { l: c.x - 11, r: c.x + 11, t: c.y - 11, b: c.y + 11 })) {
        c.taken = true;
        this.runCoins++;
        this.score += 25;
        sfx.coin();
        this.burst(c.x, c.y, 6, ['#ffd23f', '#fff3b0'], 120);
      }
    }
    for (const k of this.pickups) {
      if (k.taken || this.state !== 'playing') continue;
      if (overlap(box, { l: k.x - 16, r: k.x + 16, t: k.y - 16, b: k.y + 16 })) {
        k.taken = true;
        p.shield = true;
        sfx.powerup();
        this.popup(k.x, k.y - 20, 'SHIELD!', '#9be7ff');
        this.burst(k.x, k.y, 20, ['#9be7ff', '#ffffff'], 240);
      }
    }

    // progress / finish
    if (this.state === 'playing') {
      this.score += v * dt * 0.05;
      this.timer += dt;
      if (worldPX >= L.length) this.finish();
    } else if (this.state === 'finishing') {
      this.finishT += dt;
      if (Math.random() < dt * 20) this.confetti();
      if (this.finishT > 2.6 && !this.reported) {
        this.reported = true;
        this.onComplete(this.result(true));
      }
    } else if (this.state === 'dying') {
      this.finishT += dt;
      if (this.finishT > 1.4 && !this.reported) {
        this.reported = true;
        this.onGameOver(this.result(false));
      }
    }

    this.shake = Math.max(0, this.shake - dt * 40);
    for (const pp of this.popups) { pp.life -= dt; pp.y -= 40 * dt; }
    this.popups = this.popups.filter((pp) => pp.life > 0);
  }

  collides(o, box) {
    if (o.type === 'ring') {
      if (box.r < o.x - o.w / 2 || box.l > o.x + o.w / 2) return false;
      const top = RING.cy - RING.ry + RING.thick;
      const bot = RING.cy + RING.ry - RING.thick;
      return box.b > bot || box.t < top;
    }
    let yOff = 0;
    if (o.type === 'bmonkey') yOff = Math.abs(Math.sin(o.ph)) * 55;
    if (o.type === 'bball') yOff = Math.abs(Math.sin(o.ph)) * 210;
    const ob = { l: o.x - o.w / 2, r: o.x + o.w / 2, t: GROUND - yOff - o.h, b: GROUND - yOff };
    return overlap(box, ob);
  }

  handleHit(o) {
    const p = this.player;
    if (p.invuln > 0) return;
    o.hit = true;
    const worldPX = this.camX + PX;
    if (p.shield) {
      p.shield = false;
      p.invuln = 1.0;
      sfx.shieldPop();
      this.burst(worldPX, p.y - 50, 26, ['#9be7ff', '#ffffff'], 300);
      this.popup(worldPX, p.y - 120, 'Saved!', '#9be7ff');
      return;
    }
    this.lives--;
    this.hits++;
    this.combo = 0;
    p.invuln = 1.8;
    p.hurt = 0.6;
    this.shake = 14;
    sfx.hit();
    if (save.vibrate && navigator.vibrate) navigator.vibrate(90);
    this.burst(worldPX, p.y - 50, 18, ['#ffd166', '#ff4d6d', '#ffffff'], 280, 'star');
    if (this.lives <= 0) {
      this.state = 'dying';
      this.finishT = 0;
      this.reported = false;
      p.vy = -700; p.onGround = false;
      stopMusic();
      sfx.lose();
    }
  }

  finish() {
    this.state = 'finishing';
    this.finishT = 0;
    this.reported = false;
    this.podiumX = this.camX + PX + this.speed * 0.5 + 10;
    this.player.invuln = 0;
    stopMusic();
    sfx.win();
    for (const o of this.obstacles) {
      const sx = o.x - this.camX;
      if (sx > PX && sx < this.W + 200) this.burst(o.x, GROUND - 40, 10, ['#ffffff', '#ffd166'], 200);
      if (sx > PX) o.x = -99999;
    }
  }

  result(won) {
    const stars = won ? (this.hits === 0 ? 3 : this.hits === 1 ? 2 : 1) : 0;
    const bonus = won ? 20 + this.levelIdx * 5 + stars * 5 : 0;
    return {
      won, stars, bonus,
      score: Math.floor(this.score + (won ? this.lives * 500 : 0)),
      coins: this.runCoins,
      levelIdx: this.levelIdx,
      bestCombo: this.bestCombo,
      time: this.timer,
    };
  }

  // ---------- particles ----------
  spawn(pt) { if (this.particles.length < 400) this.particles.push(pt); }
  burst(x, y, n, colors, spd, kind = 'dot') {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = spd * (0.3 + Math.random() * 0.7);
      this.spawn({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.6 + Math.random() * 0.4, max: 1, g: 500, size: 2 + Math.random() * 3, color: colors[i % colors.length], kind, rot: 0, vr: 0 });
    }
  }
  dust(x, y, n) {
    for (let i = 0; i < n; i++) this.spawn({ x: x + (Math.random() - 0.5) * 40, y, vx: (Math.random() - 0.7) * 120, vy: -Math.random() * 90, life: 0.45, max: 0.45, g: 200, size: 4 + Math.random() * 4, color: this.stage === 'wire' ? 'rgba(255,255,255,0.5)' : 'rgba(255,230,190,0.7)', kind: 'puff', rot: 0, vr: 0 });
  }
  ember(x, y) {
    this.spawn({ x, y, vx: (Math.random() - 0.5) * 30, vy: -60 - Math.random() * 80, life: 0.8, max: 0.8, g: -40, size: 1.5 + Math.random() * 2, color: Math.random() < 0.5 ? '#ffb703' : '#ff5400', kind: 'ember', rot: 0, vr: 0 });
  }
  confetti() {
    const cols = ['#ef3b5d', '#ffd166', '#3a86ff', '#1fb58f', '#ff2bd6', '#ffffff'];
    this.spawn({ x: this.camX + Math.random() * this.W, y: -10, vx: (Math.random() - 0.5) * 80, vy: 80 + Math.random() * 120, life: 3, max: 3, g: 30, size: 4 + Math.random() * 4, color: cols[Math.floor(Math.random() * cols.length)], kind: 'confetti', rot: Math.random() * 6, vr: (Math.random() - 0.5) * 10 });
  }
  updateParticles(dt) {
    for (const q of this.particles) {
      q.life -= dt; q.vy += q.g * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.rot += q.vr * dt;
      if (q.kind === 'confetti') q.vx += Math.sin(this.t * 4 + q.rot) * 20 * dt;
    }
    this.particles = this.particles.filter((q) => q.life > 0);
  }
  popup(x, y, text, color) { this.popups.push({ x, y, text, color, life: 0.9 }); }

  // ---------- drawing ----------
  render() {
    const ctx = this.ctx, W = this.W, cam = this.camX, t = this.t;
    ctx.save();
    if (this.shake > 0) ctx.translate((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake);

    art.drawBackground(ctx, W, H, cam, t, this.stage, GROUND);

    const playing = this.state !== 'attract';
    if (playing) {
      // distance markers every 50 m
      const L = this.L;
      const step = 500;
      for (let x = Math.ceil(cam / step) * step; x < cam + W + step; x += step) {
        const left = Math.max(0, Math.round((L.length - x) / 10));
        if (x > 0 && left > 0) art.drawMarker(ctx, x - cam, GROUND, `${left}m`);
      }
      if (this.state === 'finishing' || this.state === 'idle') art.drawPodium(ctx, this.podiumX - cam, GROUND, t);
      else if (L.length - cam < W + 200) art.drawPodium(ctx, L.length + this.speed * 0.5 + 10 - cam, GROUND, t);

      // ring back halves, then other obstacles
      for (const o of this.obstacles) {
        const sx = o.x - cam;
        if (sx < -80 || sx > W + 80) continue;
        if (o.type === 'ring') {
          art.drawRing(ctx, sx, RING.cy, RING.ry, t, o.seed, 'back');
          if (o.bag && !o.bagTaken) art.drawBag(ctx, sx, RING.cy, t);
        }
        else if (o.type === 'pot') art.drawPot(ctx, sx, GROUND, t, o.seed);
        else if (o.type === 'monkey') art.drawMonkey(ctx, sx, GROUND, t, o.ph, false);
        else if (o.type === 'bmonkey') art.drawMonkey(ctx, sx, GROUND - Math.abs(Math.sin(o.ph)) * 55, t, o.ph * 3, true);
        else if (o.type === 'drum') art.drawDrum(ctx, sx, GROUND, o.angle);
        else if (o.type === 'hurdle') art.drawHurdle(ctx, sx, GROUND, 70, t);
        else if (o.type === 'bball') {
          const yo = Math.abs(Math.sin(o.ph)) * 210;
          if (this.stage !== 'wire') {
            ctx.fillStyle = 'rgba(0,0,0,0.18)';
            ctx.beginPath(); ctx.ellipse(sx, GROUND, 18 * (1 - yo / 300), 4, 0, 0, Math.PI * 2); ctx.fill();
          }
          art.drawBounceBall(ctx, sx, GROUND - yo, o.ph * 2);
        }
      }
      for (const c of this.coins) {
        if (c.taken) continue;
        const sx = c.x - cam;
        if (sx > -20 && sx < W + 20) art.drawCoin(ctx, sx, c.y, t);
      }
      for (const k of this.pickups) {
        if (!k.taken && k.x - cam > -30 && k.x - cam < W + 30) art.drawShieldPickup(ctx, k.x - cam, k.y, t);
      }
    }

    this.drawHero(ctx);

    if (playing) {
      for (const o of this.obstacles) {
        const sx = o.x - cam;
        if (o.type === 'ring' && sx > -80 && sx < W + 80) art.drawRing(ctx, sx, RING.cy, RING.ry, t, o.seed + 50, 'front');
      }
    }

    // particles
    for (const q of this.particles) {
      const a = Math.max(0, Math.min(1, q.life / q.max));
      const x = q.x - cam;
      ctx.globalAlpha = a;
      ctx.fillStyle = q.color;
      if (q.kind === 'star') art.star(ctx, x, q.y, q.size * 2, q.size, q.life * 8);
      else if (q.kind === 'confetti') {
        ctx.save(); ctx.translate(x, q.y); ctx.rotate(q.rot); ctx.fillRect(-q.size / 2, -q.size / 4, q.size, q.size / 2); ctx.restore();
      } else if (q.kind === 'puff') {
        ctx.beginPath(); ctx.arc(x, q.y, q.size * (1.6 - a * 0.6), 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.beginPath(); ctx.arc(x, q.y, q.size, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.globalAlpha = 1;

    // floating score text
    ctx.font = `700 20px ${FONT}`;
    ctx.textAlign = 'center';
    for (const pp of this.popups) {
      ctx.globalAlpha = Math.min(1, pp.life * 2);
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillText(pp.text, pp.x - cam + 2, pp.y + 2);
      ctx.fillStyle = pp.color;
      ctx.fillText(pp.text, pp.x - cam, pp.y);
    }
    ctx.globalAlpha = 1;

    art.drawVignette(ctx, W, H);
    ctx.restore();

    if (playing) this.drawHud(ctx);
  }

  drawHero(ctx) {
    const p = this.player, t = this.t;
    const x = PX;
    const air = !p.onGround;
    const blink = p.invuln > 0 && Math.floor(t * 16) % 2 === 0 && this.state === 'playing';
    const skin = save.skin;
    const pose = this.state === 'finishing' ? 'cheer' : null;

    // shadow
    if (this.stage !== 'wire') {
      const hgt = GROUND - p.y;
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.beginPath(); ctx.ellipse(x + 4, GROUND + 2, (this.stage === 'fire' ? 50 : 30) * Math.max(0.4, 1 - hgt / 300), 6, 0, 0, Math.PI * 2); ctx.fill();
    }
    if (blink) return;

    const hurt = p.hurt > 0 || this.state === 'dying';
    if (this.stage === 'fire') {
      art.drawLion(ctx, x, p.y, p.phase, air);
      art.drawAcrobat(ctx, x - 2, p.y - 48, { skin, t, phase: p.phase, air: false, pose: pose || 'ride', hurt });
    } else if (this.stage === 'wire') {
      const wob = this.state === 'attract' ? Math.sin(t * 2) * 0.05 : Math.sin(t * 2.5) * 0.06 + (this.input.right ? 0.05 : 0) - (this.input.left ? 0.05 : 0);
      art.drawAcrobat(ctx, x, p.y, { skin, t, phase: p.phase, air, pose: pose || 'wire', tilt: wob, hurt });
    } else {
      art.drawBigBall(ctx, x, p.y, this.camX / 32);
      art.drawAcrobat(ctx, x, p.y - 62, { skin, t, phase: p.phase * 0.5, air, pose: pose || 'ball', hurt });
    }
    if (p.shield) {
      const hb = HITBOX[this.stage];
      art.drawShieldBubble(ctx, x, p.y, hb.half * 2, hb.h, t);
    }
  }

  drawHud(ctx) {
    const W = this.W, L = this.L;
    // hearts
    for (let i = 0; i < this.maxLives; i++) art.heart(ctx, 26 + i * 30, 30, 1.45, i < this.lives);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = `700 20px ${FONT}`;
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillText(`${Math.floor(this.score).toLocaleString()}`, 18, 64);
    ctx.fillStyle = '#fff';
    ctx.fillText(`${Math.floor(this.score).toLocaleString()}`, 16, 62);

    // progress bar
    const bw = Math.min(300, W * 0.32), bx = W / 2 - bw / 2, by = 30;
    const prog = Math.min(1, (this.camX + PX) / L.length);
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    art.rr(ctx, bx, by - 7, bw, 14, 7); ctx.fill();
    const g = ctx.createLinearGradient(bx, 0, bx + bw, 0);
    g.addColorStop(0, '#ffd166'); g.addColorStop(1, '#ef3b5d');
    ctx.fillStyle = g;
    art.rr(ctx, bx, by - 7, Math.max(14, bw * prog), 14, 7); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(bx + bw * prog, by, 9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = art.SKINS[save.skin]?.main || '#ef3b5d';
    ctx.beginPath(); ctx.arc(bx + bw * prog, by, 6, 0, Math.PI * 2); ctx.fill();
    ctx.textAlign = 'center';
    ctx.font = `600 14px ${FONT}`;
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillText(`Level ${this.levelIdx + 1} · ${L.name}`, W / 2, by + 22);
    if (this.combo >= 2) {
      ctx.font = `700 ${18 + Math.min(this.combo, 8)}px ${FONT}`;
      ctx.fillStyle = '#ffd166';
      ctx.fillText(`COMBO x${this.combo}`, W / 2, by + 46);
    }

    // coins (pause button sits at far right)
    ctx.textAlign = 'right';
    ctx.font = `700 20px ${FONT}`;
    ctx.fillStyle = '#fff';
    ctx.fillText(`${this.runCoins}`, W - 76, 31);
    art.drawCoin(ctx, W - 76 - ctx.measureText(`${this.runCoins}`).width - 18, 30, 0);
  }
}
