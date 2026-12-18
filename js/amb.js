// Атмосферные звуки — синтез без внешних файлов: дождь, камин, часы, гром.
// Дождь, камин и часы считаются один раз в петлю, которая крутится без шва: фильтры «прогреваются»
// первым проходом по петле, а капли и щелчки у края петли переходят в её начало.
// Здесь только числа (массивы отсчётов) — в звук их превращает sfx.js. Так звуки можно проверить и вне браузера.

const TAU = Math.PI * 2;

/** Случайные числа с зерном (mulberry32): звук одинаков от запуска к запуску, каналы — разные. */
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const white = (n, r) => { const w = new Float32Array(n); for (let i = 0; i < n; i++) w[i] = r() * 2 - 1; return w; };

/** Коэффициенты биквадратного фильтра (формулы RBJ). */
function bq(type, f, q, sr) {
  const w = TAU * f / sr, cs = Math.cos(w), al = Math.sin(w) / (2 * q), a0 = 1 + al;
  const b = type === 'lp' ? [(1 - cs) / 2, 1 - cs, (1 - cs) / 2] : [(1 + cs) / 2, -(1 + cs), (1 + cs) / 2];
  return [b[0] / a0, b[1] / a0, b[2] / a0, -2 * cs / a0, (1 - al) / a0];
}

/** Фильтр по петле: первый проход только разогревает состояние, второй пишет результат — на стыке нет щелчка. */
function run(x, co) {
  const [b0, b1, b2, a1, a2] = co, n = x.length, y = new Float32Array(n);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let p = 0; p < 2; p++) for (let i = 0; i < n; i++) {
    const v = x[i], o = b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = v; y2 = y1; y1 = o;
    if (p) y[i] = o;
  }
  return y;
}
const band = (x, lo, hi, sr) => run(run(x, bq('hp', lo, 0.707, sr)), bq('lp', hi, 0.707, sr));

/** Однополюсный фильтр нижних частот: из белого шума получается «бурый» — низкий, гулкий. */
function onepole(x, f, sr) {
  const k = 1 - Math.exp(-TAU * f / sr), n = x.length, y = new Float32Array(n);
  let s = 0;
  for (let p = 0; p < 2; p++) for (let i = 0; i < n; i++) { s += k * (x[i] - s); if (p) y[i] = s; }
  return y;
}

/** Розовый шум (фильтр Пола Келлета): мягче белого, как настоящий шум воды. */
function pink(w) {
  const n = w.length, y = new Float32Array(n);
  let b0 = 0, b1 = 0, b2 = 0;
  for (let p = 0; p < 2; p++) for (let i = 0; i < n; i++) {
    const v = w[i];
    b0 = 0.99765 * b0 + v * 0.0990460; b1 = 0.96300 * b1 + v * 0.2965164; b2 = 0.57000 * b2 + v * 1.0526913;
    if (p) y[i] = b0 + b1 + b2 + v * 0.1848;
  }
  return y;
}

/** Плавная случайная кривая от −1 до 1, замкнутая в петлю: «дыхание» ливня, мерцание пламени. */
function wobble(n, sr, rate, r) {
  const k = Math.max(2, Math.round(n / sr * rate)), kn = Array.from({ length: k }, () => r() * 2 - 1), y = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const pos = i / n * k, j = Math.floor(pos), f = pos - j, s = f * f * (3 - 2 * f), a = kn[j % k];
    y[i] = a + (kn[(j + 1) % k] - a) * s;
  }
  return y;
}

/** Добавить короткое событие (каплю, щелчок) с переходом через край петли. */
function add(out, at, len, fn) { const n = out.length; for (let j = 0; j < len; j++) out[(at + j) % n] += fn(j); }

/** Затухающий синус плюс щелчок шума — капля, сухой треск, удар часов. Синус считается рекурсией
 *  (x[j] = 2·d·cos w·x[j−1] − d²·x[j−2]), без sin и exp на каждом отсчёте: тысячи капель считаются быстро. */
function ping(out, at, amp, f, T, sr, ph, nz, Tn, r) {
  const n = out.length, w = TAU * f / sr, d = Math.exp(-1 / T), dn = Math.exp(-1 / Tn), c = 2 * d * Math.cos(w), d2 = d * d;
  const len = Math.ceil(T * 6), a = amp * (1 - nz);
  let y1 = a * Math.sin(ph), y2 = a * Math.sin(ph - w) / d, e = amp * nz;
  for (let j = 0, i = at % n; j < len; j++) {
    out[i] += y1 + e * (r() * 2 - 1);
    const y = c * y1 - d2 * y2; y2 = y1; y1 = y; e *= dn;
    if (++i === n) i = 0;
  }
}

/** Привести к заданной среднеквадратичной громкости. */
function norm(x, target = 1) {
  let s = 0; for (let i = 0; i < x.length; i++) s += x[i] * x[i];
  const k = target / Math.sqrt(s / x.length || 1); for (let i = 0; i < x.length; i++) x[i] *= k;
  return x;
}
/** Привести каналы к общему пику. */
function peak(chs, target = 1) {
  let m = 0; for (const x of chs) for (let i = 0; i < x.length; i++) m = Math.max(m, Math.abs(x[i]));
  const k = m ? target / m : 1; for (const x of chs) for (let i = 0; i < x.length; i++) x[i] *= k;
  return chs;
}

/** Дождь за окном: мягкий шум ливня, тысячи мелких капель по стеклу и редкие тяжёлые капли с карниза. */
export function rain(sr) {
  const L = 14, n = Math.round(L * sr), gust = wobble(n, sr, 0.12, rng(7));
  return [0, 1].map(ch => {
    const r = rng(101 + ch * 977), w = white(n, r);
    const bed = norm(band(pink(w), 300, 2600, sr)); // шум ливня глуше — он за стеклом
    const body = norm(band(onepole(white(n, r), 300, sr), 90, 900, sr)); // глухой гул воды по крыше
    const sw = wobble(n, sr, 0.45, r), out = new Float32Array(n);
    for (let i = 0; i < n; i++) out[i] = (bed[i] * 0.14 + body[i] * 0.1) * (1 + 0.15 * sw[i] + 0.25 * gust[i]);
    // мелкие капли: короткие затухающие «тики» разной высоты; гуще, когда ливень усиливается
    for (let d = 0, cnt = Math.round(L * 150); d < cnt; d++) {
      const at = Math.floor(r() * n), f = 1500 + r() * 5500, T = (0.0006 + r() * 0.0022) * sr;
      ping(out, at, (0.12 + 1.5 * r() ** 4) * (1 + 0.35 * gust[at]), f, T, sr, r() * TAU, 0.2, T * 0.6, r);
    }
    // тяжёлые капли с карниза: «плинк» с поднимающимся тоном, как пузырёк в луже
    for (let d = 0, cnt = Math.round(L * 0.4); d < cnt; d++) {
      const at = Math.floor(r() * n), f0 = 650 + r() * 850, T = (0.016 + r() * 0.02) * sr, amp = 0.3 + r() * 0.45, rise = 0.025 * sr;
      let ph = 0;
      add(out, at, Math.ceil(T * 5), j => { ph += TAU * f0 * (1 + 0.55 * Math.min(1, j / rise)) / sr; return amp * Math.sin(ph) * Math.exp(-j / T) * Math.min(1, j / 60); });
    }
    return norm(out);
  });
}

/** Огонь в камине: низкое гудение пламени, шипение, скопления сухих щелчков и редкие хлопки поленьев. */
export function fire(sr) {
  const L = 11, n = Math.round(L * sr), rs = rng(55);
  const flick = wobble(n, sr, 2.2, rs), slow = wobble(n, sr, 0.25, rs), burst = wobble(n, sr, 0.7, rs);
  // события общие для обоих каналов (огонь — в одной точке), громкость по каналам чуть разная
  const ev = [], r = rng(77);
  for (let t = 0; ;) {
    const rate = 7 * (1 + 0.85 * burst[Math.min(t, n - 1)]) + 1.5;
    t += Math.max(1, Math.floor(-Math.log(1 - r()) / rate * sr));
    if (t >= n) break;
    let at = t;
    for (let c = 0, k = 1 + Math.floor(r() ** 2 * 7); c < k; c++) {
      ev.push({ at, amp: 0.5 + 3.2 * r() ** 4, f: 1400 + r() * 3600, T: (0.00012 + r() * 0.0005) * sr, pan: r() });
      at += Math.floor((0.002 + r() * 0.022) * sr);
    }
  }
  for (let i = 0, cnt = Math.round(L * 0.35); i < cnt; i++) ev.push({ at: Math.floor(r() * n), amp: 2.2 + r() * 2, f: 260 + r() * 650, T: (0.003 + r() * 0.006) * sr, pan: r(), pop: true });
  return [0, 1].map(ch => {
    const r2 = rng(300 + ch * 31);
    const roar = norm(run(onepole(white(n, r2), 140, sr), bq('lp', 520, 0.707, sr)));
    const hiss = norm(band(white(n, r2), 2600, 7500, sr));
    const out = new Float32Array(n);
    for (let i = 0; i < n; i++) out[i] = roar[i] * 0.42 * (0.68 + 0.32 * flick[i]) * (0.85 + 0.15 * slow[i]) + hiss[i] * 0.05 * (0.55 + 0.45 * flick[i]);
    for (const e of ev) {
      const g = ch ? 0.65 + 0.35 * e.pan : 1 - 0.35 * e.pan;
      if (e.pop) ping(out, e.at, e.amp * g, e.f, e.T, sr, 0, 0.45, e.T * 0.12, r2);
      else ping(out, e.at, e.amp * g, e.f, e.T, sr, 0, 0.45, e.T, r2);
    }
    return norm(out);
  });
}

/** Настенные часы: «тик» и чуть более низкий «так» раз в секунду, с отзвуком деревянного корпуса и комнаты. */
export function clock(sr) {
  const n = Math.round(2 * sr), out = new Float32Array(n), r = rng(9);
  const hit = (at, k, amp) => {
    for (const [f, tau, a] of [[2300, 0.004, 0.6], [3600, 0.0025, 0.45], [5400, 0.0015, 0.3], [950, 0.009, 0.3]])
      ping(out, at, amp * a, f * k, tau * sr, sr, 0, 0, 1, r);
    const T0 = 0.00025 * sr;
    add(out, at, Math.ceil(T0 * 8), j => amp * 0.9 * Math.exp(-j / T0) * (r() * 2 - 1));
  };
  const tick = (at, k, amp) => { hit(at, k, amp); for (const [d, g] of [[0.011, 0.28], [0.024, 0.16], [0.039, 0.09], [0.057, 0.05]]) hit(at + Math.round(d * sr), k, amp * g); };
  tick(0, 1, 1); tick(Math.round(sr), 0.86, 0.85);
  return peak([out, out.slice()]);
}

/** Один раскат грома (6–10 с), каждый раз новый. Слышен и в динамике телефона: основная энергия — 150–900 Гц. */
export function thunder(sr, seed) {
  const r = rng(seed), L = 6 + r() * 4, n = Math.round(L * sr), close = r() < 0.35;
  const bumps = Array.from({ length: 3 + Math.floor(r() * 4) }, (_, i) => ({ t: i ? 0.4 + r() * L * 0.55 : 0.12 + r() * 0.3, w: 0.25 + r() * 0.9, a: i ? 0.3 + r() * 0.7 : 1 }));
  const env = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / sr; let e = 0;
    for (const b of bumps) e += b.a * Math.exp(-(((t - b.t) / b.w) ** 2));
    env[i] = e * Math.exp(-t / (L * 0.42)) * Math.min(1, t / 0.08) * Math.min(1, (L - t) / 0.5);
  }
  return peak([0, 1].map(ch => {
    const r2 = rng(seed * 7 + ch + 1);
    const low = norm(band(onepole(white(n, r2), 110, sr), 50, 650, sr));
    const mid = norm(band(white(n, r2), 280, 1900, sr));
    const out = new Float32Array(n), mt = close ? 0.7 : 1.4, mg = close ? 0.5 : 0.22;
    for (let i = 0; i < n; i++) out[i] = env[i] * (low[i] + mg * mid[i] * Math.exp(-(i / sr) / mt));
    return out;
  }));
}
