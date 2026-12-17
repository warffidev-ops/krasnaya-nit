// Особые механики дел: осмотр места (№001), хронология и запись эфира (№002),
// схема вагона и загадка замка (№003), кодовый сейф.
// ctx: { C, cs, esc, act, unlock, has, item, openItem, toast, sfx, save, forceLink, compare, rerender }

import { photo } from './photo.js';

/* ───────── Осмотр места преступления ───────── */
export function renderScene(root, ctx) {
  const { C, cs, esc } = ctx, rooms = C.scene.rooms;
  cs.mech.room ||= rooms[0].id;
  const room = rooms.find(r => r.id === cs.mech.room);
  const searched = cs.mech.searched ||= [];
  const foundHere = room.spots.filter(s => s.item && cs.found.includes(s.item)).length;
  root.innerHTML = `
  <div class="mech-head"><div class="seg" role="tablist">${rooms.map(r => `<button role="tab" aria-selected="${r.id === room.id}" data-room="${r.id}">${esc(r.name)}</button>`).join('')}</div>
  <p class="muted small">Нажимай на предметы, чтобы осмотреть их. Каждый новый осмотр — одно действие. Улик найдено здесь: ${foundHere}</p></div>
  <div class="scene" id="scene">${photo({ t: 'scene', id: room.id }, { cls: 'scene-art', alt: esc(room.name) })}
    ${room.spots.map((s, i) => {
      const done = searched.includes(room.id + i);
      return `<button class="spot${done ? ' done' : ''}${s.item && cs.found.includes(s.item) ? ' got' : ''}" data-spot="${i}" style="left:${s.x}%;top:${s.y}%;width:${s.w}%;height:${s.h}%" aria-label="${done ? (s.item ? esc(ctx.item(s.item).name) : 'Осмотрено') : 'Осмотреть'}"></button>`;
    }).join('')}
    <div class="lens" id="lens" hidden></div>
  </div>
  <div class="scene-cap" id="sceneCap" aria-live="polite">${esc(cs.mech.cap || 'Комната молчит. Ищи то, что не на своём месте.')}</div>`;

  root.querySelector('.seg').addEventListener('click', e => {
    const b = e.target.closest('[data-room]'); if (!b) return;
    cs.mech.room = b.dataset.room; cs.mech.cap = ''; ctx.sfx('paper'); ctx.save(); renderScene(root, ctx);
  });
  const sc = root.querySelector('#scene');
  sc.addEventListener('click', e => {
    const b = e.target.closest('[data-spot]');
    const cap = root.querySelector('#sceneCap');
    if (!b) { cap.textContent = 'Здесь ничего интересного.'; return; }
    const i = +b.dataset.spot, s = room.spots[i], key = room.id + i;
    if (!searched.includes(key)) { searched.push(key); ctx.act('sc:' + key); }
    if (s.item) {
      const fresh = ctx.unlock([s.item]);
      cs.mech.cap = fresh.length ? `Найдено: ${ctx.item(s.item).name}.` : `${ctx.item(s.item).name} — уже в деле.`;
      if (fresh.length) { ctx.sfx('found'); ctx.toast('Новая улика: ' + ctx.item(s.item).name); }
      ctx.save(); renderScene(root, ctx); ctx.openItem(s.item);
    } else {
      cs.mech.cap = s.text; ctx.sfx('paper'); ctx.save(); renderScene(root, ctx);
    }
  });
  // Лупа следует за курсором (только мышь)
  const lens = root.querySelector('#lens');
  sc.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse') return;
    const r = sc.getBoundingClientRect();
    lens.hidden = false; lens.style.left = (e.clientX - r.left) + 'px'; lens.style.top = (e.clientY - r.top) + 'px';
  });
  sc.addEventListener('pointerleave', () => { lens.hidden = true; });
}

/* ───────── Кодовый сейф ───────── */
export function renderSafe(el, ctx, onOpen) {
  const cfg = ctx.C.scene?.safe; if (!cfg) return;
  if (ctx.has(cfg.reward)) { el.innerHTML = '<p class="safe-open">Сейф открыт.</p>'; return; }
  let code = '';
  el.innerHTML = `<div class="safe"><div class="safe-disp" id="safeDisp" aria-live="polite">····</div>
    <div class="keys">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 'C', 0, 'OK'].map(k => `<button data-k="${k}">${k}</button>`).join('')}</div></div>`;
  const disp = el.querySelector('#safeDisp');
  el.querySelector('.keys').addEventListener('click', e => {
    const k = e.target.closest('[data-k]')?.dataset.k; if (k == null) return;
    ctx.sfx('click');
    if (k === 'C') code = '';
    else if (k === 'OK') {
      if (code.length < 4) return;
      ctx.act('safe:' + code);
      if (code === cfg.code) { ctx.unlock([cfg.reward]); ctx.sfx('found'); ctx.save(); onOpen(cfg.reward); return; }
      disp.classList.remove('shake'); void disp.offsetWidth; disp.classList.add('shake'); ctx.sfx('fail'); code = ''; ctx.save();
    } else if (code.length < 4) code += k;
    disp.textContent = code.padEnd(4, '·');
  });
}

/* ───────── Запись эфира ───────── */
export function renderTape(el, ctx) {
  const T = ctx.C.tape, cs = ctx.cs;
  const bars = Array.from({ length: 96 }, (_, i) => { const v = Math.abs(Math.sin(i * 1.7) * 0.6 + Math.sin(i * 0.37) * 0.4); return 6 + Math.round(v * 34); });
  const clock = m => { const t = T.from + m; return String(Math.floor(t / 60) % 24).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0'); };
  cs.mech.tapePos ??= 0;
  el.innerHTML = `<div class="tape">
    <svg viewBox="0 0 960 80" class="wave" aria-hidden="true">${bars.map((h, i) => `<rect x="${i * 10}" y="${40 - h / 2}" width="6" height="${h}" rx="2"/>`).join('')}
    ${T.marks.filter(m => m.item && ctx.has(m.item)).map(m => `<path d="M${m.m / T.len * 960} 0v80" class="mk"/>`).join('')}
    <path id="head" d="M0 0v80" class="head"/></svg>
    <div class="tape-row"><button class="btn sm" id="tapePlay" aria-label="Воспроизвести">▶</button>
    <input type="range" id="tapePos" min="0" max="${T.len}" value="${cs.mech.tapePos}" aria-label="Позиция записи">
    <b id="tapeClock">${clock(cs.mech.tapePos)}</b></div>
    <div class="tape-text" id="tapeText" aria-live="polite"></div></div>`;
  const pos = el.querySelector('#tapePos'), txt = el.querySelector('#tapeText'), head = el.querySelector('#head');
  let timer = null;
  const show = () => {
    const m = +pos.value; cs.mech.tapePos = m;
    el.querySelector('#tapeClock').textContent = clock(m);
    head.setAttribute('d', `M${m / T.len * 960} 0v80`);
    const mk = T.marks.filter(x => Math.abs(x.m - m) <= 1).sort((a, b) => Math.abs(a.m - m) - Math.abs(b.m - m))[0];
    if (!mk) { txt.textContent = 'Шум эфира. Музыка. Ничего примечательного.'; return; }
    if (mk.item) {
      const fresh = ctx.unlock([mk.item]);
      txt.textContent = ctx.item(mk.item).text;
      if (fresh.length) { ctx.sfx('found'); ctx.toast('Найден фрагмент: ' + ctx.item(mk.item).name); ctx.save(); }
    } else txt.textContent = mk.t;
  };
  pos.addEventListener('input', show);
  el.querySelector('#tapePlay').addEventListener('click', e => {
    if (timer) { clearInterval(timer); timer = null; e.target.textContent = '▶'; return; }
    if (+pos.value >= T.len) pos.value = 0;
    e.target.textContent = '❚❚';
    timer = setInterval(() => {
      if (!el.isConnected) { clearInterval(timer); return; }
      pos.value = +pos.value + 1; show();
      if (+pos.value >= T.len) { clearInterval(timer); timer = null; e.target.textContent = '▶'; }
    }, 260);
  });
  show();
}

/* ───────── Хронология (дело №002) ───────── */
export function renderTimeline(root, ctx) {
  const { C, cs, esc } = ctx, TL = C.timeline;
  const pick = cs.mech.tl ||= {};
  const vis = TL.events.filter(e => !e.src || ctx.has(e.src));
  const anon = TL.events.filter(e => e.who), anonVis = vis.filter(e => e.who);
  const ready = anonVis.length === anon.length && anon.every(e => pick[e.id]);
  const done = ctx.has(TL.reward);
  root.innerHTML = `
  <div class="mech-head"><p class="muted">Восстанови вечер по минутам. События появляются, когда находишь улики. Для каждого безымянного события выбери, кто за ним стоит.</p>
  <p class="small">Событий на линии: <b>${vis.length}</b> из ${TL.events.length}${done ? ' · <span class="ok">реконструкция готова</span>' : ''}</p></div>
  <ol class="tl">${vis.map(e => `<li class="${e.who ? 'anon' : ''}"><time>${e.t}</time><div><p>${esc(e.txt)}</p>${e.src ? `<button class="link" data-open="${e.src}">Источник: ${esc(ctx.item(e.src).name)}</button>` : ''}
    ${e.who ? `<label class="who">Кто? <select data-ev="${e.id}" id="tl-${e.id}" ${done ? 'disabled' : ''}><option value="">—</option>${C.suspects.map(s => `<option value="${s.id}"${pick[e.id] === s.id ? ' selected' : ''}>${esc(s.name)}</option>`).join('')}<option value="x"${pick[e.id] === 'x' ? ' selected' : ''}>Посторонний</option></select></label>` : ''}</div></li>`).join('')}
    ${anonVis.length < anon.length ? `<li class="ghost"><time>??:??</time><div><p>Есть ещё ${anon.length - anonVis.length} неизвестн${anon.length - anonVis.length === 1 ? 'ое событие' : 'ых события'}. Ищи улики.</p></div></li>` : ''}</ol>
  ${done ? '' : `<div class="row"><button class="btn" id="tlCheck" ${ready ? '' : 'disabled'}>Проверить реконструкцию</button><span class="muted small" id="tlRes" aria-live="polite">${esc(cs.mech.tlMsg || (ready ? 'Каждая проверка — одно действие.' : 'Заполни все безымянные события.'))}</span></div>`}`;
  root.querySelectorAll('select[data-ev]').forEach(s => s.addEventListener('change', () => {
    pick[s.dataset.ev] = s.value; cs.mech.tlMsg = ''; ctx.save(); renderTimeline(root, ctx);
  }));
  root.querySelectorAll('[data-open]').forEach(b => b.addEventListener('click', () => ctx.openItem(b.dataset.open)));
  root.querySelector('#tlCheck')?.addEventListener('click', () => {
    cs.mech.tlTries = (cs.mech.tlTries || 0) + 1;
    ctx.act('tl:' + cs.mech.tlTries);
    const right = anon.filter(e => pick[e.id] === e.who).length;
    if (right === anon.length) {
      ctx.unlock([TL.reward]); cs.mech.tlMsg = '';
      ctx.sfx('contra'); ctx.toast('Хронология восстановлена'); ctx.save(); renderTimeline(root, ctx); ctx.openItem(TL.reward);
    } else {
      cs.mech.tlMsg = `Сходится ${right} из ${anon.length}. Что-то не так.`; ctx.sfx('fail'); ctx.save(); renderTimeline(root, ctx);
    }
  });
}

/* ───────── Схема вагона (дело №003) ───────── */
const PLACES = (() => {
  const p = { t1: [50, 125, 'Тамбур'], srv: [115, 92, 'Служебное'], wc: [805, 92, 'Туалет'], t2: [862, 125, 'Тамбур'], v4: [14, 40, 'Вагон 4'], rest: [886, 40, 'Ресторан'], out: [115, 205, '?'] };
  for (let i = 1; i <= 9; i++) p['k' + i] = [150 + 70 * (i - 1) + 35, 92, 'Купе ' + i];
  return p;
})();
const tm = s => { const [h, m] = s.split(':').map(Number); return (h < 12 ? h + 24 : h) * 60 + m; };
const ts = m => String(Math.floor(m / 60) % 24).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');

export function renderMap(root, ctx) {
  const { C, cs, esc } = ctx, MP = C.map;
  const lo = tm(MP.from), hi = tm(MP.to);
  cs.mech.t ??= tm('01:40');
  const t = cs.mech.t;
  const at = (e) => tm(e.a) <= t && t <= tm(e.b) && ctx.has(e.src);
  const tokens = [], conflicts = [];
  Object.keys(MP.who).forEach((w, wi) => {
    const claim = MP.entries.find(e => e.w === w && e.kind === 'claim' && at(e));
    const fact = MP.entries.find(e => e.w === w && e.kind === 'fact' && at(e));
    const col = ['#e3342a', '#e0b860', '#7fb0d8', '#b98ae0'][wi % 4];
    if (fact) tokens.push({ w, p: fact.p, col, solid: true });
    if (claim && (!fact || fact.p !== claim.p)) tokens.push({ w, p: claim.p, col, solid: false, bad: !!fact });
    if (claim && fact && fact.p !== claim.p) conflicts.push({ w, claim, fact });
  });
  const slot = {};
  const tokSVG = tokens.map(k => {
    const [x, y] = PLACES[k.p]; const n = slot[k.p] = (slot[k.p] || 0) + 1;
    const ox = x + (n - 1) * 16 - 8, oy = y + (n - 1) * 10;
    return `<g class="tok${k.solid ? '' : ' claim'}${k.bad ? ' bad' : ''}"><circle cx="${ox}" cy="${oy}" r="13" fill="${k.solid ? k.col : 'none'}" stroke="${k.col}" stroke-width="3" ${k.solid ? '' : 'stroke-dasharray="4 3"'}/>${k.bad ? `<circle cx="${ox}" cy="${oy}" r="19" class="ring"/>` : ''}<text x="${ox}" y="${oy + 5}" text-anchor="middle" fill="${k.solid ? '#111' : k.col}">${MP.who[k.w][0]}</text></g>`;
  }).join('');
  const vic = ctx.has('clock') ? `<g class="vic"><text x="${PLACES.k7[0]}" y="${PLACES.k7[1] + 42}" text-anchor="middle">${t < tm('01:37') ? 'Вольф' : '✕ Вольф'}</text></g>` : '';
  const comps = Array.from({ length: 9 }, (_, i) => `<rect x="${150 + 70 * i}" y="48" width="70" height="100" class="cmp${i === 6 ? ' crime' : ''}"/><text x="${185 + 70 * i}" y="66" text-anchor="middle" class="lbl">${i + 1}</text>`).join('');
  const L = MP.lock, lockDone = ctx.has(L.link), lockReady = L.need.every(x => ctx.has(x));

  root.innerHTML = `
  <div class="mech-head"><p class="muted">Двигай время. Сплошной кружок — где человека видели по уликам, пунктир — где он сам говорит, что был. Красное кольцо — показания и факты расходятся.</p></div>
  <div class="map-wrap"><svg viewBox="0 0 900 230" class="wagon" role="img" aria-label="Схема вагона 5 на ${ts(t)}">
    <rect x="80" y="44" width="750" height="166" rx="10" class="body"/>
    <rect x="20" y="70" width="60" height="110" class="tam"/><rect x="830" y="70" width="60" height="110" class="tam"/>
    <rect x="80" y="48" width="70" height="100" class="cmp srv"/><text x="115" y="66" text-anchor="middle" class="lbl">служ.</text>
    ${comps}<rect x="780" y="48" width="50" height="100" class="cmp"/><text x="805" y="66" text-anchor="middle" class="lbl">WC</text>
    <path d="M80 160h750" class="corr"/><text x="455" y="196" text-anchor="middle" class="lbl">коридор</text>
    <text x="14" y="22" class="lbl">← вагон 4</text><text x="886" y="22" text-anchor="end" class="lbl">ресторан →</text>
    ${tokSVG}${vic}
  </svg></div>
  <div class="row map-time"><label for="mapT">Время</label><input type="range" id="mapT" min="${lo}" max="${hi}" step="5" value="${t}"><b>${ts(t)}</b></div>
  <div class="legend">${Object.entries(MP.who).map(([w, n], i) => `<span><i style="background:${['#e3342a', '#e0b860', '#7fb0d8', '#b98ae0'][i % 4]}"></i>${esc(n)}</span>`).join('')}${ctx.has('clock') ? '<span>✕ — время смерти по часам</span>' : ''}</div>
  <div class="conf">${conflicts.length ? conflicts.map((c, i) => {
    const link = ctx.findLink(c.claim.src, c.fact.src), got = link && cs.links.includes(link.id);
    return `<div class="cf"><p><b>${esc(MP.who[c.w])}</b>: по своим словам — «${PLACES[c.claim.p][2]}», по уликам — «${c.fact.p === 'out' ? 'не там' : PLACES[c.fact.p][2]}».</p>${got ? '<span class="ok">зафиксировано</span>' : `<button class="btn sm" data-cf="${i}">Зафиксировать противоречие</button>`}</div>`;
  }).join('') : `<p class="muted small">На ${ts(t)} расхождений не видно.</p>`}</div>
  <div class="lock"><h4>${esc(L.q)}</h4>${lockDone ? `<p class="ok">${esc(C.links.find(l => l.id === L.link).t)}</p>` : lockReady ? `<div class="opts">${L.opts.map((o, i) => `<button class="chip" data-lock="${i}">${esc(o)}</button>`).join('')}</div><p class="muted small" id="lockMsg">${esc(cs.mech.lockMsg || '')}</p>` : '<p class="muted small">Чтобы ответить, нужно понять устройство замка и найти, чем его могли запереть.</p>'}</div>`;

  root.querySelector('#mapT').addEventListener('input', e => { cs.mech.t = +e.target.value; renderMap(root, ctx); });
  root.querySelectorAll('[data-cf]').forEach(b => b.addEventListener('click', () => {
    const c = conflicts[+b.dataset.cf];
    const r = ctx.compare(c.claim.src, c.fact.src);
    if (r.L) ctx.showCompare(r); else ctx.toast('Расхождение отмечено в блокноте');
    renderMap(root, ctx);
  }));
  root.querySelectorAll('[data-lock]').forEach(b => b.addEventListener('click', () => {
    const i = +b.dataset.lock; ctx.act('lock:' + i);
    if (i === L.ok) { const r = ctx.forceLink(L.link); ctx.showCompare(r); cs.mech.lockMsg = ''; }
    else { cs.mech.lockMsg = L.why[i]; ctx.sfx('fail'); }
    ctx.save(); renderMap(root, ctx);
  }));
}
