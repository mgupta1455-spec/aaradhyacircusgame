// Save data lives in the browser's localStorage.
// Every access is wrapped in try/catch because storage can be blocked
// (private browsing, strict privacy settings) and the game must still run.

const KEY = 'bigtop-bounce-save-v1';

const DEFAULTS = {
  coins: 0,
  best: 0,
  unlocked: 1,          // number of levels unlocked
  stars: {},            // { levelIndex: 0..3 }
  owned: { ruby: true },// outfits owned
  skin: 'ruby',         // equipped outfit
  hearts: 0,            // extra-heart upgrade level (0..2)
  doubleJump: false,
  magnet: false,
  shields: 0,           // consumable shield bubbles
  music: true,
  sfx: true,
  vibrate: true,
};

const clone = (o) => JSON.parse(JSON.stringify(o));

function load() {
  const data = clone(DEFAULTS);
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) Object.assign(data, JSON.parse(raw));
  } catch (e) { /* storage unavailable: use defaults */ }
  return data;
}

export const save = load();

export function persist() {
  try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) { /* ignore */ }
}

export function resetSave() {
  for (const k of Object.keys(save)) delete save[k];
  Object.assign(save, clone(DEFAULTS));
  persist();
}
