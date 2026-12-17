// Аккаунт игрока: почта и пароль, код из письма (если пароль забыт) и вход через Google.
// Supabase Auth через REST, без SDK. Внутри Claude вход не нужен: там свой аккаунт и своя база.

export const SB = 'https://dfoxcjcoacuvgymbhfhw.supabase.co';
export const SB_KEY = 'sb_publishable_JaqW8OUyNvhlOq7RJ2Zr3w_0fLgzolQ'; // публичный ключ проекта, не секрет
const KEY = 'knit-session', PKCE = 'knit-pkce';

/** Игра открыта в APK (там вход через Google идёт во внешнем браузере). */
export const inApp = /KrasnayaNitApp\//.test(navigator.userAgent);
/** Вход есть только на сайте и в APK, не внутри Claude. */
export const available = () => !window.claude && !/claude/.test(location.hostname);

const ls = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch { /* приватный режим */ } }
};

let s = ls.get(KEY), refreshing = null, settings = null;
const subs = new Set();
/** Подписка на вход и выход: f(user | null). */
export const onChange = f => subs.add(f);
export const user = () => s ? { id: s.id, email: s.email, via: s.via } : null;

function setSession(v) {
  const was = s?.id; s = v; ls.set(KEY, v);
  if ((v?.id ?? null) !== (was ?? null)) subs.forEach(f => { try { f(user()); } catch (e) { console.error(e); } });
}

function keep(j, via) {
  if (!j?.access_token) return false;
  setSession({ at: j.access_token, rt: j.refresh_token, exp: Math.floor(Date.now() / 1000) + (j.expires_in || 3600),
    id: j.user?.id ?? s?.id, email: j.user?.email ?? s?.email, via: via || s?.via || 'email' });
  return true;
}

async function call(path, body, { method = 'POST', bearer } = {}) {
  const h = { apikey: SB_KEY, 'Content-Type': 'application/json' };
  if (bearer) h.Authorization = 'Bearer ' + bearer;
  let r;
  try { r = await fetch(SB + '/auth/v1/' + path, { method, headers: h, body: body ? JSON.stringify(body) : undefined }); }
  catch { throw fail('Нет связи с сервером. Проверьте интернет.', 0); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw fail(message(j, r.status), r.status, j);
  return j;
}
const fail = (m, status, j) => Object.assign(new Error(m), { status, code: j?.error_code || j?.code || '' });

function message(j, st) {
  const c = j.error_code || '', m = j.msg || j.error_description || j.message || j.error || '';
  if (st === 429 || c === 'over_email_send_rate_limit' || /rate limit|security purposes/i.test(m)) return 'Слишком часто. Подождите минуту и попробуйте снова.';
  if (c === 'invalid_credentials' || /invalid login credentials/i.test(m)) return 'Неверная почта или пароль.';
  if (c === 'email_not_confirmed' || /email not confirmed/i.test(m)) return 'Почта ещё не подтверждена.';
  if (c === 'weak_password' || /password should|password is too/i.test(m)) return 'Пароль слишком простой: нужно не меньше 6 символов.';
  if (c === 'same_password') return 'Новый пароль совпадает со старым.';
  if (c === 'otp_expired' || (/expired|invalid/i.test(m) && /token|otp|code/i.test(m))) return 'Код неверный или устарел.';
  if (c === 'otp_disabled' || /signups not allowed for otp/i.test(m)) return 'С этой почтой ещё нет аккаунта. Зарегистрируйтесь.';
  if (c === 'user_already_exists' || /already registered/i.test(m)) return 'Аккаунт с этой почтой уже есть. Войдите.';
  if (c === 'email_address_invalid' || c === 'validation_failed' || /invalid.*email|email.*invalid/i.test(m)) return 'Проверьте адрес почты.';
  if (c === 'signup_disabled' || /signups not allowed/i.test(m)) return 'Регистрация сейчас закрыта.';
  if (/provider is not enabled|unsupported provider/i.test(m)) return 'Вход через Google пока не включён.';
  if (/sending|smtp|mail/i.test(m)) return 'Письмо не отправилось. Попробуйте позже.';
  return m || 'Ошибка ' + st;
}

/** Какие способы входа включены в проекте (для кнопки Google). */
export async function providers() {
  if (settings) return settings;
  try {
    const r = await fetch(SB + '/auth/v1/settings', { headers: { apikey: SB_KEY } });
    const j = await r.json();
    settings = { google: !!j.external?.google, email: j.external?.email !== false };
  } catch { return { google: false, email: true }; }
  return settings;
}

/** Регистрация. 'in' — сразу вошли; 'code' — на почту ушёл код подтверждения. */
export async function signUp(email, password) {
  const j = await call('signup', { email, password, data: { app: 'knit' } });
  return keep(j, 'password') ? 'in' : 'code';
}
export async function signIn(email, password) { keep(await call('token?grant_type=password', { email, password }), 'password'); }
/** Код для входа без пароля (и для тех, кто его забыл). Новых аккаунтов так не создаём. */
export const sendCode = email => call('otp', { email, create_user: false });
export const resendSignup = email => call('resend', { type: 'signup', email });
/** Проверить код из письма: type 'signup' — подтверждение регистрации, 'email' — вход по коду. */
export async function verify(email, code, type) {
  const order = type === 'signup' ? ['signup', 'email'] : ['email', 'signup'];
  try { keep(await call('verify', { type: order[0], email, token: code }), type === 'signup' ? 'password' : 'code'); }
  catch (e) { try { keep(await call('verify', { type: order[1], email, token: code })); } catch { throw e; } }
}
export async function setPassword(password) {
  const t = await token(); if (!t) throw fail('Сначала войдите.', 401);
  await call('user', { password }, { method: 'PUT', bearer: t });
  setSession({ ...s, via: 'password' });
}

const b64u = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
/** Куда Supabase вернёт игрока после Google: в APK — по ссылке krasnayanit://auth, на сайте — на эту же страницу. */
const backURL = () => inApp ? 'krasnayanit://auth' : location.origin + location.pathname.replace(/index\.html$/, '');

/** Вход через Google (PKCE): уходим на страницу Google, обратно приходим с ?code=. */
export async function google() {
  const verifier = b64u(crypto.getRandomValues(new Uint8Array(48)));
  const challenge = b64u(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  ls.set(PKCE, verifier);
  location.href = `${SB}/auth/v1/authorize?provider=google&redirect_to=${encodeURIComponent(backURL())}`
    + `&code_challenge=${challenge}&code_challenge_method=s256`;
}

/** После возврата от Google: обменять код на вход. Возвращает {ok} | {error} | null, если возврата не было. */
export async function finishRedirect() {
  const q = new URLSearchParams(location.search), hs = new URLSearchParams(location.hash.slice(1));
  const code = q.get('code'), err = q.get('error_description') || hs.get('error_description') || q.get('error') || hs.get('error');
  if (!code && !err) return null;
  history.replaceState(null, '', location.pathname);
  if (err) return { error: /access_denied/i.test(err) ? 'Вход через Google отменён.' : 'Google не пустил: ' + err };
  const verifier = ls.get(PKCE); ls.set(PKCE, null);
  if (!verifier) return { error: 'Вход через Google не завершён. Попробуйте ещё раз.' };
  try { keep(await call('token?grant_type=pkce', { auth_code: code, code_verifier: verifier }), 'google'); return { ok: true }; }
  catch (e) { return { error: e.message }; }
}

/** Действующий токен игрока (обновляется сам). null — не вошёл. */
export async function token() {
  if (!s) return null;
  if (s.exp - 60 > Date.now() / 1000) return s.at;
  refreshing ??= call('token?grant_type=refresh_token', { refresh_token: s.rt }).then(j => keep(j))
    .catch(e => { if (e.status >= 400 && e.status < 500) setSession(null); throw e; })
    .finally(() => { refreshing = null; });
  try { await refreshing; } catch { return null; }
  return s?.at ?? null;
}

export async function logout() {
  const t = s?.at; setSession(null);
  if (t) call('logout', {}, { bearer: t }).catch(() => {});
}
