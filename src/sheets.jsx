// Google Sheets "server" (Apps Script in the user's own Google account): backup to a readable Sheet,
// sync between phones, and free Google OCR for receipts.
import { useEffect, useRef, useState } from 'react';
import { Sheet, Copy, Link2, UploadCloud, DownloadCloud, ExternalLink, Check, RefreshCw, Smartphone, Unplug } from 'lucide-react';
import { useStore } from './store.jsx';
import { useNav, PageHeader, Field, toast } from './ui.jsx';
import { activeProfileId, activeProfile } from './profiles.js';
import { stateToSheets, SHEETS } from './importer.jsx';
import { restoreFrom } from './backup.jsx';
import { APPS_SCRIPT } from './sheetsScript.js';

export const deviceId = () => {
  let d = localStorage.getItem('celengan.device');
  if (!d) { d = Math.random().toString(36).slice(2, 10); localStorage.setItem('celengan.device', d); }
  return d;
};
const newToken = () => Array.from(crypto.getRandomValues(new Uint8Array(18)), (b) => b.toString(36).padStart(2, '0')).join('').slice(0, 24);

// Apps Script web apps accept a "simple" POST (text/plain, no custom headers), which avoids CORS preflight.
export async function sheetsCall(cfg, action, payload = {}) {
  const res = await fetch(cfg.url, { method: 'POST', body: JSON.stringify({ action, token: cfg.token, ...payload }), redirect: 'follow' });
  if (!res.ok) throw new Error('Server ' + res.status);
  let j;
  try { j = await res.json(); } catch { throw new Error('Balasan bukan dari Celengan. Cek alamat Web App & aksesnya "Anyone".'); }
  if (!j.ok) {
    if (j.error === 'unauthorized') throw new Error('Kode sinkron salah. Samakan dengan HP pertama.');
    if (j.error === 'drive-service') throw new Error('Aktifkan Services → Drive API di Apps Script untuk OCR Google.');
    throw new Error(j.error || 'Gagal');
  }
  return j;
}

const tablesOf = (state) => {
  const t = stateToSheets(state);
  return Object.fromEntries(Object.entries(t).map(([k, rows]) => [k, [SHEETS[k], ...rows]]));
};
const label = () => (activeProfileId() === 'main' ? '' : activeProfile().name);

export async function pushToSheets(state, setSettings) {
  const cfg = state.settings.sheets;
  // never send this phone's connection code inside the data
  const { sheets: _own, ...settings } = state.settings;
  const r = await sheetsCall(cfg, 'push', { profile: activeProfileId(), label: label(), device: deviceId(), state: { ...state, settings }, tables: tablesOf(state) });
  setSettings({ sheets: { ...cfg, lastPush: r.updatedAt } });
  return r;
}

// Automatic: send to the Sheet a little after changes; check for newer data from another phone on open
const syncOn = (state) => {
  const cfg = state.settings.sheets;
  return !!(cfg?.url && cfg?.token && cfg.auto !== false && activeProfileId() !== 'demo' && state.onboarded);
};

// mounted once in the app shell, so it runs on every tab
export function useSheetsAutoPush() {
  const { state, setSettings } = useStore();
  const busy = useRef(false);
  const on = syncOn(state);
  useEffect(() => {
    if (!on) return;
    const t = setTimeout(async () => {
      if (busy.current || !navigator.onLine) return;
      busy.current = true;
      try { await pushToSheets(state, setSettings); } catch {}
      busy.current = false;
    }, 12000);
    return () => clearTimeout(t);
  }, [state.txns, state.accounts, state.bills, state.assets, state.goals, state.categories, on]);
}

export function useSheetsSync() {
  const { state } = useStore();
  const cfg = state.settings.sheets;
  const [remote, setRemote] = useState(null);
  const on = syncOn(state);
  useEffect(() => {
    if (!on) return;
    sheetsCall(cfg, 'meta', { profile: activeProfileId() })
      .then((m) => { if (!m.empty && m.device !== deviceId() && m.updatedAt > (cfg.lastPull || 0) && m.updatedAt > (cfg.lastPush || 0)) setRemote(m); })
      .catch(() => {});
  }, [on]);
  return [remote, () => setRemote(null)];
}

export function SyncBanner() {
  const { state, dispatch, setSettings } = useStore();
  const nav = useNav();
  const [remote, dismiss] = useSheetsSync();
  if (!remote) return null;
  return (
    <div className="card inbox-banner">
      <Smartphone size={20} />
      <div className="grow">
        <div className="strong">Ada data lebih baru dari HP lain</div>
        <small className="muted">Disimpan ke Google Sheets {new Date(remote.updatedAt).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</small>
        <div className="row gap8 mt8">
          <button className="btn primary sm" onClick={async () => {
            try {
              const p = await sheetsCall(state.settings.sheets, 'pull', { profile: activeProfileId() });
              setSettings({ sheets: { ...state.settings.sheets, lastPull: p.updatedAt } });
              dismiss();
              restoreFrom(nav, dispatch, state, p.state);
            } catch (e) { toast(e.message); }
          }}>Lihat & gabungkan</button>
          <button className="btn ghost sm" onClick={() => { setSettings({ sheets: { ...state.settings.sheets, lastPull: remote.updatedAt } }); dismiss(); }}>Abaikan</button>
        </div>
      </div>
    </div>
  );
}

// receipt text through Google OCR
export async function googleOcr(state, dataUrl) {
  // the paper only, so Google sees large letters and the upload stays small
  const { cropPaper } = await import('./paper.js');
  const img = await cropPaper(dataUrl, { width: 1400, maxSide: 4200 }).catch(() => dataUrl);
  const r = await sheetsCall(state.settings.sheets, 'ocr', { image: img.split(',')[1] });
  return r.text || '';
}

// ---------- settings page ----------
export function SheetsPage() {
  const { state, s, setSettings, dispatch } = useStore();
  const nav = useNav();
  const cfg = s.sheets || {};
  const [url, setUrl] = useState(cfg.url || '');
  const [token, setToken] = useState(cfg.token || '');
  const [busy, setBusy] = useState('');
  const connected = !!(cfg.url && cfg.token && cfg.sheetUrl);

  const connect = async () => {
    const u = url.trim();
    if (!/^https:\/\/script\.google(usercontent)?\.com\/.+/.test(u)) return toast('Alamat harus dari script.google.com (diakhiri /exec)');
    const tk = token.trim() || newToken();
    setBusy('connect');
    try {
      const r = await sheetsCall({ url: u, token: tk }, 'ping');
      setSettings({ sheets: { url: u, token: tk, sheetUrl: r.url, auto: true } });
      setToken(tk);
      toast('Google Sheets terhubung ✓');
      await pushToSheets({ ...state, settings: { ...state.settings, sheets: { url: u, token: tk, sheetUrl: r.url, auto: true } } }, (p) => setSettings(p));
      toast('Data terkirim ke Google Sheets ✓');
    } catch (e) {
      toast(e.message === 'Failed to fetch' ? 'Tidak bisa menghubungi server. Cek alamat dan aksesnya "Anyone".' : e.message);
    }
    setBusy('');
  };
  const copy = (text, what) => navigator.clipboard?.writeText(text).then(() => toast(what + ' disalin')).catch(() => toast('Tidak bisa menyalin'));

  return (
    <div className="screen">
      <PageHeader title="Google Sheets" sub="Server gratis di akun Google-mu" />
      <div className="card pad sec-hero">
        <Sheet size={28} className="accent-text" />
        <div>
          <b>{connected ? 'Terhubung' : 'Belum terhubung'}</b>
          <p className="muted small">Semua transaksi, kartu, tagihan, aset, dan target tersalin ke Google Sheet milikmu, bisa dibuka di laptop, disinkron ke HP lain, plus OCR struk gratis dari Google.</p>
        </div>
      </div>

      {connected ? (
        <>
          <div className="card list">
            <a className="set-row set-link" href={cfg.sheetUrl} target="_blank" rel="noreferrer">
              <span className="set-ico" style={{ '--c': '#1e8e3e' }}><ExternalLink size={17} /></span>
              <div className="grow"><div className="strong">Buka Google Sheet</div><small className="muted">Kirim terakhir: {cfg.lastPush ? new Date(cfg.lastPush).toLocaleString('id-ID') : '—'}</small></div>
            </a>
            <button className="set-row set-link" disabled={!!busy} onClick={async () => { setBusy('push'); try { await pushToSheets(state, setSettings); toast('Terkirim ✓'); } catch (e) { toast(e.message); } setBusy(''); }}>
              <span className="set-ico" style={{ '--c': '#0090ff' }}><UploadCloud size={17} /></span>
              <div className="grow"><div className="strong">{busy === 'push' ? 'Mengirim…' : 'Kirim sekarang'}</div><small className="muted">Otomatis juga beberapa detik setelah ada perubahan</small></div>
            </button>
            <button className="set-row set-link" disabled={!!busy} onClick={async () => {
              setBusy('pull');
              try {
                const p = await sheetsCall(cfg, 'pull', { profile: activeProfileId() });
                if (p.empty) toast('Belum ada data di Sheets untuk profil ini');
                else { setSettings({ sheets: { ...cfg, lastPull: p.updatedAt } }); restoreFrom(nav, dispatch, state, p.state); }
              } catch (e) { toast(e.message); }
              setBusy('');
            }}>
              <span className="set-ico" style={{ '--c': '#7a5af8' }}><DownloadCloud size={17} /></span>
              <div className="grow"><div className="strong">{busy === 'pull' ? 'Mengambil…' : 'Ambil dari Sheets'}</div><small className="muted">Untuk HP kedua: gabungkan atau ganti data</small></div>
            </button>
            <div className="set-row">
              <span className="set-ico" style={{ '--c': '#f5a623' }}><RefreshCw size={17} /></span>
              <div className="grow"><div className="strong">Kirim otomatis</div><small className="muted">Setelah kamu mencatat atau mengubah data</small></div>
              <label className="toggle-row"><input type="checkbox" checked={cfg.auto !== false} onChange={(e) => setSettings({ sheets: { ...cfg, auto: e.target.checked } })} /></label>
            </div>
          </div>
          <div className="section-title">Pasang di HP lain</div>
          <div className="card pad">
            <small className="muted">Di HP kedua: Pengaturan → Google Sheets → tempel alamat yang sama dan kode sinkron ini → Hubungkan → Ambil dari Sheets.</small>
            <div className="code-row"><code>{cfg.token}</code><button className="icon-btn sm" onClick={() => copy(cfg.token, 'Kode sinkron')} aria-label="Salin kode"><Copy size={15} /></button></div>
            <div className="code-row"><code className="ellipsis">{cfg.url}</code><button className="icon-btn sm" onClick={() => copy(cfg.url, 'Alamat')} aria-label="Salin alamat"><Copy size={15} /></button></div>
          </div>
          <button className="btn ghost danger wide" onClick={() => { setSettings({ sheets: undefined }); toast('Google Sheets diputus dari HP ini'); }}><Unplug size={16} /> Putuskan</button>
        </>
      ) : (
        <>
          <div className="section-title">Pasang sekali, sekitar 5 menit (di HP atau laptop)</div>
          <div className="card list">
            {[
              ['Buka script.google.com', 'Masuk dengan akun Google-mu → New project. Beri nama "Celengan".'],
              ['Tempel kode', 'Hapus isi Code.gs, lalu tempel kode dari tombol di bawah. Tekan ikon Simpan.'],
              ['Aktifkan Drive API (untuk OCR)', 'Di menu kiri: Services → + → pilih Drive API → Add.'],
              ['Deploy', 'Deploy → New deployment → ikon gear → Web app. Execute as: Me. Who has access: Anyone. Lalu Deploy.'],
              ['Izinkan', 'Google meminta izin: Authorize access → pilih akunmu → Advanced → Go to Celengan (unsafe) → Allow. Ini aman, kodenya milikmu sendiri.'],
              ['Salin URL Web app', 'Alamatnya diakhiri /exec. Tempel di bawah lalu ketuk Hubungkan.'],
            ].map(([a, b], i) => (
              <div key={a} className="set-row"><span className="step-n">{i + 1}</span><div className="grow"><div className="strong">{a}</div><small className="muted">{b}</small></div></div>
            ))}
          </div>
          <div className="row gap8">
            <button className="btn ghost grow" onClick={() => copy(APPS_SCRIPT, 'Kode Apps Script')}><Copy size={16} /> Salin kode</button>
            <a className="btn ghost grow" href="https://script.google.com/home/projects/create" target="_blank" rel="noreferrer"><ExternalLink size={16} /> Buka Apps Script</a>
          </div>
          <Field label="URL Web app">
            <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://script.google.com/macros/s/…/exec" autoComplete="off" spellCheck={false} />
          </Field>
          <Field label="Kode sinkron (opsional)" hint="Kosongkan di HP pertama. Di HP kedua, isi dengan kode dari HP pertama.">
            <input value={token} onChange={(e) => setToken(e.target.value)} placeholder="otomatis dibuat" autoComplete="off" spellCheck={false} />
          </Field>
          <button className="btn primary wide big" disabled={busy === 'connect'} onClick={connect}><Link2 size={17} /> {busy === 'connect' ? 'Menghubungkan…' : 'Hubungkan'}</button>
        </>
      )}
      <p className="muted small center">Data disimpan di Google Drive milikmu sendiri, tidak lewat server lain. Di Sheet datanya bisa dibaca (tidak terenkripsi), kecuali nomor kartu yang tetap terkunci PIN.</p>
    </div>
  );
}
