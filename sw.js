/* مقرأة دار السعادة — service worker */
const CACHE = 'maqraa-v13';
const SHELL = ['./', './index.html', './manifest.json', './icon-192.png', './icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys =>
    Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))
  ).then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;                       // الحفظ بيعدّي للشبكة مباشرة
  const url = new URL(req.url);
  if (url.hostname.indexOf('script.google.com') >= 0) return; // لا نكاش API جوجل
  if (url.origin !== location.origin) return;

  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req).then(res => {
        // مينفعش نكاش صفحة مش التطبيق (مثلاً صفحة README) على إنها shell
        const ct = res.headers.get('content-type') || '';
        if (res.ok && ct.indexOf('text/html') >= 0){
          const copy = res.clone();
          copy.text().then(txt => {
            if (txt.indexOf('مقرأة دار السعادة') >= 0) caches.open(CACHE).then(c => c.put('./index.html', new Response(txt, {headers: {'Content-Type': 'text/html; charset=utf-8'}})));
          }).catch(() => {});
        }
        return res;
      }).catch(() => caches.match('./index.html'))
    );
    return;
  }

  e.respondWith(
    caches.match(req).then(hit => hit || fetch(req).then(res => {
      const copy = res.clone();
      caches.open(CACHE).then(c => c.put(req, copy));
      return res;
    }).catch(() => hit))
  );
});
