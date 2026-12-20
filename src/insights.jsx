// Smart suggestions on the Bills tab:
//  - a payment that repeats every month but is not a bill yet → "Tambahkan sebagai tagihan?"
//  - a bill paid with a different amount than recorded → "Perbarui nominal tagihan?"
import { Repeat, TrendingUp, TrendingDown } from 'lucide-react';
import { useStore } from './store.jsx';
import { toast } from './ui.jsx';
import { fmt, fmtDate, monthKey, parseD, uid } from './lib.js';
import { PALETTE } from './designs.js';

// food, groceries, shopping, fuel and transport repeat but are not bills
const NOT_BILL_CATS = new Set(['makan', 'belanja', 'fashion', 'transport', 'hiburan-jajan', 'sosial', 'lainnya']);
const NOT_BILL_WORDS = /\b(indomaret|alfamart|alfamidi|gofood|grabfood|shopeefood|kopi|coffee|starbucks|kfc|mcd|resto|warung|bakso|sate|mie|nasi|ayam|pertamina|spbu|shell|bensin|parkir|gojek|goride|grab|krl|mrt|tokopedia|shopee|lazada|supermarket|hypermart|superindo|transmart)\b/;
const key = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim();

export function recurringCandidates(state) {
  const dismissed = new Set(state.notBills || []);
  const billNames = new Set(state.bills.map((b) => key(b.name)));
  const since = new Date();
  since.setMonth(since.getMonth() - 6);
  const groups = new Map();
  for (const t of state.txns) {
    if (t.type !== 'expense') continue; // transfers between own accounts are not bills
    if (t.billId || parseD(t.date) < since) continue;
    const k = key(t.note);
    if (k.length < 3 || billNames.has(k) || dismissed.has(k)) continue;
    if (NOT_BILL_CATS.has(t.categoryId) || NOT_BILL_WORDS.test(k)) continue;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(t);
  }
  const out = [];
  for (const [k, list] of groups) {
    const months = new Set(list.map((t) => t.date.slice(0, 7)));
    if (months.size < 3) continue;
    const amounts = list.map((t) => t.amount).sort((a, b) => a - b);
    const median = amounts[Math.floor(amounts.length / 2)];
    // once a month, the same amount (within 5%) and about the same day (within 4 days)
    const steady = list.filter((t) => Math.abs(t.amount - median) <= median * 0.05);
    if (steady.length < 3 || list.length > months.size * 1.25 || steady.length < list.length * 0.8) continue;
    const days = steady.map((t) => Number(t.date.slice(8, 10))).sort((a, b) => a - b);
    const midDay = days[Math.floor(days.length / 2)];
    const near = (d) => Math.min(Math.abs(d - midDay), 31 - Math.abs(d - midDay)) <= 4;
    if (days.filter(near).length < days.length * 0.8) continue;
    out.push({ key: k, name: steady[steady.length - 1].note, amount: median, months: months.size, dueDay: days[Math.floor(days.length / 2)], categoryId: steady[0].categoryId || 'lainnya', accountId: steady[steady.length - 1].accountId });
  }
  return out.sort((a, b) => b.months - a.months).slice(0, 3);
}

export function billChanges(state) {
  const out = [];
  for (const b of state.bills) {
    const paid = state.txns.filter((t) => t.billId === b.id).sort((x, y) => (x.date < y.date ? 1 : -1));
    const last = paid[0];
    if (!last || (b.ignoreChange && b.ignoreChange === last.id)) continue;
    const diff = last.amount - b.amount;
    if (Math.abs(diff) < Math.max(1000, b.amount * 0.03)) continue;
    out.push({ b, last, diff });
  }
  return out.slice(0, 3);
}

export function BillInsights() {
  const { state, dispatch, acc } = useStore();
  const rec = recurringCandidates(state);
  const ch = billChanges(state);
  if (!rec.length && !ch.length) return null;
  const set = (patch) => dispatch({ type: 'set', patch });
  return (
    <div className="insights">
      {rec.map((r) => (
        <div key={r.key} className="card insight">
          <div className="row gap8"><Repeat size={17} className="accent-text" /><b className="grow ellipsis">{r.name}</b></div>
          <small className="muted">{fmt(r.amount)} tiap bulan selama {r.months} bulan · sekitar tgl {r.dueDay}</small>
          <div className="row gap8 mt8">
            <button className="btn primary sm grow" onClick={() => {
              set({ bills: [...state.bills, { id: uid(), name: r.name, amount: r.amount, dueDay: r.dueDay, frequency: 'monthly', kind: 'bill', categoryId: r.categoryId, accountId: r.accountId, color: PALETTE[state.bills.length % PALETTE.length], icon: '🔁', paid: {} }] });
              toast('Ditambahkan sebagai tagihan');
            }}>Jadikan tagihan</button>
            <button className="btn ghost sm grow" onClick={() => set({ notBills: [...(state.notBills || []), r.key] })}>Bukan tagihan</button>
          </div>
        </div>
      ))}
      {ch.map(({ b, last, diff }) => (
        <div key={b.id} className={'card insight ' + (diff > 0 ? 'up' : 'down')}>
          <div className="row gap8">{diff > 0 ? <TrendingUp size={17} /> : <TrendingDown size={17} />}<b className="grow ellipsis">{b.name} {diff > 0 ? 'naik' : 'turun'}</b></div>
          <small className="muted">Dibayar {fmt(last.amount)} pada {fmtDate(last.date)}{acc(last.accountId) ? ' dari ' + acc(last.accountId).name : ''}. Tagihan tercatat {fmt(b.amount)}.</small>
          <div className="row gap8 mt8">
            <button className="btn primary sm grow" onClick={() => { set({ bills: state.bills.map((x) => (x.id === b.id ? { ...x, amount: last.amount } : x)) }); toast('Nominal tagihan diperbarui'); }}>Perbarui ke {fmt(last.amount, { compact: last.amount >= 1e6 })}</button>
            <button className="btn ghost sm" onClick={() => set({ bills: state.bills.map((x) => (x.id === b.id ? { ...x, ignoreChange: last.id } : x)) })}>Abaikan</button>
          </div>
        </div>
      ))}
    </div>
  );
}
