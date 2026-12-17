// Своё фото детектива: выбрать снимок, подвинуть и приблизить в рамке, при желании сделать чёрно-белым.
// Результат — маленький JPEG (data: URL) в профиле: хранится на устройстве и синхронизируется с аккаунтом.
// ctx: { openDlg(html, cls), closeDlg(), toast(text), current: dataURL | undefined, save(dataURL | null) }

const W = 240, H = 264;            // размер готового фото (пропорции нарисованного портрета 300×330)
const MAX_FILE = 25 * 1024 * 1024;  // больше — скорее всего не фото
const MAX_URL = 120_000;           // готовое фото обычно 10–40 тысяч символов

/** Безопасно ли показывать это как картинку (данные могли прийти из облака). */
export const validAvatar = v => typeof v === 'string' && v.length < MAX_URL && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(v);

let ctx, img = null, z = 1, ox = 0, oy = 0, base = 1;

export function openAvatar(c) {
  ctx = c; img = null;
  ctx.openDlg(`<h3>Фото детектива</h3>
    <p class="small muted">Выберите снимок и подвиньте его в рамке. Фото видите только вы.</p>
    <div class="av-stage" id="avStage">
      <canvas id="avCv" width="${W * 2}" height="${H * 2}" aria-label="Рамка для фото: перетащите снимок, чтобы выбрать кадр" role="img"></canvas>
      <div class="av-empty" id="avEmpty">${validAvatar(ctx.current) ? `<img src="${ctx.current}" alt="Текущее фото">` : '<span>Снимок ещё не выбран</span>'}</div>
    </div>
    <div class="av-ctl" id="avCtl" hidden>
      <label class="av-zoom"><span>Приблизить</span><input type="range" id="avZoom" min="1" max="4" step="0.01" value="1"></label>
      <label class="av-chk"><input type="checkbox" id="avNoir"> Чёрно-белое, как в архиве</label>
    </div>
    <p class="acc-err" id="avErr" role="alert"></p>
    <div class="row av-btns">
      <label class="btn ghost av-pick">Выбрать фото<input type="file" id="avFile" accept="image/*"></label>
      <button class="btn red" id="avSave" disabled>Сохранить</button>
    </div>
    ${validAvatar(ctx.current) ? '<p class="acc-links"><button type="button" class="lnk" id="avReset">Вернуть нарисованный портрет</button></p>' : ''}`, 'acc-dlg av-dlg');

  const card = document.querySelector('#dlg .dlg-card'), $ = s => card.querySelector(s);
  $('#avFile').addEventListener('change', e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) load(f, card); });
  $('#avZoom').addEventListener('input', e => zoomTo(+e.target.value, W / 2, H / 2, card));
  $('#avNoir').addEventListener('change', () => draw(card));
  $('#avSave').addEventListener('click', () => {
    const url = render(W, H, $('#avNoir').checked);
    if (!validAvatar(url)) { $('#avErr').textContent = 'Не получилось сохранить фото. Попробуйте другой снимок.'; return; }
    ctx.save(url); ctx.closeDlg(); ctx.toast('Фото обновлено');
  });
  $('#avReset')?.addEventListener('click', () => { ctx.save(null); ctx.closeDlg(); ctx.toast('Вернули нарисованный портрет'); });
  drag(card);
}

function load(file, card) {
  const err = card.querySelector('#avErr');
  err.textContent = '';
  if (!/^image\//.test(file.type) && !/\.(jpe?g|png|webp|gif|heic|heif|avif|bmp)$/i.test(file.name)) { err.textContent = 'Это не картинка. Выберите фото.'; return; }
  if (file.size > MAX_FILE) { err.textContent = 'Файл слишком большой. Выберите снимок поменьше.'; return; }
  decode(file).then(im => {
    img = im; base = Math.max(W / im.w, H / im.h); z = 1;
    ox = (W - im.w * base) / 2; oy = (H - im.h * base) / 2;
    card.querySelector('#avZoom').value = '1';
    card.querySelector('#avEmpty').hidden = true;
    card.querySelector('#avCtl').hidden = false;
    card.querySelector('#avSave').disabled = false;
    draw(card);
  }).catch(() => { err.textContent = 'Не получилось открыть эту картинку. Попробуйте JPG или PNG.'; });
}

/** Открыть картинку: сначала createImageBitmap (учитывает поворот снимка), потом через <img>, потом через FileReader.
 *  Несколько способов нужны из-за встроенного браузера Android: там <img> из blob: иногда не открывает файл из галереи. */
async function decode(file) {
  const viaImg = url => new Promise((ok, no) => {
    const im = new Image();
    im.onload = () => im.naturalWidth ? ok({ src: im, w: im.naturalWidth, h: im.naturalHeight }) : no(new Error('empty image'));
    im.onerror = () => no(new Error('img decode'));
    im.src = url;
  });
  const tries = [
    async () => { const b = await createImageBitmap(file, { imageOrientation: 'from-image' }); return { src: b, w: b.width, h: b.height }; },
    async () => { const u = URL.createObjectURL(file); try { return await viaImg(u); } finally { URL.revokeObjectURL(u); } },
    async () => viaImg(await new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(r.error || new Error('read')); r.readAsDataURL(file); })),
  ];
  let last;
  for (const t of tries) { try { return await t(); } catch (e) { last = e; } }
  throw last;
}

/** Не даём снимку отъехать так, чтобы в рамке появилась пустота. */
function clamp() {
  const s = base * z, iw = img.w * s, ih = img.h * s;
  ox = Math.min(0, Math.max(W - iw, ox)); oy = Math.min(0, Math.max(H - ih, oy));
}

/** Приблизить относительно точки (cx, cy) рамки. */
function zoomTo(nz, cx, cy, card) {
  if (!img) return;
  nz = Math.min(4, Math.max(1, nz));
  const k = nz / z;
  ox = cx - (cx - ox) * k; oy = cy - (cy - oy) * k; z = nz;
  clamp(); card.querySelector('#avZoom').value = String(z); draw(card);
}

function draw(card) {
  if (!img) return;
  const cv = card.querySelector('#avCv'), g = cv.getContext('2d'), k = cv.width / W;
  g.fillStyle = '#111'; g.fillRect(0, 0, cv.width, cv.height);
  const s = base * z * k;
  g.drawImage(img.src, ox * k, oy * k, img.w * s, img.h * s);
  cv.classList.toggle('noir', card.querySelector('#avNoir').checked);
}

/** Готовое фото нужного размера. Чёрно-белый вариант считается по пикселям (filter у canvas есть не везде). */
function render(w, h, noir) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const g = cv.getContext('2d'), s = base * z;
  g.fillStyle = '#111'; g.fillRect(0, 0, w, h);
  g.imageSmoothingQuality = 'high';
  g.drawImage(img.src, ox, oy, img.w * s, img.h * s);
  if (noir) {
    const d = g.getImageData(0, 0, w, h), p = d.data;
    for (let i = 0; i < p.length; i += 4) {
      const y = 0.299 * p[i] + 0.587 * p[i + 1] + 0.114 * p[i + 2];
      const c = Math.max(0, Math.min(255, (y - 128) * 1.18 + 122));
      p[i] = c + 4; p[i + 1] = c; p[i + 2] = c - 4; // лёгкий тёплый тон старой фотобумаги
    }
    g.putImageData(d, 0, 0);
  }
  return cv.toDataURL('image/jpeg', 0.85);
}

/** Перетаскивание пальцем или мышью, щипок двумя пальцами и колесо мыши для приближения. */
function drag(card) {
  const cv = card.querySelector('#avCv'), pts = new Map();
  let pinch = null;
  const pos = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * W / r.width, (e.clientY - r.top) * H / r.height]; };
  cv.addEventListener('pointerdown', e => { if (!img) return; try { cv.setPointerCapture(e.pointerId); } catch { /* палец уже отпущен */ } pts.set(e.pointerId, pos(e)); pinch = null; });
  cv.addEventListener('pointermove', e => {
    if (!img || !pts.has(e.pointerId)) return;
    const [x, y] = pos(e), [px, py] = pts.get(e.pointerId);
    pts.set(e.pointerId, [x, y]);
    if (pts.size === 2) {
      const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (pinch) zoomTo(z * d / pinch, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, card);
      pinch = d; return;
    }
    ox += x - px; oy += y - py; clamp(); draw(card);
  });
  const up = e => { pts.delete(e.pointerId); pinch = null; };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('wheel', e => { if (!img) return; e.preventDefault(); const [x, y] = pos(e); zoomTo(z * (e.deltaY < 0 ? 1.1 : 1 / 1.1), x, y, card); }, { passive: false });
}
