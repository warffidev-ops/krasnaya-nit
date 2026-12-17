// Хранение прогресса: мгновенно в браузере + облако игрока, чтобы прогресс переезжал между устройствами.
// Облако — личная база внутри Claude или аккаунт игры (Supabase) на сайте и в APK. Каждое дело — отдельная запись.

import { SB, SB_KEY } from './auth.js';

const KEY = 'detective-ai-v2';
let back = null, timer = null, writing = false; // back: { list() -> [{key, json}], put(key, json, at) }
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
  if (back && !timer) timer = setTimeout(() => flush(S), 2500);
}

const keyOf = part => part === 'profile' ? 'profile' : 'case-' + part;

async function flush(S) {
  timer = null;
  if (!back) return;
  if (writing) { timer = setTimeout(() => flush(S), 2500); return; }
  writing = true;
  const b = back;
  try {
    for (const part of [...dirty]) {
      dirty.delete(part); // изменения, сделанные во время записи, снова пометят часть
      if (part !== 'profile' && !S.cases[part]) continue;
      const data = part === 'profile' ? profilePart(S) : S.cases[part];
      try { await b.put(keyOf(part), JSON.stringify(data), data.at || data.upd || Date.now()); }
      catch (e) { dirty.add(part); throw e; }
    }
  } catch { /* облако недоступно — локальная копия остаётся, попробуем позже */ }
  writing = false;
  if (back && dirty.size) timer = setTimeout(() => flush(S), 8000);
}

/** Дописать всё несохранённое прямо сейчас (перед выходом из аккаунта). */
export async function flushNow(S) {
  clearTimeout(timer); timer = null;
  for (let i = 0; i < 20 && writing; i++) await new Promise(r => setTimeout(r, 150));
  if (back && dirty.size) await flush(S);
  return dirty.size === 0;
}

const uniq = (arr, k) => [...new Map(arr.map(x => [k(x), x])).values()];

/** Подключить облако: слить с локальным прогрессом (в каждом деле побеждает более свежее) и выгрузить недостающее. */
async function connect(S, b, onMerge) {
  const rows = await Promise.race([b.list(), new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 10000))]);
  let changed = false;
  const remote = new Set();
  for (const row of rows || []) {
    let val; try { val = JSON.parse(row.json); } catch { continue; }
    const key = row.key; remote.add(key);
    if (key === 'profile') {
      // История и случайные дела объединяются с обеих сторон, остальное берётся из более свежей версии
      const hist = uniq([...(S.history || []), ...(val.history || [])], x => x.at + '|' + x.num).sort((x, y) => x.at - y.at);
      const gen = [...new Set([...(S.gen || []), ...(val.gen || [])])];
      if ((val.at || 0) > (S.at || 0)) { Object.assign(S, val); changed = true; }
      else if ((S.at || 0) > (val.at || 0)) dirty.add('profile');
      if (hist.length !== (S.history || []).length || gen.length !== (S.gen || []).length) {
        S.history = hist; S.gen = gen; changed = true;
        if (hist.length > (val.history || []).length || gen.length > (val.gen || []).length) dirty.add('profile');
      }
    } else if (key && key.startsWith('case-')) {
      const cid = key.slice(5), mine = S.cases[cid];
      if (!mine || (val.upd || 0) > (mine.upd || 0)) { S.cases[cid] = val; changed = true; }
      else if ((mine.upd || 0) > (val.upd || 0)) dirty.add(cid);
    }
  }
  back = b;
  if (!remote.has('profile')) dirty.add('profile');
  Object.keys(S.cases).forEach(cid => { if (!remote.has('case-' + cid)) dirty.add(cid); });
  if (changed) { saveLocal(S); onMerge(); }
  if (dirty.size) timer = setTimeout(() => flush(S), 1000);
  return true;
}

/** Отключить облако (выход из аккаунта). Локальная копия не трогается. */
export function disconnect() { clearTimeout(timer); timer = null; back = null; dirty.clear(); }

/** Внутри Claude: личная база игрока. onMerge вызывается, если на сервере нашлись более свежие данные. */
export async function initDB(S, onMerge) {
  try {
    if (!window.claude?.use) return false;
    const [d, u] = await Promise.all([window.claude.use('db'), window.claude.use('user')]);
    if (!d || !u) return false;
    const id = await u.id();
    if (!id) return false;
    const base = `data/users/${id}`;
    return await connect(S, {
      async list() {
        const snap = await d.collection(base).get();
        return (snap.docs || []).map(doc => { try { const raw = doc.data(); return { key: raw.key || doc.id, json: raw.json }; } catch { return null; } }).filter(Boolean);
      },
      put: (key, json, at) => d.doc(`${base}/${key}`).set({ key, json, at })
    }, onMerge);
  } catch { back = null; return false; }
}

/** На сайте и в APK: прогресс в аккаунте игры. token() даёт токен вошедшего игрока. */
export async function initCloud(S, token, onMerge) {
  const headers = async extra => {
    const t = await token(); if (!t) throw new Error('logged out');
    return { apikey: SB_KEY, Authorization: 'Bearer ' + t, 'Content-Type': 'application/json', ...extra };
  };
  try {
    return await connect(S, {
      async list() {
        const r = await fetch(SB + '/rest/v1/knit_saves?select=key,json', { headers: await headers() });
        if (!r.ok) throw new Error('list ' + r.status);
        return r.json();
      },
      async put(key, json, at) {
        const r = await fetch(SB + '/rest/v1/knit_saves?on_conflict=user_id,key', { method: 'POST',
          headers: await headers({ Prefer: 'resolution=merge-duplicates,return=minimal' }),
          body: JSON.stringify({ key, json, at: Math.round(at) || 0 }) });
        if (!r.ok) throw new Error('put ' + r.status);
      }
    }, onMerge);
  } catch { back = null; return false; }
}

export const dbOn = () => !!back;
