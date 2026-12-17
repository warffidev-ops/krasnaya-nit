// Фотолаборатория. Снимок сначала рисуется как сцена со светом и фактурами (SVG или canvas),
// потом «проявляется» на canvas как плёночная фотография: тон, зерно, виньетка, пыль, дата на кадре.
// В разметку попадает <img data-ph>, а готовый JPEG подставляется, когда снимок проявлен.

const PX = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
const specs = new Map(), done = new Map(), builders = {};
const queue = [];
let busy = false;

/* ───────── утилиты ───────── */
export const hnum = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
export const rng = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const rgb = h => { h = h.replace('#', ''); if (h.length === 3) h = h.replace(/./g, '$&$&'); const n = parseInt(h, 16); return [n >> 16, n >> 8 & 255, n & 255]; };
const hex = a => '#' + a.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
export const mix = (a, b, t) => { const A = rgb(a), B = rgb(b); return hex(A.map((v, i) => v + (B[i] - v) * t)); };
export const blurF = (id, s) => `<filter id="${id}" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="${s}"/></filter>`;

/** Фактура из шума: цвет между c1 и c2, по желанию — рельеф под косым светом. */
export function texF(id, { f = '.05', oct = 3, c1, c2, bump = 0, seed = 2, az = 235, el = 48, type = 'fractalNoise' }) {
  const A = rgb(c1), B = rgb(c2);
  const row = i => { const k = (B[i] - A[i]) / 255 / .5; return `${k.toFixed(3)} 0 0 0 ${(A[i] / 255 - .25 * k).toFixed(3)}`; };
  return `<filter id="${id}" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">
<feTurbulence type="${type}" baseFrequency="${f}" numOctaves="${oct}" seed="${seed}" result="n"/>
<feColorMatrix in="n" type="matrix" values="${row(0)} ${row(1)} ${row(2)} 0 0 0 0 1" result="c"/>
${bump ? `<feDiffuseLighting in="n" surfaceScale="${bump}" diffuseConstant="1.15" lighting-color="#fff" result="l"><feDistantLight azimuth="${az}" elevation="${el}"/></feDiffuseLighting>
<feComposite in="c" in2="l" operator="arithmetic" k1="1.1" k2="0" k3="0" k4="0" result="o"/>` : ''}
<feComposite in="${bump ? 'o' : 'c'}" in2="SourceAlpha" operator="in"/></filter>`;
}

/** Тёмные волокна/штрихи поверх фигуры (волосы, ткань, щетина). */
export const fiberF = (id, f, op = .55, seed = 3) => `<filter id="${id}" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">
<feTurbulence type="fractalNoise" baseFrequency="${f}" numOctaves="2" seed="${seed}" result="n"/>
<feColorMatrix in="n" type="matrix" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 ${(-op * 2.6).toFixed(2)} 0 0 0 ${(op * 1.7).toFixed(2)}" result="d"/>
<feComposite in="d" in2="SourceAlpha" operator="in" result="dd"/>
<feMerge><feMergeNode in="SourceGraphic"/><feMergeNode in="dd"/></feMerge></filter>`;

/* ───────── проявка ───────── */
export function develop(g, w, h, o = {}) {
  const im = g.getImageData(0, 0, w, h), p = im.data;
  const sat = o.sat ?? .55, con = o.con ?? 1.06, gr = o.grain ?? 15, vig = o.vig ?? .55, lift = o.lift ?? 12;
  const [tr, tg, tb] = o.tint || [1.05, 1, .9];
  const R = rng(o.seed || 9);
  const cx = w * (o.cx ?? .5), cy = h * (o.cy ?? .46), inv = 1 / (w * w / 4 + h * h / 4);
  const k = (255 - lift) / 255;
  let prev = 0;
  for (let y = 0, i = 0; y < h; y++) {
    const dy = (y - cy) * (y - cy);
    for (let x = 0; x < w; x++, i += 4) {
      let r = p[i], G = p[i + 1], b = p[i + 2];
      const L = .299 * r + .587 * G + .114 * b;
      r = L + (r - L) * sat; G = L + (G - L) * sat; b = L + (b - L) * sat;
      r = (r - 128) * con + 128; G = (G - 128) * con + 128; b = (b - 128) * con + 128;
      const d = ((x - cx) * (x - cx) + dy) * inv, v = 1 - vig * d * (0.6 + d * .7);
      const nn = (R() + R() + R() - 1.5) * gr; prev = prev * .35 + nn * .65;
      const n = prev * (1.1 - Math.abs(L - 120) / 200);
      p[i] = lift + (r * tr * v + n) * k; p[i + 1] = lift + (G * tg * v + n) * k; p[i + 2] = lift + (b * tb * v + n * .95) * k;
    }
  }
  g.putImageData(im, 0, 0);
  if (o.dust) {
    g.save();
    for (let i = 0; i < o.dust; i++) {
      const x = R() * w, y = R() * h;
      g.globalAlpha = .1 + R() * .25; g.fillStyle = R() > .3 ? '#fff' : '#000';
      g.beginPath(); g.arc(x, y, .4 + R() * 1.3, 0, 7); g.fill();
    }
    g.strokeStyle = '#fff'; g.lineWidth = .6;
    for (let i = 0; i < 2; i++) { g.globalAlpha = .08 + R() * .1; g.beginPath(); const x = R() * w; g.moveTo(x, 0); g.bezierCurveTo(x + 20, h * .3, x - 15, h * .6, x + 8, h); g.stroke(); }
    g.restore();
  }
  if (o.date) {
    g.save(); g.font = `bold ${Math.round(w / 30)}px "Courier New", monospace`; g.textAlign = 'right';
    g.shadowColor = '#ff5a00'; g.shadowBlur = 6; g.fillStyle = '#ffb347'; g.globalAlpha = .85;
    g.fillText(o.date, w - w * .04, h - h * .045); g.restore();
  }
}

/* ───────── растеризация ───────── */
const loadImg = src => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
export const svgURL = svg => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);

/** Проявить снимок по описанию; результат — data:URL (JPEG), кешируется. */
export async function renderSpec(spec) {
  const B = builders[spec.t];
  if (!B) throw new Error('no builder ' + spec.t);
  const b = await B(spec);
  const c = document.createElement('canvas'); c.width = b.w; c.height = b.h;
  const g = c.getContext('2d', { willReadFrequently: true });
  let raw = null;
  if (b.svg) { raw = svgURL(b.svg); g.drawImage(await loadImg(raw), 0, 0, b.w, b.h); }
  if (b.draw) await b.draw(g, b.w, b.h);
  try { if (b.dev !== false) develop(g, b.w, b.h, { seed: hnum(JSON.stringify(spec)), ...b.dev }); b.post?.(g, b.w, b.h); return c.toDataURL('image/jpeg', .86); }
  catch { return raw || PX; }
}

export function register(t, fn) { builders[t] = fn; }
export const buildRaw = async spec => (await builders[spec.t](spec));

/** Разметка снимка. size — [w, h] итогового кадра (для пропорций до проявки). */
export function photo(spec, { cls = '', alt = '', size } = {}) {
  const key = hnum(JSON.stringify(spec)).toString(36);
  specs.set(key, spec);
  const [w, h] = size || SIZES[spec.t] || [640, 480];
  const src = done.get(key);
  return `<img class="ph${src ? ' ok' : ''} ${cls}" data-ph="${key}" src="${src || PX}" width="${w}" height="${h}" alt="${alt}" draggable="false">`;
}
export const SIZES = { face: [300, 330], ev: [640, 480], scene: [800, 450], cctv: [640, 400], fp: [420, 420], poster: [600, 520] };

function hydrate() {
  for (const img of document.querySelectorAll('img[data-ph]')) {
    const k = img.dataset.ph, url = done.get(k);
    if (url) { if (img.getAttribute('src') !== url) { img.src = url; img.classList.add('ok'); } }
    else if (!queue.includes(k) && specs.has(k)) queue.push(k);
  }
  pump();
}
async function pump() {
  if (busy) return; busy = true;
  while (queue.length) {
    const k = queue.shift();
    if (done.has(k)) continue;
    let url;
    try { url = await renderSpec(specs.get(k)); } catch (e) { console.warn('photo', e); url = PX; }
    done.set(k, url);
    for (const img of document.querySelectorAll(`img[data-ph="${k}"]`)) { img.src = url; img.classList.add('ok'); }
    await new Promise(r => setTimeout(r, 0));
  }
  busy = false;
}
let raf = 0;
if (typeof MutationObserver !== 'undefined') {
  const mo = new MutationObserver(() => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; hydrate(); }); });
  mo.observe(document.documentElement, { childList: true, subtree: true });
}

/* ───────── портрет: снимок у ростовой шкалы ───────── */
const IRIS = ['#4a2f1c', '#3a2616', '#56473a', '#4f6272', '#5c6a4a', '#6b5034', '#2c1d14', '#617080'];

function portrait(f) {
  const R = rng(hnum(JSON.stringify(f))), r = (a, b) => a + (b - a) * R();
  const fem = f.g ? f.g === 'f' : !!f.lips || ['bob', 'long', 'bun', 'updo'].includes(f.st);
  const age = f.age || (f.old ? 60 : 36);
  const turn = r(-6, 6), CX = 150 + turn, HX = 150 + turn * .35;
  const fw = fem ? r(50, 55) : r(55, 61), EY = r(140, 145);
  const jaw = fem ? r(.7, .8) : r(.8, .92), chinY = EY + (fem ? r(68, 73) : r(72, 79)), chinW = fem ? r(13, 17) : r(18, 25);
  const ex = r(23, 27), ew = r(10, 12.8), eh = r(4.1, 5.6) - (age > 55 ? .5 : 0), tilt = r(-4, 4), tie = !fem && R() > .35;
  const noseY = EY + (fem ? r(29, 33) : r(31, 37)), nw = fem ? r(10.5, 12.5) : r(12.5, 16);
  const mY = noseY + r(16, 19), mw = fem ? r(19, 24) : r(22, 28);
  const SH = chinY + 24;
  const skin = f.skin, sh = mix(skin, '#3a1c10', .4), dk = mix(skin, '#1a0b06', .62), lt = mix(skin, '#fff7ef', .45);
  const hair = f.hair, hl = mix(hair, '#f4eee6', .28), hd = mix(hair, '#000', .55);
  const browC = f.st === 'bald' && age > 50 ? mix(hair, '#777', .4) : mix(hair, '#000', .15);
  const lipC = f.lips || mix(skin, '#8a3d36', .32), lipD = mix(lipC, '#1a0505', .35);
  const iris = IRIS[Math.floor(R() * IRIS.length)];
  const suit = f.suit || '#2b2b2e', arch = r(1, 4), bt = fem ? r(2.4, 3.2) : r(4, 5.6);
  const stub = !fem && !f.beard && R() > .4;
  const T = EY - 30, Ty = EY - 80, H = EY - 48;

  const face = `M${HX - fw} ${T}C${HX - fw} ${EY - 95} ${HX + fw} ${EY - 95} ${HX + fw} ${T}C${HX + fw + 3} ${EY + 22} ${HX + fw * jaw + 6} ${chinY - 24} ${CX + chinW} ${chinY - 5}Q${CX} ${chinY + 4} ${CX - chinW} ${chinY - 5}C${HX - fw * jaw - 6} ${chinY - 24} ${HX - fw - 3} ${EY + 22} ${HX - fw} ${T}Z`;
  const ear = s => `<path d="M${HX + s * (fw - 5)} ${EY - 6}C${HX + s * (fw + 11)} ${EY - 16} ${HX + s * (fw + 14)} ${EY + 30} ${HX + s * (fw - 3)} ${EY + 33}Z" fill="${s > 0 ? mix(dk, '#000', .3) : sh}"/>
<path d="M${HX + s * (fw - 1)} ${EY}C${HX + s * (fw + 8)} ${EY - 6} ${HX + s * (fw + 8)} ${EY + 24} ${HX + s * (fw)} ${EY + 30}" fill="none" stroke="${dk}" stroke-width="2.4" opacity=".55" filter="url(#b1)"/>`;

  /* причёски: back — за лицом, front — поверх */
  const shortFront = (top = Ty - 6, lift = 0) => `M${HX - fw - 3} ${EY - 18}C${HX - fw - 9} ${Ty + 22} ${HX - fw + 10} ${top - lift} ${HX} ${top - lift}C${HX + fw - 10} ${top - lift} ${HX + fw + 9} ${Ty + 22} ${HX + fw + 3} ${EY - 18}C${HX + fw - 1} ${EY - 38} ${HX + fw - 12} ${H + 2} ${HX + fw - 24} ${H - 2}C${HX + 12} ${H - 9} ${HX - 18} ${H - 7} ${HX - fw + 22} ${H}C${HX - fw + 10} ${H + 6} ${HX - fw + 2} ${EY - 38} ${HX - fw - 3} ${EY - 18}Z`;
  let back = '', front = '', extra = '';
  switch (f.st) {
    case 'quiff': front = shortFront(Ty - 6, 16); break;
    case 'buzz': front = shortFront(Ty + 2); break;
    case 'messy': front = `M${HX - fw - 3} ${EY - 18}C${HX - fw - 12} ${Ty + 10} ${HX - fw} ${Ty - 6} ${HX - fw + 10} ${Ty - 2}L${HX - 26} ${Ty - 16}L${HX - 12} ${Ty - 8}L${HX} ${Ty - 20}L${HX + 12} ${Ty - 8}L${HX + 28} ${Ty - 16}L${HX + fw - 8} ${Ty - 2}C${HX + fw + 4} ${Ty + 6} ${HX + fw + 10} ${Ty + 22} ${HX + fw + 3} ${EY - 18}C${HX + fw - 4} ${EY - 36} ${HX + fw - 10} ${H + 8} ${HX + 18} ${H + 4}L${HX + 6} ${H + 12}L${HX - 4} ${H + 2}L${HX - 16} ${H + 10}L${HX - 26} ${H}C${HX - fw + 6} ${H + 6} ${HX - fw + 2} ${EY - 36} ${HX - fw - 3} ${EY - 18}Z`; break;
    case 'bald': front = `M${HX - fw - 3} ${EY - 2}C${HX - fw - 5} ${EY - 30} ${HX - fw + 2} ${EY - 44} ${HX - fw + 12} ${EY - 50}L${HX - fw + 8} ${EY - 26}C${HX - fw + 4} ${EY - 18} ${HX - fw + 2} ${EY - 8} ${HX - fw + 2} ${EY + 2}ZM${HX + fw + 3} ${EY - 2}C${HX + fw + 5} ${EY - 30} ${HX + fw - 2} ${EY - 44} ${HX + fw - 12} ${EY - 50}L${HX + fw - 8} ${EY - 26}C${HX + fw - 4} ${EY - 18} ${HX + fw - 2} ${EY - 8} ${HX + fw - 2} ${EY + 2}Z`;
      extra = `<ellipse cx="${HX - 16}" cy="${Ty + 14}" rx="22" ry="9" fill="#fff" opacity=".22" filter="url(#b5)"/>`; break;
    case 'bob': case 'long': {
      const lo = f.st === 'long' ? SH + 46 : chinY - 12;
      back = `M${HX - fw - 14} ${lo}C${HX - fw - 30} ${Ty + 50} ${HX - fw - 8} ${Ty - 14} ${HX} ${Ty - 14}C${HX + fw + 8} ${Ty - 14} ${HX + fw + 30} ${Ty + 50} ${HX + fw + 14} ${lo}C${HX + fw + 4} ${lo + 6} ${HX + fw - 6} ${lo - 2} ${HX + fw - 8} ${lo - 12}L${HX - fw + 8} ${lo - 12}C${HX - fw + 6} ${lo - 2} ${HX - fw - 4} ${lo + 6} ${HX - fw - 14} ${lo}Z`;
      front = `M${HX - fw - 6} ${EY + 22}C${HX - fw - 12} ${Ty + 8} ${HX - 12} ${Ty - 16} ${HX + 18} ${Ty - 11}C${HX + fw + 10} ${Ty - 2} ${HX + fw + 12} ${EY - 30} ${HX + fw + 6} ${EY + 22}C${HX + fw - 2} ${EY - 30} ${HX + fw - 16} ${H - 2} ${HX + 10} ${H - 8}C${HX - 14} ${H + 2} ${HX - fw + 6} ${EY - 38} ${HX - fw} ${EY + 22}Z`; break;
    }
    case 'bun': case 'updo':
      front = `M${HX - fw - 2} ${EY - 16}C${HX - fw - 6} ${Ty + 20} ${HX - fw + 12} ${Ty - 4} ${HX} ${Ty - 4}C${HX + fw - 12} ${Ty - 4} ${HX + fw + 6} ${Ty + 20} ${HX + fw + 2} ${EY - 16}C${HX + fw - 4} ${EY - 36} ${HX + fw - 18} ${H - 2} ${HX} ${H - 4}C${HX - fw + 18} ${H - 2} ${HX - fw + 4} ${EY - 36} ${HX - fw - 2} ${EY - 16}Z`;
      extra = f.st === 'bun' ? `<circle cx="${HX + 2}" cy="${Ty - 14}" r="21" fill="url(#hg)" filter="url(#fib)"/>` : `<ellipse cx="${HX}" cy="${Ty - 8}" rx="${fw - 6}" ry="22" fill="url(#hg)" filter="url(#fib)"/>`; break;
    case 'cap': front = shortFront(Ty); break;
    default: front = shortFront();
  }
  const strands = d => [.96, .92, .88, .84].map((k, i) => `<path d="${d}" fill="none" stroke="${i % 2 ? hd : hl}" stroke-width="${i % 2 ? 1.1 : .8}" opacity="${i % 2 ? .35 : .3}" transform="translate(${HX} ${EY - 30}) scale(${k}) translate(${-HX} ${-(EY - 30)})"/>`).join('');

  /* глаза и брови */
  const eye = s => {
    const x = CX + s * ex, y = EY, inn = x - s * ew, out = x + s * ew;
    const al = `M${inn} ${y + .6}Q${x - s * 2} ${y - eh * 2.05} ${out} ${y - .8}Q${x + s} ${y + eh * 1.45} ${inn} ${y + .6}Z`;
    const ix = x + s * .4 - turn * .15;
    return `<clipPath id="e${s + 1}"><path d="${al}"/></clipPath>
<path d="${al}" fill="#d9d0c6"/>
<g clip-path="url(#e${s + 1})"><circle cx="${ix}" cy="${y + .2}" r="${eh * 1.28}" fill="url(#ir)"/><circle cx="${ix}" cy="${y + .2}" r="${eh * .5}" fill="#0b0706"/>
<rect x="${x - 16}" y="${y - 10}" width="32" height="${eh * 1.55 + 2}" fill="#2a1a12" opacity=".38" filter="url(#b1)"/></g>
<circle cx="${ix - 1.8}" cy="${y - 1.6}" r="1.15" fill="#fff" opacity=".95"/>
<path d="M${inn} ${y + .6}Q${x - s * 2} ${y - eh * 2.05} ${out} ${y - .8}${fem ? `l${s * 3} -2.2` : ''}" fill="none" stroke="#1b110c" stroke-width="${fem ? 2.5 : 1.9}" stroke-linecap="round"/>
<path d="M${inn + s} ${y - eh - 2.5}Q${x - s * 2} ${y - eh * 2 - 7} ${out - s} ${y - eh - 1}" fill="none" stroke="${dk}" stroke-width="1.5" opacity=".45" filter="url(#b1)"/>
<path d="M${inn + s * 2} ${y + 1.4}Q${x} ${y + eh * 1.6} ${out} ${y}" fill="none" stroke="${sh}" stroke-width="1.1" opacity=".55"/>
<path d="M${inn + s * 3} ${y + 5}Q${x} ${y + eh * 2.2 + (age > 50 ? 3 : 0)} ${out} ${y + 3}" fill="none" stroke="${dk}" stroke-width="${age > 50 ? 3 : 2}" opacity="${age > 50 ? .3 : .16}" filter="url(#b2)"/>
${age > 48 ? `<path d="M${out + s * 3} ${y - 2}l${s * 6} -3M${out + s * 3} ${y + 1}l${s * 7} 1M${out + s * 2} ${y + 4}l${s * 6} 4" stroke="${dk}" stroke-width="1" opacity=".35" filter="url(#b05)"/>` : ''}`;
  };
  const brow = s => {
    const ix = CX + s * (ex - 13), ox = CX + s * (ex + 15), px = CX + s * (ex + 4), by = EY - 14 - (fem ? 2 : 0);
    const q = (t, a, b, c) => (1 - t) * (1 - t) * a + 2 * (1 - t) * t * b + t * t * c;
    let hairs = '';
    for (let i = 0; i <= 16; i++) { const t = i / 16, X = q(t, ix, px, ox), Y = q(t, by, by - 8 - arch, by + 1); hairs += `M${X.toFixed(1)} ${(Y + bt * .9).toFixed(1)}l${(s * (2 + t * 2)).toFixed(1)} ${-bt}`; }
    return `<path d="M${ix} ${by}Q${px} ${by - 8 - arch} ${ox} ${by + 1}Q${px} ${by - 8 - arch + bt} ${ix} ${by + bt}Z" fill="${browC}" opacity=".85" filter="url(#b1)"/>
<path d="${hairs}" stroke="${browC}" stroke-width=".9" opacity=".7"/>`;
  };

  /* одежда */
  const clothes = fem
    ? `<path d="M-10 335V${SH + 40}C20 ${SH + 8} 70 ${SH - 4} ${CX - 36} ${SH - 12}Q${CX} ${SH + 34} ${CX + 36} ${SH - 12}C230 ${SH - 4} 280 ${SH + 8} 310 ${SH + 40}V335Z" fill="url(#cl)"/>
<path d="M${CX - 36} ${SH - 12}Q${CX} ${SH + 34} ${CX + 36} ${SH - 12}" fill="none" stroke="#000" stroke-width="3" opacity=".35" filter="url(#b1)"/>`
    : `<path d="M${CX - 30} ${SH - 14}L${CX} ${SH + 46}L${CX + 30} ${SH - 14}Z" fill="#cfcac1"/>
${tie ? `<path d="M${CX - 6} ${SH + 4}h12l3 6-4 70h-10l-4-70z" fill="${mix(suit, '#7a1c24', .55)}"/><path d="M${CX - 7} ${SH - 2}h14l-3 9h-8z" fill="${mix(suit, '#7a1c24', .4)}"/>` : `<path d="M${CX - 16} ${SH - 10}L${CX} ${SH + 22}L${CX + 16} ${SH - 10}Z" fill="${mix(skin, '#000', .25)}"/>`}
<path d="M${CX - 30} ${SH - 14}l-6 14 24 2zM${CX + 30} ${SH - 14}l6 14-24 2z" fill="#e0dbd2"/>
<path d="M-10 335V${SH + 40}C20 ${SH + 8} 70 ${SH - 4} ${CX - 30} ${SH - 14}L${CX - 12} ${SH + 64}L${CX - 4} 335ZM310 335V${SH + 40}C280 ${SH + 8} 230 ${SH - 4} ${CX + 30} ${SH - 14}L${CX + 12} ${SH + 64}L${CX + 4} 335Z" fill="url(#cl)"/>
<path d="M${CX - 30} ${SH - 14}L${CX - 22} ${SH + 30}L${CX - 12} ${SH + 64}M${CX + 30} ${SH - 14}L${CX + 22} ${SH + 30}L${CX + 12} ${SH + 64}" fill="none" stroke="#000" stroke-width="3" opacity=".4" filter="url(#b1)"/>`;

  const beard = f.beard ? `<g filter="url(#b1)"><path d="M${HX - fw + 2} ${noseY - 6}C${HX - fw + 4} ${chinY - 14} ${CX - chinW - 10} ${chinY + 10} ${CX} ${chinY + 12}C${CX + chinW + 10} ${chinY + 10} ${HX + fw - 4} ${chinY - 14} ${HX + fw - 2} ${noseY - 6}C${HX + fw - 12} ${noseY + 8} ${CX + mw / 2 + 8} ${mY - 6} ${CX + mw / 2 + 3} ${mY + 3}C${CX + 6} ${mY + 9} ${CX - 6} ${mY + 9} ${CX - mw / 2 - 3} ${mY + 3}C${CX - mw / 2 - 8} ${mY - 6} ${HX - fw + 12} ${noseY + 8} ${HX - fw + 2} ${noseY - 6}Z" fill="${f.beard}" opacity=".9" filter="url(#fur)"/></g>` : '';
  const mous = (f.mous || f.beard) ? `<g filter="url(#b05)"><path d="M${CX - mw / 2 - 2} ${mY + 1}C${CX - mw / 2 + 2} ${noseY + 10} ${CX - 4} ${noseY + 8} ${CX} ${noseY + 9.5}C${CX + 4} ${noseY + 8} ${CX + mw / 2 - 2} ${noseY + 10} ${CX + mw / 2 + 2} ${mY + 1}C${CX + 6} ${mY - 2.5} ${CX - 6} ${mY - 2.5} ${CX - mw / 2 - 2} ${mY + 1}Z" fill="${f.mous || f.beard}" opacity=".92" filter="url(#fur)"/></g>` : '';

  const cap = f.st === 'cap' ? `<path d="M${HX - fw - 8} ${H + 6}C${HX - fw - 14} ${Ty - 16} ${HX + fw + 14} ${Ty - 16} ${HX + fw + 8} ${H + 6}Z" fill="${f.cap || '#1d2533'}"/>
<path d="M${HX - fw - 9} ${H - 6}h${2 * fw + 18}v14h${-2 * fw - 18}z" fill="${mix(f.cap || '#1d2533', '#000', .35)}"/>
<path d="M${HX - fw + 2} ${H + 8}Q${HX} ${H + 30} ${HX + fw - 2} ${H + 8}Z" fill="#0c0c0e"/><path d="M${HX - fw + 12} ${H + 12}Q${HX} ${H + 22} ${HX + fw - 12} ${H + 12}" stroke="#fff" opacity=".25" stroke-width="2" fill="none"/>
<ellipse cx="${HX}" cy="${H - 14}" rx="7" ry="8" fill="#c8a24a"/><path d="M${HX - fw} ${Ty + 6}C${HX - 20} ${Ty - 6} ${HX + 10} ${Ty - 6} ${HX + fw - 8} ${Ty + 10}" stroke="#fff" opacity=".15" stroke-width="6" fill="none" filter="url(#b2)"/>` : '';
  const glasses = f.glass ? `<g fill="none" stroke="#141210" stroke-width="2.6"><rect x="${CX - ex - 15}" y="${EY - 11}" width="30" height="21" rx="7"/><rect x="${CX + ex - 15}" y="${EY - 11}" width="30" height="21" rx="7"/>
<path d="M${CX - ex + 15} ${EY - 4}Q${CX} ${EY - 9} ${CX + ex - 15} ${EY - 4}M${CX - ex - 15} ${EY - 5}L${HX - fw - 2} ${EY - 8}M${CX + ex + 15} ${EY - 5}L${HX + fw + 2} ${EY - 8}"/></g>
<path d="M${CX - ex - 10} ${EY - 8}l9 0-12 15h-6zM${CX + ex - 10} ${EY - 8}l9 0-12 15h-6z" fill="#fff" opacity=".13"/>` : '';
  const earr = f.ear ? [-1, 1].map(s => `<circle cx="${HX + s * (fw + 2)}" cy="${EY + 33}" r="3.4" fill="url(#gold)"/>`).join('') : '';
  const phones = f.phones ? `<path d="M${HX - fw - 8} ${EY}C${HX - fw - 14} ${Ty - 30} ${HX + fw + 14} ${Ty - 30} ${HX + fw + 8} ${EY}" fill="none" stroke="#151515" stroke-width="9"/>
<rect x="${HX - fw - 16}" y="${EY - 10}" width="16" height="34" rx="7" fill="#1b1b1d"/><rect x="${HX + fw}" y="${EY - 10}" width="16" height="34" rx="7" fill="#1b1b1d"/>` : '';
  const wrinkles = age > 46 ? `<path d="M${CX - 28} ${EY - 46}q28 -6 56 0M${CX - 24} ${EY - 38}q24 -5 48 0" stroke="${dk}" stroke-width="1.2" fill="none" opacity="${age > 58 ? .3 : .18}" filter="url(#b05)"/>` : '';

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="330" viewBox="0 0 300 330">
<defs>${blurF('b05', .5)}${blurF('b1', 1)}${blurF('b2', 2.2)}${blurF('b5', 5)}${blurF('b9', 9)}${blurF('b14', 14)}
<filter id="soft" x="0" y="0" width="100%" height="100%"><feGaussianBlur stdDeviation=".55"/></filter>
${fiberF('fib', '.45 .03', .42, 4)}${fiberF('fur', '.7 .5', .6, 7)}${fiberF('stb', '1.4', .5, 11)}
${texF('wallT', { f: '.9', oct: 2, c1: '#b4b0a8', c2: '#c9c5bc', bump: .6, seed: 5 })}
<filter id="skt" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="1.1" numOctaves="2" seed="8"/><feColorMatrix type="matrix" values="0 0 0 0 .2 0 0 0 0 .1 0 0 0 0 .05 -.8 0 0 0 .5"/><feComposite in2="SourceAlpha" operator="in"/></filter>
<radialGradient id="bgd" cx=".3" cy=".3" r=".85"><stop offset="0" stop-color="#000" stop-opacity=".05"/><stop offset=".55" stop-color="#000" stop-opacity=".45"/><stop offset="1" stop-color="#000" stop-opacity=".8"/></radialGradient>
<radialGradient id="wl" cx=".42" cy=".38" r=".75"><stop offset="0" stop-color="#fff" stop-opacity=".25"/><stop offset=".6" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".35"/></radialGradient>
<linearGradient id="lit" x1="0" x2="1"><stop offset="${.2 + turn * .01}" stop-color="#fff" stop-opacity=".24"/><stop offset=".48" stop-color="#fff" stop-opacity="0"/><stop offset=".72" stop-color="#000" stop-opacity=".22"/><stop offset="1" stop-color="#000" stop-opacity=".62"/></linearGradient>
<linearGradient id="nk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${dk}"/><stop offset=".45" stop-color="${sh}"/><stop offset="1" stop-color="${skin}"/></linearGradient>
<linearGradient id="hg" x1=".15" y1="0" x2=".85" y2="1"><stop offset="0" stop-color="${hl}"/><stop offset=".45" stop-color="${hair}"/><stop offset="1" stop-color="${hd}"/></linearGradient>
<linearGradient id="cl" x1="0" y1="0" x2="1" y2=".3"><stop offset="0" stop-color="${mix(suit, '#fff', .18)}"/><stop offset=".5" stop-color="${suit}"/><stop offset="1" stop-color="${mix(suit, '#000', .55)}"/></linearGradient>
<radialGradient id="ir" cx=".5" cy=".5" r=".5"><stop offset=".3" stop-color="${mix(iris, '#000', .3)}"/><stop offset=".7" stop-color="${iris}"/><stop offset="1" stop-color="#140c08"/></radialGradient>
<radialGradient id="gold" cx=".35" cy=".35" r=".7"><stop offset="0" stop-color="#fff4c8"/><stop offset=".5" stop-color="#d4a648"/><stop offset="1" stop-color="#6a4a14"/></radialGradient>
<clipPath id="fc"><path d="${face}"/></clipPath></defs>
<g filter="url(#soft)">
<rect width="300" height="330" fill="#bdb9b0" filter="url(#wallT)"/>
<rect width="300" height="330" fill="url(#bgd)"/>
<g stroke="#3a3833" stroke-width="1.2" opacity=".45">${[30, 70, 110, 150, 190, 230, 270, 310].map(y => `<path d="M0 ${y}h300"/>`).join('')}</g>
<g stroke="#3a3833" stroke-width="1" opacity=".4">${[50, 90, 130, 170, 210, 250, 290].map(y => `<path d="M0 ${y}h16M284 ${y}h16"/>`).join('')}</g>
<g font-family="Arial, sans-serif" font-size="11" fill="#3a3833" opacity=".7">${[30, 70, 110, 150, 190, 230, 270].map((y, i) => `<text x="294" y="${y - 4}" text-anchor="end">${200 - i * 10}</text>`).join('')}</g>
<rect width="300" height="330" fill="url(#wl)"/>
<g transform="translate(150 200) scale(1.13) rotate(${tilt.toFixed(1)}) translate(-150 -200)">
<g opacity=".32" filter="url(#b14)" transform="translate(18 10)"><path d="${face}" fill="#000"/><path d="M-10 335V${SH + 40}C40 ${SH} 100 ${SH - 10} 150 ${SH - 10}S260 ${SH} 310 ${SH + 40}V335Z" fill="#000"/>${back ? `<path d="${back}" fill="#000"/>` : ''}<ellipse cx="${HX}" cy="${Ty + 4}" rx="${fw + 4}" ry="20" fill="#000"/></g>
${back ? `<g filter="url(#b05)"><path d="${back}" fill="url(#hg)" filter="url(#fib)"/>${strands(back)}</g>` : ''}
<path d="M${CX - 25} ${chinY - 34}L${CX - 28} ${SH + 40}H${CX + 28}L${CX + 25} ${chinY - 34}Z" fill="url(#nk)"/>
<path d="M${CX + 6} ${chinY - 10}L${CX + 26} ${SH + 30}" stroke="#000" stroke-width="12" opacity=".18" filter="url(#b5)"/>
${clothes}
<rect x="${CX + 8}" y="${chinY - 40}" width="200" height="220" fill="#000" opacity=".45" filter="url(#b14)"/>
${ear(-1)}${ear(1)}
<path d="${face}" fill="${skin}"/>
<g clip-path="url(#fc)">
<rect x="0" y="0" width="300" height="330" fill="url(#lit)"/>
<path d="${face}" fill="none" stroke="${dk}" stroke-width="24" opacity=".5" filter="url(#b9)"/>
<ellipse cx="${CX - 10}" cy="${EY - 46}" rx="28" ry="13" fill="${lt}" opacity=".35" filter="url(#b9)"/>
<ellipse cx="${HX + fw * .78}" cy="${EY + 14}" rx="${fw * .45}" ry="72" fill="${dk}" opacity=".32" filter="url(#b14)"/>
<ellipse cx="${HX + fw * 1.12 + turn * .5}" cy="${EY + 6}" rx="${fw * .92}" ry="118" fill="#0a0503" opacity=".5" filter="url(#b14)"/>
<path d="${face}" fill="none" stroke="#fff" stroke-width="3" opacity=".12" filter="url(#b2)" transform="translate(-2 0)"/>
${[-1, 1].map(s => `<ellipse cx="${CX + s * ex}" cy="${EY - 1}" rx="19" ry="11" fill="${dk}" opacity=".36" filter="url(#b5)"/>
<ellipse cx="${CX + s * (ex + 2)}" cy="${EY - 19}" rx="15" ry="5" fill="${lt}" opacity=".22" filter="url(#b2)"/>
<ellipse cx="${HX + s * (fw - 9)}" cy="${EY + 40}" rx="12" ry="24" fill="${dk}" opacity="${s > 0 ? .3 : .18}" filter="url(#b9)"/>`).join('')}
<ellipse cx="${CX - ex - 3}" cy="${EY + 24}" rx="14" ry="9" fill="${lt}" opacity=".32" filter="url(#b5)"/>
${fem ? `<ellipse cx="${CX - ex}" cy="${EY + 30}" rx="12" ry="8" fill="#c0505a" opacity=".1" filter="url(#b9)"/><ellipse cx="${CX + ex}" cy="${EY + 30}" rx="12" ry="8" fill="#c0505a" opacity=".1" filter="url(#b9)"/>` : ''}
<path d="M${CX - 1} ${EY + 2}L${CX - 3} ${noseY - 6}" stroke="${lt}" stroke-width="5" opacity=".45" filter="url(#b2)"/>
<path d="M${CX + 6} ${EY + 2}C${CX + 9} ${EY + 18} ${CX + 11} ${noseY - 10} ${CX + nw - 2} ${noseY}" stroke="${dk}" stroke-width="7" fill="none" opacity=".46" filter="url(#b2)"/>
<path d="M${CX - 6} ${EY + 4}C${CX - 8} ${EY + 18} ${CX - 9} ${noseY - 10} ${CX - nw + 2} ${noseY}" stroke="${dk}" stroke-width="3" fill="none" opacity=".14" filter="url(#b2)"/>
${stub ? `<path d="M${HX - fw + 4} ${EY + 22}C${HX - fw + 6} ${chinY - 14} ${CX - chinW - 8} ${chinY + 6} ${CX} ${chinY + 8}C${CX + chinW + 8} ${chinY + 6} ${HX + fw - 6} ${chinY - 14} ${HX + fw - 4} ${EY + 22}C${CX + 30} ${mY - 6} ${CX + 20} ${noseY + 4} ${CX} ${noseY + 6}C${CX - 20} ${noseY + 4} ${CX - 30} ${mY - 6} ${HX - fw + 4} ${EY + 22}Z" fill="${mix(hair, skin, .45)}" opacity=".3" filter="url(#stb)"/>` : ''}
<rect x="0" y="0" width="300" height="330" fill="#fff" filter="url(#skt)" opacity=".16"/>
<ellipse cx="${CX - 2}" cy="${chinY - 13}" rx="10" ry="6" fill="${lt}" opacity=".26" filter="url(#b5)"/>
${wrinkles}
<path d="${front}" fill="#000" opacity=".35" filter="url(#b5)" transform="translate(3 5)"/>
</g>
<ellipse cx="${CX}" cy="${noseY - 2}" rx="${nw * .55}" ry="6.5" fill="${lt}" opacity=".35" filter="url(#b2)"/>
<ellipse cx="${CX - nw * .72}" cy="${noseY + 1}" rx="4.8" ry="4.2" fill="${sh}" opacity=".5" filter="url(#b1)"/><ellipse cx="${CX + nw * .72}" cy="${noseY + 1}" rx="4.8" ry="4.2" fill="${dk}" opacity=".45" filter="url(#b1)"/>
<ellipse cx="${CX}" cy="${noseY + 6.5}" rx="${nw * .85}" ry="3.6" fill="${dk}" opacity=".5" filter="url(#b2)"/>
<ellipse cx="${CX - 4.6}" cy="${noseY + 3.4}" rx="2.7" ry="1.5" fill="#1a0d08" opacity=".72" filter="url(#b05)"/><ellipse cx="${CX + 4.6}" cy="${noseY + 3.4}" rx="2.7" ry="1.5" fill="#1a0d08" opacity=".72" filter="url(#b05)"/>
${[-1, 1].map(s => `<path d="M${CX + s * (nw + 1)} ${noseY + 2}Q${CX + s * (nw + 6)} ${mY - 6} ${CX + s * (mw / 2 + 4)} ${mY + 5}" stroke="${dk}" stroke-width="2.4" fill="none" opacity="${age > 45 ? .34 : .17}" filter="url(#b1)"/>`).join('')}
${eye(-1)}${eye(1)}${brow(-1)}${brow(1)}
${beard}
<path d="M${CX - mw / 2} ${mY}Q${CX - mw / 4} ${mY - 5.5} ${CX} ${mY - 3}Q${CX + mw / 4} ${mY - 5.5} ${CX + mw / 2} ${mY}Q${CX} ${mY + 1} ${CX - mw / 2} ${mY}Z" fill="${lipD}" opacity="${f.lips ? .95 : .75}"/>
<path d="M${CX - mw / 2 + 1} ${mY}Q${CX} ${mY + (fem ? 9.5 : 7)} ${CX + mw / 2 - 1} ${mY}Q${CX} ${mY + 1} ${CX - mw / 2 + 1} ${mY}Z" fill="${lipC}" opacity="${f.lips ? .95 : .8}"/>
<ellipse cx="${CX - 2}" cy="${mY + 4}" rx="${mw / 5}" ry="1.6" fill="#fff" opacity=".22" filter="url(#b1)"/>
<path d="M${CX - mw / 2} ${mY}Q${CX} ${mY + 1.6} ${CX + mw / 2} ${mY}" stroke="#2a1410" stroke-width="1.4" fill="none" opacity=".8"/>
<ellipse cx="${CX}" cy="${mY + 12}" rx="${mw / 3}" ry="3" fill="${dk}" opacity=".3" filter="url(#b2)"/>
${mous}
<g filter="url(#b05)"><path d="${front}" fill="url(#hg)" filter="url(#fib)"/>${f.st !== 'bald' ? strands(front) : ''}${extra}</g>
${cap}${glasses}${earr}${phones}
</g></g></svg>`;
  return { svg, w: 300, h: 330, dev: { sat: .42, con: 1.12, grain: 17, vig: .6, dust: 14, tint: [1.05, 1, .92], cy: .45 } };
}
register('face', s => portrait(s.f));

/** Портрет: та же разметка, что раньше давал art.face(). */
export const facePhoto = (f, cls = '') => photo({ t: 'face', f }, { cls: 'face ' + cls, alt: 'Фотография' });
