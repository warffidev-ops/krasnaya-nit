// Проверка дел: ссылки на существующие id, минимумы ТЗ и достижимость всего (BFS по всем способам получить улику).
const root = process.argv[2];
const { CASES } = await import('file:///' + root + '/data/cases.js');
const { genCase } = await import('file:///' + root + '/js/gen.js');

function check(C, quiet) {
  const errs = [], warn = [];
  const items = new Set(C.items.map(i => i.id)), sts = new Set(Object.keys(C.st)), lids = new Set(C.links.map(l => l.id));
  const sids = new Set(C.suspects.map(s => s.id));
  const isIt = id => items.has(id) || sts.has(id);
  const qids = new Set(C.suspects.flatMap(s => s.qs.map(q => q.id)));
  const known = id => isIt(id) || lids.has(id) || qids.has(id);
  const req = (cond, msg) => { if (!cond) errs.push(msg); };
  req(C.suspects.length >= 4, 'меньше 4 подозреваемых');
  req(C.items.length >= 10, 'меньше 10 улик: ' + C.items.length);
  for (const [k, v] of Object.entries(C.st)) req(sids.has(v[0]), 'st ' + k + ' -> нет подозреваемого ' + v[0]);
  const dup = [...C.items.map(i => i.id), ...Object.keys(C.st)].filter((x, i, a) => a.indexOf(x) !== i); req(!dup.length, 'дубли id: ' + dup);
  for (const s of C.suspects) for (const q of s.qs) {
    req(q.st ? sts.has(q.st) : !!q.a, `q ${q.id}: нет ответа/показания ${q.st}`);
    if (q.st) req(C.st[q.st][0] === s.id, `q ${q.id}: показание ${q.st} чужое`);
    req(!q.need || known(q.need), `q ${q.id}: need ${q.need}`);
    (q.un || []).forEach(u => req(isIt(u), `q ${q.id}: un ${u}`));
  }
  for (const [k, r] of Object.entries(C.pres)) {
    const [s, i] = k.split('|'); req(sids.has(s) && isIt(i), 'pres ' + k);
    req(r.a || sts.has(r.st), 'pres ' + k + ' без ответа'); (r.un || []).forEach(u => req(isIt(u), 'pres ' + k + ' un ' + u));
    if (r.st) req(C.st[r.st][0] === s, 'pres ' + k + ': показание чужое');
  }
  for (const l of C.links) {
    req(isIt(l.a) && isIt(l.b), `link ${l.id}: ${l.a}/${l.b}`);
    (l.un || []).forEach(u => req(isIt(u), `link ${l.id} un ${u}`));
    if (l.press) { req(sids.has(l.press.s) && (sts.has(l.press.st) || (!l.press.st && l.press.a)), `link ${l.id} press`); (l.press.un || []).forEach(u => req(isIt(u), `link ${l.id} press un ${u}`)); if (l.press.st) req(C.st[l.press.st][0] === l.press.s, `link ${l.id}: press-показание чужое`); }
  }
  const pairs = C.links.map(l => [l.a, l.b].sort().join('+')); pairs.forEach((p, i) => req(pairs.indexOf(p) === i, 'дубль пары ' + p));
  C.hints.forEach(h => req(!h.done || known(h.done), 'hint done ' + h.done));
  const S = C.sol; req(sids.has(S.culprit), 'sol.culprit');
  req(S.motive < S.motives.length && S.method < S.methods.length, 'sol индексы');
  S.keys.forEach(k => req(isIt(k), 'sol.keys ' + k));
  req(C.links.some(l => l.k === 'contra'), 'нет противоречий');

  // BFS
  const found = new Set(C.items.filter(i => i.start).map(i => i.id)), links = new Set(), asked = new Set();
  const has = id => !id || found.has(id) || links.has(id) || asked.has(id);
  const add = ids => { let ch = false; for (const id of ids || []) if (isIt(id) && !found.has(id)) { found.add(id); ch = true; } return ch; };
  let changed = true, rounds = 0;
  while (changed && rounds++ < 200) {
    changed = false;
    for (const s of C.suspects) for (const q of s.qs) if (has(q.need)) { if (!asked.has(q.id)) { asked.add(q.id); changed = true; } changed = add([q.st, ...(q.un || [])].filter(Boolean)) || changed; }
    for (const [k, r] of Object.entries(C.pres)) { const [, i] = k.split('|'); if (found.has(i)) changed = add([r.st, ...(r.un || [])].filter(Boolean)) || changed; }
    for (const l of C.links) if (found.has(l.a) && found.has(l.b)) {
      if (!links.has(l.id)) { links.add(l.id); changed = true; }
      changed = add(l.un) || changed;
      if (l.press) changed = add([l.press.st, ...(l.press.un || [])].filter(Boolean)) || changed;
    }
    // механики
    if (C.scene?.rooms) for (const r of C.scene.rooms) for (const sp of r.spots) if (sp.item) changed = add([sp.item]) || changed;
    if (C.scene?.safe && found.has('safe')) changed = add([C.scene.safe.reward]) || changed;
    if (C.tape && found.has('tape')) changed = add(C.tape.marks.map(m => m.item).filter(Boolean)) || changed;
    if (C.timeline && C.timeline.events.filter(e => e.who).every(e => has(e.src))) changed = add([C.timeline.reward]) || changed;
    if (C.map?.lock && C.map.lock.need.every(has)) { const L = C.links.find(l => l.id === C.map.lock.link); if (!links.has(L.id)) { links.add(L.id); changed = true; } changed = add(L.un) || changed; }
    if (C.cctv) changed = add(C.cctv.marks.flatMap(m => m.un)) || changed;
    if (C.lab) for (const L of C.lab.latents) if (has(L.need)) changed = add(L.un) || changed;
    if (C.phone && found.has(C.phone.item)) for (const a of C.phone.apps) { changed = add(a.un) || changed; for (const c of a.chats || []) changed = add(c.un) || changed; for (const s of a.subs || []) changed = add(s.un) || changed; }
  }
  const missI = [...items, ...sts].filter(x => !found.has(x)), missL = [...lids].filter(x => !links.has(x));
  if (missI.length) errs.push('недостижимы: ' + missI.join(', '));
  if (missL.length) errs.push('недостижимы связи: ' + missL.join(', '));
  // механика-конфиги
  if (C.cctv) { C.cctv.marks.forEach(m => m.un.forEach(u => req(items.has(u), 'cctv un ' + u))); }
  if (C.lab) C.lab.latents.forEach(L => { req(L.who === 'x' || sids.has(L.who), 'lab who ' + L.who); L.un.forEach(u => req(items.has(u), 'lab un ' + u)); req(!L.need || known(L.need), 'lab need'); });
  if (C.phone) { req(items.has(C.phone.item), 'phone item'); C.phone.apps.forEach(a => (a.items || []).forEach(i => req(items.has(i), 'phone gallery ' + i))); }
  // Сколько противоречий против убийцы и против остальных
  const by = id => C.st[id]?.[0];
  const contra = C.links.filter(l => l.k === 'contra');
  const per = {}; contra.forEach(l => { const w = l.press?.s || by(l.a) || by(l.b) || '?'; per[w] = (per[w] || 0) + 1; });
  if (!quiet) console.log(`№${C.id} «${C.title}»: подозреваемых ${C.suspects.length}, улик ${C.items.length}, показаний ${sts.size}, связей ${C.links.length} (противоречий ${contra.length}: ${JSON.stringify(per)}), раундов ${rounds}`);
  return { errs, warn };
}

let bad = 0;
for (const C of CASES) { const r = check(C); if (r.errs.length) { bad++; console.log('  ОШИБКИ:', r.errs.join(' | ')); } }
let gbad = 0; for (let s = 1; s <= 300; s++) { const r = check(genCase(s), true); if (r.errs.length) { gbad++; if (gbad < 4) console.log('gen', s, r.errs.join(' | ')); } }
console.log('Генератор: проблемных', gbad, 'из 300');
console.log(bad ? 'ЕСТЬ ОШИБКИ' : 'ВСЕ ДЕЛА ПРОХОДИМЫ');
