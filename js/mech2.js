// Механики дел №004–006: видеонаблюдение, дактилоскопия, телефон жертвы.
// Плюс «фотолабораторные» снимки для них: стоп-кадры с камер и отпечатки пальцев.
// ctx: { C, cs, esc, act, unlock, has, item, openItem, toast, sfx, save, forceLink, photo, face }

import { register, renderSpec, rng, hnum, texF, blurF } from './photo.js';
import { CASES } from '../data/cases.js';

const toMin = t => { const [h, m] = t.split(':').map(Number); return (h < 12 ? h + 24 : h) * 60 + m; };
const fmt = m => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const caseById = id => CASES.find(c => c.id === id);

/* ═════════════════════ ВИДЕОНАБЛЮДЕНИЕ ═════════════════════ */

/** Минуты, которые есть в записи камеры (с учётом вырезанного куска). */
function framesOf(V, cam) {
  const out = [], a = toMin(V.from), b = toMin(V.to);
  const [c1, c2] = cam.cut ? cam.cut.map(toMin) : [Infinity, -Infinity];
  for (let m = a; m <= b; m++) if (m < c1 || m > c2) out.push(m);
  return out;
}

/** Положение человека на кадре: линейно между ключевыми точками [время, x, y, масштаб]. */
function posAt(kf, m) {
  const K = kf.map(([t, x, y, s]) => [toMin(t), x, y, s]);
  if (m < K[0][0] || m > K[K.length - 1][0]) return null;
  for (let i = 0; i < K.length - 1; i++) {
    const [t0, x0, y0, s0] = K[i], [t1, x1, y1, s1] = K[i + 1];
    if (m >= t0 && m <= t1) { const k = t1 === t0 ? 0 : (m - t0) / (t1 - t0); return { x: x0 + (x1 - x0) * k, y: y0 + (y1 - y0) * k, s: s0 + (s1 - s0) * k, moving: x0 !== x1 || y0 !== y1 }; }
  }
  const [, x, y, s] = K[K.length - 1]; return { x, y, s, moving: false };
}

/** Человек на кадре камеры: силуэт с узнаваемыми приметами. */
function person(g, p, f, m) {
  const H = 150 * p.s, X = p.x * 640, Y = p.y * 400, w = H * .28, step = p.moving ? Math.sin(m * 2.1) * H * .05 : 0;
  g.save();
  g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(X, Y, w * .9, H * .04, 0, 0, 7); g.fill();
  g.fillStyle = f.legs || '#1c1c1c';
  g.fillRect(X - w * .32 + step, Y - H * .42, w * .26, H * .42); g.fillRect(X + w * .06 - step, Y - H * .42, w * .26, H * .42);
  g.fillStyle = f.coat || '#333';
  g.beginPath();
  if (f.dress) { g.moveTo(X - w * .42, Y - H * .78); g.lineTo(X + w * .42, Y - H * .78); g.lineTo(X + w * .7, Y - H * .28); g.lineTo(X - w * .7, Y - H * .28); }
  else { g.moveTo(X - w * .5, Y - H * .8); g.lineTo(X + w * .5, Y - H * .8); g.lineTo(X + w * .46, Y - H * .36); g.lineTo(X - w * .46, Y - H * .36); }
  g.closePath(); g.fill();
  if (f.apron) { g.fillStyle = '#d8d8d0'; g.fillRect(X - w * .3, Y - H * .62, w * .6, H * .34); }
  g.fillStyle = f.coat || '#333'; g.fillRect(X - w * .66, Y - H * .78, w * .18, H * .36); g.fillRect(X + w * .48, Y - H * .78, w * .18, H * .36);
  if (f.bag) {
    g.fillStyle = '#2a1e14'; g.fillRect(X + w * .5, Y - H * .44, w * .62, H * .2);
    g.fillStyle = '#f4f4f0'; g.fillRect(X + w * .95, Y - H * .42, w * .14, H * .07);
  }
  if (f.phone) { g.fillStyle = '#0a0a0a'; g.fillRect(X - w * .56, Y - H * .95, w * .16, H * .1); }
  if (f.cig) { g.fillStyle = '#fff'; g.globalAlpha = .9; g.fillRect(X + w * .62, Y - H * .62, 2, 2); g.globalAlpha = .25; g.beginPath(); g.arc(X + w * .66, Y - H * .72, H * .05, 0, 7); g.fill(); g.globalAlpha = 1; }
  g.fillStyle = f.skin || '#9a8a80'; g.beginPath(); g.arc(X, Y - H * .89, H * .085, 0, 7); g.fill();
  g.fillStyle = f.hair || '#222'; g.beginPath(); g.arc(X, Y - H * .91, H * .086, Math.PI * 1.05, Math.PI * 1.95); g.fill();
  if (f.long) g.fillRect(X - H * .085, Y - H * .91, H * .17, H * .14);
  if (f.cap) { g.fillStyle = '#151515'; g.beginPath(); g.arc(X, Y - H * .92, H * .09, Math.PI, 0); g.fill(); g.fillRect(X - H * .02, Y - H * .935, H * .14, H * .025); }
  g.restore();
}

let noiseCv = null;
function noise() {
  if (noiseCv) return noiseCv;
  noiseCv = document.createElement('canvas'); noiseCv.width = 720; noiseCv.height = 460;
  const g = noiseCv.getContext('2d'), im = g.createImageData(720, 460), R = rng(5);
  for (let i = 0; i < im.data.length; i += 4) { const v = R() * 255; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 40 + R() * 50; }
  g.putImageData(im, 0, 0); return noiseCv;
}

const bgCache = {};
function bgImage(view) {
  return bgCache[view] ||= renderSpec({ t: 'cctvbg', view }).then(url => new Promise(res => { const i = new Image(); i.onload = () => res(i); i.src = url; }));
}

/** Кадр камеры в момент m (минуты). */
function drawFrame(g, V, cam, m, bg, idx = 0) {
  g.drawImage(bg, 0, 0, 640, 400);
  for (const e of V.ev) {
    if (e.cam !== cam.id) continue;
    const p = posAt(e.kf, m); if (!p) continue;
    person(g, p, { ...(V.look[e.who] || {}), ...(e.fig || {}) }, m);
  }
  for (const o of V.props || []) if (o.cam === cam.id && m >= toMin(o.a) && m <= toMin(o.b)) { g.fillStyle = o.c || '#bbb'; g.fillRect(o.x * 640, o.y * 400, o.w, o.h); }
  g.save(); g.globalAlpha = .55; g.drawImage(noise(), -((idx * 37) % 80), -((idx * 23) % 60)); g.restore();
  g.fillStyle = 'rgba(255,255,255,.035)'; for (let y = (idx * 3) % 4; y < 400; y += 4) g.fillRect(0, y, 640, 1);
  g.font = 'bold 17px "Courier New", monospace'; g.fillStyle = '#f2f2ea'; g.shadowColor = '#000'; g.shadowBlur = 3;
  g.fillText(`CAM ${cam.id.slice(1)} · ${cam.name.toUpperCase()}`, 16, 28);
  const sec = String((m * 37 + 11) % 60).padStart(2, '0');
  g.fillText(`${V.date}  ${fmt(m)}:${sec}`, 16, 384);
  g.fillStyle = '#e8323c'; g.beginPath(); g.arc(560, 22, 6, 0, 7); g.fill(); g.fillStyle = '#f2f2ea'; g.fillText('REC', 572, 28);
  g.shadowBlur = 0;
}

/* фоны камер */
const CCTV_BG = {
  corridor: () => {
    const yT = x => 110 * x / 250, yB = x => 400 - 225 * x / 250;
    const door = (x1, x2, side, n) => {
      const X1 = side < 0 ? x1 : 640 - x1, X2 = side < 0 ? x2 : 640 - x2;
      const t1 = yB(x1) - (yB(x1) - yT(x1)) * .74, t2 = yB(x2) - (yB(x2) - yT(x2)) * .74;
      return `<path d="M${X1} ${t1}L${X2} ${t2}L${X2} ${yB(x2)}L${X1} ${yB(x1)}Z" fill="#3a3530"/><path d="M${X1} ${t1}L${X2} ${t2}" stroke="#555" stroke-width="2"/>
<rect x="${(X1 + X2) / 2 - 6}" y="${(t1 + t2) / 2 - 18}" width="12" height="6" fill="#bbb"/><text x="${(X1 + X2) / 2}" y="${(t1 + t2) / 2 - 26}" font-family="Arial" font-size="${Math.max(7, 14 - x1 / 20)}" fill="#ccc" text-anchor="middle">${n}</text>`;
    };
    return `<rect width="640" height="400" fill="#6a665e"/>
<path d="M0 0L250 110L250 175L0 400Z" fill="#7a7468"/><path d="M640 0L390 110L390 175L640 400Z" fill="#6e685d"/>
<path d="M0 0H640L390 110H250Z" fill="#9a958a"/><path d="M0 400L250 175H390L640 400Z" fill="#4a4640"/>
<path d="M150 400L285 175H355L490 400Z" fill="#3a2a2a"/><path d="M150 400L285 175M490 400L355 175" stroke="#5a4a3a" stroke-width="3"/>
<rect x="250" y="110" width="140" height="65" fill="#5a564e"/><rect x="292" y="122" width="56" height="53" fill="#8a8a88"/><path d="M320 122v53" stroke="#555" stroke-width="2"/>
${[0, 1, 2, 3].map(i => { const k = [.15, .45, .7, .88][i]; const y = 110 * k * .9, w = 40 * (1 - k * .8); return `<ellipse cx="320" cy="${y + 4}" rx="${w}" ry="${w * .25}" fill="#fff" opacity=".9"/><ellipse cx="320" cy="${y + 4}" rx="${w * 2.4}" ry="${w * .8}" fill="#fff" opacity=".18"/>`; }).join('')}
${door(20, 60, -1, 508)}${door(95, 125, -1, 512)}${door(160, 180, -1, 516)}${door(205, 218, -1, 520)}${door(40, 75, 1, 509)}${door(130, 155, 1, 513)}${door(190, 205, 1, 517)}
<rect width="640" height="400" fill="url(#vg)"/>`;
  },
  lobby: () => `<rect width="640" height="400" fill="#5a564e"/><rect width="640" height="190" fill="#7a7466"/>
<path d="M0 400L180 190H460L640 400Z" fill="#8a8478"/>${Array.from({ length: 9 }, (_, i) => `<path d="M${-60 + i * 95} 400L${180 + i * 35} 190" stroke="#5a564e" stroke-width="2"/>`).join('')}${[220, 250, 290, 340].map(y => `<path d="M0 ${y + (y - 190) * .6}H640" stroke="#5a564e" stroke-width="2" opacity=".7"/>`).join('')}
<rect x="250" y="150" width="170" height="54" fill="#2e2a24"/><rect x="250" y="146" width="170" height="8" fill="#6a5a40"/><text x="335" y="138" font-family="Georgia" font-size="14" fill="#e0d8c0" text-anchor="middle" letter-spacing="3">AURORA</text>
<rect x="20" y="90" width="90" height="140" fill="#9a9690"/><path d="M65 90v140" stroke="#444" stroke-width="3"/><rect x="50" y="70" width="30" height="12" fill="#222"/>
<path d="M160 190V100Q200 60 240 100V190Z" fill="#1e1a16"/><text x="200" y="92" font-family="Arial" font-size="10" fill="#ccc" text-anchor="middle">БАР</text>
<rect x="520" y="60" width="120" height="260" fill="#b8bcc0" opacity=".8"/><path d="M580 60v260M520 190h120" stroke="#444" stroke-width="4"/><rect x="520" y="60" width="120" height="260" fill="none" stroke="#333" stroke-width="6"/>
<ellipse cx="335" cy="30" rx="70" ry="16" fill="#fff" opacity=".85"/><ellipse cx="335" cy="40" rx="160" ry="50" fill="#fff" opacity=".18"/>
<rect x="430" y="150" width="40" height="80" fill="#3a4a3a"/><ellipse cx="450" cy="140" rx="34" ry="26" fill="#2a3a2a"/>
<rect width="640" height="400" fill="url(#vg)"/>`,
  service: () => `<rect width="640" height="400" fill="#2a2a2c"/><rect width="640" height="150" fill="#141518"/>
<path d="M0 150H640V400H0Z" fill="#3c3b38"/>${Array.from({ length: 6 }, (_, i) => `<path d="M${40 + i * 120} 400L${200 + i * 70} 150" stroke="#d8d8c8" stroke-width="3" opacity=".35"/>`).join('')}
<path d="M0 40L220 120V300L0 380Z" fill="#5a4038"/>${Array.from({ length: 12 }, (_, i) => `<path d="M0 ${60 + i * 26}L220 ${130 + i * 15}" stroke="#3a2820" stroke-width="2"/>`).join('')}
<path d="M80 168L150 176V262L80 278Z" fill="#6a6e72"/><path d="M80 168L150 176V262L80 278Z" fill="none" stroke="#2a2a2a" stroke-width="3"/><rect x="132" y="216" width="10" height="5" fill="#222"/>
<rect x="100" y="140" width="22" height="10" fill="#fff"/><path d="M60 150L160 150L200 320L20 330Z" fill="#fff" opacity=".1"/>
<g transform="translate(360 210)"><path d="M0 60L20 20H180L210 60V100H0Z" fill="#1a1c20"/><path d="M30 26H170L190 56H14Z" fill="#4a5058" opacity=".8"/><circle cx="40" cy="100" r="18" fill="#0a0a0a"/><circle cx="170" cy="100" r="18" fill="#0a0a0a"/><rect x="196" y="66" width="14" height="10" fill="#e8e0c0" opacity=".7"/></g>
<rect x="330" y="240" width="26" height="40" fill="#4a5a4a"/><rect x="326" y="236" width="34" height="6" fill="#2a3a2a"/><rect x="300" y="180" width="60" height="18" fill="#dcdcd0"/><text x="330" y="193" font-family="Arial" font-size="9" text-anchor="middle" fill="#222">МЕСТО ДЛЯ КУРЕНИЯ</text>
<path d="M560 150V400M640 150V400" stroke="#666" stroke-width="6"/><path d="M560 200H640M560 260H640M560 320H640" stroke="#555" stroke-width="3"/>
<ellipse cx="111" cy="146" rx="80" ry="40" fill="#fff" opacity=".14"/>
<rect width="640" height="400" fill="url(#vg)"/>`
};
register('cctvbg', s => ({
  svg: `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="400" viewBox="0 0 640 400"><defs><radialGradient id="vg" cx=".5" cy=".5" r=".75"><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".55"/></radialGradient>
<filter id="sf" x="0" y="0" width="100%" height="100%"><feGaussianBlur stdDeviation="1.1"/></filter></defs><g filter="url(#sf)">${CCTV_BG[s.view]()}</g></svg>`,
  w: 640, h: 400, dev: { sat: .1, con: 1.12, grain: 10, vig: .2, tint: [.94, 1.05, .97], lift: 22 }
}));

/** Стоп-кадр как улика: { t:'cctv', c, cam, m } */
register('cctv', async s => {
  const C = caseById(s.c), V = C.cctv, cam = V.cams.find(c => c.id === s.cam);
  const bg = await bgImage(cam.view), m = toMin(s.m);
  return { w: 640, h: 400, dev: false, draw: g => { drawFrame(g, V, cam, m, bg, m); g.strokeStyle = '#e8d23a'; g.lineWidth = 3; g.setLineDash([10, 6]); if (s.box) { const [x, y, w, h] = s.box; g.strokeRect(x * 640, y * 400, w * 640, h * 400); } } };
});

export function renderCCTV(root, ctx) {
  const { C, cs, esc } = ctx, V = C.cctv;
  cs.mech.cam ||= V.cams[0].id; cs.mech.pos ||= {}; cs.mech.marked ||= [];
  const cam = V.cams.find(c => c.id === cs.mech.cam), frames = framesOf(V, cam);
  let i = Math.min(cs.mech.pos[cam.id] ?? 0, frames.length - 1), timer = 0;
  const stills = [...new Set(V.marks.flatMap(k => k.un))].filter(id => cs.found.includes(id));
  root.innerHTML = `
  <div class="mech-head"><div class="seg" role="tablist">${V.cams.map(c => `<button role="tab" aria-selected="${c.id === cam.id}" data-cam="${c.id}">${esc(c.name)}</button>`).join('')}</div>
  <p class="muted small">Листай запись по минутам. Увидел важное — «Отметить кадр»: стоп-кадр уйдёт в улики. Каждая новая отметка — одно действие.</p></div>
  <div class="cctv"><canvas id="cv" width="640" height="400" aria-label="Запись камеры ${esc(cam.name)}"></canvas></div>
  <div class="cctv-ctl">
    <button class="btn sm ghost" id="cvPrev" aria-label="Минуту назад">◀ 1 мин</button>
    <button class="btn sm" id="cvPlay" aria-pressed="false">▶ Пуск</button>
    <button class="btn sm ghost" id="cvNext" aria-label="Минуту вперёд">1 мин ▶</button>
    <input type="range" id="cvSl" min="0" max="${frames.length - 1}" value="${i}" aria-label="Позиция записи">
    <b id="cvTc" class="tc"></b>
    <button class="btn red" id="cvMark">Отметить кадр</button>
  </div>
  <div class="cctv-st">${stills.length ? `<b>Стоп-кадры в деле:</b> ${stills.map(id => `<button class="chip" data-open="${id}">${esc(ctx.item(id).name)}</button>`).join('')}` : '<span class="muted small">Стоп-кадров пока нет.</span>'}</div>`;
  const cv = root.querySelector('#cv'), g = cv.getContext('2d'), sl = root.querySelector('#cvSl'), tc = root.querySelector('#cvTc');
  let bg = null;
  const draw = () => {
    const m = frames[i];
    tc.textContent = fmt(m);
    if (bg) drawFrame(g, V, cam, m, bg, i); else { g.fillStyle = '#111'; g.fillRect(0, 0, 640, 400); g.fillStyle = '#888'; g.font = '16px monospace'; g.fillText('Загрузка записи…', 240, 200); }
  };
  bgImage(cam.view).then(b => { bg = b; if (cv.isConnected) draw(); });
  const go = n => { i = Math.max(0, Math.min(frames.length - 1, n)); sl.value = i; cs.mech.pos[cam.id] = i; draw(); };
  const stop = () => { clearInterval(timer); timer = 0; const b = root.querySelector('#cvPlay'); b.textContent = '▶ Пуск'; b.setAttribute('aria-pressed', 'false'); };
  root.querySelector('.seg').addEventListener('click', e => { const b = e.target.closest('[data-cam]'); if (!b) return; stop(); cs.mech.cam = b.dataset.cam; ctx.save(); renderCCTV(root, ctx); });
  root.querySelector('#cvPrev').onclick = () => { stop(); go(i - 1); };
  root.querySelector('#cvNext').onclick = () => { stop(); go(i + 1); };
  sl.oninput = () => { stop(); go(+sl.value); };
  root.querySelector('#cvPlay').onclick = e => {
    if (timer) { stop(); ctx.save(); return; }
    e.currentTarget.textContent = '❚❚ Пауза'; e.currentTarget.setAttribute('aria-pressed', 'true');
    timer = setInterval(() => { if (!cv.isConnected || i >= frames.length - 1) { stop(); return; } go(i + 1); }, 320);
  };
  cv.tabIndex = 0;
  cv.addEventListener('keydown', e => { if (e.key === 'ArrowRight') { stop(); go(i + 1); e.preventDefault(); } if (e.key === 'ArrowLeft') { stop(); go(i - 1); e.preventDefault(); } });
  root.querySelector('#cvMark').onclick = () => {
    stop();
    const m = frames[i], key = cam.id + '@' + m;
    const hit = V.marks.filter(k => k.cam === cam.id && m >= toMin(k.a) && m <= toMin(k.b));
    if (!cs.mech.marked.includes(key)) { cs.mech.marked.push(key); ctx.act('cv:' + key); }
    if (!hit.length) { ctx.sfx('fail'); ctx.toast(`${fmt(m)}: на кадре ничего существенного.`); ctx.save(); return; }
    const fresh = ctx.unlock(hit.flatMap(k => k.un));
    ctx.save();
    if (fresh.length) { ctx.sfx('found'); ctx.toast('Стоп-кадр в деле: ' + ctx.item(fresh[0]).name); renderCCTV(root, ctx); ctx.openItem(fresh[0]); }
    else ctx.toast('Этот момент уже в деле.');
  };
  root.querySelector('.cctv-st').addEventListener('click', e => { const b = e.target.closest('[data-open]'); if (b) ctx.openItem(b.dataset.open); });
  draw();
}

/* ═════════════════════ ДАКТИЛОСКОПИЯ ═════════════════════ */

/** Гладкий шум на сетке для «живых» папиллярных линий. */
function vnoise(seed) {
  const R = rng(seed), N = 32, G = Array.from({ length: N * N }, () => R() * 2 - 1);
  const at = (x, y) => G[((y % N + N) % N) * N + ((x % N + N) % N)];
  return (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const a = at(xi, yi), b = at(xi + 1, yi), c = at(xi, yi + 1), d = at(xi + 1, yi + 1);
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy; };
}

/** Узор пальца человека: тип и параметры берутся из данных дела (или из имени). */
function fpParams(C, who) {
  const t = C.lab.types?.[who] || ['loopR', 'loopL', 'whorl', 'arch'][hnum(who) % 4];
  const R = rng(hnum(C.id + who));
  return { t, per: 5.6 + R() * 1.3, cy: -14 + R() * 24, cx: -12 + R() * 24, tw: .4 + R() * .9, seed: hnum(who + C.id) };
}

/** Рисует отпечаток в ImageData-размере S×S. opts: rot (град.), latent (частичный, порошок), ink. */
function fpDraw(S, P, { rot = 0, latent = false, ink = '#141018', bgc = null, mask = 0 } = {}) {
  const c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d'), im = g.createImageData(S, S), d = im.data;
  const n1 = vnoise(P.seed), n2 = vnoise(P.seed + 7), n3 = vnoise(P.seed + 99);
  const ca = Math.cos(-rot * Math.PI / 180), sa = Math.sin(-rot * Math.PI / 180), sc = 300 / S;
  const [ir, ig, ib] = ink.match(/\w\w/g).map(h => parseInt(h, 16));
  const MR = rng(P.seed + 3 + mask);
  const blobs = latent ? Array.from({ length: 6 }, () => [(MR() - .5) * 180, (MR() - .5) * 220, 60 + MR() * 70]) : [];
  for (let py = 0; py < S; py++) for (let px = 0; px < S; px++) {
    let x0 = (px - S / 2) * sc, y0 = (py - S / 2) * sc;
    const x = x0 * ca - y0 * sa, y = x0 * sa + y0 * ca;
    const ell = (x / 112) ** 2 + ((y + 6) / 140) ** 2;
    const i = (py * S + px) * 4;
    if (ell > 1) { if (bgc) { d[i] = bgc[0]; d[i + 1] = bgc[1]; d[i + 2] = bgc[2]; d[i + 3] = 255; } continue; }
    const wx = x + n1(x / 40, y / 40) * 7, wy = y + n2(x / 40 + 9, y / 40) * 7;
    const u = wx - P.cx, v = wy - P.cy;
    let ph;
    if (P.t === 'arch') ph = v * 1.05 + 30 * Math.exp(-(u * u) / 2600) * (v < 0 ? 1 : Math.exp(-v / 50));
    else if (P.t === 'whorl') ph = Math.sqrt(u * u + (v * 1.22) ** 2) + P.tw * Math.atan2(v, u) * P.per / (2 * Math.PI);
    else {
      // петля: расстояние до луча из центра узора — вложенные «шпильки», открытые вбок и вниз
      const s = P.t === 'loopR' ? 1 : -1, dx = s * .62, dy = .78;
      const t = u * dx + v * dy;
      ph = t <= 0 ? Math.hypot(u, v) : Math.abs(u * dy - v * dx);
      // верхние линии — пологие дуги поперёк пальца
      const top = Math.max(0, -v - 46) / 40;
      if (top > 0) ph = ph * (1 - Math.min(1, top)) + (-v * 1.02 + Math.abs(u) * .1) * Math.min(1, top);
    }
    const val = Math.sin(ph * 2 * Math.PI / P.per) + n3(x / 7, y / 7) * .35;
    let a = Math.max(0, Math.min(1, (val - .05) * 2.6)) * Math.min(1, (1 - ell) * 7);
    // поры и обрывы линий
    if (n2(x / 2.2 + 40, y / 2.2) > .62) a *= .25;
    if (latent) {
      let k = 0; for (const [bx, by, br] of blobs) k = Math.max(k, 1 - Math.hypot(x - bx, y - by) / br);
      a *= Math.min(1, k * 3) * (.7 + n2(x / 5, y / 5) * .3);
    }
    if (bgc) { d[i] = bgc[0] + (ir - bgc[0]) * a; d[i + 1] = bgc[1] + (ig - bgc[1]) * a; d[i + 2] = bgc[2] + (ib - bgc[2]) * a; d[i + 3] = 255; }
    else { d[i] = ir; d[i + 1] = ig; d[i + 2] = ib; d[i + 3] = a * 255; }
  }
  g.putImageData(im, 0, 0);
  return c;
}

/** Снимок следа как улика: { t:'fp', c, l } */
register('fp', s => {
  const C = caseById(s.c), L = C.lab.latents.find(l => l.id === s.l);
  return {
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="420" height="420"><defs>${texF('t', { f: '.03', oct: 4, c1: '#b9b2a4', c2: '#d8d2c6', bump: .8, seed: 3 })}</defs><rect width="420" height="420" fill="#999" filter="url(#t)"/></svg>`,
    w: 420, h: 420, dev: { sat: .3, grain: 12, vig: .4 },
    draw: g => {
      g.globalAlpha = .9; g.drawImage(fpDraw(320, fpParams(C, L.who), { rot: L.rot, latent: true, ink: '#2a2622', mask: 1 }), 50, 40); g.globalAlpha = 1;
      g.fillStyle = '#f1c22c'; g.fillRect(16, 372, 170, 32); g.fillStyle = '#111'; g.font = 'bold 15px Arial'; g.fillText('СЛЕД ' + L.id + ' · ' + L.short, 24, 394);
    }
  };
});

export function renderLab(root, ctx) {
  const { C, cs, esc } = ctx, LB = C.lab;
  const st = cs.mech.lab ||= { sel: LB.latents[0].id, card: null, rot: 0, op: 45 };
  const L = LB.latents.find(l => l.id === st.sel);
  const avail = l => !l.need || ctx.has(l.need);
  const done = l => l.un.every(id => cs.found.includes(id));
  const cards = LB.cards.map(id => id === 'x' ? { id, name: C.victim.name + ' (жертва)', f: null } : C.suspects.find(s => s.id === id));
  root.innerHTML = `
  <div class="mech-head"><p class="muted small">Выбери след с места преступления и дактилокарту. Поворачивай карту, пока линии не лягут друг на друга, и дай заключение. Неверное заключение стоит одно действие.</p></div>
  <div class="lab">
    <div class="lab-l" role="listbox" aria-label="Следы">${LB.latents.map(l => `<button role="option" aria-selected="${l.id === L.id}" data-l="${l.id}" ${avail(l) ? '' : 'disabled'}><b>${esc(l.id)} · ${esc(l.name)}</b><small>${avail(l) ? done(l) ? '✔ установлен' : 'не идентифицирован' : esc(l.lock || 'след ещё не снят')}</small></button>`).join('')}</div>
    <div class="lab-c">
      <div class="lab-view"><canvas id="lbCv" width="420" height="420" aria-label="Сравнение отпечатков"></canvas></div>
      <div class="lab-ctl">
        <label>Поворот карты <input type="range" id="lbRot" min="-180" max="180" value="${st.rot}"></label>
        <label>Прозрачность <input type="range" id="lbOp" min="0" max="100" value="${st.op}"></label>
      </div>
      <div class="lab-cards" role="radiogroup" aria-label="Дактилокарты">${cards.map(s => `<button role="radio" aria-checked="${st.card === s.id}" data-card="${s.id}">${s.f ? ctx.face(s.f) : '<span class="vic">✝</span>'}<span>${esc(s.name)}</span></button>`).join('')}</div>
      <button class="btn red" id="lbOk" ${st.card && avail(L) ? '' : 'disabled'}>Заключение: совпадение</button>
      <p class="lab-res" id="lbRes" aria-live="polite">${done(L) ? 'След идентифицирован: ' + esc(ctx.item(L.un[0]).name) : ''}</p>
    </div>
  </div>`;
  const cv = root.querySelector('#lbCv'), g = cv.getContext('2d');
  const lat = avail(L) ? fpDraw(360, fpParams(C, L.who), { rot: L.rot, latent: true, ink: '#14110e', bgc: [214, 208, 196], mask: 1 }) : null;
  const card = st.card ? fpDraw(360, fpParams(C, st.card), { ink: '#c4202a' }) : null;
  const draw = () => {
    g.fillStyle = '#d6d0c4'; g.fillRect(0, 0, 420, 420);
    if (lat) g.drawImage(lat, 30, 30);
    if (card) { g.save(); g.globalAlpha = st.op / 100; g.translate(210, 210); g.rotate(st.rot * Math.PI / 180); g.drawImage(card, -180, -180); g.restore(); }
    g.strokeStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.moveTo(210, 0); g.lineTo(210, 420); g.moveTo(0, 210); g.lineTo(420, 210); g.stroke();
    g.fillStyle = '#111'; g.font = '13px "Courier New", monospace'; g.fillText(L.id + ' · ' + L.name, 12, 20);
    if (!card) g.fillText('Выбери дактилокарту ниже', 12, 408);
  };
  draw();
  root.querySelector('.lab-l').addEventListener('click', e => { const b = e.target.closest('[data-l]'); if (!b || b.disabled) return; st.sel = b.dataset.l; ctx.sfx('paper'); ctx.save(); renderLab(root, ctx); });
  root.querySelector('.lab-cards').addEventListener('click', e => { const b = e.target.closest('[data-card]'); if (!b) return; st.card = b.dataset.card; ctx.sfx('click'); ctx.save(); renderLab(root, ctx); });
  root.querySelector('#lbRot').oninput = e => { st.rot = +e.target.value; draw(); };
  root.querySelector('#lbOp').oninput = e => { st.op = +e.target.value; draw(); };
  root.querySelector('#lbRot').onchange = root.querySelector('#lbOp').onchange = () => ctx.save();
  root.querySelector('#lbOk').onclick = () => {
    const res = root.querySelector('#lbRes');
    if (st.card === L.who) {
      const fresh = ctx.unlock(L.un); ctx.act('fp:' + L.id); ctx.save();
      if (fresh.length) { ctx.sfx('found'); ctx.toast('Совпадение установлено: ' + ctx.item(fresh[0]).name); renderLab(root, ctx); ctx.openItem(fresh[0]); }
      else res.textContent = 'Это совпадение уже в деле.';
    } else {
      ctx.act('fp:' + L.id + ':' + st.card); ctx.sfx('fail'); ctx.save();
      res.textContent = 'Эксперт не согласен: узор не совпадает — другой тип и расположение линий.';
    }
  };
}

/* ═════════════════════ ТЕЛЕФОН ЖЕРТВЫ ═════════════════════ */

export function renderPhone(root, ctx) {
  const { C, cs, esc } = ctx, P = C.phone;
  const st = cs.mech.ph ||= { open: false, scr: 'home', chat: null };
  const head = `<div class="mech-head"><p class="muted small">${st.open ? 'Телефон разблокирован. Открывай приложения — найденное попадёт в улики.' : 'Телефон заблокирован графическим ключом. Подсказка — на снимке телефона: жирный след пальца на стекле. Каждая неверная попытка — одно действие.'}</p></div>`;
  const app = id => P.apps.find(a => a.id === id);
  const open = ids => { const f = ctx.unlock(ids || []); if (f.length) { ctx.sfx('found'); ctx.toast('Новая улика: ' + ctx.item(f[0]).name); } ctx.save(); return f; };
  let body;
  if (!st.open) {
    body = `<div class="ph-lock"><div class="ph-time">23:14</div><div class="ph-date">${esc(P.date)}</div>
      <div class="ph-grid" id="phGrid">${Array.from({ length: 9 }, (_, i) => `<span data-n="${i + 1}"></span>`).join('')}<svg id="phLine" viewBox="0 0 300 300" aria-hidden="true"></svg></div>
      <p class="ph-msg" id="phMsg" aria-live="polite">Нарисуй ключ</p></div>`;
  } else if (st.scr === 'home') {
    body = `<div class="ph-home"><div class="ph-time sm">23:14</div><div class="ph-apps">${P.apps.map(a => `<button data-app="${a.id}"><i style="background:${a.c}">${a.ic}</i><span>${esc(a.name)}</span></button>`).join('')}</div></div>`;
  } else {
    const A = app(st.scr);
    let inner = '';
    if (A.type === 'chats' && st.chat) {
      const ch = A.chats.find(c => c.id === st.chat);
      inner = `<div class="ph-chat">${ch.msgs.map(([k, t, txt]) => k === 'del' ? `<div class="msg del"><i>Сообщение удалено</i><small>${t}</small></div>` : `<div class="msg ${k}">${esc(txt)}<small>${t}</small></div>`).join('')}</div>`;
    } else if (A.type === 'chats') inner = `<div class="ph-list">${A.chats.map(c => `<button data-chat="${c.id}"><b>${esc(c.name)}</b><small>${esc(c.msgs[c.msgs.length - 1][0] === 'del' ? 'Сообщение удалено' : c.msgs[c.msgs.length - 1][2])}</small></button>`).join('')}</div>`;
    else if (A.type === 'list') inner = `<div class="ph-rows">${A.rows.map(r => `<div><b>${esc(r[0])}</b><span>${esc(r[1])}</span></div>`).join('')}</div>`;
    else if (A.type === 'gallery') inner = `<div class="ph-gal">${A.items.map(id => `<button data-it="${id}">${ctx.photoOf(id)}<span>${esc(ctx.item(id)?.name || '')}</span></button>`).join('')}</div>`;
    else if (A.type === 'text') inner = `<div class="ph-note">${esc(A.text).replace(/\n/g, '<br>')}</div>`;
    else if (A.type === 'settings') inner = st.sub ? `<div class="ph-rows">${A.subs.find(s => s.id === st.sub).rows.map(r => `<div><b>${esc(r[0])}</b><span>${esc(r[1])}</span></div>`).join('')}</div>`
      : `<div class="ph-list">${A.subs.map(s => `<button data-sub="${s.id}"><b>${esc(s.name)}</b><small>${esc(s.hint || '')}</small></button>`).join('')}</div>`;
    body = `<div class="ph-app"><div class="ph-bar"><button id="phBack" aria-label="Назад">‹</button><b>${esc(st.chat ? A.chats.find(c => c.id === st.chat).name : st.sub ? A.subs.find(s => s.id === st.sub).name : A.name)}</b></div>${inner}</div>`;
  }
  root.innerHTML = `${head}<div class="phone-wrap"><div class="phone">${body}</div>
    <div class="phone-side"><button class="btn sm ghost" id="phPhoto">Снимок телефона</button>${st.open ? '<button class="btn sm ghost" id="phHome">Домой</button>' : ''}</div></div>`;
  root.querySelector('#phPhoto').onclick = () => ctx.openItem(P.item);
  root.querySelector('#phHome')?.addEventListener('click', () => { st.scr = 'home'; st.chat = st.sub = null; ctx.save(); renderPhone(root, ctx); });
  if (!st.open) return lockPad(root, ctx, P, st);
  root.querySelector('#phBack')?.addEventListener('click', () => { if (st.chat) st.chat = null; else if (st.sub) st.sub = null; else st.scr = 'home'; ctx.sfx('click'); ctx.save(); renderPhone(root, ctx); });
  root.querySelector('.phone').addEventListener('click', e => {
    const a = e.target.closest('[data-app]'), ch = e.target.closest('[data-chat]'), it = e.target.closest('[data-it]'), sb = e.target.closest('[data-sub]');
    if (a) { st.scr = a.dataset.app; const A = app(st.scr); ctx.act('ph:' + A.id); ctx.sfx('click'); open(A.un); renderPhone(root, ctx); }
    else if (ch) { st.chat = ch.dataset.chat; const c = app(st.scr).chats.find(x => x.id === st.chat); ctx.act('ph:chat:' + c.id); ctx.sfx('click'); open(c.un); renderPhone(root, ctx); }
    else if (sb) { st.sub = sb.dataset.sub; const s = app(st.scr).subs.find(x => x.id === st.sub); ctx.act('ph:set:' + s.id); ctx.sfx('click'); open(s.un); renderPhone(root, ctx); }
    else if (it) ctx.openItem(it.dataset.it);
  });
}

function lockPad(root, ctx, P, st) {
  const grid = root.querySelector('#phGrid'), line = root.querySelector('#phLine'), msg = root.querySelector('#phMsg');
  const dots = [...grid.querySelectorAll('[data-n]')];
  let seq = [], drawing = false, cur = null;
  const ctr = n => { const i = n - 1; return [50 + (i % 3) * 100, 50 + Math.floor(i / 3) * 100]; };
  const paint = () => {
    const pts = seq.map(ctr); if (cur) pts.push(cur);
    line.innerHTML = pts.length > 1 ? `<polyline points="${pts.map(p => p.join(',')).join(' ')}" fill="none" stroke="#e8d8b0" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" opacity=".85"/>` : '';
    dots.forEach(d => d.classList.toggle('on', seq.includes(+d.dataset.n)));
  };
  const local = e => { const r = grid.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * 300, (e.clientY - r.top) / r.height * 300]; };
  const hit = ([x, y]) => { for (let n = 1; n <= 9; n++) { const [cx, cy] = ctr(n); if (Math.hypot(x - cx, y - cy) < 34) return n; } return 0; };
  const add = n => {
    if (!n || seq.includes(n)) return;
    const last = seq[seq.length - 1];
    if (last) {
      const [ax, ay] = ctr(last), [bx, by] = ctr(n), mx = (ax + bx) / 2, my = (ay + by) / 2;
      const mid = [1, 2, 3, 4, 5, 6, 7, 8, 9].find(k => ctr(k)[0] === mx && ctr(k)[1] === my);
      if (mid && !seq.includes(mid)) seq.push(mid);
    }
    seq.push(n); ctx.sfx('click');
  };
  grid.addEventListener('pointerdown', e => { drawing = true; seq = []; grid.setPointerCapture(e.pointerId); add(hit(local(e))); cur = local(e); paint(); });
  grid.addEventListener('pointermove', e => { if (!drawing) return; const p = local(e); add(hit(p)); cur = p; paint(); });
  const end = () => {
    if (!drawing) return; drawing = false; cur = null; paint();
    if (seq.length < 4) { msg.textContent = 'Слишком короткий ключ: минимум 4 точки.'; seq = []; setTimeout(paint, 400); return; }
    if (seq.join('') === P.pat.join('')) { st.open = true; ctx.act('ph:unlock'); ctx.sfx('found'); ctx.toast('Телефон разблокирован'); ctx.save(); renderPhone(root, ctx); return; }
    ctx.act('ph:try:' + seq.join('')); ctx.sfx('fail'); ctx.save();
    msg.textContent = 'Неверный ключ'; grid.classList.remove('shake'); void grid.offsetWidth; grid.classList.add('shake');
    setTimeout(() => { seq = []; paint(); msg.textContent = 'Нарисуй ключ'; }, 700);
  };
  grid.addEventListener('pointerup', end); grid.addEventListener('pointercancel', end);
  // Клавиатура: цифры 1–9 и Enter
  grid.tabIndex = 0; grid.setAttribute('aria-label', 'Графический ключ: точки 1–9 слева направо, сверху вниз. Вводи цифры, Enter — проверить.');
  grid.addEventListener('keydown', e => {
    if (/^[1-9]$/.test(e.key)) { if (!drawing) { drawing = true; seq = []; } add(+e.key); paint(); }
    if (e.key === 'Enter') end();
    if (e.key === 'Escape') { drawing = false; seq = []; paint(); }
  });
}
