// Installment and interest math for Utang & Piutang (no React, so the store can use it for net worth).
import { diffDays, parseD } from './lib.js';

const pad = (n) => String(n).padStart(2, '0');
const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export function addPeriod(date, freq, k) {
  const d = parseD(date);
  if (freq === 'weekly') return iso(new Date(d.getFullYear(), d.getMonth(), d.getDate() + 7 * k));
  // monthly: keep the day, clamped to the month's last day (31 Jan → 28/29 Feb)
  const t = new Date(d.getFullYear(), d.getMonth() + k, 1);
  const last = new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate();
  return iso(new Date(t.getFullYear(), t.getMonth(), Math.min(d.getDate(), last)));
}

// ---------- the numbers ----------
// interest: none · flat (% per month on the original principal, common for leasing / informal loans)
// · annuity (% per year, effective; equal installments like bank loans and KPR)
export function plan(x) {
  const P = Number(x.principal) || 0;
  const n = Math.max(1, Number(x.count) || 1);
  const rate = Number(x.rate) || 0;
  let per, rows = [];
  if (x.interest === 'flat' && rate > 0) {
    const interestEach = P * (rate / 100);
    per = P / n + interestEach;
    for (let i = 0; i < n; i++) rows.push({ k: i + 1, principal: P / n, interest: interestEach });
  } else if (x.interest === 'annuity' && rate > 0) {
    const r = rate / 100 / (x.freq === 'weekly' ? 52 : 12);
    per = (P * r) / (1 - Math.pow(1 + r, -n));
    let bal = P;
    for (let i = 0; i < n; i++) { const it = bal * r; const pr = per - it; rows.push({ k: i + 1, principal: pr, interest: it }); bal -= pr; }
  } else {
    per = P / n;
    for (let i = 0; i < n; i++) rows.push({ k: i + 1, principal: P / n, interest: 0 });
  }
  if (Number(x.perOverride) > 0) per = Number(x.perOverride);
  rows = rows.map((r) => ({ ...r, due: x.firstDue ? addPeriod(x.firstDue, x.freq, r.k - 1) : '', amount: per }));
  const total = per * n;
  return { per, total, interest: Math.max(0, total - P), rows };
}
export const paidOf = (x) => (x.payments || []).reduce((s, p) => s + p.amount, 0);
export function statusOf(x) {
  const p = plan(x);
  const paid = paidOf(x);
  const left = Math.max(0, p.total - paid);
  // installments are settled in order: the first one not fully covered is the next due
  let acc = 0, next = null, idx = 0;
  for (const r of p.rows) { acc += r.amount; if (acc - paid > 0.5) { next = r; break; } idx++; }
  const days = next?.due ? diffDays(new Date(), parseD(next.due)) : null;
  const done = left < 1;
  return { ...p, paid, left, next, paidCount: idx, days, done, late: !done && days != null && days < 0 };
}
// for net worth: what is still owed (owe → liability) or still to receive (lend → asset)
export function debtTotals(state) {
  let owe = 0, lend = 0;
  for (const x of state.debts || []) { const s = statusOf(x); if (x.dir === 'lend') lend += s.left; else owe += s.left; }
  return { owe, lend };
}

