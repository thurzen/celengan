// Split bill math.
// Each person's part follows what they ordered; service, tax, discount and other fees are spread in proportion,
// the same way the restaurant adds them. A person can be treated (pays nothing: their part is shared by the
// others) or a donor (gives a fixed amount that reduces the bill; optionally still shares the rest).
export const ME = 'me';
const n = (v) => Number(v) || 0;

export const lineOf = (i) => n(i.price) * (n(i.qty) || 1);

export function billTotals(b) {
  const sub = b.mode === 'equal' ? n(b.amount) : (b.items || []).reduce((t, i) => t + lineOf(i), 0);
  const svc = (sub * n(b.service)) / 100;
  const tax = ((sub + (b.taxOnService === false ? 0 : svc)) * n(b.tax)) / 100;
  const total = Math.max(0, sub + svc + tax - n(b.discount) + n(b.fee));
  return { sub, svc, tax, discount: n(b.discount), fee: n(b.fee), total };
}

const roundUp = (v, r) => (r > 1 ? Math.ceil(v / r - 1e-9) * r : Math.round(v));

export function splitBill(b) {
  const t = billTotals(b);
  const people = b.people || [];
  const ids = people.map((p) => p.id);
  const ratio = t.sub > 0 ? t.total / t.sub : 1;
  // what each person ordered, before charges
  const ate = Object.fromEntries(ids.map((id) => [id, 0]));
  const lines = Object.fromEntries(ids.map((id) => [id, []]));
  if (b.mode === 'equal') {
    const eaters = ids.length || 1;
    ids.forEach((id) => (ate[id] = t.sub / eaters));
  } else {
    for (const i of b.items || []) {
      const who = (i.who || []).filter((id) => ids.includes(id));
      const share = who.length ? who : ids;
      if (!share.length) continue;
      const part = lineOf(i) / share.length;
      share.forEach((id) => { ate[id] += part; lines[id].push({ name: i.name || 'Item', part, shared: share.length }); });
    }
  }
  const isFree = (p) => p.role === 'free';
  const isDonor = (p) => p.role === 'donor';
  const shares = (p) => !isFree(p) && (!isDonor(p) || p.alsoShare);
  const sharers = people.filter(shares);
  const donations = people.filter(isDonor).reduce((s, p) => s + n(p.give), 0);
  const remainder = Math.max(0, t.total - donations);
  // weights: own consumption, plus an equal slice of what treated people and non-sharing donors ate
  const pooled = people.filter((p) => !shares(p)).reduce((s, p) => s + ate[p.id], 0);
  const w = Object.fromEntries(sharers.map((p) => [p.id, ate[p.id] + (sharers.length ? pooled / sharers.length : 0)]));
  const W = Object.values(w).reduce((a, x) => a + x, 0);
  const payer = b.payer || ME;
  const r = n(b.round);
  const rows = people.map((p) => {
    const own = ate[p.id] * ratio; // fair part of the bill with service/tax, before help from others
    let part = 0;
    if (shares(p)) part = W > 0 ? (remainder * w[p.id]) / W : remainder / (sharers.length || 1);
    const give = isDonor(p) ? n(p.give) : 0;
    const exact = part + give;
    const pay = p.id === payer ? exact : roundUp(exact, r) + 0;
    return { id: p.id, name: p.name, role: p.role || 'normal', own, part, give, exact, pay, ate: ate[p.id], lines: lines[p.id], paid: p.id === payer || !!(b.paid || {})[p.id], payer: p.id === payer };
  });
  // the payer covers whatever rounding leaves over (or keeps the extra)
  const others = rows.filter((x) => !x.payer).reduce((s, x) => s + x.pay, 0);
  const pr = rows.find((x) => x.payer);
  const surplus = Math.max(0, donations - t.total);
  if (pr) pr.pay = Math.max(0, Math.round(t.total - others));
  const roundExtra = rows.filter((x) => !x.payer).reduce((s, x) => s + (x.pay - x.exact), 0);
  const open = rows.filter((x) => !x.payer && !x.paid && x.pay > 0).reduce((s, x) => s + x.pay, 0);
  return { ...t, ratio, rows, donations, remainder, surplus, roundExtra, open, payer, sharers: sharers.length };
}

// Quick calculator: total for N people, some treated, some donors (who may also share the rest).
export function quickSplit({ total, heads, free, donors, service, tax, taxOnService = true, round }) {
  const base = n(total);
  const svc = (base * n(service)) / 100;
  const tx = ((base + (taxOnService ? svc : 0)) * n(tax)) / 100;
  const grand = base + svc + tx;
  const ds = (donors || []).filter((d) => n(d.amount) > 0);
  const donated = ds.reduce((s, d) => s + n(d.amount), 0);
  const payers = Math.max(0, n(heads) - n(free) - ds.filter((d) => !d.share).length);
  const rest = Math.max(0, grand - donated);
  const exact = payers ? rest / payers : 0;
  const per = roundUp(exact, n(round));
  return { base, svc, tax: tx, grand, donated, rest, payers, exact, per, extra: per * payers - rest, surplus: Math.max(0, donated - grand) };
}

// Charges read off a receipt: turn printed amounts into percentages of the subtotal
export function chargesFromText(raw, sub) {
  const out = {};
  if (!raw || !sub) return out;
  const num = (x) => Number(String(x).replace(/[.,](?=\d{3}\b)/g, '').replace(/[.,]\d{1,2}$/, '')) || 0;
  // "Service 5% 11.500", "PB1 (10%) : 24.150", "Tax 24,150"
  const read = (label) => {
    const m = String(raw).match(new RegExp(label.source + String.raw`[^\n\d%]{0,15}(?:\(?\s*(\d{1,2}(?:[.,]\d{1,2})?)\s*%\s*\)?)?[^\n\d]{0,10}([\d.,]{3,})?`, 'i'));
    return m ? { pct: m[1] ? Number(m[1].replace(',', '.')) : 0, amt: m[2] ? num(m[2]) : 0 } : { pct: 0, amt: 0 };
  };
  const nice = [2.5, 3, 5, 6, 7, 7.5, 8, 10, 11, 12, 15, 21];
  const pctOf = (v, base) => { const p = (v / base) * 100; return nice.find((x) => Math.abs(x - p) < 0.35) || Math.round(p * 10) / 10; };
  const s = read(/(?:service(?:\s*charge)?|svc|srv|layanan)/);
  const t = read(/(?:pb\s*1|pajak(?:\s*resto(?:ran)?)?|ppn|\btax\b|pjk)/);
  const svcAmt = s.amt > 0 && s.amt < sub * 0.3 ? s.amt : 0;
  if (s.pct > 0 && s.pct < 30) out.service = s.pct; else if (svcAmt) out.service = pctOf(svcAmt, sub);
  if (t.pct > 0 && t.pct < 30) {
    out.tax = t.pct;
    // tax printed as a percentage: check which base the printed amount used
    const svc = out.service ? (sub * out.service) / 100 : 0;
    out.taxOnService = !(t.amt && svc && Math.abs(t.amt - (sub * t.pct) / 100) < Math.abs(t.amt - ((sub + svc) * t.pct) / 100));
  } else if (t.amt > 0 && t.amt < sub * 0.3) {
    const svc = out.service ? (sub * out.service) / 100 : 0;
    const a = pctOf(t.amt, sub + svc), b = pctOf(t.amt, sub);
    if (nice.includes(a) && svc) { out.tax = a; out.taxOnService = true; } else { out.tax = b; out.taxOnService = false; }
  }
  return out;
}

// what a non-percentage line on a receipt is (to keep it out of the item list)
export const CHARGE_LINE = /(service|svc|srv|layanan|pb\s*1|pajak|ppn|\btax\b|pjk|sub\s*total|total|diskon|discount|rounding|pembulatan|ongkir|delivery|biaya)/i;

// No printed breakdown (AI reader): find the service/tax combination that turns the item sum into the paid total
export function guessCharges(sub, total) {
  if (!sub || !total || total <= sub * 1.003) return {};
  let best = null;
  for (const service of [0, 5, 7, 10]) for (const tax of [0, 10, 11, 12]) for (const taxOnService of [true, false]) {
    const d = Math.abs(billTotals({ mode: 'equal', amount: sub, service, tax, taxOnService }).total - total);
    if (!best || d < best.d) best = { d, service, tax, taxOnService };
  }
  return best.d <= Math.max(500, total * 0.004) ? { service: best.service, tax: best.tax, taxOnService: best.taxOnService } : { fee: Math.round(total - sub) };
}
