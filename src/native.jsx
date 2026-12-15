// Android app (Capacitor) extras: bank notification / SMS capture, home screen widget, native share.
// In the browser version none of this runs.
import { useEffect, useMemo, useState, useCallback } from 'react';
import { Capacitor, registerPlugin } from '@capacitor/core';
import { Bell, MessageSquare, Inbox, Check, X, Pencil, Zap, ChevronRight, RefreshCw } from 'lucide-react';
import { useStore, txnsBetween, toMain } from './store.jsx';
import { useNav, PageHeader, Money, toast, Empty, Field, Segmented } from './ui.jsx';
import { fmt, cycleRange, diffDays, todayStr } from './lib.js';
import { guessCapture, captureTxn, captureTwin, learnFrom } from './capture.js';
import { activeProfile } from './profiles.js';
import { billsForMonth } from './screens/Bills.jsx';

export const isNative = Capacitor.isNativePlatform();
export const Native = isNative ? registerPlugin('CelenganNative') : null;

// ---------- captured bank messages ----------
// in `npm run dev` a fake queue in localStorage stands in for the phone (removed from real builds)
const DEV_QUEUE = import.meta.env.DEV && !isNative && !!localStorage.getItem('celengan.devCaptures');
export function useCaptures() {
  const [items, setItems] = useState([]);
  const load = useCallback(async () => {
    if (DEV_QUEUE) { setItems(JSON.parse(localStorage.getItem('celengan.devCaptures') || '[]')); return; }
    if (!isNative) return;
    try { setItems((await Native.getCaptures()).items || []); } catch {}
  }, []);
  useEffect(() => {
    load();
    const on = () => !document.hidden && load();
    document.addEventListener('visibilitychange', on);
    const t = setInterval(load, 15000);
    return () => { document.removeEventListener('visibilitychange', on); clearInterval(t); };
  }, [load]);
  return [items, load];
}

const removeCaptures = async (ids) => {
  if (DEV_QUEUE) { localStorage.setItem('celengan.devCaptures', JSON.stringify(JSON.parse(localStorage.getItem('celengan.devCaptures') || '[]').filter((c) => !ids.includes(c.id)))); return; }
  return Native.removeCaptures({ ids });
};

// Auto mode: log captured messages straight away
export function useAutoLog() {
  const { state, dispatch } = useStore();
  const [items, reload] = useCaptures();
  useEffect(() => {
    if (!isNative || !state.settings.autoLog || !items.length || !state.accounts.length) return;
    const txns = [], ids = [];
    for (const c of items) {
      const g = guessCapture(state, c);
      ids.push(c.id);
      if (g) txns.push(captureTxn(c, g));
    }
    if (txns.length) {
      dispatch({ type: 'set', patch: { txns: [...state.txns, ...txns] } });
      toast(`${txns.length} transaksi dari bank dicatat otomatis`);
    }
    removeCaptures(ids).then(reload);
  }, [items, state.settings.autoLog]);
  const alerts = !state.settings.autoLog && state.settings.captureAlert !== false;
  useEffect(() => { if (isNative) Native.setCaptureAlert({ on: alerts }).catch(() => {}); }, [alerts]);
  return state.settings.autoLog ? [] : items;
}

export function InboxBanner() {
  const nav = useNav();
  const items = useAutoLog();
  if (!(isNative || DEV_QUEUE) || !items.length) return null;
  return (
    <button className="card inbox-banner" onClick={() => nav.page(() => <InboxPage />)}>
      <Inbox size={20} />
      <div className="grow"><div className="strong">{items.length} transaksi dari bank menunggu</div><small className="muted">Ketuk untuk memilih kategorinya</small></div>
      <ChevronRight size={16} className="muted" />
    </button>
  );
}

export function InboxPage() {
  const { state, dispatch, cat } = useStore();
  const nav = useNav();
  const [items, reload] = useCaptures();
  const [picks, setPicks] = useState({}); // capture id → what the user chose
  const [done, setDone] = useState(() => new Set());
  const rows = useMemo(() => {
    const guesses = items.map((c) => guessCapture(state, c));
    return items.map((c, i) => {
      const before = guesses[i];
      const g = before && { ...before, ...picks[c.id] };
      return { c, before, g, twin: g ? captureTwin(state, items, c, g, guesses) : '', ready: !!g && g.catSure && g.accSure };
    }).filter((r) => !done.has(r.c.id)).reverse();
  }, [items, state, picks, done]);
  const ready = rows.filter((r) => r.ready && !r.twin);
  const drop = async (ids) => { setDone((d) => new Set([...d, ...ids])); await removeCaptures(ids); reload(); };
  const log = (list) => {
    const before = state.rules || [];
    const learned = learnFrom(state, list);
    dispatch({ type: 'set', patch: { txns: [...state.txns, ...list.map(({ c, g }) => captureTxn(c, g))], ...learned } });
    navigator.vibrate?.(12);
    drop(list.map((r) => r.c.id));
    const fresh = learned.rules.find((r) => !before.includes(r));
    toast(list.length > 1 ? `${list.length} transaksi dicatat` : fresh ? `Tercatat. ${list[0].g.merchant} diingat sebagai ${cat(fresh.categoryId)?.name}` : 'Tercatat');
  };
  const edit = async ({ c, g }) => {
    const { AddTxn } = await import('./screens/Txn.jsx');
    const onSaved = () => drop([c.id]);
    nav.sheet(() => (g ? <AddTxn initial={{ ...captureTxn(c, g), id: undefined }} onSaved={onSaved} /> : <AddTxn shared={c.text} onSaved={onSaved} />), { tall: true });
  };
  return (
    <div className="screen">
      <PageHeader title="Menunggu ditinjau" sub="Dari notifikasi & SMS bank" right={<button className="icon-btn" onClick={reload} aria-label="Muat ulang"><RefreshCw size={18} /></button>} />
      {!rows.length ? (
        <Empty icon="📭" title="Tidak ada yang menunggu" body="Transaksi dari notifikasi atau SMS bank akan muncul di sini. Kamu tinggal memilih kategorinya." />
      ) : (
        <>
          {ready.length > 1 && <button className="btn primary wide" onClick={() => log(ready)}><Check size={17} /> Catat {ready.length} yang sudah lengkap</button>}
          {rows.map((r) => <CaptureCard key={r.c.id} r={r} pick={(p) => setPicks((x) => ({ ...x, [r.c.id]: { ...x[r.c.id], ...p } }))} onLog={() => log([r])} onEdit={() => edit(r)} onDrop={() => drop([r.c.id])} />)}
        </>
      )}
    </div>
  );
}

function CaptureCard({ r: { c, g, twin, ready }, pick, onLog, onEdit, onDrop }) {
  const { state } = useStore();
  const accounts = state.accounts.filter((a) => !a.archived);
  const cats = g ? state.categories.filter((x) => (x.type === 'income') === (g.type === 'income')) : [];
  return (
    <div className="card inbox-item">
      <div className="row between gap8">
        <small className="muted">{c.source === 'sms' ? <MessageSquare size={13} aria-label="SMS" /> : <Bell size={13} aria-label="Notifikasi" />} {c.app || 'Bank'} · {new Date(c.time).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</small>
        <button className="icon-btn ghost inbox-x" onClick={onDrop} aria-label="Abaikan pesan ini"><X size={17} /></button>
      </div>
      {g ? (
        <div className="row between gap8">
          <div className="grow"><Money v={g.type === 'income' ? g.amount : -g.amount} sign={g.type === 'income'} className={'mid strong ' + (g.type === 'income' ? 'pos' : '')} />{g.merchant && <div className="ellipsis">{g.merchant}</div>}</div>
          <Segmented small value={g.type} onChange={(type) => pick({ type, categoryId: null, catSure: false })} options={[['expense', 'Keluar'], ['income', 'Masuk']]} />
        </div>
      ) : <small className="warn-text">Nominal tidak terbaca. Ketuk Ubah untuk mengisinya.</small>}
      <p className="small inbox-text">{c.text}</p>
      {twin && <small className="warn-text">{twin}</small>}
      {g && (
        <>
          <div className="add-label">{g.catSure ? 'Kategori' : 'Masuk kategori apa?'}</div>
          <div className="cat-scroll inbox-cats">
            {cats.map((x) => {
              const on = g.catSure && g.categoryId === x.id;
              return <button key={x.id} aria-pressed={on} className={'cat-pill' + (on ? ' on' : '')} style={on ? { borderColor: x.color, background: x.color + '22' } : null} onClick={() => pick({ categoryId: x.id, catSure: true })}><span>{x.icon}</span>{x.name}</button>;
            })}
          </div>
          <Field label={g.type === 'income' ? 'Masuk ke' : 'Dibayar dari'}>
            <select value={g.accSure ? g.accountId : ''} onChange={(e) => pick({ accountId: e.target.value, accSure: true })}>
              {!g.accSure && <option value="" disabled>Pilih rekening atau kartu</option>}
              {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </Field>
        </>
      )}
      <div className="row gap8 mt8">
        {g && <button className="btn primary grow" onClick={onLog} disabled={!ready}><Check size={16} /> {ready ? 'Catat' : !g.catSure ? 'Pilih kategori dulu' : 'Pilih rekening dulu'}</button>}
        <button className={'btn ghost' + (g ? '' : ' grow')} onClick={onEdit}><Pencil size={15} /> Ubah</button>
      </div>
    </div>
  );
}

// ---------- automation settings (Android) ----------
export function NativeAutomation() {
  const { s, setSettings } = useStore();
  const nav = useNav();
  const [notif, setNotif] = useState(null);
  const [sms, setSms] = useState(null);
  const [busy, setBusy] = useState(false);
  const check = async () => {
    try { setNotif((await Native.notificationAccess()).granted); } catch {}
    try { setSms((await Native.smsPermission()).granted); } catch {}
  };
  useEffect(() => {
    check();
    const on = () => !document.hidden && check();
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, []);
  return (
    <>
      <div className="section-title">Otomatis dari bank (Android)</div>
      <div className="card list">
        <div className="set-row">
          <span className="set-ico" style={{ '--c': '#d6409f' }}><Bell size={17} /></span>
          <div className="grow"><div className="strong">Notifikasi bank & e-wallet</div><small className="muted">BCA, Mandiri, BRI, GoPay, OVO, DANA, dll. Hanya pesan berisi nominal.</small></div>
          {notif ? <span className="pill good">Aktif</span> : <button className="btn primary sm" onClick={async () => { try { await Native.requestNotify(); } catch {} Native.openNotificationAccess(); }}>Aktifkan</button>}
        </div>
        {notif === false && <p className="muted small inbox-help">Di daftar yang terbuka, nyalakan Celengan. Kalau tombolnya abu-abu atau muncul “Setelan terbatas”: buka Setelan HP → Aplikasi → Celengan → menu titik tiga → Izinkan setelan terbatas, lalu coba lagi.</p>}
        <div className="set-row">
          <span className="set-ico" style={{ '--c': '#0090ff' }}><MessageSquare size={17} /></span>
          <div className="grow"><div className="strong">SMS bank</div><small className="muted">SMS baru otomatis dibaca. Bisa juga memindai SMS 30 hari terakhir.</small></div>
          {sms ? <span className="pill good">Aktif</span> : <button className="btn primary sm" onClick={async () => { const r = await Native.requestSms(); setSms(r.granted); }}>Izinkan</button>}
        </div>
        {sms && (
          <button className="set-row set-link" disabled={busy} onClick={async () => {
            setBusy(true);
            try { const r = await Native.scanSmsInbox({ days: 30 }); toast(`${r.found} SMS bank ditemukan`); } catch { toast('Gagal membaca SMS'); }
            setBusy(false);
          }}>
            <span className="set-ico" style={{ '--c': '#12a594' }}><RefreshCw size={17} className={busy ? 'spin' : ''} /></span>
            <span className="grow strong">Pindai SMS 30 hari terakhir</span>
          </button>
        )}
        <div className="set-row">
          <span className="set-ico" style={{ '--c': '#f5a623' }}><Zap size={17} /></span>
          <div className="grow"><div className="strong">Catat otomatis</div><small className="muted">{s.autoLog ? 'Langsung dicatat tanpa ditinjau' : 'Ditinjau dulu sebelum dicatat (disarankan)'}</small></div>
          <label className="toggle-row"><input type="checkbox" checked={!!s.autoLog} onChange={(e) => setSettings({ autoLog: e.target.checked })} aria-label="Catat otomatis" /></label>
        </div>
        {!s.autoLog && <div className="set-row">
          <span className="set-ico" style={{ '--c': '#e5484d' }}><Bell size={17} /></span>
          <div className="grow"><div className="strong">Ingatkan pilih kategori</div><small className="muted">Notifikasi dari Celengan tiap ada transaksi baru. Ketuk untuk memilih kategorinya.</small></div>
          <label className="toggle-row"><input type="checkbox" checked={s.captureAlert !== false} onChange={(e) => { setSettings({ captureAlert: e.target.checked }); if (e.target.checked) Native.requestNotify().catch(() => {}); }} aria-label="Ingatkan pilih kategori" /></label>
        </div>}
        <button className="set-row set-link" onClick={() => nav.page(() => <InboxPage />)}>
          <span className="set-ico" style={{ '--c': '#7a5af8' }}><Inbox size={17} /></span>
          <span className="grow strong">Menunggu ditinjau</span>
          <ChevronRight size={16} className="muted" />
        </button>
      </div>
      <p className="muted small center">Pesan dibaca dan disimpan hanya di HP ini, tidak dikirim ke mana pun. Pesan chat (WhatsApp, Telegram, dll.) diabaikan.</p>
    </>
  );
}

// ---------- widget data ----------
export function useWidgetSync() {
  const { state, worth, s, acc } = useStore();
  useEffect(() => {
    if (!isNative || !state.onboarded) return;
    const t = setTimeout(() => {
      const conv = (x) => toMain(x.amount, acc(x.accountId)?.currency, s);
      const range = cycleRange(s.payday, 0);
      const spentList = txnsBetween(state, range.start, range.end, 'expense');
      const spent = spentList.reduce((a, x) => a + conv(x), 0);
      const budgetCats = state.categories.filter((c) => c.type === 'expense' && c.budget > 0);
      const budget = budgetCats.reduce((a, c) => a + c.budget, 0);
      const spentB = spentList.filter((x) => budgetCats.some((c) => c.id === x.categoryId)).reduce((a, x) => a + conv(x), 0);
      const daysLeft = Math.max(1, diffDays(new Date(), range.end) + 1);
      const now = new Date();
      const next = [...billsForMonth(state, now), ...billsForMonth(state, new Date(now.getFullYear(), now.getMonth() + 1, 1))].filter((x) => !x.paid && x.days >= -7).sort((a, b) => a.days - b.days)[0];
      const data = {
        profile: 'Celengan · ' + activeProfile().name,
        label: 'Kekayaan bersih',
        net: fmt(worth.net),
        spentLabel: 'Terpakai siklus ini',
        spent: fmt(spent, { compact: spent >= 1e7 }),
        safeLabel: budget ? 'Aman / hari' : 'Anggaran',
        safe: budget ? fmt(Math.max(0, budget - spentB) / daysLeft, { compact: true }) : 'Belum diatur',
        due: next ? `${next.b.name} ${fmt(next.b.amount, { compact: true })} · ${next.days < 0 ? 'telat' : next.days === 0 ? 'hari ini' : next.days + ' hari lagi'}` : '',
        waitLabel: 'menunggu',
        hide: !!s.hide,
        updated: todayStr(),
      };
      Native.updateWidget({ data }).catch(() => {});
    }, 800);
    return () => clearTimeout(t);
  }, [state, worth.net]);
}

// ---------- actions from widget buttons / share menu ----------
export function useNativeActions(handle) {
  useEffect(() => {
    if (!isNative) return;
    const take = async () => {
      try {
        const { action } = await Native.takeAction();
        if (action) handle(action);
      } catch {}
    };
    take();
    const sub = Native.addListener('action', () => take());
    const on = () => !document.hidden && take();
    document.addEventListener('visibilitychange', on);
    return () => { sub.then?.((h) => h.remove()); document.removeEventListener('visibilitychange', on); };
  }, []);
}

// share a text file through the Android share sheet
export const nativeShare = (name, content, mime = 'application/json') => Native.shareFile({ name, ...payload(content), mime });

// text or binary (ArrayBuffer / Uint8Array / Blob) → what the plugin expects
function payload(data) {
  if (typeof data === 'string') return { content: data };
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return { base64: btoa(bin) };
}
// save into the phone's Download/Celengan folder; returns where it went
export async function nativeSave(name, data, mime = 'application/octet-stream') {
  const r = await Native.saveDownload({ name, mime, ...payload(data) });
  toast(r.shared ? 'Pilih tempat menyimpan file' : 'Tersimpan di ' + r.path);
  return r;
}

// images / PDFs shared to the Android app → File objects
export async function takeNativeShared() {
  if (!isNative) return [];
  try {
    const { files } = await Native.takeSharedFiles();
    return (files || []).map((f, i) => {
      const bin = atob(f.data);
      const bytes = new Uint8Array(bin.length);
      for (let k = 0; k < bin.length; k++) bytes[k] = bin.charCodeAt(k);
      const type = f.type || 'application/octet-stream';
      return new File([bytes], f.name || `shared-${i}${type === 'application/pdf' ? '.pdf' : '.jpg'}`, { type });
    });
  } catch {
    return [];
  }
}

// ---------- update check: is there a newer APK on GitHub? ----------
const RELEASES = 'https://github.com/thurzen/celengan/releases/latest';
// The GitHub answer is cached for 6 hours, but it is always compared with the version installed right now,
// so the banner goes away as soon as the update is installed. Hidden versions stay hidden.
export function useApkUpdate() {
  const [upd, setUpd] = useState(() => (import.meta.env.DEV && JSON.parse(localStorage.getItem('celengan.devUpd') || 'null')) || null);
  const [hidden, setHidden] = useState(() => localStorage.getItem('celengan.updHide'));
  useEffect(() => {
    if (!isNative) return;
    let alive = true;
    const check = async () => {
      try {
        const { name } = await Native.appVersion();
        let u = null;
        try { u = JSON.parse(localStorage.getItem('celengan.upd')); } catch {}
        if (Date.now() - Number(localStorage.getItem('celengan.updCheck') || 0) >= 6 * 3600e3) {
          try {
            const r = await fetch('https://api.github.com/repos/thurzen/celengan/releases/latest');
            if (r.ok) {
              const rel = await r.json();
              u = { version: String(rel.tag_name || '').replace(/^v/, ''), url: rel.html_url || RELEASES };
              localStorage.setItem('celengan.updCheck', String(Date.now()));
              localStorage.setItem('celengan.upd', JSON.stringify(u));
            }
          } catch {} // offline: use the cached answer
        }
        if (alive) setUpd(bannerFor(u, name));
      } catch {}
    };
    const onShow = () => document.visibilityState === 'visible' && check();
    check();
    document.addEventListener('visibilitychange', onShow);
    return () => { alive = false; document.removeEventListener('visibilitychange', onShow); };
  }, []);
  const hide = () => { localStorage.setItem('celengan.updHide', upd?.version || ''); setHidden(upd?.version); };
  return { upd, shown: !!upd && upd.version !== hidden, hide }; // hidden on Beranda, still marked on the gear and in Pengaturan
}
export const bannerFor = (u, installed, hidden) => (u?.version && installed && cmp(u.version, installed) > 0 && u.version !== hidden ? u : null);
function cmp(a, b) {
  const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d; }
  return 0;
}
export function UpdateBanner({ info: { upd, shown, hide } }) {
  const [busy, setBusy] = useState(false);
  if (!shown) return null;
  const install = async () => {
    setBusy(true);
    try {
      const { checkAndUpdate } = await import('./updater.js');
      const { name } = await Native.appVersion();
      const r = await checkAndUpdate(name);
      toast(r.status === 'latest' ? 'Sudah versi terbaru' : 'Mengunduh. Setelah selesai, ketuk Pasang.');
    } catch (e) { toast(e?.message || 'Gagal memeriksa pembaruan'); }
    setBusy(false);
  };
  return (
    <div className="upd">
      <button className="upd-go" onClick={install} disabled={busy}><RefreshCw size={15} className={busy ? 'spin' : ''} aria-hidden="true" /><span><b>Versi {upd.version} tersedia</b> · {busy ? 'menyiapkan…' : 'ketuk untuk memasang'}</span></button>
      <button className="upd-x" onClick={hide} aria-label="Tutup pemberitahuan versi ini"><X size={13} strokeWidth={2.6} /></button>
    </div>
  );
}
