// "Cek update": one tap checks for a newer Celengan and applies it.
// Web: loads the new version (fresh service worker + reload). Android app: downloads the newest APK from
// GitHub Releases and opens the installer (Android always asks for one confirmation tap).
import { isNative, Native } from './native.jsx';

export const RELEASES_API = 'https://api.github.com/repos/thurzen/celengan/releases/latest';

export function cmpVersion(a, b) {
  const x = String(a).replace(/^v/, '').split('.').map(Number), y = String(b).replace(/^v/, '').split('.').map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d; }
  return 0;
}

// newest version published for this kind of install
export async function latestVersion() {
  if (isNative) {
    const rel = await fetch(RELEASES_API, { cache: 'no-store' }).then((r) => { if (!r.ok) throw new Error('GitHub tidak bisa dihubungi'); return r.json(); });
    const apk = (rel.assets || []).find((a) => /\.apk$/i.test(a.name));
    return { version: String(rel.tag_name || '').replace(/^v/, ''), url: apk?.browser_download_url, notes: rel.body || '' };
  }
  const r = await fetch('./version.json?t=' + Date.now(), { cache: 'no-store' });
  if (!r.ok) throw new Error('Tidak bisa memeriksa versi');
  return { version: (await r.json()).version };
}

async function applyWeb() {
  const reg = await navigator.serviceWorker?.getRegistration();
  if (reg) {
    // fetch the new worker; it activates itself (skipWaiting + clients.claim), then the page reloads onto it
    const changed = new Promise((res) => {
      navigator.serviceWorker.addEventListener('controllerchange', res, { once: true });
      setTimeout(res, 4000);
    });
    await reg.update().catch(() => {});
    await changed;
  }
  location.reload();
}

// returns { status: 'latest' | 'updating' | 'downloading', version }
export async function checkAndUpdate(current) {
  const { version, url } = await latestVersion();
  if (!version || cmpVersion(version, current) <= 0) return { status: 'latest', version: version || current };
  if (isNative) {
    if (!url) throw new Error('APK versi ' + version + ' belum siap diunduh, coba beberapa menit lagi');
    await Native.installApk({ url, version });
    return { status: 'downloading', version };
  }
  setTimeout(applyWeb, 700);
  return { status: 'updating', version };
}

// version of the installed app (APK) or the running web app
export async function currentVersion(webVersion) {
  if (!isNative) return webVersion;
  try { return (await Native.appVersion()).name || webVersion; } catch { return webVersion; }
}
