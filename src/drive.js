// Google Drive backup in the hidden per-app folder ("appDataFolder").
// Scope drive.appdata: Celengan can only see the files it created there, nothing else in Drive.
const SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
const API = 'https://www.googleapis.com/drive/v3';
const KEEP = 10; // how many backups to keep
// OAuth Web client of the owner's Google Cloud project (public identifier, not a secret)
export const DEFAULT_CLIENT_ID = '601589122036-u2b2ttuga2cn04v0lurli3nftq8bo1di.apps.googleusercontent.com';

let gisPromise = null;
function loadGis() {
  if (window.google?.accounts?.oauth2) return Promise.resolve();
  if (!gisPromise)
    gisPromise = new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = 'https://accounts.google.com/gsi/client';
      s.async = true;
      s.onload = res;
      s.onerror = () => { gisPromise = null; rej(new Error('Tidak bisa memuat Google. Cek koneksi.')); };
      document.head.appendChild(s);
    });
  return gisPromise;
}

let token = null; // { value, exp } kept in memory only
export const hasToken = () => token && token.exp > Date.now() + 60000;

// interactive=true shows Google's consent screen; false re-uses the earlier grant
// (Google may still flash a small window). Must be called soon after a tap.
export async function getToken(clientId, interactive = false) {
  if (hasToken()) return token.value;
  await loadGis();
  return new Promise((resolve, reject) => {
    const tc = window.google.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: SCOPE,
      callback: (r) => {
        if (r.error || !r.access_token) return reject(new Error(r.error_description || r.error || 'Ditolak'));
        token = { value: r.access_token, exp: Date.now() + (r.expires_in || 3600) * 1000 };
        resolve(token.value);
      },
      error_callback: (e) => reject(new Error(e?.type === 'popup_closed' ? 'Jendela Google ditutup' : e?.message || 'Gagal masuk Google')),
    });
    tc.requestAccessToken({ prompt: interactive ? 'consent' : '' });
  });
}

export function signOut() {
  if (token && window.google?.accounts?.oauth2) window.google.accounts.oauth2.revoke(token.value, () => {});
  token = null;
}

async function api(path, opts = {}) {
  const r = await fetch(path.startsWith('http') ? path : API + path, {
    ...opts,
    headers: { Authorization: `Bearer ${token.value}`, ...(opts.headers || {}) },
  });
  if (r.status === 401) { token = null; throw new Error('Sesi Google habis, hubungkan ulang'); }
  if (!r.ok) throw new Error('Drive error ' + r.status);
  return r;
}

export async function listBackups() {
  const q = new URLSearchParams({ spaces: 'appDataFolder', fields: 'files(id,name,createdTime,size)', orderBy: 'createdTime desc', pageSize: '50' });
  const j = await (await api('/files?' + q)).json();
  return j.files || [];
}

export async function uploadBackup(text) {
  const name = `celengan-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
  const boundary = 'celengan' + Math.random().toString(36).slice(2);
  const body =
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n` +
    JSON.stringify({ name, parents: ['appDataFolder'] }) +
    `\r\n--${boundary}\r\nContent-Type: application/json\r\n\r\n` +
    text +
    `\r\n--${boundary}--`;
  await api('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart', {
    method: 'POST',
    headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
    body,
  });
  // prune old copies
  const files = await listBackups();
  await Promise.all(files.slice(KEEP).map((f) => api('/files/' + f.id, { method: 'DELETE' }).catch(() => {})));
  return name;
}

export async function downloadBackup(id) {
  return (await api(`/files/${id}?alt=media`)).json();
}
