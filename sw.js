// Offline cache: network-first for the page, cache-first for hashed assets.
// The build (scripts/sw.js) fills in CACHE (one name per build) and PRECACHE (every file the app needs
// offline), so a release never needs a manual bump. User data lives in localStorage, which no update touches.
const CACHE = 'celengan-990be63044';
const PRECACHE = ["./","./apple-touch-icon.png","./assets/JsBarcode-D5pqV_nA.js","./assets/_commonjsHelpers-Cpj98o6Y.js","./assets/index-C2BXNto2.js","./assets/index-CxQydisq.css","./assets/index-Mt71Ivms.js","./assets/node.browser-BhCEqure.js","./assets/node.browser-kzF1z90P.js","./assets/ocr-CVtLab-P.js","./assets/paper-DFSCMrEV.js","./assets/pdf-CfZJMOwX.js","./assets/qrcode-C2_U8-rg.js","./assets/receipt-ai-CmY4WJbN.js","./assets/xlsx-CVny20fG.js","./icon-192.png","./icon-512.png","./icon-maskable-512.png","./icon.svg","./manifest.webmanifest","./splash/1125x2436.png","./splash/1170x2532.png","./splash/1179x2556.png","./splash/1206x2622.png","./splash/1242x2208.png","./splash/1242x2688.png","./splash/1284x2778.png","./splash/1290x2796.png","./splash/1320x2868.png","./splash/640x1136.png","./splash/750x1334.png","./splash/828x1792.png"];
const KEEP = ['celengan-share', 'celengan-alerts']; // not app code: never cleared by an update

self.addEventListener('install', (e) => {
  // no skipWaiting here: the open app keeps its version until the person taps "Muat ulang"
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(PRECACHE)));
});

self.addEventListener('message', (e) => { if (e.data === 'skip') self.skipWaiting(); });

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE && !KEEP.includes(k)).map((k) => caches.delete(k)))));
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
          if (res.ok && !res.redirected) caches.open(CACHE).then((c) => c.put('./', res.clone()));
          return res;
        })
        .catch(() => caches.match('./', { ignoreSearch: true })),
    );
    return;
  }
  e.respondWith(
    caches.match(req, { ignoreVary: true, ignoreSearch: false }).then(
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
