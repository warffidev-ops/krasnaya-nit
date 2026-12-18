// Звуковые эффекты на Web Audio — синтез без внешних файлов.

let ctx = null, rainNode = null, on = true;

const ac = () => {
  if (!ctx) {
    const A = window.AudioContext || window.webkitAudioContext;
    if (!A) return null;
    ctx = new A();
  }
  // На iPhone после звонка или сворачивания состояние бывает 'interrupted', а не 'suspended' — будим из любого не-'running'.
  if (ctx.state !== 'running' && !document.hidden) ctx.resume().catch(() => {});
  return ctx;
};

/** iPhone: тип звуковой сессии. По умолчанию страница — «ambient», и беззвучный режим (переключатель
 *  сбоку или кнопка действия) глушит весь Web Audio. 'playback' — как у музыки и видео: звук идёт и в
 *  беззвучном режиме. Включаем, только пока в игре что-то должно звучать. Есть в Safari с iOS 16.4. */
let session = '';
function syncSession() {
  const t = on || (mus.want && mus.vol > 0) ? 'playback' : 'auto';
  if (t === session) return;
  session = t;
  try { if (navigator.audioSession) navigator.audioSession.type = t; } catch { /* нет API — оставляем как есть */ }
}

function noise(c, dur) {
  const b = c.createBuffer(1, Math.max(1, c.sampleRate * dur), c.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const s = c.createBufferSource(); s.buffer = b; return s;
}

function env(c, node, t, a, peak, dec) {
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec);
  node.connect(g); g.connect(c.destination);
  return g;
}

function tone(c, f, t, dur, type = 'sine', vol = 0.15) {
  const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t);
  env(c, o, t, 0.01, vol, dur); o.start(t); o.stop(t + dur + 0.05);
  return o;
}

const SOUNDS = {
  paper(c, t) {
    const n = noise(c, 0.25), f = c.createBiquadFilter();
    f.type = 'bandpass'; f.frequency.value = 3200; f.Q.value = 0.7;
    n.connect(f); env(c, f, t, 0.02, 0.18, 0.2); n.start(t);
  },
  type(c, t) {
    const n = noise(c, 0.04), f = c.createBiquadFilter();
    f.type = 'highpass'; f.frequency.value = 2500;
    n.connect(f); env(c, f, t, 0.002, 0.12, 0.03); n.start(t);
  },
  stamp(c, t) {
    const o = tone(c, 110, t, 0.25, 'sine', 0.5); o.frequency.exponentialRampToValueAtTime(45, t + 0.2);
    const n = noise(c, 0.1), f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900;
    n.connect(f); env(c, f, t, 0.003, 0.35, 0.08); n.start(t);
  },
  found(c, t) { tone(c, 523, t, 0.5, 'triangle', 0.12); tone(c, 784, t + 0.09, 0.7, 'triangle', 0.1); },
  contra(c, t) { tone(c, 220, t, 0.6, 'sawtooth', 0.06); tone(c, 233, t, 0.6, 'sawtooth', 0.06); SOUNDS.stamp(c, t + 0.05); },
  fail(c, t) { tone(c, 196, t, 0.5, 'triangle', 0.12); tone(c, 147, t + 0.2, 0.9, 'triangle', 0.12); },
  win(c, t) { [392, 494, 587, 784].forEach((f, i) => tone(c, f, t + i * 0.12, 0.8, 'triangle', 0.1)); },
  click(c, t) { tone(c, 900, t, 0.05, 'square', 0.03); }
};

export function play(name) {
  if (!on) return;
  try { const c = ac(); if (c && SOUNDS[name]) SOUNDS[name](c, c.currentTime + 0.01); } catch { /* звук необязателен */ }
}

export function setSound(v) { on = v; syncSession(); if (!v) setRain(false); }

/** Фоновый дождь: отфильтрованный шум. */
export function setRain(v) {
  try {
    if (v && on && !rainNode) {
      const c = ac(); if (!c) return;
      const n = noise(c, 4); n.loop = true;
      const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1200;
      const g = c.createGain(); g.gain.value = 0.05;
      n.connect(f); f.connect(g); g.connect(c.destination); n.start();
      rainNode = { n, g };
    } else if (!v && rainNode) {
      rainNode.n.stop(); rainNode = null;
    }
  } catch { rainNode = null; }
}

/* ─────────────── музыка ─────────────── */
// Трек декодируется целиком и крутится по кругу без шва (AudioBufferSourceNode.loop).
// Тишину по краям и паддинг mp3-кодека срезают точки петли — между концом и началом нет паузы.
const MUSIC_URL = 'audio/music.mp3';
const mus = { want: false, vol: 0.6, buf: null, loop: null, src: null, gain: null, state: 'idle', job: null };
/** Ползунок 0…1 → усиление: квадрат, чтобы громкость менялась на слух равномерно; трек громкий, потолок 0.9. */
const level = v => Math.pow(Math.min(1, Math.max(0, v)), 2) * 0.9;

function musicNotify(state) { mus.state = state; dispatchEvent(new CustomEvent('musicstate', { detail: state })); }

/** Звучащая часть трека: от первого до последнего отсчёта громче −60 дБ (плюс 0,12 с на затухание). */
function edges(b) {
  const th = 0.001, n = b.length, ch = Array.from({ length: b.numberOfChannels }, (_, i) => b.getChannelData(i));
  const loud = i => ch.some(d => Math.abs(d[i]) > th);
  let s = 0; while (s < n && !loud(s)) s++;
  let e = n - 1; while (e > s && !loud(e)) e--;
  if (e - s < b.sampleRate) return [0, b.duration]; // почти тишина — ничего не режем
  return [s / b.sampleRate, Math.min(n, e + Math.round(b.sampleRate * 0.12)) / b.sampleRate];
}

function musicLoad() {
  if (mus.buf) return Promise.resolve(mus.buf);
  mus.job ||= (async () => {
    musicNotify('loading');
    const c = ac(); if (!c) throw new Error('нет Web Audio');
    const r = await fetch(MUSIC_URL); if (!r.ok) throw new Error('HTTP ' + r.status);
    const data = await r.arrayBuffer();
    // колбэки — для старого Safari; промис новых браузеров гасим, чтобы не было «Uncaught (in promise)»
    const b = await new Promise((ok, bad) => { c.decodeAudioData(data, ok, bad)?.catch?.(() => {}); });
    mus.buf = b; mus.loop = edges(b); musicNotify('ok');
    return b;
  })().catch(e => { musicNotify('error'); throw e; }).finally(() => { mus.job = null; });
  return mus.job;
}

function musicStart() {
  const c = ac(); if (!c || !mus.buf || mus.src) return;
  const [a, z] = mus.loop, g = c.createGain(), s = c.createBufferSource();
  g.gain.value = 0.0001;
  s.buffer = mus.buf; s.loop = true; s.loopStart = a; s.loopEnd = z;
  s.connect(g); g.connect(c.destination); s.start(0, a);
  g.gain.setTargetAtTime(level(mus.vol), c.currentTime, 0.6); // мягко появляется за ~2 с
  mus.src = s; mus.gain = g;
}

function musicStop() {
  if (!mus.src) return;
  const { src, gain } = mus, t = ctx.currentTime; mus.src = mus.gain = null;
  try { gain.gain.setTargetAtTime(0.0001, t, 0.15); src.stop(t + 0.8); } catch { /* уже остановлен */ }
}

/** Включить или выключить музыку; громкость 0…1. Звать можно сколько угодно раз — лишнего не делает. */
export function setMusic(want, vol) {
  if (vol != null) setMusicVolume(vol);
  mus.want = !!want;
  syncSession();
  if (!want) { musicStop(); return; }
  if (mus.src) return;
  musicLoad().then(() => { if (mus.want) musicStart(); }).catch(() => { /* статус «error» уже разослан */ });
}

export function setMusicVolume(v) {
  mus.vol = v; syncSession();
  if (mus.gain && ctx) mus.gain.gain.setTargetAtTime(level(v), ctx.currentTime, 0.05);
}

/** 'idle' | 'loading' | 'ok' | 'error' */
export const musicState = () => mus.state;
/** Для проверки: играет ли, состояние звука в браузере и точки петли в секундах. */
export const musicInfo = () => ({ state: mus.state, playing: !!mus.src, ctx: ctx?.state, loop: mus.loop, len: mus.buf?.duration });

/** Первое касание или клавиша: браузеры дают включить звук только после жеста пользователя. */
export function unlock() { ac(); }

// Свернули игру — звук на паузе (и музыка, и дождь), вернулись — продолжается с того же места.
document.addEventListener('visibilitychange', () => {
  if (ctx) (document.hidden ? ctx.suspend() : ctx.resume()).catch(() => {});
});
