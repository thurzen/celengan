// Android app (Capacitor) extras: bank notification / SMS capture, home screen widget, native share.
// In the browser version none of this runs.
import { useEffect, useMemo, useState, useCallback } from 'react';
import { Capacitor, registerPlugin } from '@capacitor/core';
import { Bell, MessageSquare, Inbox, Check, X, Pencil, Zap, ChevronRight, RefreshCw } from 'lucide-react';
import { useStore, txnsBetween, toMain } from './store.jsx';
import { useNav, PageHeader, Money, toast, Empty } from './ui.jsx';
import { fmt, parseBankText, cycleRange, diffDays, uid, todayStr, ymd } from './lib.js';
import { ruleFor } from './manage.jsx';
import { activeProfile } from './profiles.js';
import { billsForMonth } from './screens/Bills.jsx';

export const isNative = Capacitor.isNativePlatform();
export const Native = isNative ? registerPlugin('CelenganNative') : null;

// ---------- captured bank messages ----------
export function useCaptures() {
  const [items, setItems] = useState([]);
  const load = useCallback(async () => {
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

const removeCaptures = (ids) => Native.removeCaptures({ ids });

// turn a captured message into a transaction (or null when it can't be read)
function toTxn(state, c) {
  const accounts = state.accounts.filter((a) => !a.archived);
  const p = parseBankText(c.text, accounts);
  if (!p) return null;
  // e-wallet notifications: match the app name (GoPay, OVO, DANA…) to an account
  let accountId = p.accountId;
  if (!accountId && c.app) {
    const a = accounts.find((x) => [x.institution, x.name].some((n) => n && c.app.toLowerCase().includes(n.toLowerCase())));
    accountId = a?.id;
  }
  accountId ||= accounts[0]?.id;
  const ruled = ruleFor(state, p.merchant || c.text);
  const cats = state.categories.filter((x) => x.type === (p.type === 'income' ? 'income' : 'expense'));
  const categoryId = (ruled && cats.some((x) => x.id === ruled) && ruled) || (cats.some((x) => x.id === p.categoryHint) ? p.categoryHint : p.type === 'income' ? 'lainnya-in' : 'lainnya');
  return { id: uid(), type: p.type, amount: p.amount, accountId, categoryId, note: p.merchant || c.app || '', date: ymd(new Date(c.time || Date.now())), createdAt: Date.now(), auto: c.source };
}

// Auto mode: log captured messages straight away
export function useAutoLog() {
  const { state, dispatch } = useStore();
  const [items, reload] = useCaptures();
  useEffect(() => {
    if (!isNative || !state.settings.autoLog || !items.length || !state.accounts.length) return;
    const txns = [], ids = [];
    for (const c of items) {
      const t = toTxn(state, c);
      ids.push(c.id);
      if (t) txns.push(t);
    }
    if (txns.length) {
      dispatch({ type: 'set', patch: { txns: [...state.txns, ...txns] } });
      toast(`${txns.length} transaksi dari bank dicatat otomatis`);
    }
    removeCaptures(ids).then(reload);
  }, [items, state.settings.autoLog]);
  return state.settings.autoLog ? [] : items;
}

export function InboxBanner() {
  const nav = useNav();
  const items = useAutoLog();
  if (!isNative || !items.length) return null;
  return (
    <button className="card inbox-banner" onClick={() => nav.page(() => <InboxPage />)}>
      <Inbox size={20} />
      <div className="grow"><div className="strong">{items.length} transaksi dari bank menunggu</div><small className="muted">Ketuk untuk meninjau dan mencatat</small></div>
      <ChevronRight size={16} className="muted" />
    </button>
  );
}

export function InboxPage() {
  const { state, dispatch, cat, acc } = useStore();
  const nav = useNav();
  const [items, reload] = useCaptures();
  const rows = useMemo(() => items.map((c) => ({ c, t: toTxn(state, c) })).reverse(), [items, state]);
  const log = async (list) => {
    const txns = list.filter((r) => r.t).map((r) => r.t);
    if (txns.length) dispatch({ type: 'set', patch: { txns: [...state.txns, ...txns] } });
    await removeCaptures(list.map((r) => r.c.id));
    reload();
    toast(`${txns.length} transaksi dicatat`);
  };
  return (
    <div className="screen">
      <PageHeader title="Menunggu ditinjau" sub="Dari notifikasi & SMS bank" right={<button className="icon-btn" onClick={reload} aria-label="Muat ulang"><RefreshCw size={18} /></button>} />
      {!rows.length ? (
        <Empty icon="📭" title="Tidak ada yang menunggu" body="Notifikasi atau SMS bank yang berisi nominal akan muncul di sini." />
      ) : (
        <>
          <button className="btn primary wide" onClick={() => log(rows)}><Check size={17} /> Catat semua ({rows.filter((r) => r.t).length})</button>
          {rows.map(({ c, t }) => {
            const k = t ? cat(t.categoryId) : null;
            return (
              <div key={c.id} className="card inbox-item">
                <div className="row between">
                  <small className="muted">{c.source === 'sms' ? '💬' : '🔔'} {c.app || 'Bank'} · {new Date(c.time).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</small>
                  {t && <Money v={t.type === 'income' ? t.amount : -t.amount} sign={t.type === 'income'} className={'strong ' + (t.type === 'income' ? 'pos' : '')} />}
                </div>
                <p className="small inbox-text">{c.text}</p>
                {t ? <small className="muted">{k.icon} {k.name} · {acc(t.accountId)?.name || '—'}{t.note ? ' · ' + t.note : ''}</small> : <small className="warn-text">Nominal tidak terbaca</small>}
                <div className="row gap8 mt8">
                  {t && <button className="btn primary sm grow" onClick={() => log([{ c, t }])}><Check size={15} /> Catat</button>}
                  <button className="btn ghost sm grow" onClick={async () => {
                    await removeCaptures([c.id]); reload();
                    const { AddTxn } = await import('./screens/Txn.jsx');
                    nav.sheet(() => <AddTxn shared={c.text} />, { tall: true });
                  }}><Pencil size={15} /> Ubah</button>
                  <button className="btn ghost sm" onClick={async () => { await removeCaptures([c.id]); reload(); }} aria-label="Abaikan"><X size={15} /></button>
                </div>
              </div>
            );
          })}
        </>
      )}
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
          {notif ? <span className="pill good">Aktif</span> : <button className="btn primary sm" onClick={() => Native.openNotificationAccess()}>Aktifkan</button>}
        </div>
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
          <label className="toggle-row"><input type="checkbox" checked={!!s.autoLog} onChange={(e) => setSettings({ autoLog: e.target.checked })} /></label>
        </div>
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
  const [upd, setUpd] = useState(null);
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
        if (alive) setUpd(bannerFor(u, name, localStorage.getItem('celengan.updHide')));
      } catch {}
    };
    const onShow = () => document.visibilityState === 'visible' && check();
    check();
    document.addEventListener('visibilitychange', onShow);
    return () => { alive = false; document.removeEventListener('visibilitychange', onShow); };
  }, []);
  const hide = () => { localStorage.setItem('celengan.updHide', upd?.version || ''); setUpd(null); };
  return [upd, hide];
}
export const bannerFor = (u, installed, hidden) => (u?.version && installed && cmp(u.version, installed) > 0 && u.version !== hidden ? u : null);
function cmp(a, b) {
  const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d; }
  return 0;
}
export function UpdateBanner() {
  const [upd, hide] = useApkUpdate();
  const [busy, setBusy] = useState(false);
  if (!upd) return null;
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
    <div className="card inbox-banner">
      <RefreshCw size={20} aria-hidden="true" />
      <button className="grow upd-go" onClick={install} disabled={busy}><div className="strong">Celengan {upd.version} sudah tersedia</div><small className="muted">Ketuk untuk mengunduh dan memasang. Datamu tetap aman.</small></button>
      <button className="icon-btn upd-x" onClick={hide} aria-label="Sembunyikan pemberitahuan versi ini"><X size={18} /></button>
    </div>
  );
}
