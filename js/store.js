// Хранение прогресса: мгновенно в браузере + личная база данных игрока (если доступна),
// чтобы прогресс переезжал между устройствами. Каждое дело — отдельный документ.

const KEY = 'detective-ai-v2';
let db = null, base = null, timer = null, writing = false;
const dirty = new Set();

export function blank() {
  return {
    v: 2, profile: { name: 'Детектив', since: Date.now() },
    settings: { sfx: true, rain: false }, history: [], gen: [], cases: {},
    ui: { scr: 'menu', id: null, tab: 'brief', sid: null, filter: 'all' }, at: 0
  };
}

export function loadLocal() {
  try { const s = JSON.parse(localStorage.getItem(KEY)); return s && s.v === 2 ? s : null; } catch { return null; }
}

export function saveLocal(S) {
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* приватный режим — играем без сохранения */ }
}

const profilePart = S => ({ profile: S.profile, settings: S.settings, history: S.history, gen: S.gen, at: S.at });

/** Отметить изменённую часть: 'profile' или id дела. */
export function markDirty(S, part) {
  if (part === 'profile') S.at = Date.now();
  dirty.add(part);
  saveLocal(S);
  if (db && !timer) timer = setTimeout(() => flush(S), 2500);
}

async function flush(S) {
  timer = null;
  if (!db || writing) { if (db) timer = setTimeout(() => flush(S), 2500); return; }
  writing = true;
  try {
    for (const part of [...dirty]) {
      dirty.delete(part);
      const data = part === 'profile' ? profilePart(S) : S.cases[part];
      if (!data) continue;
      await db.doc(`${base}/${part === 'profile' ? 'profile' : 'case-' + part}`).set({ key: part === 'profile' ? 'profile' : 'case-' + part, json: JSON.stringify(data), at: data.at || data.upd || Date.now() });
    }
  } catch { /* база недоступна — локальная копия остаётся */ }
  writing = false;
  if (dirty.size) timer = setTimeout(() => flush(S), 2500);
}

/** Подключение к базе; onMerge вызывается, если на сервере нашлись более свежие данные. */
export async function initDB(S, onMerge) {
  try {
    if (!window.claude?.use) return false;
    const [d, u] = await Promise.all([window.claude.use('db'), window.claude.use('user')]);
    if (!d || !u) return false;
    const id = await u.id();
    if (!id) return false;
    base = `data/users/${id}`;
    const snap = await Promise.race([d.collection(base).get(), new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 10000))]);
    db = d;
    let changed = false;
    const keys = [];
    for (const doc of snap.docs || []) {
      let val, key; try { const raw = doc.data(); key = raw.key || doc.id; val = JSON.parse(raw.json); } catch { continue; }
      keys.push(key);
      if (key === 'profile') {
        if ((val.at || 0) > (S.at || 0)) { Object.assign(S, val); changed = true; }
      } else if (key && key.startsWith('case-')) {
        const cid = key.slice(5), mine = S.cases[cid];
        if (!mine || (val.upd || 0) > (mine.upd || 0)) { S.cases[cid] = val; changed = true; }
      }
    }
    // Отправить на сервер то, что есть только локально
    const remote = new Set(keys);
    if (!remote.has('profile')) dirty.add('profile');
    Object.keys(S.cases).forEach(cid => { if (!remote.has('case-' + cid)) dirty.add(cid); });
    if (changed) { saveLocal(S); onMerge(); }
    if (dirty.size) timer = setTimeout(() => flush(S), 1000);
    return true;
  } catch { db = null; return false; }
}

export const dbOn = () => !!db;
