// Звуковые эффекты на Web Audio — синтез без внешних файлов.

let ctx = null, rainNode = null, on = true;

const ac = () => {
  if (!ctx) {
    const A = window.AudioContext || window.webkitAudioContext;
    if (!A) return null;
    ctx = new A();
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
};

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

export function setSound(v) { on = v; if (!v) setRain(false); }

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
