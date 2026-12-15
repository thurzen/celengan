// History controls: one glass popover for view, search, grouping and order, and the list it drives.
import { useEffect, useMemo, useRef, useState } from 'react';
import { SlidersHorizontal, Search, PieChart, Grid3x3, Check, X } from 'lucide-react';
import { useStore, toMain } from './store.jsx';
import { Money, Empty } from './ui.jsx';
import { TxnGroups, TxnRow } from './screens/Txn.jsx';

export const SORTS = [['new', 'Terbaru dulu'], ['old', 'Terlama dulu'], ['high', 'Nominal terbesar'], ['low', 'Nominal terkecil']];

export function HistoryMenu({ h, set }) {
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  useEffect(() => {
    if (!open) return;
    const out = (e) => { if (!box.current?.contains(e.target)) setOpen(false); };
    const key = (e) => e.key === 'Escape' && setOpen(false);
    const back = (e) => { if (e.defaultPrevented) return; e.preventDefault(); setOpen(false); };
    document.addEventListener('pointerdown', out); window.addEventListener('keydown', key); window.addEventListener('celengan:back', back);
    return () => { document.removeEventListener('pointerdown', out); window.removeEventListener('keydown', key); window.removeEventListener('celengan:back', back); };
  }, [open]);
  const changed = h.sort !== 'new' || h.group !== 'date' || h.find;
  const Opt = ({ k, v, i, children }) => <button className="hm-row" style={{ '--i': i }} role="menuitemradio" aria-checked={h[k] === v} onClick={() => { navigator.vibrate?.(6); set({ [k]: v }); }}><span className="grow">{children}</span>{h[k] === v && <Check size={16} />}</button>;
  return (
    <div className="hm" ref={box}>
      <button className={'icon-btn' + (open ? ' lit' : '')} onClick={() => { navigator.vibrate?.(6); setOpen(!open); }} aria-expanded={open} aria-label="Atur riwayat"><SlidersHorizontal size={18} />{changed && <i className="dot" />}</button>
      {open && (
        <div className="hm-pop" role="menu">
          <div className="seg sm" style={{ '--i': 0 }}>
            <button className={h.view === 'donut' ? 'on' : ''} onClick={() => set({ view: 'donut' })}><PieChart size={15} /> Cincin</button>
            <button className={h.view === 'heat' ? 'on' : ''} onClick={() => set({ view: 'heat' })}><Grid3x3 size={15} /> Peta hari</button>
          </div>
          <button className="hm-row" style={{ '--i': 1 }} onClick={() => { set({ find: true }); setOpen(false); }}><Search size={16} /><span className="grow">Cari transaksi</span></button>
          <small style={{ '--i': 2 }}>Kelompokkan</small>
          <Opt k="group" v="date" i={3}>Tanggal</Opt><Opt k="group" v="cat" i={4}>Kategori</Opt>
          <small style={{ '--i': 5 }}>Urutkan</small>
          {SORTS.map(([v, l], i) => <Opt key={v} k="sort" v={v} i={6 + i}>{l}</Opt>)}
        </div>
      )}
    </div>
  );
}

export function HistoryList({ txns, h, set, only }) {
  const { state, cat, acc, s } = useStore();
  const [q, setQ] = useState('');
  const [n, setN] = useState(30);
  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    const amt = (x) => toMain(x.amount, acc(x.accountId)?.currency, s);
    const l = txns.filter((x) => !t || (x.note || '').toLowerCase().includes(t) || cat(x.categoryId).name.toLowerCase().includes(t) || String(x.amount).includes(t));
    const by = { new: (a, b) => b.date.localeCompare(a.date) || (b.createdAt || 0) - (a.createdAt || 0), old: (a, b) => a.date.localeCompare(b.date) || (a.createdAt || 0) - (b.createdAt || 0), high: (a, b) => amt(b) - amt(a), low: (a, b) => amt(a) - amt(b) };
    return l.sort(by[h.sort]);
  }, [txns, q, h.sort, state]);
  const shown = list.slice(0, n);
  const sum = (l) => l.reduce((a, x) => a + toMain(x.amount, acc(x.accountId)?.currency, s), 0);
  const groups = h.group === 'cat' ? Object.entries(Object.groupBy ? Object.groupBy(list, (t) => t.categoryId) : list.reduce((g, t) => ((g[t.categoryId] ||= []).push(t), g), {})).sort((a, b) => sum(b[1]) - sum(a[1])) : null;
  return (
    <>
      <div className="row between"><div className="section-title">{only ? only : 'Transaksi'} · {list.length}</div></div>
      {h.find && <div className="search"><Search size={17} /><input autoFocus placeholder="Cari catatan, kategori, nominal" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Cari transaksi" /><button className="icon-btn ghost sm" onClick={() => { setQ(''); set({ find: false }); }} aria-label="Tutup pencarian transaksi"><X size={16} /></button></div>}
      {!list.length ? <Empty icon="🧾" title="Tidak ada transaksi" body={q ? 'Coba kata lain.' : 'Belum ada catatan di periode ini.'} />
        : groups ? groups.map(([id, l]) => <div key={id} className="txn-group"><div className="txn-day"><span>{cat(id).icon} {cat(id).name}</span><Money v={sum(l)} className="muted" /></div><div className="card list">{l.slice(0, n).map((t) => <TxnRow key={t.id} t={t} showAccount />)}</div></div>)
          : h.sort === 'new' ? <TxnGroups txns={shown} showAccount />
            : h.sort === 'old' ? <TxnGroups txns={shown} showAccount asc />
              : <div className="card list">{shown.map((t) => <TxnRow key={t.id} t={t} showAccount />)}</div>}
      {!groups && list.length > n && <button className="btn ghost wide" onClick={() => setN(n + 60)}>Muat lebih banyak</button>}
    </>
  );
}
