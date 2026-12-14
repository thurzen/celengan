// Offline cache: network-first for the page, cache-first for hashed assets.
const CACHE = 'celengan-v33';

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
  // the update check must always see the live version, never a cached one
  if (new URL(req.url).pathname.endsWith('/version.json')) { e.respondWith(fetch(req, { cache: 'no-store' })); return; }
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

// ---------- ticket countdown: background check + tap to open ----------
async function ticketAlerts() {
  const c = await caches.open('celengan-alerts');
  const res = await c.match('./__alerts.json');
  if (!res) return;
  const { on, list } = await res.json();
  if (!on) return;
  const seenRes = await c.match('./__shown.json');
  const seen = new Set(seenRes ? await seenRes.json() : []);
  const now = Date.now();
  for (const m of list || []) {
    if (m.at > now || m.at < now - 3 * 36e5 || seen.has(m.key)) continue;
    await self.registration.showNotification(m.title, { body: m.body, icon: './icon-192.png', badge: './icon-192.png', tag: 'tix-' + m.key, data: { pass: m.pass }, vibrate: [80, 60, 80] });
    seen.add(m.key);
  }
  await c.put('./__shown.json', new Response(JSON.stringify([...seen].slice(-300))));
}
self.addEventListener('periodicsync', (e) => { if (e.tag === 'celengan-tix') e.waitUntil(ticketAlerts()); });
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const pass = e.notification.data && e.notification.data.pass;
  const url = new URL(pass ? './?pass=' + encodeURIComponent(pass) : './', self.registration.scope).href;
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const w = wins.find((x) => x.url.startsWith(self.registration.scope));
    if (w) { await w.focus(); return w.navigate(url); }
    return self.clients.openWindow(url);
  })());
});
