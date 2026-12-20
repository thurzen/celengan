import { useEffect, useRef, useState } from 'react';
import { Share2, Upload, CloudUpload, CloudDownload, Cloud, ShieldCheck, ChevronRight, Unplug, HelpCircle } from 'lucide-react';
import { useStore, emptyState } from './store.jsx';
import { useNav, PageHeader, SheetHeader, Confirm, toast, Field } from './ui.jsx';
import { askPin, PinPad, SecuritySettings } from './pin.jsx';
import { getSessionKey, setSessionKey, makeBackup, isEncryptedBackup, openBackup, checkPin } from './secure.js';
import * as drive from './drive.js';
import { todayStr } from './lib.js';
import { isNative, nativeShare, nativeSave } from './native.jsx';

const DAY = 864e5;
export const REMIND_DAYS = 3;

const ago = (t) => {
  if (!t) return 'belum pernah';
  const m = Math.round((Date.now() - t) / 60000);
  if (m < 1) return 'baru saja';
  if (m < 60) return `${m} menit lalu`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} jam lalu`;
  return `${Math.round(h / 24)} hari lalu`;
};

// key for encrypting: the one from this session, or ask for the PIN
async function ensureKey(nav, state) {
  if (!state.security?.lock) {
    toast('Buat PIN dulu, backup dienkripsi dengan PIN');
    nav.page(() => <SecuritySettings />);
    return null;
  }
  return getSessionKey() || (await askPin(nav, state.security.lock, 'PIN untuk enkripsi backup'));
}

// ---------- share to any app (Drive, OneDrive, WhatsApp, …) ----------
// mode: 'share' (WhatsApp, Telegram, Drive…) or 'download' (save the file on this phone)
export async function shareBackup(nav, state, setSettings, mode = 'share') {
  const key = await ensureKey(nav, state);
  if (!key) return;
  const text = await makeBackup(state, key);
  const name = `celengan-backup-${todayStr()}.json`;
  const file = new File([text], name, { type: 'application/json' });
  try {
    if (isNative) {
      if (mode === 'download') await nativeSave(name, text, 'application/json');
      else await nativeShare(name, text);
    } else if (mode === 'share' && navigator.canShare?.({ files: [file] })) {
      // the PIN step can use up the tap's permission to share: fall back to a normal download
      try { await navigator.share({ files: [file], title: 'Backup Celengan', text: 'Backup terenkripsi Celengan' }); }
      catch (e) { if (e?.name === 'AbortError') throw e; downloadFile(file, name); }
    } else {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(file);
      a.download = name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    }
    setSettings({ lastBackup: Date.now() });
    toast('Backup terenkripsi siap ✓');
  } catch (e) {
    if (e?.name !== 'AbortError') toast('Gagal membagikan backup');
  }
}

// ---------- Google Drive ----------
export async function backupToDrive(state, key, setSettings, interactive) {
  const d = state.settings.drive || {};
  await drive.getToken(d.clientId, interactive);
  await drive.uploadBackup(await makeBackup(state, key));
  setSettings({ drive: { ...d, enabled: true, lastAt: Date.now() }, lastBackup: Date.now() });
}

// Auto backup: right after the app is unlocked with the PIN (that tap lets Google sign in
// quietly), and again a while after data changes as long as the Google session is alive.
export function useAutoDrive(unlockedAt) {
  const { state, setSettings } = useStore();
  const d = state.settings.drive;
  const busy = useRef(false);
  const run = async (interactive) => {
    const key = getSessionKey();
    if (!d?.enabled || !d.clientId || !key || busy.current || !state.security?.lock) return;
    busy.current = true;
    try {
      await backupToDrive(state, key, setSettings, interactive);
      toast('Backup ke Google Drive ✓');
    } catch {
      /* stay quiet; the reminder and the settings page show the status */
    }
    busy.current = false;
  };
  // after unlock: once a day
  useEffect(() => {
    if (unlockedAt && d?.enabled && Date.now() - (d.lastAt || 0) > DAY) run(false);
  }, [unlockedAt]);
  // after changes: debounce, only when Google is still signed in (no pop-up)
  useEffect(() => {
    if (!d?.enabled || !drive.hasToken() || Date.now() - (d.lastAt || 0) < 30 * 60000) return;
    const t = setTimeout(() => run(false), 15000);
    return () => clearTimeout(t);
  }, [state.txns, state.accounts, state.bills, state.assets, state.goals]);
}

// ---------- restore ----------
export function restoreFrom(nav, dispatch, current, data) {
  const apply = (st) => nav.sheet(() => <RestoreChoice st={st} current={current} dispatch={dispatch} />);
  if (isEncryptedBackup(data)) {
    nav.sheet(() => (
      <div className="pad">
        <PinPad
          title="PIN backup"
          sub="Masukkan PIN yang dipakai saat backup ini dibuat"
          onSubmit={async (pin) => {
            const key = await checkPin({ salt: data.salt, verifier: data.verifier }, pin);
            if (!key) return false;
            const st = await openBackup(data, key);
            setSessionKey(key);
            nav.close();
            setTimeout(() => apply(st), 420);
            return true;
          }}
        />
      </div>
    ));
  } else if (data?.accounts && data?.txns) apply(data);
  else toast('File bukan backup Celengan');
}

// ---------- reminder card for the home screen ----------
export function BackupReminder() {
  const { state, setSettings } = useStore();
  const nav = useNav();
  const last = state.settings.lastBackup || 0;
  const [hidden, setHidden] = useState(() => sessionStorage.getItem('celengan.remindHide') === '1');
  if (hidden || state.txns.length < 3 || Date.now() - last < REMIND_DAYS * DAY) return null;
  return (
    <div className="card remind">
      <Cloud size={22} />
      <div className="grow">
        <div className="strong">{last ? `Backup terakhir ${Math.floor((Date.now() - last) / DAY)} hari lalu` : 'Datamu hanya ada di HP ini'}</div>
        <small className="muted">Simpan salinan terenkripsi ke Drive atau file, supaya aman kalau HP hilang atau browser dibersihkan.</small>
        <div className="row gap8 mt8">
          <button className="btn primary sm" onClick={() => (state.settings.drive?.enabled ? nav.page(() => <BackupPage />) : shareBackup(nav, state, setSettings))}>Backup sekarang</button>
          <button className="btn ghost sm" onClick={() => { sessionStorage.setItem('celengan.remindHide', '1'); setHidden(true); }}>Nanti</button>
        </div>
      </div>
    </div>
  );
}

// ---------- settings page ----------
export function BackupPage() {
  const { state, setSettings, dispatch } = useStore();
  const nav = useNav();
  const d = state.settings.drive || {};
  const [cid, setCid] = useState(d.clientId || drive.DEFAULT_CLIENT_ID);
  const [busy, setBusy] = useState('');

  const doDrive = async (interactive) => {
    const key = await ensureKey(nav, state);
    if (!key) return;
    setBusy('up');
    try {
      await backupToDrive(state, key, setSettings, interactive);
      toast('Backup ke Google Drive ✓');
    } catch (e) {
      toast(e.message || 'Gagal backup ke Drive');
    }
    setBusy('');
  };

  const connect = async () => {
    const id = cid.trim();
    if (!/\.apps\.googleusercontent\.com$/.test(id)) return toast('Client ID harus berakhiran .apps.googleusercontent.com');
    setBusy('connect');
    try {
      await drive.getToken(id, true);
      await drive.listBackups();
      setSettings({ drive: { ...d, clientId: id, enabled: true } });
      toast('Google Drive terhubung ✓');
    } catch (e) {
      toast(e.message || 'Gagal terhubung');
    }
    setBusy('');
  };

  const restoreDrive = async () => {
    setBusy('list');
    try {
      await drive.getToken(d.clientId, false);
      const files = await drive.listBackups();
      setBusy('');
      if (!files.length) return toast('Belum ada backup di Drive');
      nav.sheet(() => <DriveList files={files} onPick={async (f) => {
        nav.close();
        try {
          const data = await drive.downloadBackup(f.id);
          setTimeout(() => restoreFrom(nav, dispatch, state, data), 420);
        } catch (e) { toast(e.message); }
      }} />);
    } catch (e) {
      setBusy('');
      toast(e.message || 'Gagal membuka Drive');
    }
  };

  const fromFile = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    file.text().then((t) => {
      try { restoreFrom(nav, dispatch, state, JSON.parse(t)); } catch { toast('File bukan backup Celengan'); }
    });
  };

  return (
    <div className="screen">
      <PageHeader title="Backup & Cloud" />
      <div className="card pad sec-hero">
        <ShieldCheck size={30} />
        <div>
          <b>Backup terenkripsi</b>
          <p className="muted small">File backup dikunci dengan PIN-mu sebelum keluar dari HP. Google, Microsoft, atau siapa pun yang memegang filenya tidak bisa membaca isinya tanpa PIN.</p>
          <p className="small mt6">Backup terakhir: <b>{ago(state.settings.lastBackup)}</b></p>
        </div>
      </div>

      <div className="section-title">Simpan ke mana saja</div>
      <div className="card list">
        <button className="cat-row" onClick={() => shareBackup(nav, state, setSettings)}>
          <Share2 size={18} />
          <div className="grow"><div className="strong">Bagikan backup</div><small className="muted">Pilih Drive, OneDrive, Dropbox, WhatsApp…</small></div>
          <ChevronRight size={16} className="muted" />
        </button>
        <label className="cat-row">
          <Upload size={18} />
          <div className="grow"><div className="strong">Pulihkan dari file</div><small className="muted">Pilih file backup .json</small></div>
          <input type="file" accept="application/json,.json" hidden onChange={fromFile} />
        </label>
      </div>

      <div className="section-title row between">
        <span>Google Drive otomatis</span>
        {d.enabled && <span className="pill good">Terhubung</span>}
      </div>
      {isNative ? (
        <NativeDrive />
      ) : d.enabled ? (
        <>
          <div className="card pad">
            <div className="kv" style={{ borderTop: 0, paddingTop: 0 }}>
              <div><span>Backup Drive terakhir</span><b>{ago(d.lastAt)}</b></div>
              <div><span>Jadwal</span><b>Harian, saat dibuka</b></div>
            </div>
            {!state.security?.lockOnOpen && <small className="warn-text">Aktifkan "Kunci saat aplikasi dibuka" di Keamanan supaya backup harian bisa jalan otomatis.</small>}
          </div>
          <div className="card list">
            <button className="cat-row" disabled={!!busy} onClick={() => doDrive(false)}>
              <CloudUpload size={18} />
              <div className="grow"><div className="strong">{busy === 'up' ? 'Mengunggah…' : 'Backup sekarang'}</div><small className="muted">Menyimpan 5 backup terakhir</small></div>
            </button>
            <button className="cat-row" disabled={!!busy} onClick={restoreDrive}>
              <CloudDownload size={18} />
              <div className="grow"><div className="strong">{busy === 'list' ? 'Membuka…' : 'Pulihkan dari Drive'}</div><small className="muted">Untuk HP baru atau setelah reset</small></div>
            </button>
            <button className="cat-row danger" onClick={() => { drive.signOut(); setSettings({ drive: { ...d, enabled: false } }); toast('Drive diputus'); }}>
              <Unplug size={18} />
              <div className="grow strong">Putuskan Google Drive</div>
            </button>
          </div>
        </>
      ) : (
        <div className="card pad">
          <p className="small muted">Celengan hanya bisa melihat folder tersembunyi miliknya sendiri di Drive, bukan file lain milikmu.</p>
          <Field label="Google OAuth Client ID" hint="Sekali saja. Lihat panduan di bawah.">
            <input value={cid} onChange={(e) => setCid(e.target.value)} placeholder="xxxx.apps.googleusercontent.com" autoComplete="off" />
          </Field>
          <button className="btn primary wide" disabled={busy === 'connect'} onClick={connect}>
            <Cloud size={17} /> {busy === 'connect' ? 'Menghubungkan…' : 'Hubungkan Google Drive'}
          </button>
          <button className="btn ghost wide" onClick={() => nav.sheet(() => <DriveGuide />, { tall: true })}>
            <HelpCircle size={17} /> Cara membuat Client ID
          </button>
        </div>
      )}
    </div>
  );
}

function DriveList({ files, onPick }) {
  return (
    <div className="pad">
      <SheetHeader title="Backup di Google Drive" />
      <div className="card list">
        {files.map((f) => (
          <button key={f.id} className="cat-row" onClick={() => onPick(f)}>
            <Cloud size={18} />
            <div className="grow">
              <div className="strong">{new Date(f.createdTime).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })}</div>
              <small className="muted">{Math.round((f.size || 0) / 1024)} KB</small>
            </div>
            <ChevronRight size={16} className="muted" />
          </button>
        ))}
      </div>
    </div>
  );
}

function DriveGuide() {
  const origin = location.origin;
  return (
    <div className="pad guide">
      <SheetHeader title="Membuat Google Client ID" />
      <p className="small muted">Gratis, sekitar 10 menit, cukup sekali. Lebih mudah dilakukan di PC.</p>
      <ol>
        <li>Buka <b>console.cloud.google.com</b> dan login dengan akun Google-mu. Buat project baru, misalnya "Celengan".</li>
        <li>Menu <b>APIs & Services → Library</b>, cari <b>Google Drive API</b>, klik <b>Enable</b>.</li>
        <li><b>OAuth consent screen</b> (Google Auth Platform): isi nama aplikasi "Celengan" dan email-mu, pilih tipe <b>External</b>. Di bagian <b>Audience → Test users</b>, tambahkan email Google-mu sendiri.</li>
        <li><b>Data access → Add scopes</b>: pilih <code>.../auth/drive.appdata</code>.</li>
        <li><b>Credentials → Create credentials → OAuth client ID</b>, tipe <b>Web application</b>. Di <b>Authorized JavaScript origins</b> tambahkan:<br /><code>{origin}</code></li>
        <li>Salin <b>Client ID</b> (berakhiran <code>.apps.googleusercontent.com</code>) dan tempel di Celengan, lalu ketuk <b>Hubungkan</b>.</li>
      </ol>
      <p className="small muted">Saat menghubungkan, Google akan bilang aplikasinya "belum diverifikasi". Itu normal untuk aplikasi pribadi: ketuk <b>Lanjutkan</b>.</p>
    </div>
  );
}

// merge two data sets: items with the same id are taken from the incoming copy
export function mergeStates(cur, inc) {
  const by = (a = [], b = []) => {
    const m = new Map(a.map((x) => [x.id, x]));
    for (const x of b) m.set(x.id, { ...(m.get(x.id) || {}), ...x });
    return [...m.values()];
  };
  return {
    ...cur,
    onboarded: true,
    accounts: by(cur.accounts, inc.accounts),
    categories: by(cur.categories, inc.categories),
    txns: by(cur.txns, inc.txns),
    bills: by(cur.bills, inc.bills),
    assets: by(cur.assets, inc.assets),
    goals: by(cur.goals, inc.goals),
    rules: by(cur.rules, inc.rules),
    passes: by(cur.passes, inc.passes),
    emoney: by(cur.emoney, inc.emoney),
    debts: by(cur.debts, inc.debts),
    splits: by(cur.splits, inc.splits),
    vehicles: by(cur.vehicles, inc.vehicles),
    fuel: by(cur.fuel, inc.fuel),
    snapshots: { ...(inc.snapshots || {}), ...(cur.snapshots || {}) },
  };
}

function RestoreChoice({ st, current, dispatch }) {
  const nav = useNav();
  const empty = !current.txns.length && current.accounts.length <= 1;
  const done = (state, msg) => {
    setTimeout(() => nav.closeAll(), 300);
    // the Google Sheets / Drive connection belongs to this phone: a backup or another phone's data never replaces it
    state = { ...state, settings: { ...state.settings, sheets: current.settings.sheets, drive: current.settings.drive || state.settings?.drive } };
    dispatch({ type: 'replace', state });
    toast(msg);
  };
  return (
    <div className="pad">
      <SheetHeader title="Pulihkan data" />
      <p className="small muted">Backup berisi <b>{st.accounts?.length || 0} akun</b>, <b>{st.txns?.length || 0} transaksi</b>, {st.bills?.length || 0} tagihan, {st.assets?.length || 0} aset.</p>
      {!empty && (
        <button className="card restore-opt" onClick={() => done(mergeStates(current, st), 'Data digabungkan ✓')}>
          <b>Gabungkan</b>
          <small className="muted">Data di HP ini tetap ada, data dari backup ditambahkan. Cocok untuk menyatukan dua HP.</small>
        </button>
      )}
      <button className="card restore-opt" onClick={() => {
        const e = emptyState();
        done({ ...e, ...st, onboarded: true, settings: { ...e.settings, ...st.settings, drive: current.settings.drive || st.settings?.drive } }, 'Data dipulihkan ✓');
      }}>
        <b>{empty ? 'Pulihkan' : 'Ganti semua'}</b>
        <small className="muted">{empty ? 'Isi HP ini dengan data dari backup.' : 'Data di HP ini diganti dengan backup. Salinan pengaman tetap disimpan.'}</small>
      </button>
    </div>
  );
}

function downloadFile(file, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}

// Android app: Google blocks its sign-in window inside apps, so Drive backup goes through the user's own
// Google Sheets server instead (it keeps the data file in the "Celengan Sync" folder of their Drive).
function NativeDrive() {
  const { state, setSettings } = useStore();
  const nav = useNav();
  const [busy, setBusy] = useState(false);
  const cfg = state.settings.sheets || {};
  const connected = !!(cfg.url && cfg.token);
  const openSheets = () => import('./sheets.jsx').then(({ SheetsPage }) => nav.page(() => <SheetsPage />));
  const now = async () => {
    setBusy(true);
    try {
      const { pushToSheets } = await import('./sheets.jsx');
      await pushToSheets(state, setSettings);
      setSettings({ lastBackup: Date.now() });
      toast('Tersimpan di Google Drive (folder Celengan Sync) ✓');
    } catch (e) {
      toast('Gagal: ' + (e?.message || e));
    }
    setBusy(false);
  };
  if (!connected)
    return (
      <div className="card pad">
        <p className="small muted">Di aplikasi Android, backup ke Google Drive lewat <b>server Google Sheets</b> milikmu sendiri: datanya disimpan di folder <b>Celengan Sync</b> di Drive, dan otomatis diperbarui setiap ada perubahan.</p>
        <button className="btn primary wide mt8" onClick={openSheets}><Cloud size={17} /> Hubungkan Google Sheets</button>
      </div>
    );
  return (
    <>
      <div className="card pad">
        <div className="kv" style={{ borderTop: 0, paddingTop: 0 }}>
          <div><span>Tersimpan terakhir</span><b>{ago(cfg.lastPush)}</b></div>
          <div><span>Lokasi</span><b>Drive → Celengan Sync</b></div>
          <div><span>Otomatis</span><b>{cfg.auto !== false ? 'Setiap ada perubahan' : 'Mati'}</b></div>
        </div>
      </div>
      <div className="card list">
        <button className="cat-row" disabled={busy} onClick={now}>
          <CloudUpload size={18} />
          <div className="grow"><div className="strong">{busy ? 'Menyimpan…' : 'Backup ke Drive sekarang'}</div><small className="muted">Lewat server Google Sheets</small></div>
        </button>
        <button className="cat-row" onClick={openSheets}>
          <CloudDownload size={18} />
          <div className="grow"><div className="strong">Pulihkan / atur sinkron</div><small className="muted">Ambil data dari Drive, atau ubah pengaturan</small></div>
          <ChevronRight size={16} className="muted" />
        </button>
      </div>
    </>
  );
}
