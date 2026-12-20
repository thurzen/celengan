// Service worker on the page side: register, notice a waiting update, apply it only when it is safe.
// "Safe" = no sheet or page open and nothing being typed. The AddTxn draft is kept in sessionStorage,
// so even an update applied in the background loses nothing.
let reg = null;
const listeners = new Set();
export const onUpdateReady = (fn) => { listeners.add(fn); if (reg?.waiting && navigator.serviceWorker.controller) fn(); return () => listeners.delete(fn); };
const ready = () => listeners.forEach((fn) => fn());

export function safeToReload(doc = document) {
  const a = doc.activeElement;
  const typing = a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.isContentEditable);
  return !typing && !doc.documentElement.dataset.layer;
}

export function registerSW() {
  if (!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.register('./sw.js').then((r) => {
    reg = r;
    if (r.waiting && navigator.serviceWorker.controller) ready();
    r.addEventListener('updatefound', () => {
      const w = r.installing;
      w?.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) ready(); });
    });
    // look for a new build whenever the app comes back to the front
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) r.update().catch(() => {});
      // left in the background with an update waiting and nothing open: apply it quietly
      else if (r.waiting && safeToReload()) applyUpdate();
    });
  }).catch(() => {});
}

export const hasWaiting = () => !!reg?.waiting;

// activate the waiting worker, then reload once it controls the page
export function applyUpdate() {
  const w = reg?.waiting;
  if (!w) { location.reload(); return; }
  navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true });
  w.postMessage('skip');
}

export async function checkNow() {
  if (!reg) return false;
  await reg.update().catch(() => {});
  if (reg.waiting) return true;
  if (!reg.installing) return false;
  return new Promise((res) => { const w = reg.installing; w.addEventListener('statechange', () => w.state === 'installed' && res(true)); setTimeout(() => res(!!reg.waiting), 8000); });
}
