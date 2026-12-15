// When a bill falls due. frequency:
//   monthly  every month on dueDay          yearly  every year on dueDay of `month`
//   once     a single date (startDate)      months  every `every` months from startDate
//   days     every `every` days from startDate (prepaid credit: 30 days on from 23 Dec is 22 Jan)
import { parseD, ymd, monthKey, fmtDate, MONTHS, diffDays } from './lib.js';

const dayIn = (y, m, d) => new Date(y, m, Math.min(d, new Date(y, m + 1, 0).getDate())); // the 31st in a short month = its last day
const n = (v, min = 1) => Math.max(min, Math.round(Number(v)) || min);

export function installmentIndex(bill, ref = new Date()) {
  if (!bill.startMonth) return 0;
  const s = parseD(bill.startMonth + '-01');
  return (ref.getFullYear() - s.getFullYear()) * 12 + (ref.getMonth() - s.getMonth()) + 1;
}

// due dates inside the month of `ref`: [{ due, key }]; key marks that one as paid
export function dueIn(b, ref) {
  const y = ref.getFullYear(), m = ref.getMonth();
  if (b.frequency === 'yearly') return (b.month ?? 0) === m ? [{ due: dayIn(y, m, b.dueDay || 1), key: String(y) }] : [];
  if (['once', 'months', 'days'].includes(b.frequency)) {
    if (!b.startDate) return [];
    const s = parseD(b.startDate), from = new Date(y, m, 1), to = new Date(y, m + 1, 0);
    if (b.frequency === 'once') {
      const now = new Date(), open = !b.paid?.[b.startDate];
      // a one-off that was never paid stays on this month's list until it is
      const late = open && s < from && y === now.getFullYear() && m === now.getMonth();
      return (s >= from && s <= to) || late ? [{ due: s, key: b.startDate }] : [];
    }
    if (b.frequency === 'months') {
      const k = (y - s.getFullYear()) * 12 + m - s.getMonth();
      return k >= 0 && k % n(b.every) === 0 ? [{ due: dayIn(y, m, s.getDate()), key: monthKey(from) }] : [];
    }
    const step = n(b.every), out = [];
    const first = Math.max(0, Math.ceil(diffDays(s, from) / step));
    for (let i = first; ; i++) {
      const due = new Date(s.getFullYear(), s.getMonth(), s.getDate() + i * step);
      if (due > to) break;
      out.push({ due, key: ymd(due) });
    }
    return out;
  }
  if (b.kind === 'installment' && b.startMonth && b.count) {
    const i = installmentIndex(b, ref);
    if (i < 1 || i > b.count) return [];
  }
  return [{ due: dayIn(y, m, b.dueDay || 1), key: monthKey(ref) }];
}

export function nextDues(b, count = 3, from = new Date()) {
  const out = [], today = ymd(from);
  for (let i = 0; i < 240 && out.length < count; i++) {
    for (const { due } of dueIn({ ...b, paid: { [b.startDate]: true } }, new Date(from.getFullYear(), from.getMonth() + i, 1))) if (ymd(due) >= today && out.length < count) out.push(due);
    if (b.frequency === 'once' && i > 0 && out.length) break;
  }
  return out;
}

export function describe(b) {
  if (b.frequency === 'once') return b.startDate ? 'sekali, ' + fmtDate(b.startDate, true) : 'sekali';
  if (b.frequency === 'days') return `tiap ${n(b.every)} hari`;
  if (b.frequency === 'months') return `tiap ${n(b.every)} bulan, tgl ${b.startDate ? parseD(b.startDate).getDate() : ''}`;
  if (b.frequency === 'yearly') return `tiap ${b.dueDay} ${MONTHS[b.month ?? 0]}`;
  return 'tiap tgl ' + (b.dueDay || 1);
}
