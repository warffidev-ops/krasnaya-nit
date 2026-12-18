// Офлайн для версии на телефоне: вся игра кладётся в кэш при установке.
// Свои файлы сначала берутся из сети (чтобы обновления приходили сразу), без сети — из кэша.
// Шрифты Google кэшируются при первом открытии.
const V = 'krasnaya-nit-v23';
const FILES = ['./', 'index.html', 'manifest.webmanifest', 'css/style.css',
  'data/cases.js', 'data/cases2.js', 'data/cases3.js', 'data/cases4.js', 'data/cases5.js',
  'js/app.js', 'js/ai.js', 'js/art.js', 'js/board.js', 'js/engine.js', 'js/gen.js', 'js/mech.js', 'js/mech2.js',
  'js/photo.js', 'js/props.js', 'js/sfx.js', 'js/amb.js', 'js/store.js', 'js/auth.js', 'js/account.js', 'js/avatar.js',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(V).then(c => c.addAll(FILES.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const u = new URL(e.request.url);
  if (u.origin === location.origin) {
    e.respondWith(fetch(e.request.url, { cache: 'no-cache' })
      .then(r => { if (r.ok) { const c = r.clone(); caches.open(V).then(x => x.put(e.request, c)); } return r; })
      .catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('index.html'))));
  } else if (/fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)) {
    e.respondWith(caches.match(e.request).then(hit => hit || fetch(e.request).then(r => { const c = r.clone(); caches.open(V).then(x => x.put(e.request, c)); return r; })));
  }
});
