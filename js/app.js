// «Красная нить» — интерфейс: меню, профиль, история, экран дела и все вкладки.

import { CASES } from '../data/cases.js';
import { genCase } from './gen.js';
import * as E from './engine.js';
import { face, icon, POSTER } from './art.js';
import { photo } from './photo.js';
import './props.js';
import * as sfx from './sfx.js';
import { renderBoard } from './board.js';
import { renderScene, renderTimeline, renderMap, renderTape, renderSafe } from './mech.js';
import { renderCCTV, renderLab, renderPhone } from './mech2.js';
import * as AI from './ai.js';
import { blank, loadLocal, saveLocal, markDirty, initDB, initCloud, disconnect, flushNow, dbOn } from './store.js';
import * as Auth from './auth.js';
import { openAccount } from './account.js';
import { openAvatar, validAvatar } from './avatar.js';

const $ = (s, r = document) => r.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nl = s => esc(s).replace(/\n/g, '<br>');
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const dateStr = t => new Date(t).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

let S, aiState = 'wait';
const cache = {};
const getCase = id => cache[id] ||= prep(CASES.find(c => c.id === id) || (/^R\d+$/.test(id || '') ? genCase(+id.slice(1)) : null));
/** Портретам нужны пол и возраст персонажа. */
function prep(C) { C?.suspects.forEach(s => { s.f.g ??= s.g; s.f.age ??= s.age; }); return C; }
const isPh = it => it.k === 'photo' || it.k === 'obj';
/** Описание снимка улики для фотолаборатории. */
function evSpec(C, it) {
  if (it.ph && typeof it.ph === 'object') return it.ph;
  return { t: 'ev', o: it.ph || it.ic, n: C.items.filter(isPh).indexOf(it) + 1, s: C.id + it.id, c: C.num || C.id, ...(it.phx || {}) };
}
const evPhoto = (C, it, cls = '') => photo(evSpec(C, it), { cls, alt: esc(it.name) });
const C_ = () => getCase(S.ui.id);
const cs_ = () => { const C = C_(); return S.cases[C.id] ||= E.newState(C); };
const numOf = C => C.num || C.id;

function save(part) { markDirty(S, part || (S.ui.scr === 'case' ? S.ui.id : 'profile')); }
const saveUI = () => markDirty(S, 'ui');

/* ─────────────── всплывающие элементы ─────────────── */
function toast(t) {
  const el = $('#toast'), d = document.createElement('div');
  d.className = 'tst'; d.textContent = t; el.append(d);
  while (el.children.length > 2) el.firstChild.remove();
  setTimeout(() => d.remove(), 2800);
}

function openDlg(html, cls = '') {
  const o = $('#dlg'); o.querySelector('.dlg-card').className = 'dlg-card ' + cls;
  o.querySelector('.dlg-card').innerHTML = `<button class="x" data-a="dlg-close" aria-label="Закрыть">×</button>` + html;
  o.hidden = false; requestAnimationFrame(() => o.classList.add('on'));
  o.querySelector('.dlg-card').focus();
}
function closeDlg() { const o = $('#dlg'); o.classList.remove('on'); o.hidden = true; }
function closeDoc() { const o = $('#doc'); o.classList.remove('on'); o.hidden = true; }

/* ─────────────── экраны ─────────────── */
function render() {
  applyAudio();
  if (S.ui.scr === 'case' && getCase(S.ui.id)) renderCase(); else { S.ui.scr = 'menu'; renderMenu(); }
}
/** После перехода фокус — на заголовок раздела или первую строку меню (для клавиатуры и экранного диктора). */
const focusNew = () => $('#app [data-focus]')?.focus({ preventScroll: true });
function go(scr, extra = {}) {
  Object.assign(S.ui, { scr }, extra); saveUI(); sfx.play('paper');
  const app = $('#app');
  if (reduce) { render(); scrollTo(0, 0); focusNew(); return; }
  app.classList.add('leave');
  setTimeout(() => { app.classList.remove('leave'); render(); scrollTo(0, 0); focusNew(); app.classList.add('enter'); setTimeout(() => app.classList.remove('enter'), 400); }, 180);
}

/* ─────────────── статистика и профиль ─────────────── */
function stats() {
  const h = S.history, ok = h.filter(x => x.ok), bad = h.filter(x => !x.ok);
  const best = {}; ok.forEach(x => { best[x.id] = Math.max(best[x.id] || 0, x.score); });
  const points = Object.values(best).reduce((a, b) => a + b, 0);
  let contra = 0, qs = 0, hints = 0;
  for (const [id, cs] of Object.entries(S.cases)) {
    const C = getCase(id); if (!C) continue;
    contra += E.contraFound(C, cs); hints += cs.hints;
    qs += Object.values(cs.log).reduce((a, l) => a + l.length, 0);
  }
  return { solved: ok.length, failed: bad.length, acc: h.length ? Math.round(ok.length / h.length * 100) : 0,
    avg: ok.length ? Math.round(ok.reduce((a, x) => a + x.score, 0) / ok.length) : 0, points, contra, qs, hints };
}

function badges() {
  const h = S.history, ok = h.filter(x => x.ok);
  const full = Object.entries(S.cases).some(([id, cs]) => { const C = getCase(id); return C && E.contraFound(C, cs) === E.contraTotal(C); });
  return [
    ['Первое дело', 'Раскрыть любое дело', ok.length > 0],
    ['Чистая работа', 'Три звезды за дело', ok.some(x => x.stars === 3)],
    ['Своим умом', 'Раскрыть дело без подсказок', ok.some(x => x.hints === 0)],
    ['Мастер противоречий', 'Найти все противоречия в деле', full],
    ['Архив закрыт', `Раскрыть все ${CASES.length} дел из базы`, CASES.every(c => ok.some(x => x.id === c.id))],
    ['Глаз камеры', 'Раскрыть дело по записям видеонаблюдения', ok.some(x => x.id === '004')],
    ['Чистые руки', 'Раскрыть дело в дактилоскопической лаборатории', ok.some(x => x.id === '005')],
    ['Игра случая', 'Раскрыть сгенерированное дело', ok.some(x => x.gen)],
    ['Высшая лига', 'Раскрыть дело сложности ★★★★★', ok.some(x => starsOf(getCase(x.id)) === MAX_STARS)],
    ['Ошибка правосудия', 'Обвинить невиновного', h.some(x => !x.ok)]
  ];
}

function caseStatus(C) {
  const cs = S.cases[C.id];
  if (!cs) return { t: 'Не начато', c: '' };
  if (cs.status === 'solved') return { t: 'Раскрыто ' + '★'.repeat(cs.result.stars) + '☆'.repeat(3 - cs.result.stars), c: 'ok' };
  if (cs.status === 'failed') return { t: 'Провалено', c: 'bad' };
  return { t: `В работе · улик ${cs.found.filter(i => C.items.some(x => x.id === i)).length} из ${C.items.length}`, c: 'mid' };
}

/* ─────────────── главное меню ─────────────── */
/** Разделы главного меню: каждый открывается отдельным экраном. */
const SECTIONS = { cases: 'Выбрать дело', profile: 'Профиль', awards: 'Достижения', stats: 'Статистика', history: 'История', settings: 'Настройки' };

/* ─────────────── музыка ─────────────── */
// В старых сохранениях полей music/vol нет: музыка по умолчанию включена на 60 %.
const musOn = () => S.settings.music !== false;
const musVol = () => Number.isFinite(S.settings.vol) ? S.settings.vol : 60;
/** Атмосфера: ключ настройки, название, что слышно. Громкость общая (S.settings.ambVol, по умолчанию 60 %). */
const AMBS = [['rain', 'Дождь', 'Капли по стеклу и шум ливня за окном'], ['thunder', 'Гроза', 'Далёкие раскаты грома — хорошо вместе с дождём'],
  ['fire', 'Камин', 'Треск огня и поленьев'], ['clock', 'Часы', 'Тиканье настенных часов в тишине кабинета']];
const ambVol = () => Number.isFinite(S.settings.ambVol) ? S.settings.ambVol : 60;
function applyAudio() {
  sfx.setMusic(musOn(), musVol() / 100);
  sfx.setAmbVolume(ambVol() / 100);
  for (const [k] of AMBS) sfx.setAmb(k, !!S.settings[k]);
}
const musicSub = () => sfx.musicState() === 'error' ? 'Трек не загрузился — проверьте интернет и откройте игру заново'
  : sfx.musicState() === 'loading' && musOn() ? 'Загружается…' : 'Фоновая тема, играет по кругу без пауз';

/* ─────────────── сложность: от одной до пяти звёзд ─────────────── */
const MAX_STARS = 5;
const DIFF_NAMES = ['', 'Очень лёгкая', 'Лёгкая', 'Средняя', 'Сложная', 'Очень сложная'];
const starsOf = C => Math.min(MAX_STARS, Math.max(1, C?.stars || 3));
/** Звёзды сложности (SVG, чтобы одинаково выглядели на любом шрифте): закрашенные — красные, пустые — тусклые. */
const STAR = '<path d="M12 2.2l2.9 6.2 6.8.8-5 4.7 1.3 6.8L12 17.3l-6 3.4 1.3-6.8-5-4.7 6.8-.8z"/>';
const starsHTML = n => `<span class="dstars" role="img" aria-label="Сложность ${n} из ${MAX_STARS}">${Array.from({ length: MAX_STARS }, (_, i) => `<svg viewBox="0 0 24 24" aria-hidden="true"${i < n ? ' class="on"' : ''}>${STAR}</svg>`).join('')}</span>`;
/** Раскрыто ли хоть одно дело такой сложности, из архива или случайное
 *  (по истории — она не сбрасывается, если дело начать заново или убрать из списка). */
const solvedLevel = id => { const C = getCase(id); return C ? starsOf(C) : 0; };
const solvedAt = n => S.history.some(x => x.ok && solvedLevel(x.id) === n)
  || Object.keys(S.cases).some(id => S.cases[id]?.status === 'solved' && solvedLevel(id) === n);
/** Уровень закрыт, пока не раскрыто дело предыдущего. Первый уровень открыт всегда. */
const levelLocked = n => n > 1 && !solvedAt(n - 1);
/** Дело закрыто вместе со своим уровнем. Уже начатое и случайное (его игрок создаёт сам) не закрываем. */
const isLocked = C => !!C && !C.gen && !S.cases[C.id] && levelLocked(starsOf(C));
const lockText = n => `Откроется, когда вы раскроете любое дело сложности ${'★'.repeat(n - 1)}.`;
const lockHTML = n => `Откроется, когда вы раскроете любое дело сложности ${starsHTML(n - 1)}`;
/** Подпись открытой колонки — в пару к замку у закрытых: сколько дел этой сложности уже раскрыто.
 *  У первой сложности подписи нет: она открыта всегда, внизу просто пустое место. */
const openNote = (n, list) => {
  const k = list.filter(C => S.cases[C.id]?.status === 'solved').length;
  const text = list.length && k === list.length ? `Раскрыты все дела сложности ${starsHTML(n)}`
    : `Открыто. Раскрыто ${k} из ${list.length} дел сложности ${starsHTML(n)}`;
  return `<p class="lvl-note open">${icon('unlock')}<span>${text}</span></p>`;
};

/** Дело, которое можно продолжить: последнее открытое, иначе любое начатое, свежее первым. */
function resumeCase() {
  const open = id => S.cases[id]?.status === 'open' && getCase(id);
  if (S.ui.last && open(S.ui.last)) return getCase(S.ui.last);
  const ids = Object.keys(S.cases).filter(open).sort((a, b) => (S.cases[b].upd || 0) - (S.cases[a].upd || 0));
  return ids.length ? getCase(ids[0]) : null;
}

function renderMenu() {
  $('#bnav').hidden = true; $('#bnav').innerHTML = ''; document.body.classList.remove('in-case');
  const sec = SECTIONS[S.ui.sec] ? S.ui.sec : null;
  document.body.classList.toggle('in-sec', !!sec);
  $('#app').innerHTML = topBar() + (sec ? secScreen(sec) : homeScreen()) + `
  <footer class="band foot"><div class="wrap"><p class="muted small">Прогресс сохраняется автоматически${S._db ? (Auth.user() ? ' в аккаунте и на этом устройстве' : ' в вашей личной базе и в браузере') : Auth.user() ? ' на этом устройстве; с аккаунтом синхронизируется, когда есть связь' : ' в браузере'}.</p></div></footer>`;
  $('#detName')?.addEventListener('input', e => { S.profile.name = e.target.value.slice(0, 30) || 'Детектив'; save('profile'); });
  for (const [id, key, apply] of [['musVol', 'vol', v => sfx.setMusicVolume(v / 100)], ['ambVol', 'ambVol', v => sfx.setAmbVolume(v / 100)]]) {
    const el = $('#' + id); if (!el) continue;
    el.addEventListener('input', () => {
      const v = +el.value; S.settings[key] = v; apply(v);
      el.style.setProperty('--p', v + '%'); el.setAttribute('aria-valuetext', v + '%'); $(`#${id}Out`).textContent = v + '%';
    });
    el.addEventListener('change', () => save('profile'));
  }
}

function topBar() {
  return `<header class="top band"><div class="wrap top-in">
    <span class="brand"><span class="logo">АЛИБИ</span></span>
    <div class="top-r">
      ${Auth.available() ? `<button class="tb acc-btn" data-a="account">${Auth.user() ? `${validAvatar(S.profile.avatar) ? `<img class="acc-av" src="${S.profile.avatar}" alt="">` : '<span class="acc-dot" aria-hidden="true"></span>'}${esc(shortMail(Auth.user().email))}` : 'Войти'}</button>` : ''}
      <claude-share></claude-share>
    </div></div></header>`;
}

/** Стартовый экран: «Продолжить» появляется первой строкой, только если есть начатое дело. */
function homeScreen() {
  const st = stats(), rk = E.rank(st.points), res = resumeCase();
  const solved = CASES.filter(c => S.cases[c.id]?.status === 'solved').length;
  const bd = badges(), got = bd.filter(b => b[2]).length, closed = st.solved + st.failed;
  const rows = [
    res && ['open', res.id, 'Продолжить', `«${res.title}» · ${caseStatus(res).t.replace(/^В работе · /, '')}`],
    ['sec', 'cases', 'Выбрать дело', `${CASES.length} дел в архиве · раскрыто ${solved}${S.gen.length ? ` · случайных: ${S.gen.length}` : ''}`],
    ['sec', 'profile', 'Профиль', `${S.profile.name} · ${rk.name}`],
    ['sec', 'awards', 'Достижения', `получено ${got} из ${bd.length}`],
    ['sec', 'stats', 'Статистика', closed ? `раскрыто ${st.solved} · точность ${st.acc}%` : 'пока пусто'],
    ['sec', 'history', 'История', closed ? `закрытых дел: ${closed}` : 'пока пусто'],
    ['sec', 'settings', 'Настройки', `музыка ${musOn() ? musVol() + '%' : 'выкл'} · звуки ${S.settings.sfx ? 'вкл' : 'выкл'} · ${AMBS.filter(([k]) => S.settings[k]).map(([, t]) => t.toLowerCase()).join(', ') || 'атмосфера выкл'}`]
  ].filter(Boolean);
  return `<section class="hero band home"><div class="wrap hero-in">
    <div class="hero-txt">
      <h1><span class="logo">АЛИБИ</span></h1>
      <p class="lead">Улики, допросы и ложь. Алиби есть у всех, но правда известна заранее — её нужно найти и доказать.</p>
      <nav class="mm" aria-label="Главное меню"><ol>${rows.map(([a, v, t, sub], i) => `
        <li><button class="mm-row${i ? '' : ' primary'}" data-a="${a}" data-v="${v}"${i ? '' : ' data-focus'}>
          <span class="mm-n" aria-hidden="true">${String(i + 1).padStart(2, '0')}</span>
          <span class="mm-t">${t}<small>${esc(sub)}</small></span>
          <span class="mm-go" aria-hidden="true">→</span>
        </button></li>`).join('')}
      </ol></nav>
      ${aiState === 'guest' ? '<p class="muted small"><button class="lnk" data-a="account">Войдите</button>, чтобы включить ИИ-допросы и хранить прогресс в аккаунте.</p>' : ''}
    </div>
    <div class="hero-art">${POSTER}</div>
  </div></section>
  ${installHint() ? `<section class="band install"><div class="wrap inst-in"><span class="inst-ic" aria-hidden="true">${icon('phone')}</span>
    <p><b>Поставь игру на iPhone как приложение.</b> В Safari нажми «Поделиться» <span class="share-ic" aria-hidden="true">⬆</span>, затем «На экран „Домой“». Игра откроется на весь экран и будет работать без интернета.</p>
    <button class="tb" data-a="install-hide">Понятно</button></div></section>` : ''}`;
}

/** Экран раздела: заголовок с кнопкой «Меню» и содержимое. */
function secScreen(sec) {
  return `<section class="band sec-head"><div class="wrap sec-in">
    <button class="tb back" data-a="home" aria-label="В главное меню">←<span class="wide"> Меню</span></button>
    <h1 tabindex="-1" data-focus>${SECTIONS[sec]}</h1>
  </div></section>
  <section class="band sec-body"><div class="wrap">${{ cases: secCases, profile: secProfile, awards: secAwards, stats: secStats, history: secHistory, settings: secSettings }[sec]()}</div></section>`;
}

const PER_LEVEL = 3;

/** «Выбрать дело»: пять колонок сложности, в каждой — только названия дел. Описание — по нажатию. */
function secCases() {
  const base = CASES, gen = S.gen.map(sd => getCase('R' + sd)).filter(Boolean);
  const mark = C => { const cs = S.cases[C.id];
    if (isLocked(C)) return `<span class="lc-m lk" aria-label="закрыто">${icon('lock')}</span>`;
    if (cs?.status === 'solved') return '<span class="lc-m ok" aria-label="раскрыто">✓</span>';
    if (cs?.status === 'failed') return '<span class="lc-m bad" aria-label="провалено">✕</span>';
    if (cs) return '<span class="lc-m mid" aria-label="в работе">●</span>';
    return ''; };
  const row = C => `<li><button class="lc${isLocked(C) ? ' locked' : ''}" data-a="case-info" data-v="${C.id}">
      <span class="lc-n">№${esc(numOf(C))}</span><span class="lc-t">${esc(C.title)}</span>${mark(C)}</button></li>`;
  return `<div class="lvl-grid">${[1, 2, 3, 4, 5].map(n => {
      const list = base.filter(C => starsOf(C) === n), locked = levelLocked(n);
      return `<section class="lvl-col${locked ? ' locked' : ''}" aria-label="Сложность ${n} из ${MAX_STARS}: ${DIFF_NAMES[n]}">
        <h2 class="lvl-h">${starsHTML(n)}<span>${DIFF_NAMES[n]}</span></h2>
        <ol class="lvl-list">${list.map(row).join('')}${Array.from({ length: Math.max(0, PER_LEVEL - list.length) }, () =>
          '<li class="lc-soon" aria-label="Дело готовится">Дело готовится…</li>').join('')}</ol>
        ${locked ? `<p class="lvl-note">${icon('lock')}<span>${lockHTML(n)}</span></p>` : n > 1 ? openNote(n, list) : ''}
      </section>`; }).join('')}</div>
    <section class="gen-block">
      <div class="sec-tools">
        <button class="btn red" data-a="gen">Случайное дело</button>
        <p class="muted small">Генератор соберёт новое дело: свои подозреваемые, улики и заранее заданная разгадка.</p>
      </div>
      ${gen.length ? `<ol class="lvl-list gen-list">${gen.map(row).join('')}</ol>` : ''}
    </section>`;
}

/** Карточка выбранного дела: описание, сложность, статус и кнопка. */
function caseInfo(C) {
  const s = caseStatus(C), locked = isLocked(C), started = S.cases[C.id]?.status === 'open';
  openDlg(`<div class="ci">
    <p class="ci-num">ДЕЛО №${esc(numOf(C))}</p>
    <h3>${esc(C.title)}</h3>
    <p class="ci-diff">${starsHTML(starsOf(C))}<span>${DIFF_NAMES[starsOf(C)]}</span></p>
    <p class="ci-tag">${esc(C.tagline)}</p>
    <p class="small muted">${esc(C.place)}</p>
    <div class="chips">${C.mechName ? `<span class="chip">${esc(C.mechName)}</span>` : '<span class="chip">Генератор</span>'}<span class="chip">${C.suspects.length} подозреваемых</span><span class="chip">${C.items.length} ${ulik(C.items.length)}</span></div>
    ${locked ? `<p class="ci-lock">${icon('lock')}<span>${lockHTML(starsOf(C))}</span></p>`
      : `<p class="st ${s.c}">${s.t}</p>
    <div class="row"><button class="btn red" data-a="open" data-v="${C.id}">${started ? 'Продолжить' : s.c === 'ok' || s.c === 'bad' ? 'Открыть снова' : 'Открыть дело'}</button>${C.gen ? `<button class="btn ghost sm" data-a="del-gen" data-v="${C.seed}" aria-label="Убрать дело из списка">Убрать</button>` : ''}</div>`}
  </div>`, 'ci-dlg');
}

function secProfile() {
  const st = stats(), rk = E.rank(st.points), bd = badges();
  const u = Auth.available() && Auth.user();
  return `<div class="profile sec-narrow">
    <div class="badge-card">
      <button class="avatar" data-a="avatar" aria-label="Сменить фото детектива">${myFace()}<span class="av-edit" aria-hidden="true">Сменить фото</span></button>
      <div>
        <label class="small muted" for="detName">Имя</label>
        <input id="detName" value="${esc(S.profile.name)}" maxlength="30">
        <p class="rank">${esc(rk.name)}</p>
        <div class="bar"><i style="width:${rk.next ? Math.round((st.points - rk.from) / (rk.next[0] - rk.from) * 100) : 100}%"></i></div>
        <p class="small muted">${st.points} очков${rk.next ? ` · до звания «${rk.next[1]}» — ${rk.next[0] - st.points}` : ' · высшее звание'}</p>
      </div>
    </div>
    <ul class="pf-sum">
      <li><b>${st.solved}</b> раскрыто дел</li>
      <li><b>${bd.filter(b => b[2]).length} из ${bd.length}</b> наград</li>
      <li><b>${Object.values(S.cases).filter(cs => cs.status === 'open').length}</b> дел в работе</li>
    </ul>
    ${Auth.available() ? `<div class="pf-acc">${u
      ? `<p class="small muted">Аккаунт: ${esc(u.email)}. Прогресс и фото хранятся в нём.</p><button class="tb" data-a="account">Аккаунт</button>`
      : `<p class="small muted">Войдите, чтобы прогресс и фото не потерялись и были на всех устройствах.</p><button class="tb" data-a="account">Войти</button>`}</div>` : ''}
  </div>`;
}

function secAwards() {
  const bd = badges(), got = bd.filter(b => b[2]).length;
  return `<p class="muted">Получено ${got} из ${bd.length}.</p>
    <ul class="badges big">${bd.map(([n, d, ok]) => `<li class="${ok ? 'got' : ''}"><b>${esc(n)}</b><span>${esc(d)}</span><em>${ok ? 'Получено' : 'Не получено'}</em></li>`).join('')}</ul>`;
}

function secStats() {
  const st = stats(), open = Object.values(S.cases).filter(cs => cs.status === 'open').length;
  const best = S.history.filter(x => x.ok).reduce((m, x) => Math.max(m, x.score), 0);
  return `${st.solved + st.failed ? '' : '<p class="muted">Закройте первое дело — здесь появятся точность обвинений и средний балл.</p>'}
    <div class="tiles">
      <div><b>${st.solved}</b><span>раскрыто</span></div><div><b>${st.failed}</b><span>провалено</span></div>
      <div><b>${st.acc}%</b><span>точность обвинений</span></div><div><b>${st.avg}</b><span>средний балл</span></div>
      <div><b>${best}</b><span>лучший балл</span></div><div><b>${st.points}</b><span>очков звания</span></div>
      <div><b>${open}</b><span>дел в работе</span></div><div><b>${st.contra}</b><span>противоречий найдено</span></div>
      <div><b>${st.qs}</b><span>реплик на допросах</span></div><div><b>${st.hints}</b><span>подсказок взято</span></div>
    </div>`;
}

function secHistory() {
  if (!S.history.length) return `<p class="muted">Закрытых дел пока нет. Первое ждёт на столе.</p><button class="btn red" data-a="sec" data-v="cases">Выбрать дело</button>`;
  return `<ol class="hist">${S.history.slice().reverse().map(x => `
    <li class="${x.ok ? 'ok' : 'bad'}"><span class="when">${dateStr(x.at)}</span><b>№${esc(x.num)} «${esc(x.title)}»</b>
    <span>${x.ok ? 'Раскрыто ' + '★'.repeat(x.stars) : 'Провал'} · ${x.score} очк. · обвинён(а): ${esc(x.accused)}</span></li>`).join('')}</ol>`;
}

/** После перерисовки фокус остаётся на нажатом переключателе — иначе клавиатура и диктор теряют место. */
const keepFocus = (a, v) => $(`#app [data-a="${a}"]${v ? `[data-v="${v}"]` : ''}`)?.focus({ preventScroll: true });

/** «Настройки»: музыка с громкостью, звуки и шум дождя (раньше звук и дождь были кнопками в шапке). */
function secSettings() {
  const sw = (a, on, title, sub, extra = '', v = '') => `<li class="set-card${on ? ' on' : ''}"><button class="set-row" role="switch" aria-checked="${on}" data-a="${a}"${v ? ` data-v="${v}"` : ''}>
      <span class="set-t">${title}<small${a === 'music' ? ' id="musSub"' : ''}>${sub}</small></span><span class="sw" aria-hidden="true"></span></button>${extra}</li>`;
  const slider = (id, v, enabled, label) => `<div class="set-vol${enabled ? '' : ' off'}">
      <label for="${id}">${label}</label>
      <input type="range" class="vol" id="${id}" min="0" max="100" step="5" value="${v}" style="--p:${v}%" aria-valuetext="${v}%"${enabled ? '' : ' disabled'}>
      <output for="${id}" id="${id}Out">${v}%</output></div>`;
  const snd = S.settings.sfx, mOn = musOn(), anyAmb = AMBS.some(([k]) => S.settings[k]);
  return `<ul class="set-list sec-narrow">
    ${sw('music', mOn, 'Музыка', musicSub(), slider('musVol', musVol(), mOn, 'Громкость'))}
    ${sw('snd', snd, 'Звуки', 'Шелест бумаги, печатная машинка, штамп и сигналы находок')}
    <li class="set-h"><h2>Атмосфера</h2><p class="small muted">${snd ? 'Фоновые звуки места — включайте любые вместе.' : 'Играет, когда включены «Звуки».'}</p></li>
    ${AMBS.map(([k, t, sub]) => sw('amb', !!S.settings[k], t, sub, '', k)).join('')}
    <li class="set-card${anyAmb && snd ? ' on' : ''}">${slider('ambVol', ambVol(), anyAmb && snd, 'Громкость')}</li>
  </ul>`;
}

/** Подсказка про установку: только в Safari на iPhone/iPad, вне Claude и не из уже установленного приложения. */
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const ownHost = () => !window.claude && !/claude/.test(location.hostname);
function installHint() {
  const ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  return ios && ownHost() && !standalone() && !S.settings.noInstall;
}

/* ─────────────── экран дела ─────────────── */
const MECH_IC = { scene: 'eye', timeline: 'clock', map: 'map', cctv: 'cam', lab: 'lab', phone: 'phone' };
const MECH_SHORT = { scene: 'Осмотр', timeline: 'Время', map: 'Схема', cctv: 'Камеры', lab: 'Отпечатки', phone: 'Телефон' };
/** Вкладки дела: [ключ, название, иконка, короткое название для нижней панели телефона]. */
const TABS = C => [['brief', 'Дело', 'folder'], ['ev', 'Улики', 'mag'], ['sus', 'Допросы', 'quote'], ['board', 'Доска', 'pinb'],
  ...(C.mech ? [['mech', C.mechName, MECH_IC[C.mech] || 'eye', MECH_SHORT[C.mech]]] : []), ['acc', 'Обвинение', 'gavel', 'Финал']];
const narrow = () => matchMedia('(max-width: 760px)').matches;

function renderCase() {
  const C = C_(), cs = cs_();
  if (!TABS(C).some(t => t[0] === S.ui.tab)) S.ui.tab = 'brief';
  S.ui.last = C.id;
  $('#app').innerHTML = `
  <header class="ctop"><div class="wrap ctop-in">
    <button class="tb back" data-a="menu" aria-label="В главное меню">←<span class="wide"> Меню</span></button>
    <div class="ctitle"><span class="num">ДЕЛО №${esc(numOf(C))}</span><b>${esc(C.title)}</b></div>
    <div class="cstats" id="cstats"></div>
    <div class="row tight"><button class="tb ada" data-a="ada">АДА</button><button class="tb" data-a="mute" aria-label="Звук и музыка" aria-pressed="${S.settings.sfx || musOn()}">${S.settings.sfx || musOn() ? '♪' : '×♪'}</button></div>
  </div>
  <nav class="tabs wrap" role="tablist">${TABS(C).map(([k, n]) => `<button role="tab" aria-selected="${S.ui.tab === k}" data-a="tab" data-v="${k}">${esc(n)}${k === 'ev' ? `<i class="cnt" data-newcnt></i>` : ''}</button>`).join('')}</nav></header>
  <main class="band case-main"><div class="wrap" id="tabBody"></div></main>`;
  const nav = $('#bnav');
  nav.innerHTML = TABS(C).map(([k, n, ic, sh]) => `<button role="tab" aria-selected="${S.ui.tab === k}" data-a="tab" data-v="${k}" aria-label="${esc(n)}">${icon(ic)}<span>${esc(sh || n)}</span>${k === 'ev' ? '<i class="cnt" data-newcnt></i>' : ''}</button>`).join('');
  nav.hidden = false; document.body.classList.add('in-case'); document.body.classList.remove('in-sec');
  renderStats(); renderTab();
}

function renderStats() {
  const C = C_(), cs = cs_(), el = $('#cstats'); if (!el) return;
  const items = cs.found.filter(i => C.items.some(x => x.id === i)).length;
  el.innerHTML = `<span>Действия <b>${cs.acts}</b><small>/${C.par}</small></span><span>Противоречия <b>${E.contraFound(C, cs)}</b><small>/${E.contraTotal(C)}</small></span><span>Улики <b>${items}</b><small>/${C.items.length}</small></span>`;
  const unseen = cs.found.filter(i => !cs.seen.includes(i)).length;
  document.querySelectorAll('[data-newcnt]').forEach(n => { n.textContent = unseen || ''; });
}

function renderTab() {
  const body = $('#tabBody'), t = S.ui.tab;
  body.classList.remove('fade'); void body.offsetWidth; body.classList.add('fade');
  ({ brief: tabBrief, ev: tabEvidence, sus: tabSuspects, board: tabBoard, mech: tabMech, acc: tabAccuse })[t](body);
  renderStats();
}

/** Общий контекст для модулей доски и механик. */
function ctx() {
  const C = C_(), cs = cs_();
  return {
    C, cs, esc, face, icon, photo,
    evThumb: it => isPh(it) ? evPhoto(C, it, 'nd-ph') : icon(it.ic),
    photoOf: id => { const it = E.item(C, id); return it && isPh(it) ? evPhoto(C, it) : icon(it?.ic); },
    item: id => E.item(C, id),
    has: id => E.has(cs, id),
    act: k => { E.act(cs, k); renderStats(); },
    unlock: ids => { const f = E.unlock(C, cs, ids); renderStats(); return f; },
    save: () => save(C.id),
    sfx: n => sfx.play(n),
    toast,
    openItem: id => openItem(id),
    openSuspect: id => { S.ui.tab = 'sus'; S.ui.sid = id; renderCase(); },
    findLink: (a, b) => E.findLink(C, a, b),
    compare: (a, b) => { const r = E.compare(C, cs, a, b); save(C.id); renderStats(); return r; },
    forceLink: id => { const r = E.forceLink(C, cs, id); save(C.id); renderStats(); return r; },
    showCompare,
    analyze: (v, txt) => aiState === 'on' ? AI.analyze(C, cs, v, txt) : Promise.reject(new Error('off')),
    localAnalyze: v => localAnalyze(C, cs, v)
  };
}

/* ── Вкладка «Дело» ── */
function tabBrief(el) {
  const C = C_(), cs = cs_();
  el.innerHTML = `<div class="brief-grid">
    <article class="paper file">
      <span class="clip" aria-hidden="true"></span>
      <p class="file-num">ДЕЛО №${esc(numOf(C))} · ${DIFF_NAMES[starsOf(C)].toLowerCase()} ${starsHTML(starsOf(C))}</p>
      <h2>${esc(C.title)}</h2>
      <p class="meta">${esc(C.place)} · ${esc(C.when)}</p>
      ${C.intro.map(p => `<p>${esc(p)}</p>`).join('')}
      <div class="victim"><div><b>Жертва</b><p>${esc(C.victim.name)}, ${C.victim.age} лет</p><p class="small">${esc(C.victim.desc)}</p></div></div>
      ${cs.status !== 'open' ? `<p class="stamp-inline ${cs.status === 'solved' ? 'ok' : 'bad'}">${cs.status === 'solved' ? 'РАСКРЫТО' : 'ПРОВАЛЕНО'}</p>` : ''}
    </article>
    <div class="side">
      <h3>Подозреваемые</h3>
      <div class="mini-sus">${C.suspects.map(s => `<button data-a="goto-sus" data-v="${s.id}">${face(s.f, 'm' + s.id)}<span>${esc(s.name.split(' ')[0])}</span></button>`).join('')}</div>
      <h3>Блокнот</h3>
      <ul class="notes">${cs.notes.length ? cs.notes.slice().reverse().map(n => `<li class="n-${n.k}">${esc(n.t)}</li>`).join('') : '<li class="n-empty">Пусто. Противоречия, связи и новые улики будут появляться здесь.</li>'}</ul>
      ${cs.acts < 3 ? `<div class="howto"><h3>Как вести дело</h3><ol>
        <li><b>Изучай улики.</b> Открывай документы и фото, отмечай важное звёздочкой.</li>
        <li><b>Допрашивай.</b> Задавай вопросы, предъявляй улики — люди лгут и путаются.</li>
        <li><b>Сопоставляй.</b> Две улики или показание и улика — так находятся противоречия.</li>
        <li><b>Строй версию</b> на доске, проверь её у АДА и выдвигай обвинение.</li></ol></div>` : ''}
    </div></div>`;
}

/* ── Вкладка «Улики» ── */
const FILTERS = [['all', 'Все'], ['pin', '★ Личное дело'], ['doc', 'Документы'], ['photo', 'Фото'], ['obj', 'Предметы'], ['wit', 'Свидетели'], ['rec', 'Записи'], ['stmt', 'Показания']];
let cmp = null; // { a: id | null }

function tabEvidence(el) {
  const C = C_(), cs = cs_(), f = S.ui.filter || 'all';
  const list = cs.found.map(id => E.item(C, id)).filter(it => f === 'all' || (f === 'pin' ? cs.pins.includes(it.id) : f === 'rec' ? (it.k === 'rec' || it.k === 'audio') : it.k === f));
  el.innerHTML = `
  <div class="ev-tools">
    <div class="seg scroll" role="tablist">${FILTERS.map(([k, n]) => `<button role="tab" aria-selected="${f === k}" data-a="filter" data-v="${k}">${n}</button>`).join('')}</div>
    <button class="btn ${cmp ? 'red' : ''}" data-a="cmp" aria-pressed="${!!cmp}">${cmp ? 'Отменить сопоставление' : 'Сопоставить'}</button>
  </div>
  ${cmp ? `<div class="cmp-bar" aria-live="polite">${cmp.a ? `Первая: <b>${esc(E.item(C, cmp.a).name)}</b>. Выбери вторую улику или показание.` : 'Выбери первую улику или показание для сопоставления.'} <span class="muted small">Неудачное сопоставление стоит одно действие.</span></div>` : ''}
  <div class="evs">${list.length ? list.map(it => cardHTML(it, cs)).join('') : '<p class="muted">В этом разделе пока ничего нет.</p>'}</div>`;
}

function cardHTML(it, cs) {
  const cls = ['ev', 'k-' + it.k, cs.seen.includes(it.id) ? '' : 'new', cs.pins.includes(it.id) ? 'pinned' : '', cmp?.a === it.id ? 'sel' : ''].join(' ');
  return `<button class="${cls}" data-a="item" data-v="${it.id}">${isPh(it) ? `<span class="ev-photo">${evPhoto(C_(), it)}</span>` : `<span class="ev-ic">${icon(it.ic)}</span>`}<span class="ev-k">${E.KINDS[it.k]}</span><b>${esc(it.name)}</b><small>${esc(it.where)}</small></button>`;
}

function onItemClick(id) {
  const C = C_(), cs = cs_();
  if (!cmp) { openItem(id); return; }
  if (!cmp.a) { cmp.a = id; sfx.play('click'); tabEvidence($('#tabBody')); return; }
  if (cmp.a === id) { cmp.a = null; tabEvidence($('#tabBody')); return; }
  const r = E.compare(C, cs, cmp.a, id); cmp = null; save(C.id);
  tabEvidence($('#tabBody')); renderStats(); showCompare(r, true);
}

function showCompare(r, fromCompare) {
  const C = C_();
  if (!r.L) {
    sfx.play('fail');
    openDlg(`<div class="stamp grey">СВЯЗИ НЕ ВИДНО</div><p>Эти материалы друг другу не противоречат и ничего не добавляют. Попробуй другую пару.</p>`, 'cmp-res');
    return;
  }
  const L = r.L, contra = L.k === 'contra';
  sfx.play(r.again ? 'click' : contra ? 'contra' : 'found');
  const press = L.press ? E.sus(C, L.press.s) : null;
  openDlg(`<div class="stamp ${contra ? 'red' : 'ink'}">${r.again ? 'УЖЕ УСТАНОВЛЕНО' : contra ? 'ПРОТИВОРЕЧИЕ' : 'СВЯЗЬ'}</div>
    <p class="cmp-pair">${esc(E.item(C, L.a).name)} <span>×</span> ${esc(E.item(C, L.b).name)}</p>
    <p class="big-t">${esc(L.t)}</p>
    ${r.fresh?.length ? `<p class="small">Новые материалы:</p><div class="row">${r.fresh.map(id => `<button class="chip" data-a="dlg-item" data-v="${id}">${esc(E.item(C, id).name)}</button>`).join('')}</div>` : ''}
    ${press ? `<p class="small">Теперь можно надавить: <b>${esc(press.name)}</b>.</p><button class="btn red" data-a="goto-sus" data-v="${press.id}">К допросу</button>` : ''}`, 'cmp-res');
}

/* ── Просмотр улики (документ/фото/предмет) ── */
function openItem(id) {
  const C = C_(), cs = cs_(), it = E.item(C, id);
  if (!it) return;
  const first = !cs.seen.includes(id);
  if (first) { cs.seen.push(id); save(C.id); }
  const links = C.links.filter(l => cs.links.includes(l.id) && (l.a === id || l.b === id));
  const o = $('#doc'), card = o.querySelector('.doc-card');
  card.className = 'doc-card k-' + it.k;
  card.innerHTML = `<button class="x" data-a="doc-close" aria-label="Закрыть">×</button>
    <div class="doc-head"><span class="ev-k">${E.KINDS[it.k]}</span><h2>${esc(it.name)}</h2><p class="meta">${esc(it.where)}</p></div>
    <div class="doc-art${isPh(it) ? ' photo' : ''}" data-a="zoom" title="Нажми, чтобы приблизить">${isPh(it) ? evPhoto(C, it) + `<span class="cap">${esc(it.where)}</span>` : icon(it.ic)}</div>
    <div class="doc-text" id="docText">${nl(it.text)}</div>
    <div id="docExtra"></div>
    <div class="doc-actions">
      <button class="btn sm ${cs.pins.includes(id) ? 'red' : 'ghost'}" data-a="pin" data-v="${id}" aria-pressed="${cs.pins.includes(id)}">★ ${cs.pins.includes(id) ? 'В личном деле' : 'В личное дело'}</button>
      <button class="btn sm ghost" data-a="to-board" data-v="${id}">На доску</button>
      <button class="btn sm ghost" data-a="present-pick" data-v="${id}">Предъявить…</button>
      <button class="btn sm" data-a="cmp-from" data-v="${id}">Сопоставить с…</button>
    </div>
    ${links.length ? `<div class="doc-links"><b>Установлено:</b><ul>${links.map(l => `<li class="${l.k}">${esc(l.t)}</li>`).join('')}</ul></div>` : ''}`;
  o.hidden = false; requestAnimationFrame(() => o.classList.add('on'));
  sfx.play('paper'); card.focus();
  const extra = $('#docExtra');
  if (C.tape && id === 'tape') renderTape(extra, ctx());
  if (C.scene?.safe && id === 'safe') renderSafe(extra, ctx(), rid => { toast('Сейф открыт!'); openItem(rid); });
  if (first && !reduce && it.text.length < 600) typeOut($('#docText'), it.text);
  renderStats();
}

function typeOut(el, text) {
  let i = 0; el.textContent = ''; el.classList.add('typing');
  const skip = () => { i = text.length; };
  el.addEventListener('click', skip, { once: true });
  const step = () => {
    if (!el.isConnected) return;
    i = Math.min(text.length, i + 3);
    el.innerHTML = nl(text.slice(0, i));
    if (i % 12 < 3) sfx.play('type');
    if (i < text.length) setTimeout(step, 14); else el.classList.remove('typing');
  };
  step();
}

/* ── Вкладка «Допросы» ── */
function tabSuspects(el) {
  const C = C_(), cs = cs_();
  if (!S.ui.sid || !E.sus(C, S.ui.sid)) S.ui.sid = C.suspects[0].id;
  const u = E.sus(C, S.ui.sid), log = cs.log[u.id] || [];
  const mood = log.length ? log[log.length - 1].mood : null;
  el.innerHTML = `<div class="int">
    <div class="sus-list" role="tablist">${C.suspects.map(s => `<button role="tab" aria-selected="${s.id === u.id}" data-a="sus" data-v="${s.id}">${face(s.f, 'l' + s.id)}<span><b>${esc(s.name)}</b><small>${s.age} · ${esc(s.role)}</small></span>${E.questions(C, cs, s.id).some(q => q.press && !q.done) ? '<i class="dot" title="Можно надавить"></i>' : ''}</button>`).join('')}</div>
    <div class="room">
      <aside class="dossier paper">
        <div class="mug">${face(u.f, 'd' + u.id)}<span class="plate">${esc(u.name)} · ${u.age}</span></div>
        <div class="dos-head"><b>${esc(u.name)}, ${u.age}</b><small>${esc(u.role)}</small>${mood ? `<span class="mood m-${mood}">Сейчас ${E.MOODS[mood]}</span>` : ''}</div>
        <details class="dos-more" ${narrow() ? '' : 'open'}><summary>Досье: мотив, версия, биография</summary>
        <dl>
          <dt>Кто</dt><dd>${esc(u.role)}</dd>
          <dt>Связь с жертвой</dt><dd>${esc(u.rel)}</dd>
          <dt>Возможный мотив</dt><dd>${esc(u.motive)}</dd>
          <dt>Своя версия</dt><dd>${esc(u.version)}</dd>
          <dt>Досье</dt><dd>${esc(u.bio)}</dd>
        </dl></details>
        ${mood ? `<p class="mood m-${mood} wide">Сейчас ${E.MOODS[mood]}</p>` : ''}
      </aside>
      <section class="talk">
        <div class="chat" id="chat" aria-live="polite">${log.length ? log.map(chatHTML).join('') : `<p class="muted center">${esc(u.name)} молча ждёт вопросов.</p>`}</div>
        <div class="asks">${E.questions(C, cs, u.id).map(q => `<button class="chip${q.done ? ' done' : ''}${q.press ? ' press' : ''}" data-a="q" data-v="${q.id}">${q.press ? 'Надавить: ' : ''}${esc(q.q)}</button>`).join('')}
          <button class="chip ev-chip" data-a="present-to" data-v="${u.id}">Предъявить улику…</button></div>
        <form class="free" id="freeQ">
          <input id="freeInput" maxlength="300" autocomplete="off" placeholder="${aiState === 'on' ? 'Свой вопрос — ответит ИИ в роли подозреваемого' : 'Свой вопрос'}" aria-label="Свой вопрос подозреваемому">
          <button class="btn" type="submit">Спросить</button>
        </form>
        <p class="muted small" id="aiNote">${aiNote()}</p>
      </section>
    </div></div>`;
  const chat = $('#chat'); chat.scrollTop = chat.scrollHeight;
  $('#freeQ').addEventListener('submit', e => { e.preventDefault(); freeAsk(u.id, $('#freeInput').value.trim()); });
}

const aiNote = () => aiState === 'on' ? 'Свободный вопрос — одно действие. ИИ играет роль, но разгадку не меняет: правда задана в деле.'
  : aiState === 'wait' ? 'ИИ-допрос подключается…'
  : aiState === 'guest' ? 'Свободный вопрос сопоставляется с ближайшим вопросом из сценария. <button class="lnk" data-a="account">Войдите</button>, чтобы допрашивать с ИИ.'
  : 'ИИ недоступен в этом окне: свободный вопрос сопоставляется с ближайшим вопросом из сценария.';
/** Фото детектива: своё, если загружено, иначе нарисованный портрет. */
const myFace = () => validAvatar(S.profile.avatar)
  ? `<img class="face me-photo" src="${S.profile.avatar}" width="300" height="330" alt="Ваше фото">`
  : face({ skin: '#d9b9a0', hair: '#151515', st: 'cap', cap: '#1a1a1a', suit: '#2b2522' }, 'me');
const shortMail = m => { const n = String(m || '').split('@')[0]; return n.length > 14 ? n.slice(0, 13) + '…' : n || 'Аккаунт'; };

function chatHTML(e) {
  return `<div class="msg q${e.press ? ' press' : ''}">${esc(e.q)}</div>
    <div class="msg a m-${e.mood}${e.press ? ' press' : ''}">${esc(e.a)}<span class="tags">${E.MOODS[e.mood] || ''}${e.ai ? ' · ИИ' : ''}${e.rec ? ' · записано в показания' : ''}</span></div>`;
}

function afterTalk(r) {
  const C = C_();
  if (r.fresh?.length) {
    const its = r.fresh.map(id => E.item(C, id));
    const ev = its.filter(i => i.k !== 'stmt');
    sfx.play(ev.length ? 'found' : 'type');
    its.forEach(i => toast((i.k === 'stmt' ? 'Показание записано: ' : 'Новая улика: ') + i.name));
  }
  save(C.id); tabSuspects($('#tabBody')); renderStats();
}

function askQ(qid) {
  const C = C_(), cs = cs_(), sid = S.ui.sid;
  const r = E.ask(C, cs, sid, qid);
  const last = cs.log[sid][cs.log[sid].length - 1];
  if (r.fresh.some(id => C.st[id])) last.rec = true;
  if (qid.startsWith('P:')) sfx.play('stamp');
  afterTalk(r);
}

function present(sid, iid) {
  const C = C_(), cs = cs_();
  S.ui.sid = sid;
  const r = E.present(C, cs, sid, iid);
  const last = cs.log[sid][cs.log[sid].length - 1];
  if (r.fresh.some(id => C.st[id])) last.rec = true;
  if (S.ui.tab !== 'sus') { S.ui.tab = 'sus'; renderCase(); }
  afterTalk(r);
}

function pickItemDlg(title, onPick) {
  const C = C_(), cs = cs_();
  openDlg(`<h3>${esc(title)}</h3><input class="search" id="pickQ" placeholder="Поиск по названию" aria-label="Поиск улики"><div class="pick" id="pickList">
    ${cs.found.map(id => { const it = E.item(C, id); return `<button data-pick="${id}" data-n="${esc(it.name.toLowerCase())}">${icon(it.ic)}<span>${esc(it.name)}<small>${E.KINDS[it.k]}</small></span></button>`; }).join('')}</div>`, 'picker');
  $('#pickQ').addEventListener('input', e => { const q = e.target.value.toLowerCase(); document.querySelectorAll('#pickList [data-pick]').forEach(b => { b.hidden = !b.dataset.n.includes(q); }); });
  $('#pickList').addEventListener('click', e => { const b = e.target.closest('[data-pick]'); if (b) { closeDlg(); onPick(b.dataset.pick); } });
}

async function freeAsk(sid, text) {
  if (!text) return;
  const C = C_(), cs = cs_(), u = E.sus(C, sid);
  const input = $('#freeInput'); input.value = '';
  if (aiState === 'on') {
    const chat = $('#chat');
    chat.insertAdjacentHTML('beforeend', `<div class="msg q">${esc(text)}</div><div class="msg a thinking">${esc(u.name.split(' ')[0])} обдумывает ответ…</div>`);
    chat.scrollTop = chat.scrollHeight;
    try {
      const r = await AI.interrogate(C, cs, sid, text);
      E.act(cs, 'ai:' + (cs.aiQ++));
      const fresh = E.unlock(C, cs, r.statements);
      (cs.log[sid] ||= []).push({ q: text, a: r.reply, mood: r.mood, ai: true, rec: fresh.length > 0, at: Date.now() });
      if (S.ui.tab === 'sus' && S.ui.sid === sid) afterTalk({ fresh }); else save(C.id);
      return;
    } catch (err) {
      if (err?.code === 'not_granted') { aiState = 'off'; }
      if (err?.code === 'login_required' && Auth.user()) Auth.logout(); // сервер не принял вход — сессия больше не действует
      toast(err?.code === 'rate_limited' ? 'ИИ перегружен — отвечаю по сценарию'
        : err?.code === 'daily_limit' ? 'Лимит ИИ на сегодня исчерпан — отвечаю по сценарию'
        : err?.code === 'login_required' ? 'Сессия истекла — войдите снова, чтобы допрашивать с ИИ' : 'ИИ не ответил — отвечаю по сценарию');
    }
  }
  // Запасной путь: ближайший вопрос из сценария
  const stem = w => w.toLowerCase().replace(/[^а-яёa-z]/g, '').slice(0, 4);
  const words = new Set(text.split(/\s+/).map(stem).filter(w => w.length >= 3));
  const qs = E.questions(C, cs, sid);
  let best = null, score = 0;
  qs.forEach(q => { const s = q.q.split(/\s+/).map(stem).filter(w => words.has(w)).length; if (s > score) { score = s; best = q; } });
  if (best) { askQ(best.id); toast('Подобран вопрос: «' + best.q + '»'); }
  else {
    E.act(cs, 'free:' + text.slice(0, 40));
    (cs.log[sid] ||= []).push({ q: text, a: u.g === 'f' ? 'Не понимаю, о чём вы. Спросите яснее.' : 'Не понимаю, о чём вы. Спросите яснее.', mood: 'evasive', at: Date.now() });
    afterTalk({});
  }
}

/* ── Вкладка «Доска» ── */
function tabBoard(el) { renderBoard(el, ctx()); }

function localAnalyze(C, cs, v) {
  const res = { verdict: 'спорная', strengths: [], gaps: [], next: [], ai: false };
  if (!v.sus) { res.verdict = 'слабая'; res.gaps.push('Не указан подозреваемый.'); res.next.push('Выбери, кого обвиняет версия.'); return res; }
  const u = E.sus(C, v.sus);
  const mine = id => C.st[id]?.[0] === v.sus;
  const found = C.links.filter(l => cs.links.includes(l.id));
  const against = found.filter(l => l.k === 'contra' && (mine(l.a) || mine(l.b) || l.press?.s === v.sus));
  const alibi = found.filter(l => l.k === 'link' && (mine(l.a) || mine(l.b)) && /алиби|подтвержд/i.test(l.t));
  const onBoard = cs.board.nodes.find(n => n.k === 's' && n.ref === v.sus);
  const tied = onBoard ? cs.board.edges.filter(e => e.a === onBoard.id || e.b === onBoard.id).length : 0;
  against.forEach(l => res.strengths.push(l.t));
  alibi.forEach(l => res.gaps.push(l.t));
  if (!against.length) res.gaps.push(`Против ${u.name.split(' ')[0]} пока нет ни одного найденного противоречия.`);
  if (v.text.length < 60) res.gaps.push('Версия описана слишком коротко: нет мотива или способа.');
  if (!(cs.log[v.sus] || []).length) res.next.push(`Допроси: ${u.name}.`);
  if (!tied) res.next.push('Свяжи подозреваемого на доске с уликами, на которые опирается версия.');
  res.next.push(E.nextHint(C, cs).t);
  res.verdict = alibi.length ? 'слабая' : against.length >= 2 ? 'сильная' : 'спорная';
  res.strengths = res.strengths.slice(0, 3); res.gaps = res.gaps.slice(0, 3); res.next = res.next.slice(0, 3);
  return res;
}

/* ── Особая механика ── */
function tabMech(el) {
  const c = ctx();
  ({ scene: renderScene, timeline: renderTimeline, map: renderMap, cctv: renderCCTV, lab: renderLab, phone: renderPhone })[C_().mech](el, c);
}

/* ── Вкладка «Обвинение» и результат ── */
/** «улика» в нужном числе: 21 улика, 24 улики, 15 улик. */
function ulik(n) { return (n % 10 === 1 && n % 100 !== 11) ? 'улика' : (n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14)) ? 'улики' : 'улик'; }

/** Порядок вариантов мотива/способа: постоянный для дела, но не тот, что в данных (иначе верный ответ всегда на одном месте). */
function optOrder(n, key) {
  let h = 2166136261;
  for (const ch of key) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  const idx = [...Array(n).keys()];
  for (let i = n - 1; i > 0; i--) { h = (Math.imul(h, 1103515245) + 12345) >>> 0; const j = (h >>> 8) % (i + 1); [idx[i], idx[j]] = [idx[j], idx[i]]; }
  return idx;
}

function tabAccuse(el) {
  const C = C_(), cs = cs_();
  if (cs.status !== 'open') { renderResult(el); return; }
  const a = cs.acc ||= { s: null, m: null, meth: null, ev: [], text: '' };
  const ready = a.s && a.m != null && a.meth != null && a.ev.length;
  const opts = (list, name, cur) => optOrder(list.length, C.id + ':' + name).map(i => `<label class="opt${cur === i ? ' on' : ''}"><input type="radio" name="${name}" value="${i}" ${cur === i ? 'checked' : ''}>${esc(list[i])}</label>`).join('');
  el.innerHTML = `<form class="accuse" id="accForm">
    <p class="muted">Обвинение окончательное: после него дело закрывается. Разгадка проверяется по материалам дела.</p>
    <fieldset><legend>1. Кто виновен?</legend><div class="acc-sus">${C.suspects.map(s => `<label class="acc-card${a.s === s.id ? ' on' : ''}"><input type="radio" name="s" value="${s.id}" ${a.s === s.id ? 'checked' : ''}>${face(s.f, 'a' + s.id)}<b>${esc(s.name)}</b><small>${esc(s.role)}</small></label>`).join('')}</div></fieldset>
    <fieldset><legend>2. Мотив</legend><div class="opts">${opts(C.sol.motives, 'm', a.m)}</div></fieldset>
    <fieldset><legend>3. Способ</legend><div class="opts">${opts(C.sol.methods, 'meth', a.meth)}</div>
      <label class="small" for="accText">Объясни своими словами, как всё произошло (необязательно, прочтёт комиссар)</label>
      <textarea id="accText" rows="3" maxlength="1200">${esc(a.text)}</textarea></fieldset>
    <fieldset><legend>4. Главные доказательства — до трёх</legend><div class="opts ev-opts">${cs.found.map(id => { const it = E.item(C, id); return `<label class="opt${a.ev.includes(id) ? ' on' : ''}"><input type="checkbox" name="ev" value="${id}" ${a.ev.includes(id) ? 'checked' : ''} ${!a.ev.includes(id) && a.ev.length >= 3 ? 'disabled' : ''}>${esc(it.name)}</label>`; }).join('')}</div></fieldset>
    <button class="btn big red" type="submit" ${ready ? '' : 'disabled'}>Предъявить обвинение</button>
  </form>`;
  const f = $('#accForm');
  f.addEventListener('change', e => {
    const t = e.target;
    if (t.name === 's') a.s = t.value;
    if (t.name === 'm') a.m = +t.value;
    if (t.name === 'meth') a.meth = +t.value;
    if (t.name === 'ev') a.ev = t.checked ? [...a.ev, t.value].slice(0, 3) : a.ev.filter(x => x !== t.value);
    save(C.id); sfx.play('click'); tabAccuse(el);
  });
  $('#accText').addEventListener('input', e => { a.text = e.target.value; save(C.id); });
  f.addEventListener('submit', e => {
    e.preventDefault();
    openDlg(`<h3>Предъявить обвинение?</h3><p>Обвиняемый: <b>${esc(E.sus(C, a.s).name)}</b>. После этого дело будет закрыто.</p><div class="row"><button class="btn red" data-a="accuse-go">Да, обвиняю</button><button class="btn ghost" data-a="dlg-close">Ещё подумаю</button></div>`);
  });
}

function accuse() {
  const C = C_(), cs = cs_(), a = cs.acc;
  const res = E.judge(C, cs, a);
  cs.status = res.ok ? 'solved' : 'failed';
  cs.result = { ...res, acc: { ...a }, at: Date.now() }; cs.upd = Date.now();
  S.history.push({ id: C.id, num: numOf(C), title: C.title, ok: res.ok, score: res.total, stars: res.stars, hints: cs.hints, accused: E.sus(C, a.s).name, at: Date.now(), gen: !!C.gen });
  save(C.id); save('profile');
  closeDlg(); sfx.play(res.ok ? 'win' : 'fail');
  S.ui.tab = 'acc'; renderCase();
}

function renderResult(el) {
  const C = C_(), cs = cs_(), r = cs.result, a = r.acc;
  const row = (n, ok, t) => `<li class="${ok ? 'ok' : 'bad'}"><span>${n}</span><b>${t}</b></li>`;
  el.innerHTML = `<div class="result">
    <div class="stamp huge ${r.ok ? 'ink' : 'red'}">${r.ok ? 'ДЕЛО РАСКРЫТО' : 'ОБВИНЕНИЕ РАЗВАЛИЛОСЬ'}</div>
    ${r.ok ? `<p class="score">${r.total}<small> очков</small></p><p class="stars">${'★'.repeat(r.stars)}${'☆'.repeat(3 - r.stars)}</p>`
      : `<p class="big-t">${esc(E.sus(C, a.s).name)} невиновен${E.sus(C, a.s).g === 'f' ? 'на' : ''}. Настоящий преступник на свободе.</p>`}
    <ul class="breakdown">
      ${row('Обвиняемый', r.ok, esc(E.sus(C, a.s).name))}
      ${r.ok ? row('Мотив', r.motive, r.motive ? 'верно · +20' : 'мимо · 0') + row('Способ', r.method, r.method ? 'верно · +20' : 'мимо · 0')
        + row('Доказательства', r.good >= 2, `${r.good} из 3 ключевых · +${r.evPts}`) + row('Подсказки и лишние действия', r.penalty === 0, '−' + r.penalty) : ''}
    </ul>
    ${r.ok || cs.reveal ? `<article class="paper truth"><h3>Как всё было</h3><p>${esc(C.sol.story)}</p></article>`
      : '<p class="muted">Правда пока скрыта: можно начать дело заново и попробовать ещё раз.</p>'}
    <div id="review">${cs.review ? `<article class="paper review"><h3>Рапорт комиссара</h3><p>${esc(cs.review)}</p></article>` : ''}</div>
    <div class="row center">
      ${!r.ok && !cs.reveal ? '<button class="btn ghost" data-a="reveal">Узнать правду</button>' : ''}
      ${aiState === 'on' && !cs.review ? '<button class="btn ghost" data-a="review">Рапорт комиссара (ИИ)</button>' : ''}
      <button class="btn" data-a="restart">Начать дело заново</button>
      <button class="btn red" data-a="menu" data-v="cases">К делам</button>
    </div></div>`;
}

/* ─────────────── АДА: подсказки ─────────────── */
function openAda() {
  const C = C_(), cs = cs_();
  const log = cs.hintLog || [];
  openDlg(`<div class="ada-head"><span class="ada-eye" aria-hidden="true"><i></i><i></i></span><div><h3>АДА</h3><p class="small muted">Аналитический детективный ассистент${aiState === 'on' ? ' · на ИИ' : ''}</p></div></div>
    <div class="ada-log" id="adaLog">${log.length ? log.map(h => `<p>${esc(h)}</p>`).join('') : '<p class="muted">Я вижу всё, что есть в деле, но решать тебе. Подсказка стоит 5 очков.</p>'}</div>
    ${cs.status === 'open' ? `<button class="btn red" data-a="hint">Подсказка (−5 очков)</button>` : ''}`, 'ada-dlg');
}

async function getHint() {
  const C = C_(), cs = cs_();
  const scripted = E.nextHint(C, cs).t;
  const btn = document.querySelector('[data-a="hint"]'); if (btn) { btn.disabled = true; btn.textContent = 'АДА думает…'; }
  let text = scripted;
  if (aiState === 'on') { try { text = (await AI.hint(C, cs, scripted)) || scripted; } catch { text = scripted; } }
  cs.hints++; (cs.hintLog ||= []).push(text); save(C.id); renderStats();
  sfx.play('type'); openAda();
}

/* ─────────────── общие клики ─────────────── */
document.addEventListener('click', async e => {
  if (e.target.id === 'dlg' || e.target.id === 'doc') { closeDlg(); closeDoc(); return; }
  const t = e.target.closest('[data-a]'); if (!t) return;
  const a = t.dataset.a, v = t.dataset.v;
  switch (a) {
    case 'snd': S.settings.sfx = !S.settings.sfx; sfx.setSound(S.settings.sfx); save('profile'); render(); keepFocus(a); break;
    case 'amb': if (AMBS.some(([k]) => k === v)) { S.settings[v] = !S.settings[v]; save('profile'); render(); keepFocus(a, v); } break;
    case 'music': S.settings.music = !musOn(); save('profile'); render(); keepFocus(a); break;
    case 'mute': { const v = !(S.settings.sfx || musOn()); S.settings.sfx = S.settings.music = v; sfx.setSound(v); save('profile'); render(); keepFocus(a); break; }
    case 'gen': newGen(); break;
    case 'case-info': { const C = getCase(v); if (C) caseInfo(C); break; }
    case 'open': closeDlg(); { const L = getCase(v); if (isLocked(L)) { toast(lockText(starsOf(L))); break; } }
      go('case', { id: v, tab: S.cases[v] ? (S.ui.id === v ? S.ui.tab : 'brief') : 'brief' }); break;
    case 'del-gen': closeDlg(); S.gen = S.gen.filter(x => x !== +v); delete S.cases['R' + v]; save('profile'); renderMenu(); break;
    case 'menu': closeDlg(); cmp = null; go('menu', { sec: SECTIONS[v] ? v : null }); break;
    case 'home': go('menu', { sec: null }); break;
    case 'sec': go('menu', { sec: v }); break;
    case 'install-hide': S.settings.noInstall = true; save('profile'); renderMenu(); break;
    case 'tab': S.ui.tab = v; cmp = null; saveUI(); sfx.play('click'); renderCase(); break;
    case 'filter': S.ui.filter = v; tabEvidence($('#tabBody')); break;
    case 'cmp': cmp = cmp ? null : { a: null }; tabEvidence($('#tabBody')); break;
    case 'item': onItemClick(v); break;
    case 'sus': S.ui.sid = v; saveUI(); tabSuspects($('#tabBody')); break;
    case 'goto-sus': closeDlg(); closeDoc(); S.ui.sid = v; S.ui.tab = 'sus'; renderCase(); break;
    case 'q': askQ(v); break;
    case 'present-to': pickItemDlg('Что предъявить?', iid => present(v, iid)); break;
    case 'present-pick': {
      const C = C_(); closeDoc();
      openDlg(`<h3>Кому предъявить?</h3><div class="pick">${C.suspects.map(s => `<button data-a="present-do" data-v="${s.id}|${v}">${face(s.f, 'p' + s.id)}<span>${esc(s.name)}<small>${esc(s.role)}</small></span></button>`).join('')}</div>`, 'picker');
      break;
    }
    case 'present-do': { closeDlg(); const [sid, iid] = v.split('|'); present(sid, iid); break; }
    case 'pin': { const cs = cs_(); cs.pins = cs.pins.includes(v) ? cs.pins.filter(x => x !== v) : [...cs.pins, v]; save(); openItem(v); if (S.ui.tab === 'ev') tabEvidence($('#tabBody')); break; }
    case 'to-board': {
      const cs = cs_();
      if (!cs.board.nodes.some(n => n.k === 'e' && n.ref === v)) { const p = freeSpot(cs.board.nodes); cs.board.nodes.push({ id: Math.random().toString(36).slice(2, 9), k: 'e', ref: v, ...p }); save(); toast('Улика приколота к доске'); }
      else toast('Уже на доске');
      break;
    }
    case 'cmp-from': closeDoc(); cmp = { a: v }; S.ui.tab = 'ev'; renderCase(); break;
    case 'zoom': { const r = t.getBoundingClientRect(); t.style.transformOrigin = `${(e.clientX - r.left) / r.width * 100}% ${(e.clientY - r.top) / r.height * 100}%`; t.classList.toggle('zoomed'); break; }
    case 'doc-close': closeDoc(); if (S.ui.scr === 'case') { renderStats(); if (S.ui.tab === 'ev') tabEvidence($('#tabBody')); if (S.ui.tab === 'mech') renderTab(); } break;
    case 'dlg-close': closeDlg(); break;
    case 'dlg-item': closeDlg(); openItem(v); break;
    case 'ada': openAda(); break;
    case 'avatar': openAvatar({ openDlg, closeDlg, toast, current: S.profile.avatar,
      save: url => { if (url) S.profile.avatar = url; else delete S.profile.avatar; save('profile'); renderMenu(); } }); break;
    case 'account': openAccount({ openDlg, closeDlg, toast, logout: logoutAll, daily: 150 }); break;
    case 'hint': getHint(); break;
    case 'accuse-go': accuse(); break;
    case 'reveal': cs_().reveal = true; save(); renderTab(); break;
    case 'restart': {
      const C = C_();
      openDlg(`<h3>Начать дело заново?</h3><p>Весь прогресс по делу «${esc(C.title)}» будет сброшен. Запись в истории останется.</p><div class="row"><button class="btn red" data-a="restart-go">Сбросить</button><button class="btn ghost" data-a="dlg-close">Отмена</button></div>`);
      break;
    }
    case 'restart-go': { const C = C_(); S.cases[C.id] = E.newState(C); closeDlg(); save(C.id); S.ui.tab = 'brief'; renderCase(); break; }
    case 'review': {
      const C = C_(), cs = cs_(); t.disabled = true; t.textContent = 'Комиссар читает рапорт…';
      try { cs.review = await AI.review(C, cs, cs.result.acc, cs.result); save(); } catch { toast('Комиссар занят. Попробуйте позже.'); }
      renderTab(); break;
    }
  }
});

document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { if (!$('#dlg').hidden) closeDlg(); else if (!$('#doc').hidden) { closeDoc(); renderStats(); } else if (S.ui.scr === 'menu' && S.ui.sec) go('menu', { sec: null }); return; }
  // стрелки вверх/вниз ходят по строкам главного меню
  const row = e.target.closest?.('.mm-row');
  if (row && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
    const all = [...document.querySelectorAll('.mm-row')], i = all.indexOf(row);
    all[(i + (e.key === 'ArrowDown' ? 1 : -1) + all.length) % all.length].focus(); e.preventDefault();
  }
});

function freeSpot(nodes) {
  for (let y = 40; y < 830; y += 180) for (let x = 40; x < 1440; x += 170)
    if (nodes.every(n => Math.abs(n.x - x) > 160 || Math.abs(n.y - y) > 175)) return { x, y };
  return { x: 40 + Math.round(Math.random() * 1300), y: 40 + Math.round(Math.random() * 760) };
}

function newGen() {
  const seed = 10000 + Math.floor(Math.random() * 89999);
  S.gen = [seed, ...S.gen.filter(x => x !== seed)].slice(0, 6);
  save('profile');
  go('case', { id: 'R' + seed, tab: 'brief' });
}

/* ─────────────── запуск ─────────────── */
function start(d) {
  S = d && d.v === 2 ? d : (loadLocal() || blank());
  S.ui ||= blank().ui;
  S.ui.sec = null; // игра всегда открывается на стартовом меню (или в открытом деле)
  sfx.setSound(S.settings.sfx);
  render();
  // Звук, дождь и музыка требуют жеста пользователя: на iPhone считается только касание с отпусканием (click)
  for (const ev of ['pointerdown', 'click', 'keydown']) addEventListener(ev, () => sfx.unlock(), { passive: true });
  addEventListener('musicstate', () => { const el = $('#musSub'); if (el) el.textContent = musicSub(); });
  startAI();
  // Вне Claude ИИ идёт через сеть: если её не было при запуске, пробуем ещё раз позже и когда она появится
  addEventListener('online', () => { if (aiState === 'off') startAI(9); if (Auth.user() && !dbOn()) linkCloud(); });
  if (Auth.available()) {
    // Сайт и APK: аккаунт игры. Возврат от Google приходит в адресе страницы.
    Auth.onChange(onAuth);
    Auth.finishRedirect().then(r => { if (r?.error) toast(r.error); else if (r?.ok) toast('Вы вошли через Google'); });
    if (Auth.user()) linkCloud();
  } else initDB(S, () => render()).then(on => { S._db = on; if (S.ui.scr === 'menu') renderMenu(); });
}

/* ─────────────── аккаунт ─────────────── */
let linking = null;
function linkCloud() {
  if (!Auth.user() || dbOn()) return linking;
  return linking ??= initCloud(S, Auth.token, () => render())
    .then(on => { S._db = on; if (S.ui.scr === 'menu') renderMenu(); })
    .finally(() => { linking = null; });
}
function onAuth(u) {
  if (u) linkCloud(); else { disconnect(); S._db = false; }
  if (aiState === 'on' || aiState === 'guest') aiState = AI.aiOn() ? 'on' : 'guest';
  refreshAI();
}
/** Выход: дописать прогресс в аккаунт, затем начать на этом устройстве с чистого листа. */
async function logoutAll(force) {
  if (!force) {
    if (!dbOn()) await linkCloud();
    if (!dbOn() || !(await flushNow(S))) throw new Error('Нет связи с аккаунтом: последний прогресс может не сохраниться. Проверьте интернет или выйдите всё равно.');
  }
  disconnect();
  const keep = S.settings;
  S = Object.assign(blank(), { settings: keep });
  saveLocal(S);
  await Auth.logout();
  render();
}

function startAI(n = 0) {
  AI.initAI().then(on => {
    const st = on ? (AI.aiOn() ? 'on' : 'guest') : 'off';
    if (st !== aiState) { aiState = st; refreshAI(); }
    const wait = [5e3, 15e3, 45e3, 120e3][n];
    if (!on && !window.claude && wait) setTimeout(() => { if (aiState === 'off') startAI(n + 1); }, wait);
  });
}

function refreshAI() {
  const n = $('#aiNote'); if (n) n.innerHTML = aiNote();
  const inp = $('#freeInput'); if (inp) inp.placeholder = aiState === 'on' ? 'Свой вопрос — ответит ИИ в роли подозреваемого' : 'Свой вопрос';
  if (S.ui.scr === 'menu') renderMenu();
}

// Отдельная версия для телефона (свой адрес, не Claude): офлайн-кэш через service worker.
if ('serviceWorker' in navigator && location.protocol === 'https:' && ownHost()) navigator.serviceWorker.register('sw.js').catch(() => {});

window.claude?.hot?.snapshot?.(() => S);
if (window.claude?.hot?.ready) window.claude.hot.ready(start); else start(window.claude?.hot?.data ?? null);
