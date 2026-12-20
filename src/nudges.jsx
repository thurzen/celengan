// Small cards on the home screen that teach by doing: the first record, and one insight a week.
import { Camera, ClipboardPaste, PenLine, X } from 'lucide-react';
import { useStore } from './store.jsx';
import { useNav, Money } from './ui.jsx';
import { ymd, pct } from './lib.js';

// Monday of the week that holds `d`
const monday = (d) => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };

// A card is added but nothing recorded yet: show the three quickest ways in
export function FirstRecord() {
  const { state } = useStore();
  const nav = useNav();
  if (!state.accounts.some((a) => !a.archived) || state.txns.length > 0) return null;
  const open = async (how) => {
    if (how === 'scan') { const { ReceiptScan } = await import('./receipt.jsx'); nav.page(() => <ReceiptScan />); return; }
    const { AddTxn } = await import('./screens/Txn.jsx');
    nav.sheet(() => <AddTxn shared={how === 'paste' ? ' ' : undefined} />, { tall: true });
  };
  return (
    <div className="card nudge">
      <div className="strong">Catat transaksi pertamamu</div>
      <small className="muted block">Pilih cara paling cepat buatmu. Semuanya bisa diubah lagi.</small>
      <div className="nudge-actions">
        <button onClick={() => open('scan')}><Camera size={18} /><span>Scan struk</span></button>
        <button onClick={() => open('paste')}><ClipboardPaste size={18} /><span>Tempel SMS bank</span></button>
        <button onClick={() => open('manual')}><PenLine size={18} /><span>Ketik manual</span></button>
      </div>
    </div>
  );
}

// Monday to Wednesday: last week in one sentence, against the week before. Dismissed until next week.
export function WeeklyNote() {
  const { state, s, setSettings, cat } = useStore();
  const now = new Date(), day = (now.getDay() + 6) % 7;
  const thisWeek = monday(now), key = ymd(thisWeek);
  if (day > 2 || s.weekSeen === key) return null;
  const lastStart = ymd(new Date(thisWeek.getTime() - 7 * 864e5)), prevStart = ymd(new Date(thisWeek.getTime() - 14 * 864e5));
  const sum = (from, to) => {
    const byCat = {}; let total = 0;
    for (const t of state.txns) if (t.type === 'expense' && t.date >= from && t.date < to) { total += t.amount; byCat[t.categoryId] = (byCat[t.categoryId] || 0) + t.amount; }
    return { total, byCat };
  };
  const last = sum(lastStart, key), prev = sum(prevStart, lastStart);
  if (!last.total) return null;
  const change = prev.total ? ((last.total - prev.total) / prev.total) * 100 : null;
  // the category that moved the most, in rupiah
  const moved = Object.keys({ ...last.byCat, ...prev.byCat }).map((id) => ({ id, d: (last.byCat[id] || 0) - (prev.byCat[id] || 0) })).sort((a, b) => Math.abs(b.d) - Math.abs(a.d))[0];
  const c = moved && cat(moved.id);
  return (
    <div className="card nudge week">
      <button className="nudge-x" aria-label="Tutup" onClick={() => setSettings({ weekSeen: key })}><X size={16} /></button>
      <small className="muted">Minggu lalu</small>
      <div className="row gap8 baseline"><Money v={last.total} className="strong mid" />
        {change != null && <span className={'delta ' + (change <= 0 ? 'good' : 'bad')}>{change <= 0 ? '↓' : '↑'} {pct(Math.abs(change), 0)}</span>}
      </div>
      {c && prev.total > 0 && Math.abs(moved.d) > 0 && (
        <small className="muted block">{moved.d > 0 ? 'Paling naik' : 'Paling hemat'}: {c.icon} {c.name} <Money v={Math.abs(moved.d)} /></small>
      )}
    </div>
  );
}
