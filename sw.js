// Offline cache for the app shell. Bump VERSION on every release.
const VERSION = 'dilapp-v22';
const FILES = ['./', 'index.html', 'manifest.webmanifest', 'logo.png', 'template.docx', 'tpl-parts.json', 'titleblock-a3.pdf',
  'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png',
  'lib/jszip.min.js', 'lib/pdf-lib.min.js', 'lib/pdf.min.js', 'lib/pdf.worker.min.js',
  'js/store.js', 'js/viewer.js', 'js/maps.js', 'js/report.js', 'js/docx.js', 'js/app.js'];
self.addEventListener('install', e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  // network first (so updates arrive), cache fallback when offline
  e.respondWith(fetch(u.href, { cache: 'no-cache', credentials: 'same-origin' }).then(r => { const c = r.clone(); caches.open(VERSION).then(ca => ca.put(e.request, c)); return r; }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
