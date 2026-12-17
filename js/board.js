// Доска расследования: фото подозреваемых, улики, заметки, красные нити и версии.
// ctx: { C, cs, item, face, icon, esc, save, openItem, toast, analyze(version) -> Promise }

const W = 1600, H = 1000;
let sel = null, selEdge = null, linkMode = false, linkFrom = null;

const uid = () => Math.random().toString(36).slice(2, 9);

export function renderBoard(root, ctx) {
  const { C, cs, esc } = ctx, B = cs.board;
  if (!B.seeded) {
    B.nodes.push({ id: 'victim', k: 'v', x: 700, y: 380 });
    B.nodes.push({ id: uid(), k: 'n', x: 980, y: 120, text: 'Перетаскивай карточки. «Связать» — протяни красную нить между двумя. Пиши версии справа.' });
    B.seeded = true;
  }
  root.innerHTML = `
  <div class="bd">
    <div class="bd-tools" role="toolbar" aria-label="Инструменты доски">
      <div class="pop-wrap"><button class="tb" data-b="add-s">+ Подозреваемый</button><div class="pop" id="popS" hidden></div></div>
      <div class="pop-wrap"><button class="tb" data-b="add-e">+ Улика</button><div class="pop" id="popE" hidden></div></div>
      <button class="tb" data-b="add-n">+ Заметка</button>
      <button class="tb" data-b="link" aria-pressed="false">Связать нитью</button>
      <button class="tb" data-b="flag" disabled>Подозрительно</button>
      <button class="tb" data-b="open" disabled>Открыть</button>
      <button class="tb danger" data-b="del" disabled>Удалить</button>
      <label class="edge-label" hidden>Подпись нити <input id="edgeLabel" maxlength="40" placeholder="например: мотив"></label>
      <span class="bd-status" id="bdStatus" aria-live="polite"></span>
    </div>
    <div class="bd-main">
      <div class="bd-wrap" id="bdWrap"><div class="bd-canvas" id="bdCanvas" style="width:${W}px;height:${H}px">
        <svg class="bd-lines" id="bdLines" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"></svg>
        <div id="bdNodes"></div>
      </div></div>
      <aside class="bd-side">
        <h3>Версии</h3>
        <p class="muted small">Опиши, кто, как и почему. АДА проверит логику, не раскрывая разгадку.</p>
        <div id="verList"></div>
        <button class="btn ghost" data-b="ver-add">+ Новая версия</button>
      </aside>
    </div>
  </div>`;

  const canvas = root.querySelector('#bdCanvas'), nodesEl = root.querySelector('#bdNodes'), lines = root.querySelector('#bdLines');
  const status = t => { root.querySelector('#bdStatus').textContent = t || ''; };
  const node = id => B.nodes.find(n => n.id === id);

  const label = n => {
    if (n.k === 's') { const s = C.suspects.find(x => x.id === n.ref); return s ? s.name : '?'; }
    if (n.k === 'e') return ctx.item(n.ref)?.name || '?';
    if (n.k === 'v') return C.victim.name;
    return 'Заметка';
  };

  function nodeHTML(n) {
    const cls = `nd nd-${n.k}${n.flag ? ' flag' : ''}${sel === n.id ? ' sel' : ''}${linkFrom === n.id ? ' from' : ''}`;
    let inner = '';
    if (n.k === 's') { const s = C.suspects.find(x => x.id === n.ref); inner = `${ctx.face(s.f, 'bd' + s.id)}<b>${esc(s.name)}</b><small>${esc(s.role)}</small>`; }
    else if (n.k === 'e') { const it = ctx.item(n.ref); inner = `${ctx.evThumb(it)}<b>${esc(it.name)}</b>`; }
    else if (n.k === 'v') inner = `<span class="vic">ЖЕРТВА</span><b>${esc(C.victim.name)}</b><small>${C.victim.age} лет</small>`;
    else inner = `<div class="grip" aria-hidden="true">заметка</div><div class="nd-text" contenteditable="true" spellcheck="false" data-note="${n.id}">${esc(n.text || '')}</div>`;
    return `<div class="${cls}" data-n="${n.id}" style="left:${n.x}px;top:${n.y}px" tabindex="0" aria-label="${esc(label(n))}"><i class="pin"></i>${n.flag ? '<span class="flagmark">!</span>' : ''}${inner}</div>`;
  }

  function center(n) {
    const el = nodesEl.querySelector(`[data-n="${n.id}"]`);
    const w = el ? el.offsetWidth : 140, h = el ? el.offsetHeight : 120;
    return [n.x + w / 2, n.y + Math.min(h / 2, 40)];
  }

  function drawLines() {
    lines.innerHTML = B.edges.map((e, i) => {
      const a = node(e.a), b = node(e.b); if (!a || !b) return '';
      const [x1, y1] = center(a), [x2, y2] = center(b);
      const mx = (x1 + x2) / 2, my = (y1 + y2) / 2 + Math.min(60, Math.hypot(x2 - x1, y2 - y1) / 6);
      const s = selEdge === i;
      return `<g class="edge${s ? ' sel' : ''}" data-e="${i}"><path d="M${x1} ${y1}Q${mx} ${my} ${x2} ${y2}" class="hit"/><path d="M${x1} ${y1}Q${mx} ${my} ${x2} ${y2}" class="str"/>${e.label ? `<text x="${mx}" y="${(y1 + y2) / 2 + Math.min(60, Math.hypot(x2 - x1, y2 - y1) / 6) / 2 - 6}" text-anchor="middle">${esc(e.label)}</text>` : ''}</g>`;
    }).join('');
  }

  function draw() {
    nodesEl.innerHTML = B.nodes.map(nodeHTML).join('');
    drawLines(); tools();
  }

  function tools() {
    const n = sel && node(sel);
    root.querySelector('[data-b="flag"]').disabled = !n;
    root.querySelector('[data-b="open"]').disabled = !n || !(n.k === 'e' || n.k === 's');
    root.querySelector('[data-b="del"]').disabled = !(n && n.k !== 'v') && selEdge == null;
    root.querySelector('[data-b="flag"]').setAttribute('aria-pressed', n?.flag ? 'true' : 'false');
    root.querySelector('[data-b="link"]').setAttribute('aria-pressed', linkMode ? 'true' : 'false');
    const lab = root.querySelector('.edge-label');
    lab.hidden = selEdge == null;
    if (selEdge != null) root.querySelector('#edgeLabel').value = B.edges[selEdge]?.label || '';
  }

  // Видимая область: добавлять новое в центр экрана
  // ищем свободное место по спирали от центра видимой области
  const spot = () => {
    const w = root.querySelector('#bdWrap');
    const cx = w.scrollLeft + w.clientWidth / 2 - 75, cy = w.scrollTop + w.clientHeight / 2 - 80;
    const free = (x, y) => B.nodes.every(n => Math.abs(n.x - x) > 160 || Math.abs(n.y - y) > 175);
    for (let r = 0; r < 900; r += 40) {
      for (let a = 0; a < 360; a += r ? 360 / Math.max(6, r / 12) : 360) {
        const x = Math.round(cx + r * Math.cos(a * Math.PI / 180)), y = Math.round(cy + r * 0.7 * Math.sin(a * Math.PI / 180));
        if (x >= 10 && y >= 10 && x <= W - 160 && y <= H - 170 && free(x, y)) return { x, y };
      }
    }
    return { x: Math.round(cx), y: Math.round(cy) };
  };

  function popList(which) {
    const pop = root.querySelector(which === 's' ? '#popS' : '#popE');
    const other = root.querySelector(which === 's' ? '#popE' : '#popS');
    other.hidden = true;
    if (!pop.hidden) { pop.hidden = true; return; }
    const on = new Set(B.nodes.filter(n => n.k === which).map(n => n.ref));
    const list = which === 's' ? C.suspects.filter(s => !on.has(s.id)).map(s => [s.id, s.name])
      : cs.found.filter(id => !on.has(id)).map(id => [id, ctx.item(id).name]);
    pop.innerHTML = list.length ? list.map(([id, nm]) => `<button data-add="${which}:${id}">${esc(nm)}</button>`).join('') : '<p class="muted small">Всё уже на доске.</p>';
    pop.hidden = false;
  }

  function add(k, ref) {
    const p = spot(), n = { id: uid(), k, ref, x: Math.round(p.x), y: Math.round(p.y) };
    B.nodes.push(n); sel = n.id; selEdge = null; draw(); ctx.save();
    const el = nodesEl.querySelector(`[data-n="${n.id}"]`); el?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  // ——— события
  root.addEventListener('click', e => {
    const b = e.target.closest('[data-b],[data-add],[data-ver]');
    if (!b) return;
    const a = b.dataset.b;
    if (b.dataset.add) { const [k, ref] = b.dataset.add.split(':'); b.closest('.pop').hidden = true; add(k, ref); return; }
    if (a === 'add-s') popList('s');
    else if (a === 'add-e') popList('e');
    else if (a === 'add-n') { const p = spot(); const n = { id: uid(), k: 'n', x: Math.round(p.x), y: Math.round(p.y), text: '' }; B.nodes.push(n); sel = n.id; draw(); ctx.save(); nodesEl.querySelector(`[data-note="${n.id}"]`)?.focus(); }
    else if (a === 'link') { linkMode = !linkMode; linkFrom = null; status(linkMode ? 'Выбери первую карточку' : ''); draw(); }
    else if (a === 'flag') { const n = node(sel); if (n) { n.flag = !n.flag; draw(); ctx.save(); } }
    else if (a === 'open') { const n = node(sel); if (n?.k === 'e') ctx.openItem(n.ref); if (n?.k === 's') ctx.openSuspect(n.ref); }
    else if (a === 'del') {
      if (selEdge != null) { B.edges.splice(selEdge, 1); selEdge = null; }
      else if (sel && node(sel)?.k !== 'v') { B.edges = B.edges.filter(x => x.a !== sel && x.b !== sel); B.nodes = B.nodes.filter(x => x.id !== sel); sel = null; }
      draw(); ctx.save();
    }
    else if (a === 'ver-add') { B.versions.push({ id: uid(), title: 'Версия ' + (B.versions.length + 1), sus: '', text: '' }); renderVersions(); ctx.save(); }
    else if (b.dataset.ver) verAction(b.dataset.ver, b.dataset.act);
  });

  root.querySelector('#edgeLabel').addEventListener('input', e => { if (selEdge != null && B.edges[selEdge]) { B.edges[selEdge].label = e.target.value; drawLines(); ctx.save(); } });

  lines.addEventListener('pointerdown', e => {
    const g = e.target.closest('.edge'); if (!g) return;
    e.stopPropagation(); selEdge = +g.dataset.e; sel = null; draw();
  });

  let drag = null;
  canvas.addEventListener('pointerdown', e => {
    if (e.target.closest('.bd-lines .edge')) return;
    const el = e.target.closest('.nd');
    if (!el) { if (sel || selEdge != null) { sel = null; selEdge = null; draw(); } return; }
    const n = node(el.dataset.n);
    if (linkMode) {
      e.preventDefault();
      if (!linkFrom) { linkFrom = n.id; status('Теперь — вторую карточку'); draw(); return; }
      if (linkFrom !== n.id && !B.edges.some(x => (x.a === linkFrom && x.b === n.id) || (x.b === linkFrom && x.a === n.id))) {
        B.edges.push({ a: linkFrom, b: n.id, label: '' }); selEdge = B.edges.length - 1; ctx.save(); ctx.sfx('click');
      }
      linkFrom = null; status('Нить натянута. Можно подписать её.'); sel = null; draw(); return;
    }
    if (e.target.closest('[contenteditable]')) { sel = n.id; tools(); return; }
    e.preventDefault();
    if (sel !== n.id) { sel = n.id; selEdge = null; nodesEl.querySelectorAll('.nd.sel').forEach(x => x.classList.remove('sel')); el.classList.add('sel'); tools(); drawLines(); }
    drag = { n, el, sx: e.clientX, sy: e.clientY, ox: n.x, oy: n.y, moved: false };
    el.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', e => {
    if (!drag) return;
    const dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;
    if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true;
    drag.n.x = Math.max(0, Math.min(W - 150, Math.round(drag.ox + dx)));
    drag.n.y = Math.max(0, Math.min(H - 120, Math.round(drag.oy + dy)));
    drag.el.style.left = drag.n.x + 'px'; drag.el.style.top = drag.n.y + 'px';
    drawLines();
  });
  const end = () => { if (drag?.moved) ctx.save(); drag = null; };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('dblclick', e => { const el = e.target.closest('.nd'); const n = el && node(el.dataset.n); if (n?.k === 'e') ctx.openItem(n.ref); });
  canvas.addEventListener('input', e => {
    const id = e.target.dataset?.note; if (!id) return;
    const n = node(id); if (n) { n.text = e.target.textContent.slice(0, 400); ctx.save(); }
  });
  canvas.addEventListener('keydown', e => {
    const el = e.target.closest('.nd'); if (!el || e.target.isContentEditable) return;
    const n = node(el.dataset.n), step = e.shiftKey ? 40 : 10;
    const mv = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (mv) { e.preventDefault(); n.x = Math.max(0, Math.min(W - 150, n.x + mv[0])); n.y = Math.max(0, Math.min(H - 120, n.y + mv[1])); el.style.left = n.x + 'px'; el.style.top = n.y + 'px'; drawLines(); ctx.save(); }
    if (e.key === 'Enter' && n.k === 'e') ctx.openItem(n.ref);
  });

  // ——— версии
  function boardText() {
    return B.edges.map(e => { const a = node(e.a), b = node(e.b); return a && b ? `- ${label(a)} — ${label(b)}${e.label ? ` («${e.label}»)` : ''}` : ''; }).filter(Boolean).join('\n')
      + (B.nodes.filter(n => n.flag).length ? '\nОтмечено подозрительным: ' + B.nodes.filter(n => n.flag).map(label).join(', ') : '');
  }

  function renderVersions() {
    const el = root.querySelector('#verList');
    if (!B.versions.length) { el.innerHTML = '<p class="muted small">Версий пока нет.</p>'; return; }
    el.innerHTML = B.versions.map(v => `
      <div class="ver" data-v="${v.id}">
        <input class="ver-title" data-f="title" value="${esc(v.title)}" maxlength="60" aria-label="Название версии" id="vt-${v.id}">
        <select data-f="sus" aria-label="Подозреваемый" id="vs-${v.id}"><option value="">Кто виновен?</option>${C.suspects.map(s => `<option value="${s.id}"${v.sus === s.id ? ' selected' : ''}>${esc(s.name)}</option>`).join('')}</select>
        <textarea data-f="text" rows="4" maxlength="1500" placeholder="Как и почему это произошло? На какие улики опираешься?" id="vx-${v.id}">${esc(v.text)}</textarea>
        <div class="row"><button class="btn sm" data-ver="${v.id}" data-act="check">Проверить логику</button><button class="btn sm ghost" data-ver="${v.id}" data-act="del">Удалить</button></div>
        <div class="ver-res" id="vr-${v.id}">${v.check ? checkHTML(v.check) : ''}</div>
      </div>`).join('');
  }

  const checkHTML = r => `<div class="verdict v-${r.verdict === 'сильная' ? 'ok' : r.verdict === 'слабая' ? 'bad' : 'mid'}">Версия ${esc(r.verdict)}${r.ai ? ' · АДА' : ' · автоанализ'}</div>
    ${r.strengths.length ? `<b>Сильные стороны</b><ul>${r.strengths.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
    ${r.gaps.length ? `<b>Слабые места</b><ul>${r.gaps.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
    ${r.next.length ? `<b>Что проверить</b><ul>${r.next.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}`;

  root.querySelector('#verList').addEventListener('input', e => {
    const box = e.target.closest('.ver'); if (!box) return;
    const v = B.versions.find(x => x.id === box.dataset.v); v[e.target.dataset.f] = e.target.value; ctx.save();
  });

  async function verAction(id, act) {
    const v = B.versions.find(x => x.id === id); if (!v) return;
    if (act === 'del') { B.versions = B.versions.filter(x => x !== v); renderVersions(); ctx.save(); return; }
    const out = root.querySelector('#vr-' + id);
    out.innerHTML = '<p class="muted small">АДА изучает доску…</p>';
    try { v.check = await ctx.analyze(v, boardText()); }
    catch { v.check = ctx.localAnalyze(v); }
    out.innerHTML = checkHTML(v.check); ctx.save();
  }

  draw(); renderVersions();
  // начальная прокрутка к центру доски
  const wrap = root.querySelector('#bdWrap');
  requestAnimationFrame(() => { wrap.scrollLeft = Math.max(0, 760 - wrap.clientWidth / 2); wrap.scrollTop = Math.max(0, 420 - wrap.clientHeight / 2); });
}
