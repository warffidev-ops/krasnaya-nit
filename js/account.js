// Окно аккаунта: вход по паролю, регистрация, код из письма, Google, смена пароля и выход.
// ctx: { openDlg(html, cls), closeDlg(), toast(text), logout(force) -> Promise, daily }

import * as Auth from './auth.js';

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const G_ICON = `<svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>`;
const VIA = { google: 'через Google', password: 'по почте и паролю', code: 'по коду из письма', email: 'по почте' };

let ctx, st = { mode: 'in', email: '' };

/** Открыть окно. mode: 'in' | 'up' | 'code' | 'me' (по умолчанию — по состоянию входа). */
export function openAccount(c, mode) {
  ctx = c;
  st = { mode: mode || (Auth.user() ? 'me' : 'in'), email: st.email || '' };
  draw();
}

const field = (name, label, type, extra = '') =>
  `<label class="acc-f"><span>${label}</span><input name="${name}" type="${type}" ${extra}></label>`;
const emailField = () => field('email', 'Почта', 'email', `autocomplete="email" required maxlength="120" value="${esc(st.email)}"`);
const link = (act, text) => `<button type="button" class="lnk" data-acc="${act}">${text}</button>`;
const why = '<p class="small muted acc-why">Аккаунт хранит прогресс на всех устройствах и включает ИИ-допросы.</p>';
const googleBox = '<div class="acc-g" id="accG"></div>';

function body() {
  const u = Auth.user();
  switch (st.mode) {
    case 'in': return `<h3>Вход</h3>${why}${googleBox}
      <form class="acc-form" data-form="in" novalidate>${emailField()}
        ${field('pw', 'Пароль', 'password', 'autocomplete="current-password" required minlength="6" maxlength="72"')}
        <p class="acc-err" role="alert"></p><button class="btn red" type="submit">Войти</button></form>
      <p class="acc-links">${link('up', 'Создать аккаунт')}${link('code', 'Забыли пароль? Войти по коду из письма')}</p>`;
    case 'up': return `<h3>Регистрация</h3>${why}${googleBox}
      <form class="acc-form" data-form="up" novalidate>${emailField()}
        ${field('pw', 'Пароль — не короче 6 символов', 'password', 'autocomplete="new-password" required minlength="6" maxlength="72"')}
        <p class="acc-err" role="alert"></p><button class="btn red" type="submit">Создать аккаунт</button></form>
      <p class="acc-links">${link('in', 'Уже есть аккаунт? Войти')}</p>`;
    case 'code': return `<h3>Вход по коду</h3><p class="small muted">Пришлём код на почту. Подходит, если забыли пароль или раньше входили без него.</p>
      <form class="acc-form" data-form="code" novalidate>${emailField()}
        <p class="acc-err" role="alert"></p><button class="btn red" type="submit">Прислать код</button></form>
      <p class="acc-links">${link('in', 'Назад ко входу')}</p>`;
    case 'verify': return `<h3>Код из письма</h3>
      <p class="small">${st.note ? esc(st.note) + ' ' : ''}Отправили код на <b>${esc(st.email)}</b>. Письмо может прийти через минуту; если его нет, проверьте «Спам».</p>
      <form class="acc-form" data-form="verify" novalidate>
        ${field('code', 'Код', 'text', 'inputmode="numeric" autocomplete="one-time-code" required pattern="[0-9]{6,10}" maxlength="10"')}
        <p class="acc-err" role="alert"></p><button class="btn red" type="submit">Подтвердить</button></form>
      <p class="acc-links">${link('resend', 'Отправить код ещё раз')}${link(st.type === 'signup' ? 'up' : 'code', 'Другая почта')}</p>`;
    case 'newpass': return `<h3>${st.after ? 'Задайте пароль' : 'Новый пароль'}</h3>
      ${st.after ? '<p class="small muted">Чтобы в следующий раз входить без кода. Можно и пропустить.</p>' : ''}
      <form class="acc-form" data-form="newpass" novalidate>
        ${field('pw', 'Пароль — не короче 6 символов', 'password', 'autocomplete="new-password" required minlength="6" maxlength="72"')}
        <p class="acc-err" role="alert"></p><button class="btn red" type="submit">Сохранить пароль</button></form>
      <p class="acc-links">${st.after ? link('done', 'Пропустить') : link('me', 'Отмена')}</p>`;
    case 'out': return `<h3>Выйти из аккаунта?</h3>
      <p class="small">Прогресс останется в аккаунте. На этом устройстве игра начнётся с чистого листа, пока вы снова не войдёте.</p>
      <p class="acc-err" role="alert">${st.err ? esc(st.err) : ''}</p>
      <div class="row"><button class="btn red" data-acc="logout">${st.err ? 'Всё равно выйти' : 'Выйти'}</button><button class="btn ghost" data-acc="me">Отмена</button></div>`;
    default: return `<h3>Аккаунт</h3>
      <p class="acc-me"><b>${esc(u?.email || '')}</b><span class="small muted">Вход ${VIA[u?.via] || 'по почте'}</span></p>
      <ul class="acc-perks small">
        <li>Прогресс сохраняется в аккаунте. Войдите с этой почтой на другом устройстве, и он подтянется.</li>
        <li>ИИ-допросы, подсказки и разборы: до ${ctx.daily} запросов в день.</li>
      </ul>
      <div class="row"><button class="btn ghost" data-acc="pass">${u?.via === 'password' ? 'Сменить пароль' : 'Задать пароль'}</button><button class="btn ghost" data-acc="out">Выйти</button></div>`;
  }
}

function draw() {
  ctx.openDlg(body(), 'acc-dlg');
  const card = document.querySelector('#dlg .dlg-card');
  card.querySelectorAll('[data-acc]').forEach(b => b.addEventListener('click', () => act(b.dataset.acc, b)));
  const f = card.querySelector('form');
  if (f) {
    f.addEventListener('submit', e => { e.preventDefault(); submit(f); });
    const first = [...f.querySelectorAll('input')].find(i => !i.value) || f.querySelector('input');
    if (matchMedia('(pointer: fine)').matches) first?.focus();
  }
  const g = card.querySelector('#accG');
  if (g) Auth.providers().then(p => {
    if (!p.google || !g.isConnected) return;
    g.innerHTML = `<button type="button" class="btn g-btn" data-acc="google">${G_ICON}<span>Войти через Google</span></button><p class="acc-or"><span>или по почте</span></p>`;
    g.querySelector('[data-acc]').addEventListener('click', e => act('google', e.currentTarget));
  });
}

const go = (mode, extra = {}) => { st = { ...st, err: '', note: '', ...extra, mode }; draw(); };
const done = text => { ctx.closeDlg(); if (text) ctx.toast(text); };

async function act(a, btn) {
  switch (a) {
    case 'in': case 'up': case 'code': case 'me': case 'out': go(a); break;
    case 'pass': go('newpass', { after: false }); break;
    case 'done': done('Вы вошли'); break;
    case 'google':
      btn.disabled = true; btn.querySelector('span').textContent = Auth.inApp ? 'Открываем браузер…' : 'Переходим в Google…';
      try { await Auth.google(); } catch { btn.disabled = false; ctx.toast('Не получилось открыть Google'); }
      if (Auth.inApp) setTimeout(() => { if (btn.isConnected) { btn.disabled = false; btn.querySelector('span').textContent = 'Войти через Google'; } }, 4000);
      break;
    case 'resend':
      btn.disabled = true;
      try { await (st.type === 'signup' ? Auth.resendSignup(st.email) : Auth.sendCode(st.email)); ctx.toast('Код отправлен ещё раз'); }
      catch (e) { ctx.toast(e.message); }
      setTimeout(() => { btn.disabled = false; }, 30000);
      break;
    case 'logout':
      btn.disabled = true;
      try { await ctx.logout(!!st.err); done('Вы вышли из аккаунта'); }
      catch (e) { go('out', { err: e.message }); }
      break;
  }
}

async function submit(f) {
  const v = n => f.elements[n]?.value.trim() ?? '';
  const errEl = f.querySelector('.acc-err'), btn = f.querySelector('[type=submit]'), label = btn.textContent;
  const bad = [...f.querySelectorAll('input')].find(i => !i.checkValidity());
  if (bad) {
    errEl.textContent = bad.name === 'email' ? 'Введите почту целиком, например name@mail.ru.'
      : bad.name === 'code' ? 'Код — это 6–10 цифр из письма.' : 'Пароль — не короче 6 символов.';
    bad.focus(); return;
  }
  if (f.elements.email) st.email = v('email').toLowerCase();
  btn.disabled = true; btn.textContent = 'Секунду…'; errEl.textContent = '';
  try {
    switch (f.dataset.form) {
      case 'in':
        try { await Auth.signIn(st.email, f.elements.pw.value); done('Вы вошли'); }
        catch (e) {
          if (e.code !== 'email_not_confirmed') throw e;
          await Auth.resendSignup(st.email).catch(() => {});
          go('verify', { type: 'signup', note: 'Почта ещё не подтверждена.' });
        }
        return;
      case 'up':
        if (await Auth.signUp(st.email, f.elements.pw.value) === 'in') done('Аккаунт создан');
        else go('verify', { type: 'signup' });
        return;
      case 'code': await Auth.sendCode(st.email); go('verify', { type: 'email' }); return;
      case 'verify':
        await Auth.verify(st.email, v('code').replace(/\D/g, ''), st.type);
        if (st.type === 'signup') done('Почта подтверждена, вы вошли'); else go('newpass', { after: true });
        return;
      case 'newpass': await Auth.setPassword(f.elements.pw.value); done('Пароль сохранён'); return;
    }
  } catch (e) {
    if (!f.isConnected) return;
    errEl.textContent = e.message || 'Не получилось. Попробуйте ещё раз.';
    btn.disabled = false; btn.textContent = label;
  }
}
