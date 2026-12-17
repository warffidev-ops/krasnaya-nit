// Снимки улик для фотолаборатории: поверхность + предмет + масштабная линейка + номерная табличка.
// Каждый предмет рисуется со светом вспышки, тенью и фактурой; проявку делает photo.js.

import { register, texF, blurF, fiberF, hnum, rng, mix } from './photo.js';
import { SCENES } from './art.js';

const lg = (id, st, x1 = 0, y1 = 0, x2 = 0, y2 = 1) => `<linearGradient id="${id}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${st.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`).join('')}</linearGradient>`;
const rg = (id, st, cx = .5, cy = .5, r = .5, fx = cx, fy = cy) => `<radialGradient id="${id}" cx="${cx}" cy="${cy}" r="${r}" fx="${fx}" fy="${fy}">${st.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`).join('')}</radialGradient>`;
/** Мягкая тень от фигуры с контуром d. */
const S = (d, dx = 9, dy = 12, b = 'b6', op = .5) => `<path d="${d}" fill="#000" opacity="${op}" filter="url(#${b})" transform="translate(${dx} ${dy})"/>`;
const hi = (d, w = 3, op = .55, b = 'b2') => `<path d="${d}" fill="none" stroke="#fff" stroke-width="${w}" opacity="${op}" filter="url(#${b})" stroke-linecap="round"/>`;
const dkl = (d, w = 3, op = .45, b = 'b2', c = '#000') => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" opacity="${op}" filter="url(#${b})" stroke-linecap="round"/>`;
const T = (x, y, r = 0, s = 1) => `transform="translate(${x} ${y}) rotate(${r}) scale(${s})"`;

/* ───────── поверхности ───────── */
const SURF = {
  wood: { c1: '#2c180c', c2: '#6c4426', f: '.004 .11', oct: 4, bump: 1.2, x: () => `<g stroke="#140a05" stroke-width="3" opacity=".7">${[0, 1, 2, 3, 4].map(i => `<path d="M0 ${i * 118 + 40}h640"/>`).join('')}</g>` },
  desk: { c1: '#1a0e08', c2: '#3f2617', f: '.003 .14', oct: 3, bump: .7, x: () => `<rect width="640" height="480" fill="url(#gloss)"/>` },
  carpet: { c1: '#330a10', c2: '#6a1c24', f: '.75', oct: 2, bump: 2.4, x: () => `<g fill="none" stroke="#c09050" stroke-width="5" opacity=".18"><path d="M-40 420Q160 330 320 420T700 420"/><path d="M-40 70Q160 -20 320 70T700 70"/></g>` },
  tile: { c1: '#585348', c2: '#8a8476', f: '.05', oct: 4, bump: .8, x: () => `<g stroke="#2a2822" stroke-width="3" opacity=".6">${[0, 1, 2, 3, 4, 5].map(i => `<path d="M${i * 128 - 20} 0v480M0 ${i * 128 - 50}h640"/>`).join('')}</g>` },
  floor: { c1: '#34332e', c2: '#5a5850', f: '.4', oct: 3, bump: 1.6, x: () => '' },
  paper: { c1: '#c6c1b6', c2: '#dcd7cc', f: '.06', oct: 4, bump: .9, x: () => '' },
  steel: { c1: '#5a5e62', c2: '#9aa0a5', f: '.003 .7', oct: 2, bump: .4, x: () => '' },
  concrete: { c1: '#46433e', c2: '#7c776e', f: '.09', oct: 5, bump: 1.8, x: () => '' },
  cloth: { c1: '#161a22', c2: '#2e3646', f: '.65', oct: 2, bump: 1.2, x: () => '' },
  wall: { c1: '#4e463f', c2: '#75695e', f: '.02', oct: 4, bump: .6, x: () => '' },
  felt: { c1: '#13231b', c2: '#29402f', f: '.8', oct: 2, bump: 1, x: () => '' }
};

const ruler = (x, y, r = -2) => `<g ${T(x, y, r)}><rect x="4" y="6" width="236" height="30" fill="#000" opacity=".45" filter="url(#b3)"/>
<rect width="236" height="30" fill="#eceae3"/><rect y="0" width="236" height="4" fill="#d4d1c8"/>
<g stroke="#111" stroke-width=".9">${Array.from({ length: 101 }, (_, i) => `<path d="M${10 + i * 2.15} 0v${i % 10 ? i % 5 ? 5 : 8 : 12}"/>`).join('')}</g>
<g font-family="Arial, sans-serif" font-size="8" fill="#111">${Array.from({ length: 11 }, (_, i) => `<text x="${10 + i * 21.5}" y="22" text-anchor="middle">${i}</text>`).join('')}</g>
<text x="230" y="27" font-family="Arial, sans-serif" font-size="7" text-anchor="end" fill="#333">СМ</text>
<rect x="196" y="16" width="8" height="8" fill="#111"/><rect x="204" y="16" width="8" height="8" fill="#888"/></g>`;

const marker = (x, y, n) => `<g ${T(x, y)}><ellipse cx="10" cy="38" rx="40" ry="9" fill="#000" opacity=".5" filter="url(#b6)"/>
<path d="M14 -6L32 -2L42 32L26 36Z" fill="#a37c0e"/><path d="M-26 36L-14 -6L14 -6L26 36Z" fill="#f1c22c"/><path d="M-14 -6L14 -6L32 -2L4 -2Z" fill="#ffe385"/>
<text x="0" y="26" font-family="Arial Black, Arial, sans-serif" font-weight="900" font-size="25" text-anchor="middle" fill="#111">${n}</text></g>`;

/* ───────── предметы ─────────
   каждый: (spec, R) => { bg, body, mk: [x, y] | false, ruler: [x, y, r] | false, light: [cx, cy] } */
const glovePath = 'M-55 150L-42 60C-50 40-78 20-92-6C-98-18-86-28-76-20C-64-8-52 4-40 10L-38-40C-40-95-38-120-28-122C-18-124-16-100-16-50L-12-52C-12-110-8-138 2-138C12-138 12-110 10-52L14-50C16-104 20-126 30-124C40-122 38-98 34-46L38-40C42-80 48-96 56-94C64-92 62-70 54-30C52 0 46 40 40 60L55 150Z';

const OBJ = {
  glove: (s) => ({ bg: 'paper', body: `<defs>${lg('gl', [[0, '#f6f1e6'], [.55, '#dcd3c2'], [1, '#a2967f']], 0, 0, 1, 1)}</defs>
<g ${T(320, 250, s.left ? 25 : -25, 1.25)}>${S(glovePath, 8, 10)}<path d="${glovePath}" fill="url(#gl)"/>
${dkl('M-16-50L-14-16M10-52L10-18M34-46L30-14M-40 10C-30 20-20 26-6 28', 3, .4)}${dkl('M-42 60Q0 72 40 60', 4, .35)}
${dkl('M-48 100l2 46M-30 96l-2 52M-12 98v52M8 96l2 54M26 98l2 50M44 100l4 46', 2, .3, 'b1')}
${hi('M-26-110C-30-80-30-60-28-40M2-128C-2-100-2-80 0-56M28-114C26-90 24-70 22-48', 4, .5)}
<path d="M-28-122C-18-124-14-104-14-80L-26-76Z" fill="#3a3530" opacity=".55" filter="url(#b3)"/><path d="M2-138C12-138 12-112 10-84L-4-84C-6-110-4-136 2-138Z" fill="#3a3530" opacity=".5" filter="url(#b3)"/>
<path d="M-38-20C-30-30 20-34 40-24L36 10C10 0-20 0-38 8Z" fill="#2e2a26" opacity=".25" filter="url(#b6)"/></g>`, mk: [540, 110], ruler: [40, 400, -3], light: [.45, .4] }),

  shoe: () => {
    const sh = 'M-120-40C-125 0-122 30-112 40L-100 92L-88 92L-86 44C-40 52 20 58 60 62C100 66 128 58 130 42C132 26 110 14 70 8C30 2-10-6-40-14C-70-20-100-30-120-40Z';
    const one = (x, y, r) => `<g ${T(x, y, r, 1.05)}>${S(sh, 6, 10)}<path d="${sh}" fill="url(#sd)" filter="url(#sue)"/>
<path d="M-108-30C-80-20-50-12-20-6C20 2 60 8 90 16C70 10 30 4-10-4C-50-12-90-22-108-30Z" fill="#160f0a"/>
<path d="M-60 48C-20 60 40 66 100 60L104 50C60 56 0 52-60 40Z" fill="#b8642a" opacity=".85" filter="url(#b2)"/><path d="M40 54c10 8 26 10 40 6M-30 46c6 8 18 10 26 8" stroke="#8a4418" stroke-width="5" opacity=".7" fill="none" filter="url(#b1)"/>
${hi('M-114-36C-118 0-114 24-108 36M-30-6C20 4 70 12 110 30', 2.5, .3)}</g>`;
    return { bg: 'tile', body: `<defs>${lg('sd', [[0, '#3e4a3a'], [.6, '#2a3428'], [1, '#141a13']], 0, 0, .3, 1)}${fiberF('sue', '.9', .35, 6)}</defs>
<ellipse cx="330" cy="290" rx="230" ry="80" fill="#9fb1bf" opacity=".22" filter="url(#b6)"/><ellipse cx="300" cy="300" rx="170" ry="50" fill="#fff" opacity=".12" filter="url(#b12)"/>
${one(270, 210, 8)}${one(380, 300, -6)}`, mk: [560, 120], ruler: [40, 415, -1], light: [.45, .4] };
  },

  pill: () => ({ bg: 'wood', body: `<defs>${lg('gw', [[0, '#cfe0e8', .25], [.18, '#ffffff', .55], [.3, '#dbe8ee', .12], [.75, '#c4d4dc', .1], [.88, '#ffffff', .45], [1, '#9fb4c0', .3]], 0, 0, 1, 0)}
${lg('wt', [[0, '#b8ccd6', .25], [1, '#5f7a88', .35]])}</defs>
<ellipse cx="350" cy="372" rx="96" ry="26" fill="#000" opacity=".5" filter="url(#b9)"/>
<path d="M240 130L258 352C260 372 440 372 442 352L460 130Z" fill="url(#gw)"/>
<path d="M246 196L258 352C260 372 440 372 442 352L454 196Z" fill="url(#wt)"/>
<ellipse cx="350" cy="196" rx="104" ry="22" fill="#dfeaf0" opacity=".35"/><ellipse cx="350" cy="196" rx="104" ry="22" fill="none" stroke="#fff" stroke-width="2" opacity=".5"/>
<ellipse cx="352" cy="346" rx="22" ry="9" fill="#f4f2ec"/><ellipse cx="352" cy="343" rx="22" ry="7" fill="#fff"/><path d="M336 343h32" stroke="#bbb" stroke-width="1.4"/>
<ellipse cx="350" cy="130" rx="110" ry="24" fill="none" stroke="#fff" stroke-width="3" opacity=".7"/><ellipse cx="350" cy="130" rx="110" ry="24" fill="#fff" opacity=".07"/>
${hi('M262 150L276 340', 6, .55)}${hi('M438 150L426 340', 3, .35)}
<rect x="96" y="300" width="96" height="30" rx="4" fill="#e8e4da" transform="rotate(-14 144 315)"/><text x="144" y="320" font-family="Arial" font-size="11" text-anchor="middle" fill="#444" transform="rotate(-14 144 315)">Нитразепам</text>`, mk: [560, 110], ruler: [380, 420, -2], light: [.5, .35] }),

  cup: () => ({ bg: 'desk', body: `<defs>${lg('mg', [[0, '#b9b4ab'], [.25, '#f3f0ea'], [.55, '#e2ddd4'], [1, '#7d786f']], 0, 0, 1, 0)}${rg('cf', [[0, '#6b4a30'], [.7, '#4a301c'], [1, '#2b190e']])}</defs>
<ellipse cx="335" cy="368" rx="120" ry="34" fill="#000" opacity=".55" filter="url(#b9)"/>
<path d="M440 210C510 200 520 300 440 310" fill="none" stroke="#8d887f" stroke-width="22"/><path d="M440 210C500 204 506 296 440 304" fill="none" stroke="#e8e4dc" stroke-width="12"/>
<path d="M220 150V330C220 380 450 380 450 330V150Z" fill="url(#mg)"/>
<ellipse cx="335" cy="150" rx="115" ry="34" fill="#d8d3ca"/><ellipse cx="335" cy="154" rx="104" ry="28" fill="url(#cf)"/>
<ellipse cx="320" cy="150" rx="60" ry="12" fill="#c9a77e" opacity=".55" filter="url(#b3)"/>
<path d="M262 126q20-6 36 2q-18 8-36-2z" fill="#6e0f22" opacity=".8" filter="url(#b1)"/>
<text x="335" y="262" font-family="Arial Black, Arial" font-size="30" text-anchor="middle" fill="#8e1b2c" opacity=".85">104,7</text><text x="335" y="288" font-family="Arial" font-size="14" text-anchor="middle" fill="#333" letter-spacing="3">ПОЛНОЧЬ FM</text>
${hi('M248 170V330', 8, .5)}`, mk: [560, 120], ruler: [40, 420, -2], light: [.45, .35] }),

  usb: () => ({ bg: 'desk', body: `<defs>${lg('us', [[0, '#3a3d42'], [.5, '#15171a'], [1, '#050506']], 0, 0, 1, 0)}${lg('mt', [[0, '#e8e8e8'], [.5, '#8d9096'], [1, '#d0d2d5']], 0, 0, 1, 0)}</defs>
<g ${T(320, 240, -28)}>${S('M-40-90h80v170h-80z', 10, 12)}<rect x="-40" y="-90" width="80" height="170" rx="10" fill="url(#us)"/><rect x="-28" y="-150" width="56" height="62" fill="url(#mt)"/>
<rect x="-18" y="-140" width="12" height="10" fill="#222"/><rect x="6" y="-140" width="12" height="10" fill="#222"/>
<circle cx="0" cy="62" r="8" fill="#000"/><path d="M-6 62a8 8 0 1 1 12 0" stroke="#666" stroke-width="2" fill="none"/>${hi('M-30-80V60', 4, .4)}
<text x="0" y="0" font-family="Arial" font-size="14" fill="#aaa" text-anchor="middle" transform="rotate(-90)">32 GB</text></g>
<path d="M330 330c40 20 90 20 140-10" stroke="#9a9a9a" stroke-width="6" fill="none"/><circle cx="478" cy="316" r="18" fill="none" stroke="#b5b5b5" stroke-width="5"/>`, mk: [560, 110], ruler: [40, 420, -2], light: [.45, .4] }),

  handbag: () => ({ bg: 'wood', body: `<defs>${lg('lb', [[0, '#5b1a1f'], [.5, '#3a0e12'], [1, '#1a0507']])}${lg('lp', [[0, '#d9b45a'], [.5, '#8f6a22'], [1, '#e8cf8a']], 0, 0, 1, 0)}${fiberF('lea', '.9', .3, 5)}</defs>
${S('M120 170C120 120 300 110 330 130L340 340L110 340Z', 12, 14)}
<path d="M120 170C120 120 300 110 330 130L340 340L110 340Z" fill="url(#lb)" filter="url(#lea)"/><path d="M160 150C170 70 290 70 300 140" fill="none" stroke="#2a0a0d" stroke-width="12"/>
<path d="M120 200L330 196" stroke="#1a0507" stroke-width="3"/>${hi('M130 180C130 140 250 132 310 140', 4, .3)}
<g ${T(430, 240, -32)}>${S('M-12-60h24v120h-24z', 6, 8)}<rect x="-12" y="-10" width="24" height="70" rx="3" fill="url(#lp)"/><path d="M-10-10V-46C-10-60 10-64 10-50V-10Z" fill="#6e0f22"/><rect x="-12" y="-14" width="24" height="6" fill="#bfa15a"/></g>
<g ${T(500, 330, 12)}>${S('M-40-70h80v150h-80z', 6, 8, 'b3', .35)}<path d="M-40-70h80v150l-8-5-8 5-8-5-8 5-8-5-8 5-8-5-8 5-8-5-8 5z" fill="#ebe7dc"/>
<g font-family="Courier New, monospace" font-size="9" fill="#444"><text x="-32" y="-50">КОФЕЙНЫЙ</text><text x="-32" y="-38">АВТОМАТ №3</text><text x="-32" y="-16">КАПУЧИНО</text><text x="-32" y="-4">  120.00</text><text x="-32" y="20">23:44</text></g></g>`, mk: [70, 90], ruler: [320, 420, -1], light: [.45, .4] }),

  bag: (s, R) => {
    const ic = s.ic || 'phone';
    return { bg: 'steel', body: `<defs>${lg('pb', [[0, '#ffffff', .22], [.4, '#ffffff', .06], [1, '#ffffff', .18]], 0, 0, 1, 1)}</defs>
<g ${T(330, 240, -4 + R() * 8)}>${S('M-190-170h380v340h-380z', 10, 12, 'b9', .35)}
<g opacity=".9"><rect x="-120" y="-40" width="90" height="56" rx="6" fill="#2a2420" transform="rotate(-12)"/><circle cx="60" cy="-30" r="30" fill="none" stroke="#bbb" stroke-width="8"/><path d="M86-14l40 30" stroke="#bbb" stroke-width="8"/>
<rect x="-30" y="40" width="64" height="110" rx="10" fill="#111" transform="rotate(18 0 95)"/><rect x="60" y="50" width="80" height="40" fill="#d9d3c4" transform="rotate(-6 100 70)"/></g>
<path d="M-190-170h380v340h-380z" fill="url(#pb)" stroke="#fff" stroke-opacity=".35" stroke-width="3"/><path d="M-190-150h380" stroke="#c4202a" stroke-width="14" opacity=".85"/>
<text x="0" y="-145" font-family="Arial Black, Arial" font-size="11" fill="#fff" text-anchor="middle" letter-spacing="2">ВЕЩЕСТВЕННОЕ ДОКАЗАТЕЛЬСТВО</text>
<rect x="-170" y="100" width="150" height="56" fill="#f2efe6"/><g font-family="Courier New, monospace" font-size="10" fill="#223"><text x="-162" y="118">Дело № ${s.c || '—'}</text><text x="-162" y="132">Изъято: обыск</text><text x="-162" y="146">Опись: ${2 + Math.floor(R() * 5)} предм.</text></g>
${hi('M-170-120L-60 160', 10, .25, 'b6')}</g>`, mk: [560, 90], ruler: false, light: [.5, .4] };
  },

  clock: (s) => {
    const [h, m] = (s.time || '01:37').split(':').map(Number);
    const ma = m * 6, ha = (h % 12) * 30 + m / 2;
    return { bg: 'floor', body: `<defs>${rg('wf', [[0, '#f4efe2'], [.8, '#d8d0bc'], [1, '#9a907a']])}${lg('cs', [[0, '#f0f0f0'], [.5, '#8a8d92'], [1, '#e0e2e4']], 0, 0, 1, 1)}${lg('st', [[0, '#3a2212'], [1, '#1c0f07']])}</defs>
<path d="M300 20C290 120 300 180 320 230L370 230C380 180 400 120 400 20Z" fill="url(#st)"/><path d="M320 250C300 330 290 400 300 480H400C410 400 390 330 370 250Z" fill="url(#st)"/>
${[40, 80, 300, 340, 380, 420].map(y => `<path d="M${y < 200 ? 306 : 304} ${y}h${y < 200 ? 88 : 92}" stroke="#0d0603" stroke-width="2" opacity=".6"/>`).join('')}
<circle cx="350" cy="240" r="92" fill="#000" opacity=".55" filter="url(#b9)" transform="translate(8 10)"/>
<circle cx="350" cy="240" r="92" fill="url(#cs)"/><circle cx="350" cy="240" r="78" fill="url(#wf)"/>
${Array.from({ length: 12 }, (_, i) => `<path d="M350 ${170}v${i % 3 ? 8 : 14}" stroke="#222" stroke-width="${i % 3 ? 2 : 4}" transform="rotate(${i * 30} 350 240)"/>`).join('')}
<text x="350" y="208" font-family="Georgia, serif" font-size="11" text-anchor="middle" fill="#333">ПОЛЁТ</text>
<path d="M350 240v-44" stroke="#111" stroke-width="5" stroke-linecap="round" transform="rotate(${ha} 350 240)"/><path d="M350 240v-64" stroke="#111" stroke-width="3" stroke-linecap="round" transform="rotate(${ma} 350 240)"/><circle cx="350" cy="240" r="5" fill="#111"/>
<g stroke="#fff" stroke-width="1.6" opacity=".8" fill="none"><path d="M302 196L350 238L418 214M350 238L332 312M350 238L410 286M318 260l-30 12M380 200l14-26"/></g>
<path d="M286 230L330 172L360 196Z" fill="#fff" opacity=".18"/>${hi('M290 190A80 80 0 0 1 380 166', 5, .55)}
<path d="M430 300l10 6-8 4zM250 320l12-4-2 10zM460 240l8 2-6 6z" fill="#e8eef2" opacity=".7"/>`, mk: [560, 110], ruler: [40, 420, -3], light: [.5, .45] };
  },

  holder: () => ({ bg: 'floor', body: `<defs>${lg('nk', [[0, '#5d5f62'], [.2, '#e6e7e8'], [.45, '#9a9da1'], [.7, '#f0f0f0'], [1, '#55585c']], 0, 0, 1, 0)}${lg('gt', [[0, '#d8e4ea', .3], [.5, '#ffffff', .1], [1, '#d8e4ea', .3]], 0, 0, 1, 0)}</defs>
<g ${T(320, 250, 72)}>${S('M-70-120h140l-12 230h-116z', 10, 12)}
<path d="M-62-110L-58 100H58L62-110Z" fill="url(#gt)"/><path d="M-56-40L-52 96H52L56-40Z" fill="#7a4a1a" opacity=".55"/>
<path d="M-72 0L-62 110H62L72 0Z" fill="url(#nk)"/>
<g fill="none" stroke="#3a3c3e" stroke-width="2.5" opacity=".7"><path d="M-66 20Q0 40 66 20M-64 50Q0 70 64 50M-60 80Q0 98 60 80"/>${[-40, -20, 0, 20, 40].map(x => `<circle cx="${x}" cy="36" r="6"/><circle cx="${x}" cy="66" r="6"/>`).join('')}</g>
<ellipse cx="0" cy="0" rx="72" ry="12" fill="#c9cbcd" stroke="#55585c" stroke-width="2"/>
<path d="M72 20C120 20 126 80 66 90" fill="none" stroke="url(#nk)" stroke-width="14"/>
<path d="M-50 60c20-10 40 10 60 0s30 10 40 4l-6 30h-90z" fill="#3a0a0a" opacity=".55" filter="url(#b2)"/>${hi('M-40 10L-34 100', 4, .6)}</g>
<path d="M150 360c30-10 50 6 80 0" stroke="#3a0808" stroke-width="10" opacity=".35" fill="none" filter="url(#b3)"/>`, mk: [560, 110], ruler: [40, 420, -2], light: [.5, .45] }),

  key: () => ({ bg: 'desk', body: `<defs>${lg('kk', [[0, '#d0d2d4'], [.35, '#f4f4f4'], [.6, '#7c7f83'], [1, '#c4c6c8']], 0, 0, 0, 1)}</defs>
<g ${T(320, 240, -20)}>${S('M-160-14h250v28h-250zM80-60h40v120h-40z', 8, 10)}
<rect x="-160" y="-14" width="250" height="28" rx="6" fill="url(#kk)"/><rect x="80" y="-60" width="40" height="120" rx="8" fill="url(#kk)"/>
<path d="M-200-26L-160 0L-200 26Z" fill="#2a2c2e"/><path d="M-196-18L-168 0L-196 18Z" fill="#0a0a0a"/><rect x="-176" y="-22" width="20" height="44" rx="3" fill="url(#kk)"/>
${hi('M-150-8H80', 3, .6, 'b1')}<circle cx="100" cy="-40" r="8" fill="#0a0a0a"/></g>
<path d="M410 200c30 0 40 30 20 46" stroke="#cfa23a" stroke-width="4" fill="none"/>`, mk: [560, 110], ruler: [40, 420, -1], light: [.45, .4] }),

  cig: () => ({ bg: 'steel', body: `<defs>${rg('at', [[0, '#3a3c3e'], [.7, '#77797c'], [.9, '#c9cbcd'], [1, '#5c5e61']])}${fiberF('ash', '.9', .5, 9)}</defs>
<ellipse cx="335" cy="255" rx="190" ry="120" fill="#000" opacity=".5" filter="url(#b9)" transform="translate(8 12)"/>
<ellipse cx="330" cy="250" rx="190" ry="120" fill="url(#at)"/><ellipse cx="330" cy="250" rx="150" ry="90" fill="#2c2c2c"/>
<ellipse cx="330" cy="256" rx="130" ry="74" fill="#6a6a66" opacity=".6" filter="url(#ash)"/>
<g ${T(330, 250, -18)}><rect x="-90" y="-11" width="110" height="22" rx="4" fill="#ece8dd"/><rect x="-6" y="-11" width="80" height="22" rx="4" fill="#d8c79e"/><rect x="18" y="-11" width="8" height="22" fill="#3f8a5c"/>
<path d="M-90-11c-14 4-14 18 0 22" fill="#3a3632"/><path d="M-96-6c-10 6-8 10 0 14" fill="#111"/>${hi('M-84-6H70', 3, .5, 'b1')}
<text x="40" y="5" font-family="Arial" font-size="9" fill="#1f5a3a">NORD</text></g>
<path d="M190 200c-20-60 30-60 10-120" stroke="#ddd" stroke-width="3" opacity=".08" fill="none" filter="url(#b6)"/>`, mk: [560, 100], ruler: [40, 420, -2], light: [.5, .45] }),

  jacket: () => ({ bg: 'paper', body: `<defs>${lg('jk', [[0, '#3a3f4a'], [.5, '#252a33'], [1, '#12151a']], 0, 0, .4, 1)}${fiberF('tw', '.7 .9', .45, 4)}</defs>
${S('M60 60L520 40L560 380L80 420Z', 10, 12)}<path d="M60 60L520 40L560 380L80 420Z" fill="url(#jk)" filter="url(#tw)"/>
<path d="M330 380L560 330V380L340 420Z" fill="#cfc9bc"/><path d="M80 300C200 290 320 300 540 290" stroke="#0a0c10" stroke-width="5" opacity=".6" fill="none" filter="url(#b2)"/>
${[0, 1, 2].map(i => `<circle cx="${430 + i * 36}" cy="${320 + i * 2}" r="11" fill="#1a1612"/><circle cx="${430 + i * 36}" cy="${320 + i * 2}" r="11" fill="none" stroke="#5a5048" stroke-width="2"/>`).join('')}
<path d="M300 330c30-30 90-20 110 10s-40 40-70 34-50-20-40-44z" fill="#5a2416" opacity=".55" filter="url(#b6)"/><path d="M320 334c20-14 60-12 76 6" stroke="#3a1008" stroke-width="3" opacity=".4" fill="none" filter="url(#b2)"/>
<circle cx="360" cy="340" r="64" fill="none" stroke="#e8d23a" stroke-width="4" stroke-dasharray="10 6" opacity=".9"/>${hi('M90 80L500 62', 6, .12, 'b6')}`, mk: [560, 100], ruler: [40, 30, 1], light: [.5, .45] }),

  safe: () => ({ bg: 'wall', body: `<defs>${lg('sf', [[0, '#5d6166'], [.5, '#3a3d41'], [1, '#1d1f21']], 0, 0, 1, 1)}${rg('dl', [[0, '#d8dadc'], [.6, '#7a7d81'], [1, '#2a2c2e']], .4, .35, .6)}</defs>
${Array.from({ length: 14 }, (_, i) => `<rect x="${i * 46}" y="${i % 3 ? 30 : 40}" width="${40 - i % 4 * 4}" height="${i % 3 ? 120 : 110}" fill="${['#4a1b1f', '#2c2a35', '#3a3020', '#1f2e2a', '#5a4630'][i % 5]}"/>`).join('')}<rect y="150" width="640" height="12" fill="#2a1a10"/>
${Array.from({ length: 14 }, (_, i) => i > 3 && i < 10 ? '' : `<rect x="${i * 46}" y="${i % 2 ? 330 : 340}" width="${38 - i % 3 * 3}" height="${i % 2 ? 130 : 120}" fill="${['#2c2a35', '#4a1b1f', '#1f2e2a', '#3a3020'][i % 4]}"/>`).join('')}<rect y="460" width="640" height="20" fill="#2a1a10"/>
<rect x="190" y="180" width="270" height="270" fill="#0b0908"/>${S('M200 190h250v250h-250z', 0, 0, 'b9', .7)}
<rect x="205" y="195" width="240" height="240" rx="6" fill="url(#sf)"/><rect x="215" y="205" width="220" height="220" rx="4" fill="none" stroke="#000" stroke-width="3" opacity=".5"/>
<g ${T(325, 300)}><circle r="56" fill="#111" opacity=".5" filter="url(#b3)" transform="translate(4 6)"/><circle r="56" fill="url(#dl)"/>${Array.from({ length: 10 }, (_, i) => `<text x="0" y="-38" font-family="Arial" font-size="11" text-anchor="middle" fill="#111" transform="rotate(${i * 36})">${i}</text>`).join('')}<circle r="22" fill="#2a2c2e"/>${hi('M-40-30A50 50 0 0 1 20-50', 3, .6)}</g>
<rect x="400" y="280" width="16" height="44" rx="4" fill="#a7aaae"/>`, mk: [80, 230], ruler: false, light: [.5, .5] }),

  /* ───── «фото» осмотра места ───── */
  body: () => ({ bg: 'carpet', body: `<defs>${lg('ch', [[0, '#4a2418'], [.5, '#2c130c'], [1, '#120604']], 0, 0, 1, 1)}${lg('su', [[0, '#2a2a30'], [1, '#0c0c10']], 0, 0, 1, 1)}${fiberF('lt', '.8', .3, 3)}</defs>
<rect width="640" height="200" fill="#1b0d0d"/><rect y="0" width="640" height="200" fill="#000" opacity=".35"/>
${S('M150 140C150 80 330 70 360 90L380 380H130Z', 18, 16, 'b12', .6)}
<path d="M150 140C150 80 330 70 360 90L380 380H130Z" fill="url(#ch)" filter="url(#lt)"/><path d="M120 230C110 210 150 200 160 230L170 390H130Z" fill="#3a1a10"/><path d="M370 230C390 210 410 220 404 240L390 390H360Z" fill="#2a120a"/>
<path d="M190 210C200 150 260 140 300 160C330 175 340 220 330 300L320 380H190Z" fill="url(#su)"/>
<ellipse cx="270" cy="150" rx="34" ry="40" fill="#8d6b58" transform="rotate(28 270 150)"/><path d="M240 120C250 100 290 100 300 124C280 118 260 120 240 128Z" fill="#9a9590"/>
<path d="M320 240C360 270 380 320 380 360" stroke="url(#su)" stroke-width="26" stroke-linecap="round" fill="none"/><ellipse cx="384" cy="370" rx="14" ry="12" fill="#8d6b58"/>
<path d="M368 380l40 6 2 12-18 2-4 16-12-2 4-14-14-4z" fill="#26272a" stroke="#6a6c70" stroke-width="1.5"/>
<ellipse cx="300" cy="166" rx="10" ry="6" fill="#3a0505" opacity=".7" filter="url(#b2)"/>
<rect x="430" y="260" width="140" height="18" fill="#3a2618"/><path d="M450 278v110M550 278v110" stroke="#3a2618" stroke-width="8"/><rect x="470" y="236" width="40" height="26" fill="#c8b89a" transform="rotate(-8 490 250)"/>
<path d="M520 260v-60" stroke="#b08a50" stroke-width="4"/><path d="M496 204h52l-10-26h-32z" fill="#1f4d3a"/><ellipse cx="522" cy="230" rx="80" ry="60" fill="#ffd98a" opacity=".18" filter="url(#b12)"/>
${'' /* номерные таблички у ключевых точек */}`, mk: [420, 400], ruler: false, light: [.4, .5], extra: [[230, 420, 1], [560, 420, 2]] }),

  pen: () => ({ bg: 'desk', body: `<defs>${lg('bv', [[0, '#3c1a12'], [1, '#22100a']])}${lg('pn', [[0, '#1a1a1a'], [.4, '#4a4a4a'], [.6, '#0a0a0a'], [1, '#2a2a2a']], 0, 0, 0, 1)}</defs>
<rect x="150" y="80" width="360" height="300" rx="6" fill="url(#bv)"/><rect x="170" y="100" width="320" height="260" fill="#e8e2d2"/>
<g stroke="#7a7466" stroke-width="1.2" opacity=".6">${Array.from({ length: 11 }, (_, i) => `<path d="M190 ${130 + i * 20}h${i === 10 ? 160 : 280}"/>`).join('')}</g>
<text x="190" y="124" font-family="Georgia, serif" font-style="italic" font-size="15" fill="#1c1c3a">Завещание. Черновик</text>
<g ${T(110, 250, -70)}>${S('M-8-90h16v180h-16z', 6, 8, 'b3')}<rect x="-8" y="-90" width="16" height="150" rx="6" fill="url(#pn)"/><path d="M-6 60L0 96L6 60Z" fill="#d4af37"/><rect x="-9" y="-60" width="18" height="6" fill="#d4af37"/></g>
<ellipse cx="96" cy="300" rx="14" ry="9" fill="#101040" opacity=".75" filter="url(#b1)"/><ellipse cx="80" cy="316" rx="6" ry="4" fill="#101040" opacity=".6"/>
<g ${T(560, 160)}><ellipse cx="0" cy="40" rx="40" ry="14" fill="#000" opacity=".5" filter="url(#b6)"/><rect x="-26" y="-10" width="52" height="50" rx="8" fill="#14141c"/><ellipse cx="0" cy="-10" rx="26" ry="8" fill="#2a2a3a"/>${hi('M-20 0V34', 3, .4)}</g>`, mk: [570, 380], ruler: [180, 420, -1], light: [.5, .45] }),

  win: () => ({ bg: 'wall', body: `<defs>${lg('ng', [[0, '#1a2a3e'], [1, '#05080e']])}${rg('mn', [[0, '#e8e4cc', .6], [1, '#e8e4cc', 0]])}</defs>
<rect x="150" y="30" width="340" height="360" fill="#2a1418"/><rect x="166" y="46" width="308" height="328" fill="url(#ng)"/><circle cx="410" cy="110" r="60" fill="url(#mn)"/>
<g fill="#b8c8d8" opacity=".45">${Array.from({ length: 60 }, (_, i) => `<ellipse cx="${170 + (i * 53) % 300}" cy="${50 + (i * 97) % 320}" rx="${1.5 + i % 3}" ry="${2.5 + i % 4}"/>`).join('')}</g>
<g stroke="#b8c8d8" stroke-width="1.5" opacity=".3">${Array.from({ length: 14 }, (_, i) => `<path d="M${180 + i * 21} ${60 + (i * 37) % 120}q-3 40 2 ${60 + i % 5 * 10}"/>`).join('')}</g>
<path d="M320 46v328M166 210h308" stroke="#2a1418" stroke-width="12"/><rect x="306" y="196" width="28" height="28" rx="3" fill="#a88a4a"/><rect x="312" y="178" width="8" height="30" rx="3" fill="#d4b26a"/>
<rect x="120" y="390" width="400" height="30" fill="#3b2618"/><rect x="120" y="390" width="400" height="6" fill="#5a3a24"/>${hi('M130 392H510', 2, .3, 'b1')}
<path d="M120 30C140 100 140 300 120 390H90V30Z" fill="#4e1520"/><path d="M520 30C500 100 500 300 520 390H550V30Z" fill="#4e1520"/>`, mk: [80, 440], ruler: [300, 440, 0], light: [.5, .45] }),

  stairs: () => ({ bg: 'wall', body: `<defs>${lg('stp', [[0, '#5a3a24'], [1, '#2e1c10']])}${lg('dr', [[0, '#000', .9], [1, '#000', 0]], 0, 0, 0, 1)}</defs>
<path d="M120 480L250 60H390L520 480Z" fill="#1d120b"/>
${Array.from({ length: 10 }, (_, i) => { const y = 470 - i * 42, w = 400 - i * 25, x = 320 - w / 2; return `<rect x="${x}" y="${y - 14}" width="${w}" height="14" fill="url(#stp)"/><rect x="${x}" y="${y - 14}" width="${w}" height="3" fill="#8a6a46" opacity=".8"/><rect x="${x}" y="${y}" width="${w}" height="${28}" fill="#160d07"/>`; }).join('')}
<rect x="0" y="0" width="640" height="200" fill="url(#dr)"/><path d="M120 480L250 60" stroke="#6b4a2a" stroke-width="8"/><path d="M520 480L390 60" stroke="#3a2416" stroke-width="10"/>
<rect x="520" y="40" width="120" height="440" fill="#2a1a12"/><path d="M520 40L470 60V480H520Z" fill="#3a2618"/><circle cx="500" cy="270" r="6" fill="#b08a50"/>
<path d="M330 460c10-2 18 2 18 10M300 418c10-2 16 2 16 8" stroke="#d8c8a8" stroke-width="2" opacity=".18" fill="none"/>`, mk: [180, 430], ruler: false, light: [.5, .55] }),

  door: () => ({ bg: 'wall', body: `<defs>${lg('dp', [[0, '#7a5a3a'], [.5, '#a07a50'], [1, '#5a3e24']], 0, 0, 1, 0)}${lg('mt', [[0, '#d8dadc'], [.5, '#8a8d91'], [1, '#c4c6c8']], 0, 0, 1, 1)}</defs>
<rect x="0" y="0" width="420" height="480" fill="url(#dp)"/><rect x="420" y="0" width="30" height="480" fill="#c0c3c6"/><rect x="450" y="0" width="190" height="480" fill="#2a2d30"/>
<g stroke="#4a3018" stroke-width="1.5" opacity=".4">${Array.from({ length: 12 }, (_, i) => `<path d="M0 ${20 + i * 40}q200 ${i % 2 ? 6 : -6} 420 0"/>`).join('')}</g>
<rect x="300" y="160" width="100" height="200" rx="8" fill="url(#mt)"/>${S('M300 160h100v200h-100z', 6, 8, 'b6', .4)}
<g ${T(350, 210)}><circle r="20" fill="#1a1a1c"/><path d="M0-10L9 6H-9Z" fill="#000"/><path d="M0-7L6 4H-6Z" fill="#3a3a3c"/></g>
<rect x="320" y="270" width="60" height="22" rx="4" fill="#9a9da1"/><rect x="326" y="275" width="30" height="12" rx="3" fill="#5a5d61"/><text x="350" y="320" font-family="Arial" font-size="12" text-anchor="middle" fill="#333">ЗАЩЁЛКА</text>
<rect x="420" y="250" width="22" height="18" fill="#6a6d71"/>${hi('M310 170V350', 3, .45)}
<text x="210" y="80" font-family="Arial Black, Arial" font-size="60" fill="#e8d8b0" opacity=".85">7</text>`, mk: [120, 410], ruler: [140, 300, -90], light: [.55, .45] }),

  cam: (s, R) => ({ bg: 'wall', body: `<defs>${rg('pl', [[0, '#ffcf7a', .55], [1, '#ffcf7a', 0]])}</defs>
<rect width="640" height="480" fill="#24140e"/><circle cx="160" cy="80" r="140" fill="url(#pl)"/><circle cx="520" cy="60" r="110" fill="url(#pl)"/>
${Array.from({ length: 5 }, (_, i) => { const x = 90 + i * 115 + (R() - .5) * 20, h = 240 + R() * 50, c = ['#2a1a20', '#1d2230', '#2c2620', '#301418', '#1a2420'][i]; return `<g ${T(x, 480 - h)}><ellipse cx="0" cy="30" rx="28" ry="34" fill="#b08a74"/><ellipse cx="0" cy="22" rx="30" ry="26" fill="${['#151515', '#3a2a1a', '#5b3a22', '#8f8f8f', '#2a1a12'][i]}" opacity=".95"/><path d="M-60 ${h}C-60 120-40 70 0 70S60 120 60 ${h}Z" fill="${c}"/><rect x="${i % 2 ? 30 : -46}" y="90" width="14" height="40" rx="4" fill="#e8e0c8" opacity=".55"/></g>`; }).join('')}
<rect width="640" height="480" fill="#fff" opacity=".06"/>`, mk: false, ruler: false, light: [.5, .4] }),

  /* ───── новые улики ───── */
  statue: () => ({ bg: 'carpet', body: `<defs>${lg('br', [[0, '#3a2a10'], [.3, '#c9a24a'], [.5, '#f0d68a'], [.75, '#8a6420'], [1, '#2a1c08']], 0, 0, 1, 0)}</defs>
<g ${T(330, 250, 76)}>${S('M-60 120h120v40h-120zM-30-140C-10-180 40-170 40-130L30 120H-30Z', 12, 14, 'b9', .55)}
<rect x="-62" y="120" width="124" height="44" rx="4" fill="#1a1410"/><rect x="-40" y="132" width="80" height="18" fill="#c9a24a"/><text x="0" y="146" font-family="Arial" font-size="11" text-anchor="middle" fill="#2a1a08">ГРИФОН</text>
<path d="M-26 120C-34 60-40 10-26-40C-40-60-60-70-70-100C-40-90-20-80-10-60C-6-100 0-130 20-150C40-170 60-150 46-126C36-110 30-90 34-60C60-60 80-40 70-10C50 0 40 30 30 120Z" fill="url(#br)"/>
<path d="M20-150l14-20 6 22z" fill="url(#br)"/>${hi('M-14 110C-20 40-20-20-6-60M24-140C40-150 50-140 40-124', 4, .6)}</g>
<path d="M150 380c20-16 50-14 70 0" stroke="#2a0404" stroke-width="12" opacity=".45" fill="none" filter="url(#b3)"/>`, mk: [560, 110], ruler: [40, 420, -2], light: [.5, .45] }),

  card: () => ({ bg: 'cloth', body: `<defs>${lg('cd', [[0, '#1d3a5a'], [.6, '#0d1e33'], [1, '#08111e']], 0, 0, 1, 1)}${lg('gd', [[0, '#e8cf8a'], [.5, '#b08a30'], [1, '#f4e2a6']], 0, 0, 1, 0)}</defs>
<g ${T(320, 240, -14)}>${S('M-160-100h320v200h-320z', 10, 14, 'b6', .55)}<rect x="-160" y="-100" width="320" height="200" rx="14" fill="url(#cd)"/>
<path d="M-160 40C-60 0 60 80 160 30V86C160 94 154 100 146 100H-146C-154 100-160 94-160 86Z" fill="#fff" opacity=".05"/>
<text x="-130" y="-48" font-family="Georgia, serif" font-size="30" fill="url(#gd)" letter-spacing="4">AURORA</text><text x="-128" y="-24" font-family="Arial" font-size="11" fill="#c9b27a" letter-spacing="3">ОТЕЛЬ · САНКТ-ПЕТЕРБУРГ</text>
<path d="M90-70a24 24 0 1 1 0.1 0" fill="none" stroke="url(#gd)" stroke-width="3"/><path d="M90-82v24M78-70h24" stroke="url(#gd)" stroke-width="2"/>
<rect x="-130" y="30" width="60" height="44" rx="6" fill="url(#gd)"/><path d="M-130 44h60M-130 60h60M-100 30v44" stroke="#8a6a20" stroke-width="1.5"/>
<text x="140" y="80" font-family="Courier New, monospace" font-size="15" fill="#e8e0c8" text-anchor="end">№ 512 · 2</text>${hi('M-150-90L150-90', 3, .35, 'b1')}</g>`, mk: [560, 110], ruler: [40, 420, -1], light: [.45, .4] }),

  env: () => ({ bg: 'steel', body: `<defs>${lg('en', [[0, '#efe8d6'], [1, '#cfc5ad']], 0, 0, 1, 1)}${lg('bn', [[0, '#d97a3a'], [.5, '#c4602a'], [1, '#e08a4a']], 0, 0, 1, 0)}</defs>
${[0, 1, 2, 3].map(i => `<g ${T(360 + i * 14, 200 - i * 10, -18 + i * 9)}>${S('M-120-56h240v112h-240z', 4, 6, 'b3', .4)}<rect x="-120" y="-56" width="240" height="112" fill="url(#bn)"/><rect x="-110" y="-46" width="220" height="92" fill="none" stroke="#8a3a12" stroke-width="2"/><text x="80" y="30" font-family="Georgia, serif" font-size="30" fill="#6a2408" text-anchor="middle">5000</text><circle cx="-60" cy="0" r="26" fill="#a0481c" opacity=".6"/></g>`).join('')}
<g ${T(260, 300, 6)}>${S('M-180-100h360v200h-360z', 10, 14, 'b6', .5)}<rect x="-180" y="-100" width="360" height="200" fill="url(#en)"/><path d="M-180-100L0 10L180-100" fill="none" stroke="#a89c80" stroke-width="3"/>
<text x="-150" y="60" font-family="Georgia, serif" font-style="italic" font-size="26" fill="#7a1420">Грифон Фильм</text><text x="-150" y="80" font-family="Arial" font-size="10" fill="#555" letter-spacing="2">КИНОКОМПАНИЯ · МОСКВА</text></g>`, mk: [560, 90], ruler: [330, 430, -1], light: [.5, .45] }),

  bottle: () => ({ bg: 'desk', body: `<defs>${lg('bt', [[0, '#3a1a06', .9], [.25, '#9a4a10', .85], [.4, '#d88a30', .7], [.7, '#6a2a06', .9], [1, '#1a0802', .95]], 0, 0, 1, 0)}${lg('sn', [[0, '#e8eef2', .25], [.2, '#ffffff', .6], [.5, '#ffffff', .05], [.85, '#ffffff', .4], [1, '#e8eef2', .2]], 0, 0, 1, 0)}${fiberF('pw', '1.2', .55, 3)}</defs>
<g ${T(220, 240)}>${S('M-60-180h120v330h-120z', 10, 10, 'b9', .5)}<path d="M-14-220h28v60C14-150 60-130 60-90V140C60 156-60 156-60 140V-90C-60-130-14-150-14-160Z" fill="url(#bt)"/>
<rect x="-18" y="-236" width="36" height="22" rx="4" fill="#2a1406"/><rect x="-40" y="-30" width="80" height="100" fill="#e8dcc0"/><text x="0" y="0" font-family="Georgia, serif" font-size="14" text-anchor="middle" fill="#5a1a08">ХО</text><text x="0" y="24" font-family="Georgia, serif" font-size="10" text-anchor="middle" fill="#3a2a1a">КОНЬЯК</text>${hi('M-44-80V130', 6, .5)}</g>
<g ${T(450, 270)}>${S('M-70-60C-80 40 80 40 70-60z', 8, 10)}<path d="M-70-60C-90 40-20 70 0 70S90 40 70-60Z" fill="url(#sn)"/><path d="M-64-10C-60 40-20 60 0 60S60 40 64-10Z" fill="#8a4a14" opacity=".55"/>
<rect x="-5" y="66" width="10" height="70" fill="url(#sn)"/><ellipse cx="0" cy="140" rx="54" ry="10" fill="url(#sn)"/><ellipse cx="0" cy="-60" rx="70" ry="14" fill="none" stroke="#fff" stroke-width="2" opacity=".6"/>
<g fill="#2a2a2a" opacity=".55" filter="url(#b05)">${[0, 1, 2, 3, 4, 5, 6].map(i => `<ellipse cx="${-30 + i * 3}" cy="${-20 + i * 4}" rx="${18 - i * 2}" ry="${22 - i * 2.5}" fill="none" stroke="#2a2a2a" stroke-width="1.3"/>`).join('')}</g>
<ellipse cx="-26" cy="-2" rx="22" ry="28" fill="#555" opacity=".25" filter="url(#pw)"/>${hi('M-56-40C-56 10-40 40-20 52', 4, .6)}</g>`, mk: [570, 110], ruler: [40, 430, -1], light: [.45, .4] }),

  vial: () => ({ bg: 'steel', body: `<defs>${lg('vl', [[0, '#2a1404', .9], [.3, '#7a3a0a', .8], [.5, '#c06a20', .6], [.8, '#4a2006', .9], [1, '#1a0a02']], 0, 0, 1, 0)}</defs>
<g ${T(330, 240, -62)}>${S('M-40-120h80v240h-80z', 10, 12, 'b6', .5)}<rect x="-40" y="-70" width="80" height="190" rx="12" fill="url(#vl)"/><rect x="-26" y="-110" width="52" height="44" rx="4" fill="#111"/><rect x="-28" y="-80" width="56" height="12" fill="#222"/>
<rect x="-34" y="-30" width="68" height="110" fill="#f2efe6"/><path d="M-34-30h68v18h-68z" fill="#c4202a"/><text x="0" y="-17" font-family="Arial Black, Arial" font-size="10" text-anchor="middle" fill="#fff">ЯД</text>
<g font-family="Arial" font-size="8" fill="#222" text-anchor="middle"><text x="0" y="4">РЕАКТИВ</text><text x="0" y="16">для золочения</text><text x="0" y="40">Обращаться</text><text x="0" y="50">с осторожностью</text></g>${hi('M-30-60V110', 5, .45)}</g>
<path d="M440 330c10 4 20 4 30 0" stroke="#fff" stroke-width="2" opacity=".25" fill="none"/>`, mk: [560, 110], ruler: [40, 420, -2], light: [.5, .45] }),

  paint: () => ({ bg: 'wall', body: `<defs>${lg('fr', [[0, '#e8c870'], [.3, '#9a7224'], [.6, '#f2dc94'], [1, '#6a4a14']], 0, 0, 1, 1)}${lg('sky', [[0, '#e8a060'], [.5, '#c47a50'], [1, '#6a5a70']])}${lg('rv', [[0, '#7a6a6a'], [1, '#2a2a3a']])}${fiberF('cv', '.9 .9', .3, 2)}</defs>
<path d="M270 420L220 480M370 420L420 480M320 420V480" stroke="#3a2416" stroke-width="12"/>
${S('M110 40h420v380h-420z', 14, 16, 'b9', .6)}<rect x="110" y="40" width="420" height="380" fill="url(#fr)"/><rect x="134" y="64" width="372" height="332" fill="#3a2a14"/>
<g filter="url(#cv)"><rect x="140" y="70" width="360" height="320" fill="url(#sky)"/><circle cx="380" cy="230" r="34" fill="#f4d090" opacity=".9"/>
<path d="M140 250Q240 230 320 246T500 240V390H140Z" fill="url(#rv)"/><path d="M140 240Q200 210 260 236T360 230L380 250H140Z" fill="#2a2a24"/>
<path d="M260 300l40-6 10 10h-56z" fill="#1a1414"/><path d="M290 296v-44l18 40z" fill="#e8dcc0" opacity=".85"/><path d="M200 330h240M220 352h200" stroke="#f4c080" stroke-width="2" opacity=".4"/></g>
${hi('M120 50H520', 4, .45, 'b1')}<rect x="270" y="404" width="100" height="14" fill="#c9a24a"/><text x="320" y="415" font-family="Georgia, serif" font-size="9" text-anchor="middle" fill="#2a1a08">С. КРЫЛОВ · 1893</text>`, mk: [570, 430], ruler: false, light: [.5, .4] }),

  phone: (s) => {
    const P = [[-1, -1], [0, -1], [1, -1], [-1, 0], [0, 0], [1, 0], [-1, 1], [0, 1], [1, 1]];
    const pat = (s.pat || [1, 2, 3, 5, 7, 8, 9]).map(n => P[n - 1]).map(([x, y]) => `${x * 62} ${y * 62 + 40}`);
    return { bg: 'cloth', body: `<defs>${lg('ph', [[0, '#1c1e22'], [1, '#050607']], 0, 0, 1, 1)}${lg('gl2', [[0, '#ffffff', 0], [.45, '#ffffff', .06], [.5, '#ffffff', .16], [.55, '#ffffff', .05], [1, '#ffffff', 0]], 0, 0, 1, 1)}</defs>
<g ${T(320, 240, -8)}>${S('M-110-210h220v420h-220z', 12, 14, 'b9', .6)}<rect x="-112" y="-212" width="224" height="424" rx="30" fill="#3a3d42"/><rect x="-106" y="-206" width="212" height="412" rx="26" fill="url(#ph)"/>
<rect x="-26" y="-196" width="52" height="10" rx="5" fill="#0a0a0a"/>
<path d="M${pat.join('L')}" fill="none" stroke="#c8c4b8" stroke-width="16" stroke-linecap="round" stroke-linejoin="round" opacity=".16" filter="url(#b2)"/>
<path d="M${pat.join('L')}" fill="none" stroke="#e8e4d8" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" opacity=".1" filter="url(#b1)"/>
<g fill="#d8d4c8" opacity=".1" filter="url(#b3)"><ellipse cx="-40" cy="160" rx="24" ry="30"/><ellipse cx="50" cy="-120" rx="18" ry="22"/><ellipse cx="10" cy="150" rx="16" ry="20"/></g>
<rect x="-106" y="-206" width="212" height="412" rx="26" fill="url(#gl2)"/>${hi('M-96-190L-60-200', 4, .4)}</g>`, mk: [560, 110], ruler: [40, 420, -2], light: [.35, .3] };
  },

  rail: () => ({ bg: 'concrete', body: `<defs>${lg('rl', [[0, '#2a2c2e'], [.5, '#55585c'], [1, '#1a1b1c']], 0, 0, 0, 1)}${lg('ct', [[0, '#1a2438'], [1, '#0a0e18']])}</defs>
<rect width="640" height="200" fill="url(#ct)"/><g fill="#e0c070" opacity=".6">${Array.from({ length: 30 }, (_, i) => `<rect x="${(i * 71) % 640}" y="${60 + (i * 37) % 120}" width="5" height="7"/>`).join('')}</g>
<rect x="0" y="180" width="640" height="16" fill="url(#rl)"/>${Array.from({ length: 16 }, (_, i) => `<rect x="${10 + i * 40}" y="196" width="8" height="200" fill="url(#rl)"/>`).join('')}<rect x="0" y="390" width="640" height="10" fill="url(#rl)"/>
<path d="M280 182l40-2 8 6-46 4z" fill="#d8d0c0" opacity=".55"/><path d="M300 180l-6 14M314 180l-4 16" stroke="#e8e0d0" stroke-width="2" opacity=".5"/>
<g ${T(470, 420)}><path d="M-40 0L-30 50H30L40 0Z" fill="#9a4a2a"/><path d="M-40 0h80" stroke="#6a2a14" stroke-width="6"/><path d="M-60 52l20-10 18 14-30 6z" fill="#9a4a2a"/><ellipse cx="0" cy="60" rx="60" ry="10" fill="#3a2a1a" opacity=".6"/><path d="M-10 0c-10-40 20-50 0-90M10 0c14-30-6-40 10-70" stroke="#2a4a2a" stroke-width="5" fill="none"/></g>`, mk: [120, 440], ruler: [220, 440, -1], light: [.5, .45] }),

  coat: () => ({ bg: 'paper', body: `<defs>${lg('co', [[0, '#6a6c70'], [.5, '#4a4c50'], [1, '#2a2c30']], 0, 0, .5, 1)}${fiberF('wl', '.8', .45, 8)}</defs>
${S('M190 40L320 80L450 40L540 120L500 440H140L100 120Z', 10, 12, 'b9', .45)}<path d="M190 40L320 80L450 40L540 120L500 440H140L100 120Z" fill="url(#co)" filter="url(#wl)"/>
<path d="M320 80V440M190 40L250 200L320 120M450 40L390 200L320 120" stroke="#1a1c20" stroke-width="5" fill="none" opacity=".7"/>${[0, 1, 2].map(i => `<circle cx="340" cy="${220 + i * 70}" r="10" fill="#1a1a1a"/>`).join('')}
<path d="M160 300h80M400 300h80" stroke="#1a1c20" stroke-width="4"/><g fill="#c8b070" opacity=".9"><circle cx="210" cy="250" r="1.5"/><circle cx="216" cy="256" r="1.2"/><circle cx="205" cy="262" r="1.4"/></g><circle cx="210" cy="256" r="24" fill="none" stroke="#e8d23a" stroke-width="3" stroke-dasharray="8 5"/>`, mk: [570, 420], ruler: [40, 430, -1], light: [.5, .45] }),

  laptop: () => ({ bg: 'desk', body: `<defs>${lg('lp2', [[0, '#9a9da1'], [1, '#4a4d51']], 0, 0, 0, 1)}</defs>
${S('M120 100h400v260h-400z', 10, 14, 'b9', .5)}<rect x="140" y="80" width="360" height="230" rx="10" fill="#1a1c1e"/><rect x="152" y="92" width="336" height="206" fill="#0d1520"/>
<g font-family="Courier New, monospace" font-size="11" fill="#7fb0d0" opacity=".8">${Array.from({ length: 10 }, (_, i) => `<text x="164" y="${116 + i * 18}">${'█'.repeat(4 + (i * 7) % 18)}</text>`).join('')}</g>
<path d="M100 330L140 310H500L540 330Z" fill="url(#lp2)"/><rect x="100" y="330" width="440" height="10" fill="#3a3d41"/>`, mk: [570, 110], ruler: [40, 420, -1], light: [.5, .4] }),

  earring: () => ({ bg: 'carpet', body: `<defs>${lg('au', [[0, '#7a5414'], [.35, '#f4dc94'], [.6, '#b88a2c'], [1, '#5a3c0c']], 0, 0, 1, 1)}${rg('gr', [[0, '#ff6a6a'], [.35, '#b0101c'], [.8, '#5a0208'], [1, '#2a0004']], .38, .32, .6)}</defs>
<g ${T(330, 230, 18)}>${S('M-40-90h80v200h-80z', 8, 10, 'b6', .5)}
<path d="M0-96C-22-96-24-62 0-62" fill="none" stroke="url(#au)" stroke-width="6" stroke-linecap="round"/><path d="M0-62l10 20" stroke="#8a6420" stroke-width="3"/>
<circle cx="0" cy="-46" r="9" fill="url(#au)"/><path d="M-30-30h60l-8 70h-44z" fill="url(#au)"/><ellipse cx="0" cy="40" rx="40" ry="52" fill="url(#au)"/>
<ellipse cx="0" cy="40" rx="30" ry="40" fill="url(#gr)"/><path d="M-14 16l14-14 14 14-14 30z" fill="#fff" opacity=".18"/>${hi('M-18 10C-22 30-18 52-8 66', 3, .7, 'b1')}<circle cx="-10" cy="20" r="4" fill="#fff" opacity=".85" filter="url(#b1)"/></g>
<g ${T(220, 330, -30)}><rect x="-4" y="-16" width="8" height="32" rx="3" fill="url(#au)"/><circle cx="0" cy="-18" r="6" fill="url(#au)"/></g>`, mk: [560, 110], ruler: [40, 420, -2], light: [.5, .42] }),

  shot: () => ({ bg: 'desk', body: `<defs>${lg('scr', [[0, '#f6f7f9'], [1, '#e8eaee']])}</defs>
<g ${T(320, 240, -4)}>${S('M-120-220h240v440h-240z', 12, 14, 'b9', .6)}<rect x="-122" y="-222" width="244" height="444" rx="28" fill="#202226"/><rect x="-112" y="-212" width="224" height="424" rx="22" fill="url(#scr)"/>
<rect x="-112" y="-212" width="224" height="58" rx="22" fill="#1f8a4c"/><rect x="-112" y="-170" width="224" height="16" fill="#1f8a4c"/><text x="0" y="-170" font-family="Arial" font-size="15" font-weight="bold" text-anchor="middle" fill="#fff">Выписка по счёту</text>
<g font-family="Arial" fill="#222"><text x="-96" y="-126" font-size="11" fill="#777">12 мая · 14:06</text><text x="-96" y="-102" font-size="13" font-weight="bold">ООО «Здравница-Фарм»</text><text x="-96" y="-84" font-size="11" fill="#777">Отправитель</text>
<text x="-96" y="-50" font-size="13" font-weight="bold">Гордин Илья Викторович</text><text x="-96" y="-32" font-size="11" fill="#777">Получатель</text>
<text x="-96" y="14" font-size="26" font-weight="bold" fill="#111">2 000 000 ₽</text><text x="-96" y="40" font-size="11" fill="#777">Назначение платежа:</text><text x="-96" y="58" font-size="12">консультационные услуги</text>
<rect x="-96" y="90" width="192" height="40" rx="8" fill="#1f8a4c" opacity=".12"/><text x="0" y="115" font-size="13" text-anchor="middle" fill="#1f8a4c" font-weight="bold">Исполнено</text></g>
<rect x="-112" y="-212" width="224" height="424" rx="22" fill="url(#gloss)" opacity=".6"/>${hi('M-100-200L-60-208', 4, .35)}</g>`, mk: false, ruler: false, light: [.45, .35] }),

  boxes: (s, R) => ({ bg: 'wall', body: `<defs>${lg('bx', [[0, '#f2f0ea'], [1, '#c8c4ba']], 0, 0, 1, 1)}${lg('sh', [[0, '#8a8a88'], [1, '#4a4a48']])}</defs>
<rect x="0" y="0" width="640" height="480" fill="#3a3e3a" opacity=".6"/>${[150, 330].map(y => `<rect x="0" y="${y}" width="640" height="14" fill="url(#sh)"/>`).join('')}
${[0, 1].map(row => Array.from({ length: 5 }, (_, i) => { const x = 30 + i * 122 + (R() - .5) * 8, y = row ? 214 : 34, r = (R() - .5) * 3; return `<g ${T(x, y, r)}>${S('M0 0h108v116h-108z', 4, 4, 'b3', .5)}<rect width="108" height="116" fill="url(#bx)"/><rect y="0" width="108" height="26" fill="#2a6a9a"/>
<text x="54" y="18" font-family="Arial" font-size="11" font-weight="bold" fill="#fff" text-anchor="middle">КАРДИОМИН</text><text x="54" y="46" font-family="Arial" font-size="9" fill="#333" text-anchor="middle">таблетки 50 мг</text><text x="54" y="58" font-family="Arial" font-size="8" fill="#555" text-anchor="middle">№ 30</text>
<text x="12" y="98" font-family="Courier New" font-size="9" fill="#555">ГОДЕН ДО 03.2022</text><rect x="8" y="86" width="92" height="16" fill="#f4f2ea"/><rect x="8" y="86" width="92" height="16" fill="none" stroke="#bbb" stroke-width=".8"/><text x="12" y="98" font-family="Courier New" font-size="9" fill="#111">ГОДЕН ДО 03.2027</text>
<path d="M8 102h${30 + R() * 30}" stroke="#555" stroke-width=".8" opacity=".5"/></g>`; }).join('')).join('')}
<g ${T(452, 306, 0)}><circle cx="0" cy="0" r="58" fill="none" stroke="#e8d23a" stroke-width="4" stroke-dasharray="10 6"/></g>`, mk: false, ruler: false, light: [.5, .4] })
};
OBJ.glove2 = s => OBJ.glove({ ...s, left: 1 });

export const LIST = Object.keys(OBJ);

function evidence(spec) {
  const R = rng(hnum(spec.s || spec.o));
  const D = OBJ[spec.o] || (sp => OBJ.bag({ ...sp, ic: sp.o }, R));
  const d = D(spec, R);
  const sf = SURF[d.bg] || SURF.paper, [lx, ly] = d.light || [.5, .45];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="480" viewBox="0 0 640 480">
<defs>${blurF('b05', .5)}${blurF('b1', 1)}${blurF('b2', 2)}${blurF('b3', 3)}${blurF('b6', 6)}${blurF('b9', 9)}${blurF('b12', 12)}
<filter id="soft" x="0" y="0" width="100%" height="100%"><feGaussianBlur stdDeviation=".65"/></filter>
${texF('surf', { ...sf, seed: 1 + Math.floor(R() * 50) })}
${lg('gloss', [[0, '#fff', .12], [.4, '#fff', 0], [1, '#000', .2]], 0, 0, 1, 1)}
<radialGradient id="flash" cx="${lx}" cy="${ly}" r=".78"><stop offset="0" stop-color="#fff8e8" stop-opacity=".2"/><stop offset=".42" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".55"/></radialGradient></defs>
<g filter="url(#soft)"><rect width="640" height="480" fill="#888" filter="url(#surf)"/>${sf.x()}
${d.body}
${d.ruler ? ruler(...d.ruler) : ''}${spec.n && d.mk ? marker(d.mk[0], d.mk[1], spec.n) : ''}${(d.extra || []).map(([x, y, k]) => marker(x, y, k)).join('')}</g>
<rect width="640" height="480" fill="url(#flash)"/></svg>`;
  return { svg, w: 640, h: 480, dev: { sat: .6, grain: 13, vig: .5, dust: 8, date: spec.d, cx: lx, cy: ly } };
}
register('ev', evidence);

/* ───── сцены осмотра — та же проявка, что у фото ───── */
register('scene', spec => {
  const raw = SCENES[spec.id] || '';
  const inner = raw.replace(/^<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="450" viewBox="0 0 800 450">
<defs>${blurF('sc', .9)}${texF('grit', { f: '.9', oct: 2, c1: '#000000', c2: '#ffffff', bump: 0, seed: 4 })}
<radialGradient id="lamp" cx=".5" cy=".55" r=".75"><stop offset="0" stop-color="#ffe2a8" stop-opacity=".12"/><stop offset=".5" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".55"/></radialGradient></defs>
<g filter="url(#sc)">${inner}</g><rect width="800" height="450" fill="#777" filter="url(#grit)" opacity=".07"/><rect width="800" height="450" fill="url(#lamp)"/></svg>`;
  return { svg, w: 800, h: 450, dev: { sat: .7, grain: 12, vig: .45, dust: 10, con: 1.08 } };
});
