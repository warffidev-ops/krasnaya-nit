// Движок расследования: чистая логика без DOM.
// C — данные дела (из базы или генератора), cs — сохранённое состояние игрока по делу.

export const MOODS = { calm: 'держится спокойно', nervous: 'нервничает', angry: 'злится', evasive: 'уходит от ответа' };
export const KINDS = { doc: 'Документ', photo: 'Фото', obj: 'Предмет', wit: 'Свидетель', rec: 'Запись', audio: 'Аудио', stmt: 'Показания' };

export const sus = (C, id) => C.suspects.find(s => s.id === id);
export const firstName = n => n.split(' ')[0];

export function newState(C) {
  return {
    found: C.items.filter(i => i.start).map(i => i.id),
    seen: [], links: [], asked: [], log: {}, notes: [], pins: [],
    acts: 0, hints: 0, aiQ: 0, flags: {}, mech: {},
    board: { nodes: [], edges: [], versions: [] },
    status: 'open', started: Date.now(), upd: Date.now()
  };
}

/** Улика или показание по id — в едином виде для интерфейса. */
export function item(C, id) {
  const it = C.items.find(i => i.id === id);
  if (it) return it;
  const s = C.st[id];
  if (!s) return null;
  const u = sus(C, s[0]);
  return { id, k: 'stmt', ic: 'quote', by: s[0], name: `${firstName(u.name)} — ${s[1]}`, where: 'Допрос: ' + u.name, text: '«' + s[2] + '»' };
}

export const has = (cs, id) => !id || cs.found.includes(id) || cs.asked.includes(id) || cs.links.includes(id);

/** Учёт действия: каждое новое действие стоит очков эффективности. */
export function act(cs, key) {
  if (cs.asked.includes(key)) return false;
  cs.asked.push(key); cs.acts++; cs.upd = Date.now();
  return true;
}

export function unlock(C, cs, ids = []) {
  const fresh = [];
  for (const id of ids) {
    if (!cs.found.includes(id) && item(C, id)) {
      cs.found.push(id); fresh.push(id);
      const it = item(C, id);
      if (it.k !== 'stmt') cs.notes.push({ t: 'Новая улика: ' + it.name, k: 'new', at: Date.now() });
    }
  }
  return fresh;
}

/** Вопросы, доступные игроку для подозреваемого (обычные + «надавить» после найденных противоречий). */
export function questions(C, cs, sid) {
  const u = sus(C, sid);
  const base = u.qs.filter(q => has(cs, q.need)).map(q => ({ id: q.id, q: q.q, done: cs.asked.includes(q.id) }));
  const press = C.links.filter(l => l.press && l.press.s === sid && cs.links.includes(l.id))
    .map(l => ({ id: 'P:' + l.id, q: l.press.q, done: cs.asked.includes('P:' + l.id), press: true }));
  return [...press.filter(p => !p.done), ...base, ...press.filter(p => p.done)];
}

function logPush(cs, sid, entry) {
  (cs.log[sid] ||= []).push({ ...entry, at: Date.now() });
}

export function ask(C, cs, sid, qid) {
  let q, note;
  if (qid.startsWith('P:')) {
    const l = C.links.find(x => x.id === qid.slice(2));
    q = { ...l.press }; note = l.press.note;
  } else q = sus(C, sid).qs.find(x => x.id === qid);
  const a = q.a || (q.st && C.st[q.st][2]);
  const first = act(cs, qid);
  let fresh = [];
  if (first) {
    if (q.st) fresh = unlock(C, cs, [q.st]);
    fresh = fresh.concat(unlock(C, cs, q.un));
    if (note) cs.notes.push({ t: note, k: 'info', at: Date.now() });
  }
  const mood = q.mood || (qid.startsWith('P:') ? 'nervous' : 'calm');
  logPush(cs, sid, { q: q.q, a, mood, press: qid.startsWith('P:'), repeat: !first });
  return { a, mood, fresh };
}

const GENERIC = [
  'Не понимаю, к чему вы клоните.',
  'И что это должно доказать?',
  'Мне нечего к этому добавить.',
  'Впервые вижу. Спросите кого-нибудь другого.',
  'Это не имеет ко мне отношения.'
];

export function present(C, cs, sid, iid) {
  const it = item(C, iid), u = sus(C, sid);
  const r = C.pres[sid + '|' + iid];
  let a, mood = 'calm', st, un;
  if (r) { a = r.a || C.st[r.st][2]; mood = r.mood || 'calm'; st = r.st; un = r.un; }
  else if (it.k === 'stmt' && it.by === sid) { a = u.g === 'f' ? 'Да, я так говорила. И что?' : 'Да, я так говорил. И что?'; mood = 'evasive'; }
  else if (it.k === 'stmt') {
    const o = sus(C, it.by);
    a = `Это слова ${firstName(o.name)}. Пусть ${o.g === 'f' ? 'сама' : 'сам'} за них и отвечает.`;
  } else {
    let h = 0; for (const ch of sid + iid) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    a = GENERIC[h % GENERIC.length];
  }
  const first = act(cs, 'p:' + sid + '|' + iid);
  let fresh = [];
  if (first) {
    if (st) fresh = unlock(C, cs, [st]);
    fresh = fresh.concat(unlock(C, cs, un));
  }
  logPush(cs, sid, { q: 'Предъявлено: ' + it.name, a, mood, shown: iid, repeat: !first });
  return { a, mood, fresh };
}

export const findLink = (C, a, b) => C.links.find(l => (l.a === a && l.b === b) || (l.a === b && l.b === a));

/** Сопоставление двух улик/показаний. */
export function compare(C, cs, a, b) {
  const L = findLink(C, a, b);
  if (!L) { act(cs, 'cmp:' + [a, b].sort().join('+')); return { L: null }; }
  if (cs.links.includes(L.id)) return { L, again: true, fresh: [] };
  cs.links.push(L.id); cs.acts++; cs.upd = Date.now();
  cs.notes.push({ t: L.t, k: L.k, at: Date.now() });
  const fresh = unlock(C, cs, L.un);
  if (L.note) cs.notes.push({ t: L.note, k: 'info', at: Date.now() });
  return { L, fresh };
}

/** Найти связь по id напрямую (для механик: схема вагона, замок). */
export function forceLink(C, cs, id) {
  const L = C.links.find(l => l.id === id);
  return L ? compare(C, cs, L.a, L.b) : { L: null };
}

export function nextHint(C, cs) {
  return C.hints.find(h => !h.done || !has(cs, h.done)) || C.hints[C.hints.length - 1];
}

export const contraTotal = C => C.links.filter(l => l.k === 'contra').length;
export const contraFound = (C, cs) => cs.links.filter(id => C.links.find(l => l.id === id)?.k === 'contra').length;

/** Проверка финального обвинения. Разгадка берётся только из C.sol. */
export function judge(C, cs, acc) {
  const s = C.sol;
  const ok = acc.s === s.culprit;
  const motive = acc.m === s.motive, method = acc.meth === s.method;
  const good = acc.ev.filter(e => s.keys.includes(e)).length, bad = acc.ev.length - good;
  const evPts = Math.max(0, Math.min(20, Math.round(20 * good / 3) - 7 * bad));
  const penalty = Math.min(35, cs.hints * 5 + Math.min(20, Math.max(0, cs.acts - C.par)));
  const raw = 40 + (motive ? 20 : 0) + (method ? 20 : 0) + evPts;
  const total = ok ? Math.max(10, raw - penalty) : 0;
  const stars = ok ? (total >= 90 ? 3 : total >= 70 ? 2 : 1) : 0;
  return { ok, motive, method, good, bad, evPts, penalty, raw, total, stars };
}

export const RANKS = [
  [0, 'Стажёр'], [120, 'Детектив'], [300, 'Старший детектив'], [550, 'Инспектор'], [850, 'Комиссар'], [1300, 'Легенда сыска']
];
export function rank(points) {
  let r = RANKS[0], next = null;
  for (const x of RANKS) { if (points >= x[0]) r = x; else { next = x; break; } }
  return { name: r[1], from: r[0], next };
}
