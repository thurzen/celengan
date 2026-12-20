// Every write to localStorage goes through here. A full phone must never freeze a save or
// pretend it worked: old safety copies are dropped first, user data last (never).
const SNAPS = 'celengan.snaps';
// things that can be thrown away to make room, cheapest first
const SPARE = [SNAPS, 'celengan.devCaptures', 'celengan.upd', 'celengan.ocrCache'];

let onFull = null;
export const onStorageFull = (fn) => { onFull = fn; };

const isQuota = (e) => e && (e.name === 'QuotaExceededError' || e.name === 'NS_ERROR_DOM_QUOTA_REACHED' || e.code === 22 || e.code === 1014);

// drop old snapshots one at a time (oldest first), then the other spare keys
export function freeSpace(protect) {
  try {
    const list = JSON.parse(localStorage.getItem(SNAPS) || '[]');
    if (list.length && protect !== SNAPS) {
      list.pop();
      if (list.length) localStorage.setItem(SNAPS, JSON.stringify(list)); else localStorage.removeItem(SNAPS);
      return true;
    }
  } catch { try { localStorage.removeItem(SNAPS); return true; } catch {} }
  for (const k of SPARE) if (k !== protect && localStorage.getItem(k) != null) { localStorage.removeItem(k); return true; }
  return false;
}

// true only when the value is really stored
export function safeSet(key, value, { critical = false } = {}) {
  for (let i = 0; i < 12; i++) {
    try { localStorage.setItem(key, value); return true; }
    catch (e) {
      if (!isQuota(e) && i > 0) break;
      if (!freeSpace(key)) break;
    }
  }
  if (critical) onFull?.(key);
  return false;
}

export const safeGet = (key) => { try { return localStorage.getItem(key); } catch { return null; } };

// rough bytes used by this app, for the "storage full" sheet
export function usage() {
  let total = 0; const parts = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i), n = (localStorage.getItem(k) || '').length * 2;
      total += n; parts.push([k, n]);
    }
  } catch {}
  return { total, parts: parts.sort((a, b) => b[1] - a[1]) };
}
