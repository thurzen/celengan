import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeftRight, ClipboardPaste, Trash2, CalendarDays, Search, Mic } from 'lucide-react';
import { useStore } from '../store.jsx';
import { useNav, Segmented, Keypad, evalExpr, CatIcon, Money, PageHeader, Confirm, toast, Empty, Chips } from '../ui.jsx';
import { fmt, todayStr, uid, parseBankText, fmtDayHeader, CURRENCIES } from '../lib.js';
import { ruleFor } from '../manage.jsx';
import { Digits, coins, hopToToast } from '../delight.jsx';
import { designById } from '../designs.js';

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
  return (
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
    const s = q.trim().toLowerCase();
    return state.txns.filter(
      (t) =>
        (type === 'all' || t.type === type) &&
        (!s ||
          (t.note || '').toLowerCase().includes(s) ||
          (state.categories.find((c) => c.id === t.categoryId)?.name || '').toLowerCase().includes(s) ||
          String(t.amount).includes(s)),
    );
  }, [state.txns, q, type]);
  const [n, setN] = useState(80);
  return (
    <div className="screen">
      <PageHeader title="Semua transaksi" sub={`${list.length} transaksi`} />
      <div className="search">
        <Search size={17} />
        <input placeholder="Cari catatan, kategori, nominal" value={q} onChange={(e) => setQ(e.target.value)} />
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
export function AddTxn({ initial = {}, shared, onSaved }) {
  const store = useStore();
  const { state, upsert, remove, acc, s } = store;
  const nav = useNav();
  const accounts = state.accounts.filter((a) => !a.archived);
  const lastAcc = localStorage.getItem('celengan.lastAcc');
  const defaultAcc = accounts.find((a) => a.id === lastAcc)?.id || accounts[0]?.id;

  const [type, setType] = useState(initial.type || 'expense');
  const [digits, setDigits] = useState(initial.amount ? String(Math.round(initial.amount)) : '');
  const [categoryId, setCategoryId] = useState(initial.categoryId || null);
  const pickedCat = useRef(!!initial.categoryId);
  const [accountId, setAccountId] = useState(initial.accountId || defaultAcc);
  const [toAccountId, setTo] = useState(initial.toAccountId || accounts.find((a) => a.id !== (initial.accountId || defaultAcc))?.id);
  const [date, setDate] = useState(initial.date || todayStr());
  const [note, setNote] = useState(initial.note || '');
  const [paste, setPaste] = useState(shared ? true : false);
  const [pasteText, setPasteText] = useState(shared || '');

  const cats = state.categories.filter((c) => c.type === (type === 'income' ? 'income' : 'expense'));
  const curAcc = acc(accountId);
  const cur = curAcc?.currency || s.currency;
  const calc = !!s.calc;
  const hasOp = /[+\-×÷]/.test(digits.slice(1));
  const amount = calc ? evalExpr(digits.replace(/−/g, '-')) : Number(digits || 0);

  const onKey = (k) => {
    if (k === 'del') return setDigits((d) => d.slice(0, -1));
    if (/[+−×÷]/.test(k)) {
      const op = k === '−' ? '-' : k;
      return setDigits((d) => (!d ? d : /[+\-×÷]$/.test(d) ? d.slice(0, -1) + op : d + op));
    }
    setDigits((d) => {
      const parts = d.split(/([+\-×÷])/);
      parts[parts.length - 1] = (parts[parts.length - 1] + k).replace(/^0+/, '').slice(0, 13);
      return parts.join('').slice(0, 60);
    });
  };

  const applyParsed = (text) => {
    const p = parseBankText(text, accounts);
    if (!p) return toast('Nominal tidak ditemukan di teks itu');
    setType(p.type);
    setDigits(String(Math.round(p.amount)));
    if (p.merchant) setNote(p.merchant);
    const hint = state.categories.find((c) => c.id === (ruleFor(state, p.merchant || text) || p.categoryHint));
    if (hint) setCategoryId(hint.id);
    if (p.accountId) setAccountId(p.accountId);
    setPaste(false);
    toast('Terisi dari teks bank ✓');
  };
  // auto-apply shared text once
  useEffect(() => {
    if (shared) applyParsed(shared);
  }, []);

  const saved = useRef(false), numRef = useRef(null), saveRef = useRef(null);
  const save = () => {
    if (saved.current) return;
    if (!amount) {
      numRef.current?.animate([{ transform: 'none' }, { transform: 'translateX(-9px)' }, { transform: 'translateX(8px)' }, { transform: 'translateX(-5px)' }, { transform: 'none' }], { duration: 360 });
      navigator.vibrate?.([6, 40, 6]);
      return toast('Masukkan nominal dulu');
    }
    if (!accountId) return toast('Tambahkan kartu/akun dulu di tab Kartu');
    if (type === 'transfer' && (!toAccountId || toAccountId === accountId)) return toast('Pilih akun tujuan yang berbeda');
    const item = {
      id: initial.id || uid(),
      type,
      amount,
      accountId,
      toAccountId: type === 'transfer' ? toAccountId : undefined,
      categoryId: type === 'transfer' ? undefined : categoryId || (type === 'income' ? 'lainnya-in' : 'lainnya'),
      note: note.trim(),
      date,
      createdAt: initial.createdAt || Date.now(),
    };
    saved.current = true;
    upsert('txns', item);
    onSaved?.(item);
    localStorage.setItem('celengan.lastAcc', accountId);
    navigator.vibrate?.(15);
    const icon = initial.id ? null : type === 'transfer' ? '↔️' : store.cat(item.categoryId)?.icon;
    nav.close();
    toast(initial.id ? 'Transaksi diperbarui' : 'Tercatat ' + fmt(amount, { cur }), icon);
    if (icon) hopToToast(icon, numRef.current?.closest('.add').querySelector('.cat-pill.on span') || numRef.current);
    if (type === 'income' && !initial.id) coins(saveRef.current);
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

  const AccPick = ({ value, onChange, exclude }) => (
    <div className="acc-pick">
      {accounts
        .filter((a) => a.id !== exclude)
        .map((a) => (
          <button key={a.id} className={'acc-chip' + (a.id === value ? ' on' : '')} onClick={() => onChange(a.id)}>
            <span className="acc-dot" style={{ background: a.photo ? '#888' : designById(a.design).bg }} />
            {a.name}
          </button>
        ))}
    </div>
  );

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
          <button className={'icon-btn sm' + (paste ? ' on' : '')} onClick={() => setPaste(!paste)} aria-label="Tempel SMS bank">
            <ClipboardPaste size={17} />
          </button>
          {initial.id && (
            <button
              className="icon-btn sm danger"
              aria-label="Hapus"
              onClick={() =>
                nav.sheet(() => (
                  <Confirm
                    title="Hapus transaksi?"
                    body="Transaksi ini akan dihapus dan saldo dihitung ulang."
                    onYes={() => {
                      remove('txns', initial.id);
                      nav.close();
                      toast('Transaksi dihapus');
                    }}
                  />
                ))
              }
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

      <div className={'add-amount ' + type} ref={numRef}>
        <span className="cur">{CURRENCIES[cur]?.symbol || cur}</span>
        <span className="num"><Digits text={amount ? amount.toLocaleString('id-ID') : '0'} /></span>
        <span className="caret" />
      </div>
      {calc && hasOp && <div className="add-expr">{digits.replace(/\d+/g, (x) => Number(x).toLocaleString('id-ID')).replace(/-/g, ' − ').replace(/([+×÷])/g, ' $1 ')} = {amount.toLocaleString('id-ID')}</div>}

      {type !== 'transfer' ? (
        <div className="cat-scroll">
          {cats.map((c) => (
            <button key={c.id} className={'cat-pill' + (categoryId === c.id ? ' on' : '')} onClick={() => { pickedCat.current = true; setCategoryId(c.id); }} style={categoryId === c.id ? { borderColor: c.color, background: c.color + '22' } : null}>
              <span>{c.icon}</span>
              {c.name}
            </button>
          ))}
        </div>
      ) : null}

      <div className="add-label">{type === 'transfer' ? 'Dari' : type === 'income' ? 'Masuk ke' : 'Bayar pakai'}</div>
      {accounts.length ? <AccPick value={accountId} onChange={setAccountId} /> : <div className="muted small pad-x">Belum ada akun. Tambahkan di tab Kartu.</div>}
      {type === 'transfer' && (
        <>
          <div className="add-label row gap8"><ArrowLeftRight size={13} /> Ke</div>
          <AccPick value={toAccountId} onChange={setTo} exclude={accountId} />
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

      <Keypad onKey={onKey} calc={calc} />
      <button className="btn primary wide big" ref={saveRef} onClick={save}>
        {initial.id ? 'Simpan perubahan' : 'Simpan'}
      </button>
    </div>
  );
}
