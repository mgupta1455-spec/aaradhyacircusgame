// The in-game shop: outfits, upgrades and (demo) coin packs.
import { save, persist } from './storage.js';
import { sfx } from './audio.js';
import { SKINS, drawAcrobat } from './art.js';

export const UPGRADES = [
  { id: 'hearts', icon: '❤️', name: 'Extra Heart', desc: 'Start every show with +1 heart.', prices: [200, 500] },
  { id: 'doubleJump', icon: '🤸', name: 'Double Jump', desc: 'Tap jump again in mid-air.', price: 400 },
  { id: 'magnet', icon: '🧲', name: 'Coin Magnet', desc: 'Nearby coins fly to you.', price: 350 },
  { id: 'shields', icon: '🫧', name: 'Shield Bubble', desc: 'Blocks one hit. Used at the start of your next show.', price: 80, max: 9 },
];

// Real-money packs. In this starter project they run in DEMO mode (no charge).
// See README → "Selling real coin packs" to connect Stripe / Google Play Billing.
export const COIN_PACKS = [
  { id: 'pack_small', icon: '🪙', name: 'Pocket Change', coins: 500, price: '$0.99' },
  { id: 'pack_medium', icon: '💰', name: 'Bag of Coins', coins: 1500, price: '$2.99', tag: 'Popular' },
  { id: 'pack_large', icon: '🏦', name: 'Ringmaster Vault', coins: 4000, price: '$6.99', tag: 'Best value' },
];

export function renderShop(el, tab, ui) {
  el.innerHTML = '';
  if (tab === 'outfits') {
    for (const [id, s] of Object.entries(SKINS)) {
      const owned = !!save.owned[id];
      const equipped = save.skin === id;
      const card = item(equipped ? 'item equipped' : 'item');
      const cv = document.createElement('canvas');
      cv.width = 180; cv.height = 220;
      const c = cv.getContext('2d');
      c.scale(2, 2);
      drawAcrobat(c, 45, 100, { skin: id, t: 1, pose: 'cheer', air: true, scale: 0.92 });
      card.append(cv, h3(s.name), p(s.glow ? 'Glows under the spotlight.' : 'A fresh leotard and hat.'));
      const b = btn(equipped ? 'Equipped' : owned ? 'Equip' : `🪙 ${s.price}`, owned ? '' : 'gold');
      b.disabled = equipped;
      b.onclick = () => {
        if (owned) { save.skin = id; persist(); sfx.click(); }
        else if (spend(s.price, ui)) { save.owned[id] = true; save.skin = id; persist(); ui.toast(`${s.name} outfit unlocked!`); }
        renderShop(el, tab, ui);
      };
      card.append(b);
      el.append(card);
    }
  } else if (tab === 'upgrades') {
    for (const u of UPGRADES) {
      const card = item('item');
      card.append(ico(u.icon), h3(u.name));
      let label, price = null, maxed = false, desc = u.desc;
      if (u.id === 'hearts') {
        const lvl = save.hearts || 0;
        desc += ` (${lvl}/${u.prices.length})`;
        if (lvl >= u.prices.length) maxed = true; else price = u.prices[lvl];
      } else if (u.id === 'shields') {
        desc += ` You have ${save.shields}.`;
        if (save.shields >= u.max) maxed = true; else price = u.price;
      } else {
        if (save[u.id]) maxed = true; else price = u.price;
      }
      label = maxed ? (u.id === 'shields' ? 'Full' : 'Owned ✓') : `🪙 ${price}`;
      card.append(p(desc));
      const b = btn(label, maxed ? '' : 'gold');
      b.disabled = maxed;
      b.onclick = () => {
        if (!spend(price, ui)) return;
        if (u.id === 'hearts') save.hearts = (save.hearts || 0) + 1;
        else if (u.id === 'shields') save.shields++;
        else save[u.id] = true;
        persist();
        ui.toast(`${u.name} bought!`);
        renderShop(el, tab, ui);
      };
      card.append(b);
      el.append(card);
    }
  } else {
    for (const pk of COIN_PACKS) {
      const card = item('item');
      if (pk.tag) { const tg = document.createElement('span'); tg.className = 'tagline'; tg.textContent = pk.tag; card.append(tg); }
      card.append(ico(pk.icon), h3(pk.name), p(`${pk.coins.toLocaleString()} coins`));
      const b = btn(pk.price, 'green');
      b.onclick = () => {
        sfx.click();
        ui.modal({
          title: `Buy ${pk.name}?`,
          body: `<b>Demo mode:</b> no real money is charged. You'll get ${pk.coins.toLocaleString()} coins for testing.<br><br>To sell real coin packs, connect a payment provider (see README).`,
          actions: [
            { label: 'Cancel' },
            { label: `Get ${pk.coins} 🪙`, cls: 'green', onClick: () => { save.coins += pk.coins; persist(); sfx.buy(); ui.updateCoins(); ui.toast(`+${pk.coins} coins added`); } },
          ],
        });
      };
      card.append(b);
      el.append(card);
    }
    const n = document.createElement('p');
    n.className = 'demo-note';
    n.textContent = 'Coin packs run in demo mode in this starter project. Coins can always be earned for free by playing.';
    el.append(n);
  }
  ui.updateCoins();
}

function spend(price, ui) {
  if (save.coins < price) {
    sfx.deny();
    ui.toast(`You need ${price - save.coins} more coins`);
    return false;
  }
  save.coins -= price;
  sfx.buy();
  ui.updateCoins();
  return true;
}

const item = (cls) => { const d = document.createElement('div'); d.className = cls; return d; };
const h3 = (t) => { const e = document.createElement('h3'); e.textContent = t; return e; };
const p = (t) => { const e = document.createElement('p'); e.textContent = t; return e; };
const ico = (t) => { const e = document.createElement('div'); e.className = 'big-ico'; e.textContent = t; return e; };
const btn = (t, cls) => { const b = document.createElement('button'); b.className = `btn ${cls}`; b.textContent = t; return b; };
