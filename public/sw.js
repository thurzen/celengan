// Offline cache: network-first for the page, cache-first for hashed assets.
const CACHE = 'celengan-v26';

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(['./', './index.html', './manifest.webmanifest', './icon.svg', './icon-192.png'])));
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))));
  self.clients.claim();
});

// the phone's Share menu posts files here (see share_target in the manifest)
async function takeShare(req) {
  const form = await req.formData();
  const files = form.getAll('files').filter((f) => f && f.size);
  const q = new URLSearchParams();
  for (const k of ['title', 'text', 'url']) { const v = form.get(k); if (v) q.set(k, v); }
  if (files.length) {
    const cache = await caches.open('celengan-share');
    for (const k of await cache.keys()) await cache.delete(k);
    await Promise.all(files.map((f, i) => cache.put(`./__shared/${Date.now()}-${i}`, new Response(f, { headers: { 'content-type': f.type || 'application/octet-stream', 'x-name': encodeURIComponent(f.name || 'file') } }))));
    q.set('sharefiles', String(files.length));
  }
  return Response.redirect('./?' + q.toString(), 303);
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method === 'POST' && new URL(req.url).pathname.endsWith('/share-target')) { e.respondWith(takeShare(req)); return; }
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req)
        .then((res) => {
          caches.open(CACHE).then((c) => c.put('./index.html', res.clone()));
          return res;
        })
        .catch(() => caches.match('./index.html')),
    );
    return;
  }
  e.respondWith(
    caches.match(req).then(
      (hit) =>
        hit ||
        fetch(req).then((res) => {
          if (res.ok) caches.open(CACHE).then((c) => c.put(req, res.clone()));
          return res;
        }),
    ),
  );
});
