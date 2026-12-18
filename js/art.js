// Графика: портреты подозреваемых, иконки улик, сцены осмотра, афиша меню.

import { facePhoto } from './photo.js';

const IC = {
  doc: '<path d="M18 8h20l10 10v38H18z"/><path d="M38 8v10h10M24 28h18M24 36h18M24 44h10"/>',
  map: '<path d="M8 14l16-6 16 6 16-6v42l-16 6-16-6-16 6z"/><path d="M24 8v42M40 14v42"/>',
  list: '<rect x="14" y="8" width="36" height="48" rx="2"/><path d="M22 20h20M22 28h20M22 36h20M22 44h12"/>',
  eye: '<path d="M6 32s10-14 26-14 26 14 26 14-10 14-26 14S6 32 6 32z"/><circle cx="32" cy="32" r="6"/>',
  body: '<circle cx="22" cy="20" r="7"/><path d="M14 54c0-14 4-24 14-26l14 6 10-4M28 28l-4 26M44 30l6 22"/>',
  pen: '<path d="M12 52l6-16 26-26 10 10-26 26z"/><path d="M38 16l10 10M18 36l10 10"/>',
  burnt: '<path d="M16 8h24l8 10v38H16z"/><path d="M16 40c6-4 8 4 14-2s10 2 18-4M22 22h16M22 28h12"/>',
  rcpt: '<path d="M18 6h28v50l-5-4-4 4-5-4-4 4-5-4-5 4z"/><path d="M24 16h16M24 24h16M24 32h10"/>',
  win: '<rect x="12" y="8" width="40" height="48"/><path d="M32 8v48M12 32h40M18 14l-4 8M24 14l-6 12"/>',
  safe: '<rect x="10" y="10" width="44" height="44" rx="3"/><circle cx="32" cy="32" r="9"/><path d="M32 23v4M32 37v4M23 32h4M37 32h4M14 54v4M50 54v4"/>',
  glove: '<path d="M22 58V30l-4-14a3 3 0 0 1 6-2l4 12V8a3 3 0 0 1 6 0v18V6a3 3 0 0 1 6 0v20-16a3 3 0 0 1 6 0v28c0 10-4 20-10 20z"/>',
  stairs: '<path d="M8 56h12V44h12V32h12V20h12V8"/><path d="M8 56V44M20 44V32M32 32V20M44 20V8"/>',
  shoe: '<path d="M6 44h20l10-12 6 2 16 10v8H6z"/><path d="M6 52v-8M38 36l4 6"/>',
  mail: '<rect x="8" y="14" width="48" height="36" rx="2"/><path d="M8 16l24 18 24-18"/>',
  note: '<path d="M14 14h36v26L40 50H14z"/><path d="M40 50V40h10M20 24h22M20 32h14"/>',
  lab: '<path d="M24 8h16M28 8v16L14 52a4 4 0 0 0 4 6h28a4 4 0 0 0 4-6L36 24V8"/><path d="M20 42h24"/>',
  phone: '<rect x="20" y="6" width="24" height="52" rx="4"/><path d="M28 50h8M26 12h12"/>',
  cam: '<rect x="8" y="20" width="36" height="24" rx="3"/><path d="M44 28l12-6v20l-12-6M16 14l6 6"/><circle cx="20" cy="32" r="4"/>',
  pill: '<rect x="12" y="24" width="40" height="16" rx="8" transform="rotate(-30 32 32)"/><path d="M26 22l12 20"/>',
  folder: '<path d="M8 16h18l4 6h26v30H8z"/><path d="M8 26h48"/>',
  cup: '<path d="M14 22h30v18a12 12 0 0 1-12 12h-6a12 12 0 0 1-12-12z"/><path d="M44 26h4a6 6 0 0 1 0 12h-4M22 8c-3 4 3 6 0 10M32 8c-3 4 3 6 0 10"/>',
  log: '<rect x="14" y="8" width="36" height="48" rx="2"/><path d="M20 8v48M26 20h18M26 28h18M26 36h12"/>',
  tape: '<rect x="8" y="16" width="48" height="32" rx="3"/><circle cx="22" cy="31" r="5"/><circle cx="42" cy="31" r="5"/><path d="M16 48l4-7h24l4 7"/>',
  mach: '<rect x="16" y="6" width="32" height="52" rx="3"/><rect x="22" y="12" width="20" height="10"/><path d="M26 42h12v10H26z"/><circle cx="32" cy="31" r="2.5"/>',
  smoke: '<path d="M8 46h40v8H8zM52 46v8M58 46v8"/><path d="M48 40c0-6-6-6-6-12s6-6 6-12"/>',
  gate: '<path d="M10 56V20h12v36M42 56V20h12v36M22 30h20"/><circle cx="16" cy="14" r="3"/>',
  usb: '<rect x="20" y="22" width="24" height="36" rx="3"/><path d="M24 22V8h16v14M28 13h2M34 13h2"/>',
  bag: '<path d="M12 24h40l-4 30H16z"/><path d="M24 24v-6a8 8 0 0 1 16 0v6"/>',
  wave: '<path d="M6 32h6l4-14 6 28 6-20 6 12 6-18 6 24 4-12h8"/>',
  clock: '<circle cx="32" cy="34" r="20"/><path d="M32 22v12l8 6M24 10h16M18 26l8 6-4 8"/>',
  door: '<rect x="16" y="6" width="32" height="52"/><circle cx="40" cy="33" r="2.5"/><path d="M40 37v6"/>',
  holder: '<path d="M18 16h28l-4 40H22z"/><path d="M46 22h4a6 6 0 0 1 0 14h-6M22 28h20M23 38h18"/>',
  glass: '<path d="M18 10h28l-4 46H22z"/><path d="M27 24a4 4 0 1 0 8 0 4 4 0 1 0-8 0M25 34a6 6 0 0 0 12 0"/>',
  key: '<circle cx="20" cy="32" r="9"/><path d="M29 32h26M47 32v8M54 32v6"/>',
  cig: '<rect x="6" y="28" width="44" height="8"/><path d="M38 28v8M54 24c-2-4 2-6 0-10M58 26c-2-4 2-6 0-10"/>',
  jacket: '<path d="M22 8l10 10 10-10 12 8-4 40H14L10 16z"/><path d="M32 18v38M22 8l-2 18 12-8M42 8l2 18-12-8"/>',
  laptop: '<rect x="12" y="12" width="40" height="28" rx="2"/><path d="M6 48h52l-4-8H10z"/>',
  news: '<rect x="8" y="10" width="48" height="44"/><path d="M14 18h36M14 26h16M14 34h16M14 42h16M36 26h14v16H36z"/>',
  quote: '<path d="M10 12h44v30H30l-12 10V42h-8z"/><path d="M22 24h20M22 32h12"/>',
  gun: '<path d="M8 22h40v8H22l-4 16h-8l4-16H8z"/><path d="M48 24h8"/>',
  mag: '<circle cx="27" cy="27" r="15"/><path d="M38 38l16 16"/><path d="M20 24c2-4 5-6 9-6"/>',
  pinb: '<rect x="8" y="10" width="48" height="38" rx="2"/><path d="M18 22l14 14 12-8"/><circle cx="18" cy="22" r="3"/><circle cx="32" cy="36" r="3"/><circle cx="44" cy="28" r="3"/><path d="M16 48l-4 8M48 48l4 8"/>',
  gavel: '<path d="M30 10l16 16-8 8-16-16z"/><path d="M34 30L14 50"/><path d="M36 54h20"/>',
  earring: '<path d="M32 6c-6 0-6 10 0 10"/><circle cx="32" cy="20" r="3"/><ellipse cx="32" cy="40" rx="11" ry="15"/><path d="M27 34l5-5 5 5-5 10z"/>',
  statue: '<path d="M20 56h24M24 48h16v8H24zM28 48c-2-14-4-22 0-30-6-2-10-6-12-12 6 2 10 4 14 8 0-6 4-10 8-8 4 2 2 8 0 12 6 0 10 6 6 12-2 6-6 8-8 18"/>',
  env: '<rect x="8" y="16" width="48" height="32"/><path d="M8 16l24 18 24-18"/>',
  card: '<rect x="8" y="16" width="48" height="32" rx="4"/><rect x="14" y="30" width="10" height="10"/><path d="M30 24h20M40 42h10"/>',
  bottle: '<path d="M18 8h8v10c0 4 8 6 8 12v26H10V30c0-6 8-8 8-12z"/><path d="M40 28c0 12 16 12 16 0zM48 40v12M42 54h12"/>',
  paint: '<rect x="10" y="8" width="44" height="34"/><path d="M14 34l12-12 10 8 6-6 8 10M22 42l-6 16M42 42l6 16M32 42v14"/>',
  vial: '<path d="M24 8h16M26 8v8l-10 34c-2 6 2 8 6 8h20c4 0 8-2 6-8L38 16V8"/><path d="M20 40h24"/>',
  rail: '<path d="M6 18h52M6 50h52M12 18v32M24 18v32M36 18v32M48 18v32"/>',
  lock: '<rect x="14" y="28" width="36" height="28" rx="3"/><path d="M22 28v-8a10 10 0 0 1 20 0v8M32 38v8"/>',
  unlock: '<rect x="14" y="28" width="36" height="28" rx="3"/><path d="M22 28V18a10 10 0 0 1 20 0v2M32 38v8"/>',
  coat: '<path d="M22 8l10 8 10-8 14 10-4 40H12L8 18z"/><path d="M32 16v42M22 8l4 18M42 8l-4 18"/><circle cx="36" cy="32" r="1.5"/><circle cx="36" cy="42" r="1.5"/>'
};

export const icon = (k, cls = '') =>
  `<svg class="ic ${cls}" viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${IC[k] || IC.doc}</svg>`;

/** Портрет подозреваемого — проявленный снимок у ростовой шкалы (см. photo.js). */
export const face = f => facePhoto(f);

/* ───────────── Сцены осмотра (дело №001) ───────────── */

const books = (x0, y0, w, rows, seed) => {
  let out = '', s = seed;
  const cols = ['#4a1b1f', '#2c2a35', '#3a3020', '#1f2e2a', '#5a4630', '#2a1418', '#454038'];
  for (let r = 0; r < rows.length; r++) {
    let x = x0 + 4;
    while (x < x0 + w - 8) {
      s = (s * 9301 + 49297) % 233280;
      const bw = 6 + (s % 9), bh = 34 + (s % 14);
      out += `<rect x="${x}" y="${rows[r] - bh}" width="${bw}" height="${bh}" fill="${cols[s % cols.length]}"/>`;
      x += bw + 1;
    }
  }
  return out;
};

const rain = (x, y, w, h) => {
  let o = '';
  for (let i = 0; i < 22; i++) {
    const px = x + (i * 37) % w, py = y + (i * 53) % h;
    o += `<path d="M${px} ${py}l-6 16" />`;
  }
  return `<g stroke="#9fb4c8" stroke-opacity=".35" stroke-width="1.4">${o}</g>`;
};

export const SCENES = {
  study: `<svg viewBox="0 0 800 450" class="scene-art" aria-label="Кабинет Громова">
<defs><linearGradient id="sw" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2b1317"/><stop offset="1" stop-color="#1a0b0e"/></linearGradient>
<radialGradient id="lamp" cx=".5" cy="0" r="1"><stop offset="0" stop-color="#ffd98a" stop-opacity=".55"/><stop offset="1" stop-color="#ffd98a" stop-opacity="0"/></radialGradient>
<linearGradient id="night" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#16263a"/><stop offset="1" stop-color="#0a121c"/></linearGradient></defs>
<rect width="800" height="335" fill="url(#sw)"/>
<g stroke="#ffffff08">${Array.from({ length: 40 }, (_, i) => `<path d="M${i * 20} 0v335"/>`).join('')}</g>
<rect y="335" width="800" height="115" fill="#130b0a"/><ellipse cx="400" cy="400" rx="280" ry="38" fill="#3a1418"/><ellipse cx="400" cy="400" rx="250" ry="28" fill="none" stroke="#6b2a2f" stroke-width="2"/>
<rect x="18" y="60" width="152" height="275" fill="#1e120c"/><g stroke="#3a2618" stroke-width="5">${[118, 178, 238, 298].map(y => `<path d="M18 ${y}h152"/>`).join('')}</g>
${books(18, 0, 152, [118, 238, 298], 7)}
<rect x="86" y="122" width="62" height="54" fill="#0b0807"/><rect x="92" y="128" width="50" height="44" rx="3" fill="#4b4b4f"/><circle cx="117" cy="150" r="9" fill="#2a2a2d" stroke="#8a8a8f" stroke-width="2"/>
<rect x="190" y="162" width="152" height="16" fill="#3d2b22"/><rect x="200" y="178" width="132" height="157" fill="#2a1e19"/><rect x="226" y="232" width="80" height="103" fill="#090504"/>
<ellipse cx="266" cy="326" rx="34" ry="8" fill="#ff7a2a" opacity=".5"/><ellipse cx="266" cy="328" rx="18" ry="4" fill="#ffb050" opacity=".8"/>
<path d="M244 318l14-6 12 8 14-5 4 7-40 2z" fill="#d9d2c4" opacity=".75"/><path d="M250 316l10-3M262 318l8-2" stroke="#222" stroke-width="1.5"/>
<rect x="212" y="146" width="34" height="16" fill="#c8b89a"/><rect x="216" y="149" width="26" height="10" fill="#3a3430"/>
<rect x="596" y="46" width="146" height="206" fill="#2a1418"/><rect x="606" y="56" width="126" height="186" fill="url(#night)"/>
<circle cx="700" cy="96" r="16" fill="#e8e2c8" opacity=".55"/>${rain(606, 56, 126, 170)}<path d="M669 56v186M606 150h126" stroke="#2a1418" stroke-width="6"/>
<path d="M586 40c20 40 20 160 0 230h-14V40z" fill="#5a1620"/><path d="M752 40c-20 40-20 160 0 230h14V40z" fill="#5a1620"/>
<rect x="452" y="160" width="112" height="128" rx="12" fill="#3a1d14"/><rect x="462" y="170" width="92" height="20" rx="6" fill="#4a2618"/>
<circle cx="494" cy="196" r="20" fill="#1c1310"/><path d="M462 236c4-22 18-30 34-30 18 0 32 10 34 30v34h-68z" fill="#151012"/>
<path d="M528 238c14 10 22 30 30 52" stroke="#151012" stroke-width="12" stroke-linecap="round" fill="none"/>
<path d="M548 290h26l-4 6h-10l-3 8h-7l2-8h-4z" fill="#2c2c30" stroke="#6a6a70" stroke-width="1"/>
<path d="M330 262h300l10 24H320z" fill="#3b2618"/><rect x="336" y="286" width="288" height="62" fill="#26170f"/>
<rect x="512" y="298" width="88" height="34" fill="#2e1c12" stroke="#4a2e1c"/><rect x="546" y="312" width="20" height="4" rx="2" fill="#b08a50"/>
<polygon points="380,262 450,262 470,330 360,330" fill="url(#lamp)" opacity=".6"/>
<path d="M402 262v-26" stroke="#b08a50" stroke-width="4"/><path d="M380 238h46l-8-20h-30z" fill="#1f4d3a"/><ellipse cx="403" cy="262" rx="16" ry="4" fill="#b08a50"/>
<rect x="356" y="266" width="72" height="12" fill="#e8dfc8" transform="skewX(-20)"/><path d="M352 272l20-4" stroke="#111" stroke-width="3" stroke-linecap="round"/>
<rect x="440" y="268" width="40" height="8" fill="#d7ccb2" transform="skewX(-20)"/>
</svg>`,
  lib: `<svg viewBox="0 0 800 450" class="scene-art" aria-label="Библиотека">
<defs><linearGradient id="lw" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1f1a1d"/><stop offset="1" stop-color="#121012"/></linearGradient>
<radialGradient id="ll" cx=".5" cy=".3" r=".7"><stop offset="0" stop-color="#ffcf7a" stop-opacity=".35"/><stop offset="1" stop-color="#ffcf7a" stop-opacity="0"/></radialGradient></defs>
<rect width="800" height="450" fill="url(#lw)"/><rect y="340" width="800" height="110" fill="#100c0c"/>
<rect x="0" y="20" width="200" height="320" fill="#1d130d"/><g stroke="#3a2618" stroke-width="5">${[80, 150, 220, 290].map(y => `<path d="M0 ${y}h200"/>`).join('')}</g>${books(0, 0, 200, [80, 150, 220, 290], 3)}
<rect x="610" y="20" width="190" height="320" fill="#1d130d"/><g stroke="#3a2618" stroke-width="5">${[80, 150, 220, 290].map(y => `<path d="M610 ${y}h190"/>`).join('')}</g>${books(610, 0, 190, [80, 150, 220, 290], 11)}
<rect x="214" y="120" width="76" height="220" fill="#2a1a12"/><rect x="222" y="128" width="60" height="212" fill="#3b2618"/><circle cx="272" cy="236" r="4" fill="#b08a50"/>
<text x="252" y="112" fill="#9b8f80" font-size="13" text-anchor="middle" font-family="serif">кабинет</text>
<ellipse cx="370" cy="200" rx="150" ry="160" fill="url(#ll)"/>
<path d="M300 352v-80c0-30 16-46 46-46h28c30 0 46 16 46 46v80z" fill="#4a1b1f"/><rect x="290" y="300" width="140" height="52" rx="10" fill="#5a2228"/>
<rect x="398" y="290" width="44" height="6" fill="#e8dfc8"/><path d="M436 150v120" stroke="#b08a50" stroke-width="3"/><path d="M418 150h36l-6-18h-24z" fill="#6b5a2a"/>
<rect x="444" y="110" width="88" height="230" fill="#0b0909"/><path d="M444 110h88v230h-88z" fill="none" stroke="#3a2618" stroke-width="6"/>
<path d="M452 116l58 10v214l-58 4z" fill="#2a1a12"/><path d="M510 126h22v214h-22" fill="#ffcf7a" opacity=".12"/>
<path d="M514 330h16M514 300h16M514 270h16M514 240h16" stroke="#5a4630" stroke-width="3"/>
<path d="M530 262c-14 0-14 70 0 70h20c14 0 14-70 0-70z" fill="#2a3a4a"/><path d="M536 262h28l-4-12h-20z" fill="#2a3a4a"/><path d="M540 280c6 10 6 30 0 40" stroke="#8aa0b4" stroke-opacity=".5" stroke-width="2" fill="none"/>
<path d="M548 252c2-10 10-14 14-20" stroke="#e8dfc8" stroke-width="3" fill="none" opacity=".6"/>
</svg>`,
  hall: `<svg viewBox="0 0 800 450" class="scene-art" aria-label="Холл">
<defs><linearGradient id="hw" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#26191c"/><stop offset="1" stop-color="#150d0f"/></linearGradient></defs>
<rect width="800" height="450" fill="url(#hw)"/><rect y="350" width="800" height="100" fill="#1a1414"/>
<g fill="#20181a" stroke="#0d0909">${Array.from({ length: 10 }, (_, i) => `<path d="M0 350h800" stroke-opacity="0"/><rect x="0" y="${350 + i * 10}" width="800" height="10" fill="${i % 2 ? '#1c1516' : '#1f1819'}"/>`).join('')}</g>
<path d="M20 430L250 140h30L60 430z" fill="#2e1c14"/>${Array.from({ length: 12 }, (_, i) => `<path d="M${40 + i * 18} ${410 - i * 24}h40" stroke="#4a2e1c" stroke-width="5"/>`).join('')}
<path d="M50 330L262 120" stroke="#6b4a2a" stroke-width="5"/>${Array.from({ length: 9 }, (_, i) => `<path d="M${74 + i * 22} ${306 - i * 22}v40" stroke="#6b4a2a" stroke-width="2"/>`).join('')}
<ellipse cx="400" cy="140" rx="46" ry="62" fill="#1a2430" stroke="#b08a50" stroke-width="6"/><ellipse cx="388" cy="124" rx="14" ry="26" fill="#ffffff10"/>
<rect x="330" y="270" width="140" height="10" fill="#3b2618"/><path d="M340 280v70M460 280v70" stroke="#3b2618" stroke-width="6"/>
<rect x="346" y="260" width="30" height="10" fill="#e8dfc8" transform="rotate(-6 361 265)"/><rect x="384" y="262" width="28" height="9" fill="#d7ccb2"/><rect x="420" y="258" width="26" height="12" fill="#c8b89a" transform="rotate(5 433 264)"/>
<path d="M600 110v236M584 346h32" stroke="#3b2618" stroke-width="6"/><path d="M600 120h-26M600 120h26" stroke="#3b2618" stroke-width="5"/>
<path d="M578 124c-10 40-10 120 0 170h18v-170z" fill="#2a2a32"/><path d="M622 124c10 40 10 120 0 170h-18v-170z" fill="#3a2a22"/>
<rect x="590" y="190" width="18" height="14" fill="#e8dfc8" transform="rotate(-4 599 197)"/>
<rect x="680" y="90" width="110" height="260" fill="#2a1a12"/><rect x="690" y="100" width="90" height="250" fill="#3b2618"/><circle cx="696" cy="230" r="4" fill="#b08a50"/>
<rect x="676" y="352" width="118" height="10" fill="#4a3a2a"/><ellipse cx="716" cy="362" rx="44" ry="6" fill="#4a6b8a" opacity=".45"/>
<path d="M692 344h22l6 10h-30zM718 346h20l6 10h-28z" fill="#5a3020"/><path d="M692 350c6 2 10 2 16 0" stroke="#a06a3a" stroke-width="2"/>
</svg>`
};

/** Нуарная афиша для главного меню. */
export const POSTER = `<svg viewBox="0 0 600 520" class="poster-art" aria-hidden="true">
<defs><linearGradient id="psky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1a0a0d"/><stop offset="1" stop-color="#2c1015"/></linearGradient>
<radialGradient id="pl" cx=".5" cy="0" r="1"><stop offset="0" stop-color="#f3e3b8" stop-opacity=".55"/><stop offset="1" stop-color="#f3e3b8" stop-opacity="0"/></radialGradient></defs>
<rect width="600" height="520" fill="url(#psky)"/>
<path d="M0 230h70v-60h50v80h40V140h70v110h30v-70h60v160h50V180h80v60h40V120h60v400H0z" fill="#120708"/>
<g fill="#e0b860" opacity=".75"><rect x="186" y="160" width="10" height="14"/><rect x="206" y="196" width="10" height="14"/><rect x="420" y="200" width="10" height="14"/><rect x="540" y="150" width="10" height="14"/><rect x="88" y="190" width="10" height="14"/></g>
<rect y="430" width="600" height="90" fill="#0d0607"/><path d="M0 432h600" stroke="#6e1423" stroke-width="2"/>
<path d="M120 520L330 150h12L230 520z" fill="url(#pl)"/>
<path d="M334 150v370" stroke="#0b0506" stroke-width="8"/><path d="M314 150h40l-6-18h-28z" fill="#0b0506"/><ellipse cx="334" cy="152" rx="16" ry="4" fill="#f3e3b8"/>
<g fill="#0a0405"><path d="M418 268c0-14 10-22 22-22s22 8 22 22c10 2 20 6 20 10h-84c0-4 10-8 20-10z"/><ellipse cx="440" cy="290" rx="13" ry="16"/>
<path d="M404 308c10-6 22-8 36-8s26 2 36 8l10 140h-24l-6 72h-14l-2-70h-2l-2 70h-14l-6-72h-24z"/></g>
<path d="M440 306l-8 40 8 6 8-6z" fill="#6e1423"/>
<ellipse cx="270" cy="470" rx="150" ry="10" fill="#f3e3b8" opacity=".08"/>
${(() => { let o = ''; for (let i = 0; i < 60; i++) { const x = (i * 97) % 600, y = (i * 61) % 520; o += `<path d="M${x} ${y}l-8 22"/>`; } return `<g stroke="#c9d6e2" stroke-opacity=".18" stroke-width="1.2">${o}</g>`; })()}
</svg>`;
