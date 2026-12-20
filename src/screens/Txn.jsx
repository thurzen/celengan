import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeftRight, ClipboardPaste, Trash2, CalendarDays, Search, Mic, LayoutGrid } from 'lucide-react';
import { useStore } from '../store.jsx';
import { useNav, Segmented, Keypad, Hint, CatIcon, Money, PageHeader, Confirm, toast, Empty, Chips } from '../ui.jsx';
import { fmt, todayStr, uid, parseBankText, fmtDayHeader, CURRENCIES, ymd } from '../lib.js';
import { ruleFor } from '../manage.jsx';
import { Digits } from '../delight.jsx';
import { toKeys, fromKeys, press, showKeys, decimalsOf } from '../amount.js';
import { designById } from '../designs.js';
import { safeSet, safeGet } from '../persist.js';

// ---------- row ----------
export function TxnRow({ t, showAccount = true, onClick }) {
  const { cat, acc } = useStore();
  const nav = useNav();
  const a = acc(t.accountId);
  const to = acc(t.toAccountId);
  const c = t.type === 'transfer' ? { icon: '↔️', color: '#8d93a3', name: 'Transfer' } : cat(t.categoryId);
  const title = t.note || c.name;
  const sub =
    t.type === 'transfer'
      ? `${a?.name || '?'} → ${to?.name || '?'}`
      : [c.name !== title ? c.name : null, showAccount ? a?.name : null].filter(Boolean).join(' · ');
  const row = (
    <button className="txn" onClick={onClick || (() => nav.sheet(() => <AddTxn initial={t} />, { tall: true }))}>
      <CatIcon cat={c} size={40} />
      <div className="txn-mid">
        <div className="txn-title">{title}</div>
        <div className="txn-sub">{sub}</div>
      </div>
      <Money
        v={t.type === 'expense' ? -t.amount : t.type === 'income' ? t.amount : t.amount}
        cur={a?.currency}
        sign={t.type === 'income'}
        className={'txn-amt ' + (t.type === 'income' ? 'pos' : t.type === 'transfer' ? 'muted' : 'exp')}
      />
    </button>
  );
  return onClick ? row : <SwipeRow t={t}>{row}</SwipeRow>;
}

// Swipe a row left to delete (with Urungkan), right to log it again today.
function SwipeRow({ t, children }) {
  const { upsert, remove } = useStore();
  const ref = useRef(null), g = useRef(null);
  const [dx, setDx] = useState(0);
  const W = 88;
  const set = (v, anim) => { const el = ref.current; if (!el) return; el.style.transition = anim ? 'transform .42s var(--spring)' : 'none'; el.style.transform = v ? `translateX(${v}px)` : ''; setDx(v); };
  const down = (e) => { if (e.pointerType === 'mouse' && e.button) return; g.current = { x: e.clientX, y: e.clientY, base: dx, axis: null }; };
  const move = (e) => {
    const s = g.current; if (!s) return;
    const mx = e.clientX - s.x, my = e.clientY - s.y;
    if (!s.axis) { if (Math.hypot(mx, my) < 8) return; s.axis = Math.abs(mx) > Math.abs(my) * 1.3 ? 'x' : 'y'; }
    if (s.axis !== 'x') { g.current = null; return; }
    const v = s.base + mx;
    const rw = ref.current?.offsetWidth || innerWidth;
    set(Math.max(-rw * 0.9, Math.min(rw * 0.5, v > W ? W + (v - W) * 0.25 : v)));
  };
  const up = () => {
    const s = g.current; g.current = null;
    if (!s || s.axis !== 'x') return;
    if (dx < -(ref.current?.offsetWidth || innerWidth) * 0.45) return del();
    if (dx > W * 0.85) return again();
    set(dx < -W * 0.5 ? -W : 0, true);
  };
  const del = () => { set(-(ref.current?.offsetWidth || innerWidth) * 1.1, true); navigator.vibrate?.(10); setTimeout(() => { remove('txns', t.id); toast('Transaksi dihapus'); }, 220); };
  const again = () => { set(0, true); upsert('txns', { ...t, id: uid(), date: todayStr(), createdAt: Date.now() }); navigator.vibrate?.(8); toast('Dicatat lagi hari ini ✓'); };
  return (
    <div className={'swipe-row' + (dx > 0 ? ' right' : dx < 0 ? ' left' : '')}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
      onClickCapture={(e) => { if (Math.abs(dx) > 4) { e.stopPropagation(); e.preventDefault(); set(0, true); } }}>
      <div className="swipe-under">
        <button className="swipe-again" onClick={again} tabIndex={-1}>Catat lagi</button>
        <button className="swipe-del" onClick={del} tabIndex={-1}><Trash2 size={18} /> Hapus</button>
      </div>
      <div ref={ref} className="swipe-top">{children}</div>
    </div>
  );
}

// "gopay desember >100rb": words match notes, categories and accounts; month names and amount limits filter
const MONTH_WORDS = ['jan', 'feb', 'mar', 'apr', 'mei', 'jun', 'jul', 'agu', 'sep', 'okt', 'nov', 'des'];
export function txnQuery(q, state) {
  const parts = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const tests = parts.map((w) => {
    const lim = w.match(/^([<>]=?)(\d[\d.,]*)(rb|ribu|k|jt|juta)?$/);
    if (lim) {
      const n = Number(lim[2].replace(/[.,]/g, '')) * (/^(rb|ribu|k)$/.test(lim[3] || '') ? 1e3 : /^(jt|juta)$/.test(lim[3] || '') ? 1e6 : 1);
      return (t) => (lim[1][0] === '>' ? t.amount >= n : t.amount <= n);
    }
    const m = MONTH_WORDS.findIndex((x) => w.length >= 3 && (w.startsWith(x) || (x === 'agu' && w.startsWith('agt'))));
    if (m >= 0 && !/\d/.test(w)) return (t) => Number(t.date.slice(5, 7)) === m + 1;
    if (/^20\d{2}$/.test(w)) return (t) => t.date.startsWith(w);
    return (t) => {
      const c = state.categories.find((x) => x.id === t.categoryId)?.name || '';
      const a = state.accounts.filter((x) => x.id === t.accountId || x.id === t.toAccountId).map((x) => x.name + ' ' + (x.institution || '')).join(' ');
      return (t.note + ' ' + c + ' ' + a + ' ' + t.amount).toLowerCase().includes(w);
    };
  });
  return (t) => tests.every((f) => f(t));
}

export function TxnGroups({ txns, showAccount, limit, asc }) {
  const groups = useMemo(() => {
    const sorted = [...txns].sort((a, b) => (a.date === b.date ? (b.createdAt || 0) - (a.createdAt || 0) : a.date < b.date ? 1 : -1));
    if (asc) sorted.reverse();
    const list = limit ? sorted.slice(0, limit) : sorted;
    const g = [];
    for (const t of list) {
      if (!g.length || g[g.length - 1].date !== t.date) g.push({ date: t.date, items: [] });
      g[g.length - 1].items.push(t);
    }
    return g;
  }, [txns, limit, asc]);
  if (!groups.length) return <Empty icon="🧾" title="Belum ada transaksi" body="Tekan tombol + untuk mencatat." />;
  return groups.map((g) => {
    const out = g.items.filter((t) => t.type === 'expense').reduce((a, t) => a + t.amount, 0);
    return (
      <div key={g.date} className="txn-group">
        <div className="txn-day">
          <span>{fmtDayHeader(g.date)}</span>
          {out > 0 && <Money v={-out} className="muted" />}
        </div>
        <div className="card list">
          {g.items.map((t) => (
            <TxnRow key={t.id} t={t} showAccount={showAccount} />
          ))}
        </div>
      </div>
    );
  });
}

// ---------- all transactions page ----------
export function AllTxns() {
  const { state } = useStore();
  const [q, setQ] = useState('');
  const [type, setType] = useState('all');
  const list = useMemo(() => {
    const match = txnQuery(q, state);
    return state.txns.filter((t) => (type === 'all' || t.type === type) && match(t));
  }, [state.txns, q, type]);
  const [n, setN] = useState(80);
  return (
    <div className="screen">
      <PageHeader title="Semua transaksi" sub={`${list.length} transaksi`} />
      <div className="search">
        <Search size={17} />
        <input placeholder="Cari: gopay desember >100rb" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <Chips value={type} onChange={setType} options={[['all', 'Semua'], ['expense', 'Keluar'], ['income', 'Masuk'], ['transfer', 'Transfer']]} />
      <TxnGroups txns={list} limit={n} showAccount />
      {list.length > n && (
        <button className="btn ghost wide" onClick={() => setN(n + 120)}>
          Muat lebih banyak
        </button>
      )}
    </div>
  );
}

// ---------- quick add / edit ----------
let draft = (() => { try { return JSON.parse(sessionStorage.getItem('celengan.draft')); } catch { return null; } })();
const keepDraft = (d) => { draft = d; try { d ? sessionStorage.setItem('celengan.draft', JSON.stringify(d)) : sessionStorage.removeItem('celengan.draft'); } catch {} };

// account chips; defined outside AddTxn so its scroll position survives every key press
function AccPick({ accounts, value, onChange, exclude }) {
  return (
    <div className="acc-pick" role="radiogroup">
      {accounts.filter((a) => a.id !== exclude).map((a) => (
        <button key={a.id} role="radio" aria-checked={a.id === value} className={'acc-chip' + (a.id === value ? ' on' : '')} onClick={() => onChange(a.id)}>
          <span className="acc-dot" style={{ background: a.photo ? '#888' : designById(a.design).bg }} />
          {a.name}
        </button>
      ))}
    </div>
  );
}
export function AddTxn({ initial = {}, shared, onSaved }) {
  const store = useStore();
  const { state, upsert, remove, acc, s } = store;
  const nav = useNav();
  const accounts = state.accounts.filter((a) => !a.archived);
  const lastAcc = safeGet('celengan.lastAcc');
  const defaultAcc = accounts.find((a) => a.id === lastAcc)?.id || accounts[0]?.id;

  const [type, setType] = useState(initial.type || 'expense');
  const [digits, setDigits] = useState(() => toKeys(initial.amount, (state.accounts.find((a) => a.id === (initial.accountId || defaultAcc))?.currency) || s.currency));
  const [categoryId, setCategoryId] = useState(initial.categoryId || null);
  const pickedCat = useRef(!!initial.categoryId);
  const [accountId, setAccountId] = useState(initial.accountId || defaultAcc);
  const [toAccountId, setTo] = useState(initial.toAccountId || accounts.find((a) => a.id !== (initial.accountId || defaultAcc))?.id);
  const [date, setDate] = useState(initial.date || todayStr());
  const [note, setNote] = useState(initial.note || '');
  const [paste, setPaste] = useState(shared ? true : false);
  const [pasteText, setPasteText] = useState((shared || '').trim());

  const saved = useRef(false);
  const [needCat, setNeedCat] = useState(false);
  const catRef = useRef(null);
  // a half-typed new transaction survives closing the sheet and comes back on the next open
  const draftable = !initial.id && !shared && !onSaved && !initial.amount;
  useEffect(() => {
    if (!draftable || !draft || Date.now() - draft.at > 30 * 60e3) return;
    setType(draft.type); setDigits(draft.digits); setCategoryId(draft.categoryId); setNote(draft.note); setDate(draft.date);
    if (accounts.some((a) => a.id === draft.accountId)) setAccountId(draft.accountId);
    if (draft.categoryId) pickedCat.current = true;
  }, []);
  // saved on every change, so a reload (an update applied in the background) cannot lose it either
  const restored = useRef(false);
  useEffect(() => {
    if (!draftable || saved.current) return;
    if (!restored.current) { restored.current = true; return; } // the first render is the restore itself
    keepDraft(digits || note.trim() ? { type, digits, categoryId, note, date, accountId, at: Date.now() } : null);
  }, [type, digits, categoryId, note, date, accountId]);

  const cats = state.categories.filter((c) => c.type === (type === 'income' ? 'income' : 'expense'));
  // likely categories: a rule for the note, then what this account is used for most lately
  const suggest = useMemo(() => {
    if (!needCat) return [];
    const want = type === 'income' ? 'income' : 'expense', score = {};
    const r = ruleFor(state, note);
    if (r) score[r] = 1e9;
    const since = ymd(new Date(Date.now() - 90 * 864e5));
    for (const t of state.txns) if (t.type === type && t.date >= since && t.categoryId) score[t.categoryId] = (score[t.categoryId] || 0) + (t.accountId === accountId ? 2 : 1);
    return Object.entries(score).sort((a, b) => b[1] - a[1]).map(([id]) => state.categories.find((c) => c.id === id && c.type === want)).filter(Boolean).slice(0, 3);
  }, [needCat, note, accountId, type]);
  // the same thing bought again and again (coffee, parking, fuel): one tap fills it all in
  const frequent = useMemo(() => {
    const since = ymd(new Date(Date.now() - 60 * 864e5)), seen = new Map();
    for (const t of state.txns) {
      if (t.type !== type || t.date < since || !t.amount) continue;
      // same note and category = same habit (the latest amount is used); without a note the amount must match too
      const nt = t.note?.trim().toLowerCase() || '';
      const key = nt ? nt + '|' + t.categoryId : '|' + t.categoryId + '|' + t.amount;
      const e = seen.get(key) || { key, n: 0, last: '', amount: t.amount, categoryId: t.categoryId, accountId: t.accountId, note: t.note?.trim() || '' };
      e.n++; if (t.date >= e.last) { e.last = t.date; e.accountId = t.accountId; e.amount = t.amount; }
      seen.set(key, e);
    }
    return [...seen.values()].filter((e) => e.n >= 2).sort((a, b) => b.n - a.n || (b.last > a.last ? 1 : -1)).slice(0, 6);
  }, [state.txns, type]);
  const curAcc = acc(accountId);
  const cur = curAcc?.currency || s.currency;
  const calc = !!s.calc;
  const hasOp = /[+\-×÷]/.test(digits.slice(1));
  const amount = fromKeys(digits, cur);
  const onKey = (k) => setDigits((d) => press(d, k, cur));

  const applyParsed = (text) => {
    const p = parseBankText(text, accounts);
    if (!p) return toast('Nominal tidak ditemukan di teks itu');
    setType(p.type);
    setDigits(toKeys(p.amount, cur));
    if (p.merchant) setNote(p.merchant);
    const hint = state.categories.find((c) => c.id === (ruleFor(state, p.merchant || text) || p.categoryHint));
    if (hint) setCategoryId(hint.id);
    if (p.accountId) setAccountId(p.accountId);
    setPaste(false);
    toast('Terisi dari teks bank ✓');
  };
  // auto-apply shared text once
  useEffect(() => {
    if (shared && shared.trim()) applyParsed(shared);
  }, []);

  const numRef = useRef(null), saveRef = useRef(null);
  const save = () => {
    if (saved.current) return;
    if (!amount) {
      numRef.current?.animate([{ transform: 'none' }, { transform: 'translateX(-9px)' }, { transform: 'translateX(8px)' }, { transform: 'translateX(-5px)' }, { transform: 'none' }], { duration: 360 });
      navigator.vibrate?.([6, 40, 6]);
      return toast('Masukkan nominal dulu');
    }
    if (!accountId) return toast('Tambahkan kartu/akun dulu di tab Kartu');
    if (type === 'transfer' && (!toAccountId || toAccountId === accountId)) return toast('Pilih akun tujuan yang berbeda');
    // no category: ask right here with a few likely ones, never file it under "Lainnya" silently
    if (type !== 'transfer' && !categoryId) {
      setNeedCat(true);
      catRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      catRef.current?.animate([{ transform: 'none' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(5px)' }, { transform: 'none' }], { duration: 300 });
      return;
    }
    const item = {
      id: initial.id || uid(),
      type,
      amount,
      accountId,
      toAccountId: type === 'transfer' ? toAccountId : undefined,
      categoryId: type === 'transfer' ? undefined : categoryId,
      note: note.trim(),
      date,
      createdAt: initial.createdAt || Date.now(),
    };
    saved.current = true;
    if (!upsert('txns', item)) { saved.current = false; navigator.vibrate?.([6, 40, 6]); return; }
    if (draftable) keepDraft(null);
    onSaved?.(item);
    safeSet('celengan.lastAcc', accountId);
    navigator.vibrate?.(15);
    const icon = initial.id ? null : type === 'transfer' ? '↔️' : store.cat(item.categoryId)?.icon;
    nav.close();
    toast(initial.id ? 'Transaksi diperbarui' : 'Tercatat ' + fmt(amount, { cur }), icon);
    // moved to another category: offer a rule for next time
    const n = note.trim().toLowerCase();
    if (initial.id && initial.categoryId && item.categoryId && initial.categoryId !== item.categoryId && n.length >= 3 && !(state.rules || []).some((r) => r.match === n)) {
      const c = store.cat(item.categoryId);
      setTimeout(() => nav.sheet(() => (
        <Confirm title="Buat aturan?" body={`Selalu masukkan transaksi berisi “${note.trim()}” ke ${c.icon} ${c.name}?`} yes="Ya, buat aturan" danger={false}
          onYes={() => store.dispatch({ type: 'set', patch: { rules: [...(state.rules || []), { id: uid(), match: n, categoryId: item.categoryId }] } })} />
      )), 500);
    }
  };

  return (
    <div className="add">
      <div className="add-head">
        <Segmented value={type} onChange={(v) => { setType(v); setCategoryId(null); }} options={[['expense', 'Keluar'], ['income', 'Masuk'], ['transfer', 'Transfer']]} small />
        <div className="row gap8">
          {!initial.id && !onSaved && (
            <button className="icon-btn sm" aria-label="Catat pakai suara" onClick={async () => {
              const { VoiceSheet } = await import('../voiceUI.jsx');
              nav.close();
              setTimeout(() => nav.sheet(() => <VoiceSheet />, { tall: true }), 380);
            }}><Mic size={17} /></button>
          )}
          {!initial.id && !onSaved && (
            <button className="icon-btn sm" aria-label="Cara lain: scan struk, kartu, tagihan, lainnya" onClick={() => { nav.close(); setTimeout(() => window.dispatchEvent(new Event('celengan:add-menu')), 380); }}><LayoutGrid size={17} /></button>
          )}
          <button className={'icon-btn sm' + (paste ? ' on' : '')} onClick={() => setPaste(!paste)} aria-label="Tempel SMS bank">
            <ClipboardPaste size={17} />
          </button>
          {initial.id && (
            <button
              className="icon-btn sm danger"
              aria-label="Hapus transaksi"
              onClick={() => {
                // no "are you sure": the toast offers Urungkan for a few seconds instead
                remove('txns', initial.id);
                nav.close();
                toast('Transaksi dihapus');
              }}
            >
              <Trash2 size={17} />
            </button>
          )}
        </div>
      </div>

      {paste && (
        <div className="paste">
          <textarea
            rows={3}
            placeholder="Tempel SMS / notifikasi bank di sini, mis. “Transaksi Rp 85.000 di INDOMARET pada kartu 4821”"
            value={pasteText}
            onChange={(e) => setPasteText(e.target.value)}
            autoFocus
          />
          <div className="row gap8">
            {navigator.clipboard?.readText && (
              <button className="btn ghost sm" onClick={async () => { try { const t = await navigator.clipboard.readText(); setPasteText(t); applyParsed(t); } catch { toast('Izin papan klip ditolak'); } }}>
                Dari papan klip
              </button>
            )}
            <button className="btn primary sm grow" onClick={() => applyParsed(pasteText)}>Baca teks</button>
          </div>
        </div>
      )}

      {!initial.id && !digits && type !== 'transfer' && frequent.length > 0 && (
        <div className="quick-row" aria-label="Transaksi yang sering">
          {frequent.map((q) => (
            <button key={q.key} className="quick-chip" onClick={() => {
              setDigits(toKeys(q.amount, cur)); setCategoryId(q.categoryId); pickedCat.current = true;
              if (accounts.some((a) => a.id === q.accountId)) setAccountId(q.accountId);
              setNote(q.note); navigator.vibrate?.(6);
            }}>
              <span>{store.cat(q.categoryId)?.icon}</span>
              <b>{q.note || store.cat(q.categoryId)?.name}</b>
              <small>{fmt(q.amount, { cur, compact: true })}{acc(q.accountId) ? ' · ' + acc(q.accountId).name : ''}</small>
            </button>
          ))}
        </div>
      )}
      <div className={'add-amount ' + type} ref={numRef}>
        <span className="cur">{CURRENCIES[cur]?.symbol || cur}</span>
        <span className="num"><Digits text={hasOp ? amount.toLocaleString('id-ID', { maximumFractionDigits: decimalsOf(cur) }) : showKeys(digits)} /></span>
        <span className="caret" />
      </div>
      {calc && hasOp && <div className="add-expr">{digits.replace(/\d+/g, (x) => Number(x).toLocaleString('id-ID')).replace(/-/g, ' − ').replace(/([+×÷])/g, ' $1 ')} = {amount.toLocaleString('id-ID')}</div>}

      {type !== 'transfer' && needCat && !categoryId && (
        <div className="cat-need" role="alert">
          <b>Pilih kategori dulu</b>
          {suggest.map((c) => (
            <button key={c.id} className="cat-pill sug" onClick={() => { pickedCat.current = true; setCategoryId(c.id); }}><span>{c.icon}</span>{c.name}</button>
          ))}
        </div>
      )}
      {type !== 'transfer' ? (
        <div className={'cat-scroll' + (needCat && !categoryId ? ' need' : '')} ref={catRef} role="radiogroup" aria-label="Kategori">
          {cats.map((c) => (
            <button key={c.id} role="radio" aria-checked={categoryId === c.id} className={'cat-pill' + (categoryId === c.id ? ' on' : '')} onClick={() => { pickedCat.current = true; setCategoryId(c.id); }} style={categoryId === c.id ? { borderColor: c.color, background: c.color + '22' } : null}>
              <span>{c.icon}</span>
              {c.name}
            </button>
          ))}
        </div>
      ) : null}

      <div className="add-label">{type === 'transfer' ? 'Dari' : type === 'income' ? 'Masuk ke' : 'Bayar pakai'}</div>
      {accounts.length ? <AccPick accounts={accounts} value={accountId} onChange={setAccountId} /> : <div className="muted small pad-x">Belum ada akun. Tambahkan di tab Kartu.</div>}
      {type === 'transfer' && (
        <>
          <div className="add-label row gap8"><ArrowLeftRight size={13} /> Ke</div>
          <AccPick accounts={accounts} value={toAccountId} onChange={setTo} exclude={accountId} />
        </>
      )}

      <div className="add-meta">
        <input className="note-in" placeholder="Catatan (opsional)" value={note} onChange={(e) => {
          const v = e.target.value;
          setNote(v);
          const r = ruleFor(state, v);
          if (r && !pickedCat.current && state.categories.find((c) => c.id === r)?.type === (type === 'income' ? 'income' : 'expense')) setCategoryId(r);
        }} />
        <label className="date-in">
          <CalendarDays size={16} />
          <span>{date === todayStr() ? 'Hari ini' : date.split('-').reverse().slice(0, 2).join('/')}</span>
          <input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
        </label>
      </div>

      {!initial.id && !onSaved && <Hint id="plus-hold">Tahan tombol <b>+</b> untuk scan struk, tambah kartu, tagihan, dan lainnya.</Hint>}
      <Keypad onKey={onKey} calc={calc} decimal={decimalsOf(cur) > 0} />
      <button className="btn primary wide big" ref={saveRef} onClick={save}>
        {initial.id ? 'Simpan perubahan' : 'Simpan'}
      </button>
    </div>
  );
}
