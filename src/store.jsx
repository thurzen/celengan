import { debtTotals } from './debtmath.js';
import { createContext, useContext, useEffect, useMemo, useReducer, useRef, useCallback } from 'react';
import { snapshot, dailySnapshot } from './safety.jsx';
import { uid, todayStr, ymd, addDays, monthKey, parseD, addMonths, fmtPrefs } from './lib.js';

import { storageKey } from './profiles.js';
import { safeSet } from './persist.js';
const KEY = storageKey();

export const DEFAULT_CATEGORIES = [
  { id: 'makan', name: 'Makan & Minum', icon: '🍜', color: '#ff8a5b', type: 'expense' },
  { id: 'belanja', name: 'Belanja', icon: '🛒', color: '#f6c445', type: 'expense' },
  { id: 'transport', name: 'Transportasi', icon: '🛵', color: '#4fc3f7', type: 'expense' },
  { id: 'tagihan', name: 'Tagihan & Utilitas', icon: '💡', color: '#9b8cff', type: 'expense' },
  { id: 'hiburan', name: 'Hiburan & Langganan', icon: '🎬', color: '#ff6fae', type: 'expense' },
  { id: 'kesehatan', name: 'Kesehatan', icon: '💊', color: '#5ee0a0', type: 'expense' },
  { id: 'rumah', name: 'Rumah Tangga', icon: '🏠', color: '#7aa2ff', type: 'expense' },
  { id: 'pendidikan', name: 'Pendidikan', icon: '📚', color: '#c792ea', type: 'expense' },
  { id: 'fashion', name: 'Fashion', icon: '👕', color: '#ffb86b', type: 'expense' },
  { id: 'sosial', name: 'Sosial & Hadiah', icon: '🎁', color: '#ff7a7a', type: 'expense' },
  { id: 'cicilan', name: 'Cicilan', icon: '🧾', color: '#a3b18a', type: 'expense' },
  { id: 'lainnya', name: 'Lainnya', icon: '📦', color: '#8d93a3', type: 'expense' },
  { id: 'gaji', name: 'Gaji', icon: '💼', color: '#5ee0a0', type: 'income' },
  { id: 'bonus', name: 'Bonus & THR', icon: '🎉', color: '#f6c445', type: 'income' },
  { id: 'usaha', name: 'Usaha / Freelance', icon: '🏪', color: '#4fc3f7', type: 'income' },
  { id: 'investasi-in', name: 'Hasil Investasi', icon: '📈', color: '#9b8cff', type: 'income' },
  { id: 'lainnya-in', name: 'Pemasukan Lain', icon: '✨', color: '#8d93a3', type: 'income' },
];

export const ASSET_KINDS = {
  investment: { label: 'Investasi', icon: '📈', liquid: true, color: '#4f7cff' },
  gold: { label: 'Emas', icon: '🪙', liquid: true, color: '#e0a526' },
  crypto: { label: 'Kripto', icon: '🪙', liquid: true, color: '#8a5cff' },
  property: { label: 'Properti', icon: '🏡', liquid: false, color: '#7a5af8' },
  vehicle: { label: 'Kendaraan', icon: '🏍️', liquid: false, color: '#2fb5a3' },
  receivable: { label: 'Piutang', icon: '🤝', liquid: true, color: '#3fbf6f' },
  other: { label: 'Aset lain', icon: '📦', liquid: false, color: '#c27c2c' },
  loan: { label: 'Pinjaman', icon: '🏦', liability: true, color: '#e5484d' },
  debt: { label: 'Utang', icon: '🧾', liability: true, color: '#d6409f' },
};

export const ACCOUNT_TYPES = {
  bank: { label: 'Bank', short: 'Debit' },
  credit: { label: 'Kartu Kredit', short: 'Kredit' },
  ewallet: { label: 'E-Wallet', short: 'E-Wallet' },
  cash: { label: 'Tunai', short: 'Tunai' },
};

const empty = () => ({
  version: 1,
  onboarded: false,
  settings: {
    currency: 'IDR',
    payday: 1,
    theme: 'dark',
    hide: false,
    name: '',
    rates: { USD: 16200, SGD: 12100, MYR: 3650, EUR: 17400, JPY: 108, SAR: 4320, AUD: 10600 },
    goldPrice: 1500000,
    remindDays: 3,
  },
  accounts: [],
  categories: DEFAULT_CATEGORIES,
  txns: [],
  bills: [],
  assets: [],
  goals: [],
  passes: [],
  emoney: [],
  debts: [],
  splits: [],
  vehicles: [],
  fuel: [],
  snapshots: {},
});

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return empty();
    const s = JSON.parse(raw);
    const e = empty();
    return { ...e, ...s, settings: { ...e.settings, ...s.settings } };
  } catch {
    return empty();
  }
}

function reducer(state, a) {
  switch (a.type) {
    case 'upsert': {
      const list = state[a.coll] || [];
      const i = list.findIndex((x) => x.id === a.item.id);
      const next = i >= 0 ? list.map((x) => (x.id === a.item.id ? { ...x, ...a.item } : x)) : [...list, { id: uid(), ...a.item }];
      return { ...state, [a.coll]: next };
    }
    case 'remove':
      return { ...state, [a.coll]: (state[a.coll] || []).filter((x) => x.id !== a.id) };
    case 'settings':
      return { ...state, settings: { ...state.settings, ...a.patch } };
    case 'set':
      return { ...state, ...a.patch };
    case 'replace':
      return a.state;
    case 'payBill': {
      // a.bill, a.period, a.accountId, a.amount, a.date
      const txn = {
        id: uid(),
        type: a.bill.kind === 'receivable' ? 'income' : 'expense',
        amount: a.amount,
        accountId: a.accountId,
        categoryId: a.bill.kind === 'receivable' ? 'lainnya-in' : a.bill.categoryId || 'tagihan',
        note: a.bill.name,
        date: a.date || todayStr(),
        billId: a.bill.id,
        createdAt: Date.now(),
      };
      const bills = state.bills.map((b) =>
        b.id === a.bill.id ? { ...b, paid: { ...(b.paid || {}), [a.period]: a.accountId ? txn.id : true } } : b,
      );
      return { ...state, bills, txns: a.accountId ? [...state.txns, txn] : state.txns };
    }
    case 'unpayBill': {
      const bill = state.bills.find((b) => b.id === a.billId);
      const ref = bill?.paid?.[a.period];
      const paid = { ...(bill?.paid || {}) };
      delete paid[a.period];
      return {
        ...state,
        bills: state.bills.map((b) => (b.id === a.billId ? { ...b, paid } : b)),
        txns: typeof ref === 'string' ? state.txns.filter((t) => t.id !== ref) : state.txns,
      };
    }
    default:
      return state;
  }
}

// ---------- derived values ----------
export function toMain(amount, cur, settings) {
  if (!cur || cur === settings.currency) return amount;
  const r = settings.rates?.[cur];
  return r ? amount * r : 0;
}

export function computeBalances(state) {
  const bal = {};
  for (const a of state.accounts) bal[a.id] = a.type === 'credit' ? -(Number(a.opening) || 0) : Number(a.opening) || 0;
  for (const t of state.txns) {
    if (t.type === 'expense') bal[t.accountId] = (bal[t.accountId] ?? 0) - t.amount;
    else if (t.type === 'income') bal[t.accountId] = (bal[t.accountId] ?? 0) + t.amount;
    else if (t.type === 'transfer') {
      bal[t.accountId] = (bal[t.accountId] ?? 0) - t.amount;
      if (t.toAccountId) bal[t.toAccountId] = (bal[t.toAccountId] ?? 0) + (t.toAmount ?? t.amount);
    }
  }
  return bal;
}

export function assetValue(asset, settings) {
  if (asset.kind === 'gold' && asset.grams) return asset.grams * (settings.goldPrice || 0);
  if (asset.kind === 'crypto' && asset.coin && asset.qty && settings.cryptoPrices?.[asset.coin]) return asset.qty * settings.cryptoPrices[asset.coin];
  return toMain(Number(asset.value) || 0, asset.currency, settings);
}

export function computeWorth(state, bal) {
  const s = state.settings;
  let cash = 0, creditUsed = 0;
  for (const a of state.accounts) {
    if (a.archived) continue;
    const v = toMain(bal[a.id] || 0, a.currency, s);
    if (a.type === 'credit') creditUsed += Math.max(0, -v);
    else cash += v;
  }
  let liquid = 0, nonLiquid = 0, liab = 0;
  for (const x of state.assets) {
    const k = kindsOf(state)[x.kind] || ASSET_KINDS.other;
    const v = assetValue(x, s);
    if (k.liability) liab += v;
    else if (k.liquid) liquid += v;
    else nonLiquid += v;
  }
  const goalsSaved = 0; // goals are earmarks of existing money; not added twice
  // Utang & Piutang: what is still owed counts as debt, money lent out and not yet back as an asset
  const dt = debtTotals(state);
  liquid += dt.lend;
  liab += dt.owe;
  const assets = cash + liquid + nonLiquid + goalsSaved;
  const liabilities = creditUsed + liab;
  return { cash, liquid, nonLiquid, creditUsed, liab, assets, liabilities, net: assets - liabilities };
}

export function txnsBetween(state, start, end, type) {
  const a = ymd(start), b = ymd(end);
  return state.txns.filter((t) => t.date >= a && t.date <= b && (!type || t.type === type));
}

// ---------- demo data ----------
export function demoState() {
  const s = empty();
  s.onboarded = true;
  s.demo = true;
  s.settings.payday = 25;
  s.settings.name = '';
  const A = (o) => ({ id: uid(), createdAt: Date.now(), ...o });
  const bca = A({ name: 'Prioritas', institution: 'BCA', type: 'bank', last4: '4821', design: 'bca-prioritas', opening: 18500000 });
  const jago = A({ name: 'Kantong Harian', institution: 'Jago', type: 'bank', last4: '1190', design: 'senja', opening: 2400000 });
  const cc = A({ name: 'Kartu Kredit', institution: 'BNI', type: 'credit', last4: '7302', design: 'bni-titanium', opening: 0, limit: 25000000, statementDay: 15, dueDay: 2 });
  const cc2 = A({ name: 'Kartu Belanja', institution: 'Mandiri', type: 'credit', last4: '5560', design: 'mandiri-signature', opening: 0, limit: 12000000, statementDay: 20, dueDay: 8 });
  const gopay = A({ name: 'GoPay', institution: 'GoPay', type: 'ewallet', design: 'gopay', opening: 350000 });
  const cash = A({ name: 'Dompet', institution: 'Tunai', type: 'cash', design: 'kertas', opening: 600000 });
  s.accounts = [bca, jago, cc, cc2, gopay, cash];

  const budgets = { makan: 3000000, belanja: 1500000, transport: 900000, tagihan: 1200000, hiburan: 400000, kesehatan: 300000, rumah: 800000, fashion: 500000 };
  s.categories = s.categories.map((c) => (budgets[c.id] ? { ...c, budget: budgets[c.id] } : c));

  const rnd = mulberry(7);
  const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
  const txns = [];
  const today = new Date();
  const T = (o) => txns.push({ id: uid(), createdAt: Date.now(), ...o });
  const owed = {};
  const merchants = {
    makan: ['Warteg Bahari', 'Kopi Kenangan', 'GoFood · Ayam Geprek', 'Bakso Pak Kumis', 'Mie Gacoan', 'Sate Padang', 'Fore Coffee'],
    belanja: ['Indomaret', 'Alfamart', 'Superindo', 'Shopee', 'Tokopedia'],
    transport: ['GoRide', 'Grab', 'KRL', 'Pertamina', 'Parkir'],
    hiburan: ['Bioskop XXI', 'Steam', 'Karaoke'],
    kesehatan: ['Apotek K-24', 'Kimia Farma'],
    rumah: ['IKEA', 'Ace Hardware', 'Laundry'],
    fashion: ['Uniqlo', 'Erigo'],
    sosial: ['Kondangan', 'Kado ulang tahun'],
  };
  for (let i = 100; i >= 0; i--) {
    const d = addDays(today, -i);
    const date = ymd(d);
    const n = rnd() < 0.15 ? 0 : 1 + Math.floor(rnd() * 3);
    for (let k = 0; k < n; k++) {
      const r = rnd();
      const cat = r < 0.45 ? 'makan' : r < 0.6 ? 'transport' : r < 0.75 ? 'belanja' : r < 0.82 ? 'hiburan' : r < 0.88 ? 'rumah' : r < 0.92 ? 'kesehatan' : r < 0.96 ? 'fashion' : 'sosial';
      const base = { makan: 45000, transport: 25000, belanja: 160000, hiburan: 90000, rumah: 180000, kesehatan: 70000, fashion: 300000, sosial: 250000 }[cat];
      const amount = Math.round((base * (0.4 + rnd() * 1.6)) / 500) * 500;
      const acc = cat === 'makan' || cat === 'transport' ? pick([gopay, jago, cash, gopay]) : pick([cc, cc2, cc, jago, bca]);
      if (acc.type === 'credit') owed[acc.id] = (owed[acc.id] || 0) + amount;
      T({ type: 'expense', amount, accountId: acc.id, categoryId: cat, note: pick(merchants[cat]), date });
    }
    for (const [card, payDay] of [[cc, 2], [cc2, 8]]) {
      if (d.getDate() === payDay && owed[card.id] > 0 && i > 0) {
        const pay = Math.round((owed[card.id] * 0.8) / 1000) * 1000;
        owed[card.id] -= pay;
        T({ type: 'transfer', amount: pay, accountId: bca.id, toAccountId: card.id, note: 'Bayar tagihan ' + card.institution, date });
      }
    }
    if (d.getDate() === 25) T({ type: 'income', amount: 12500000, accountId: bca.id, categoryId: 'gaji', note: 'Gaji bulanan', date });
    if (d.getDate() === 26) T({ type: 'transfer', amount: 3000000, accountId: bca.id, toAccountId: jago.id, note: 'Uang jajan bulanan', date });
    if (d.getDate() === 27) T({ type: 'transfer', amount: 750000, accountId: jago.id, toAccountId: gopay.id, note: 'Isi saldo GoPay', date });
    if (d.getDate() === 3 || d.getDate() === 18) T({ type: 'transfer', amount: 800000, accountId: bca.id, toAccountId: cash.id, note: 'Tarik tunai ATM', date });
    if (d.getDate() === 12 && rnd() < 0.7) T({ type: 'income', amount: 1500000 + Math.round(rnd() * 20) * 100000, accountId: jago.id, categoryId: 'usaha', note: 'Proyek desain', date });
  }
  s.txns = txns;

  const thisMonth = monthKey(today);
  const B = (o) => ({ id: uid(), frequency: 'monthly', kind: 'subscription', paid: {}, ...o });
  s.bills = [
    B({ name: 'Netflix', amount: 186000, dueDay: 3, categoryId: 'hiburan', accountId: cc.id, color: '#e50914', icon: '🎬' }),
    B({ name: 'Spotify Premium', amount: 54990, dueDay: 9, categoryId: 'hiburan', accountId: cc.id, color: '#1db954', icon: '🎧' }),
    B({ name: 'Internet Rumah', amount: 385000, dueDay: 10, categoryId: 'tagihan', accountId: bca.id, color: '#2f6bff', icon: '📶', kind: 'bill' }),
    B({ name: 'Listrik PLN', amount: 420000, dueDay: 20, categoryId: 'tagihan', accountId: bca.id, color: '#f5a623', icon: '⚡', kind: 'bill' }),
    B({ name: 'BPJS Kesehatan', amount: 150000, dueDay: 10, categoryId: 'kesehatan', accountId: bca.id, color: '#00a19a', icon: '🩺', kind: 'bill' }),
    B({ name: 'Cicilan Motor', amount: 1150000, dueDay: 15, categoryId: 'cicilan', accountId: bca.id, color: '#7a5af8', icon: '🏍️', kind: 'installment', count: 24, startMonth: monthKey(addMonths(today, -9)) }),
    B({ name: 'iCloud 200GB', amount: 45000, dueDay: 28, categoryId: 'hiburan', accountId: cc2.id, color: '#3b82f6', icon: '☁️' }),
    B({ name: 'Domain & Hosting', amount: 650000, dueDay: 14, month: 1, frequency: 'yearly', categoryId: 'tagihan', accountId: cc.id, color: '#0f766e', icon: '🌐', kind: 'bill' }),
  ];
  // mark bills already due this month as paid (with no txn to keep demo txns simple)
  for (const b of s.bills) {
    if (b.frequency === 'monthly' && b.dueDay < today.getDate() - 1) b.paid = { [thisMonth]: true };
  }

  const X = (o) => ({ id: uid(), history: [], ...o });
  s.assets = [
    X({ name: 'Reksa Dana Pasar Uang', kind: 'investment', value: 15400000 }),
    X({ name: 'Saham (RDN)', kind: 'investment', value: 22750000 }),
    X({ name: 'Emas Antam', kind: 'gold', grams: 12, value: 0 }),
    X({ name: 'Motor Vario', kind: 'vehicle', value: 19000000 }),
    X({ name: 'Sisa cicilan motor', kind: 'loan', value: 17250000 }),
    X({ name: 'Pinjaman ke Raka', kind: 'receivable', value: 1500000 }),
  ];
  const G = (o) => ({ id: uid(), contributions: [], ...o });
  s.goals = [
    G({ name: 'Dana Darurat', icon: '🛟', target: 36000000, color: '#5ee0a0', contributions: [
      { id: uid(), date: ymd(addDays(today, -80)), amount: 10000000 },
      { id: uid(), date: ymd(addDays(today, -50)), amount: 4000000 },
      { id: uid(), date: ymd(addDays(today, -20)), amount: 4000000 },
    ] }),
    G({ name: 'Liburan ke Jepang', icon: '🗾', target: 25000000, deadline: ymd(addMonths(today, 10)), color: '#ff6fae', contributions: [
      { id: uid(), date: ymd(addDays(today, -60)), amount: 3000000 },
      { id: uid(), date: ymd(addDays(today, -30)), amount: 2500000 },
    ] }),
    G({ name: 'Laptop Baru', icon: '💻', target: 18000000, color: '#4fc3f7', contributions: [
      { id: uid(), date: ymd(addDays(today, -12)), amount: 6500000 },
    ] }),
  ];
  // net worth history: gently rising
  const bal = computeBalances(s);
  const nw = computeWorth(s, bal).net;
  for (let i = 11; i >= 1; i--) {
    s.snapshots[monthKey(addMonths(today, -i))] = Math.round(nw * (1 - i * 0.022 + (rnd() - 0.5) * 0.02));
  }
  return s;
}

function mulberry(a) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- undo ----------
// The last deletion, kept long enough for the toast's "Urungkan" (5 s plus a margin).
// Several dispatches in the same moment (delete a payment and its transaction) count as one.
let undoable = null;
const UNDO_MS = 6500;
export const takeUndo = () => {
  const u = undoable;
  return u && Date.now() - u.at < UNDO_MS ? () => { if (undoable === u) undoable = null; u.restore(); } : null;
};
// put back what was removed without touching anything added since
export function restoreRemoved(prev, cur, touched = new Set()) {
  const out = { ...cur };
  for (const k of Object.keys(prev)) {
    const a = prev[k], b = cur[k];
    if (!Array.isArray(a) || !Array.isArray(b)) continue;
    const ids = new Set(b.map((x) => x?.id));
    const gone = a.filter((x) => x && x.id != null && !ids.has(x.id));
    // items edited in place (a payment removed from a debt) go back to how they were
    const before = new Map(a.map((x) => [x?.id, x]));
    let list = b.map((x) => (x && touched.has(k + ':' + x.id) ? before.get(x.id) || x : x));
    if (gone.length) {
      const pos = new Map(a.map((x, i) => [x?.id, i]));
      const at = (x) => pos.get(x?.id) ?? Infinity;
      list = [...list, ...gone].map((x, i) => [x, i]).sort((p, q) => at(p[0]) - at(q[0]) || p[1] - q[1]).map((p) => p[0]);
    }
    out[k] = list;
  }
  return out;
}

// ---------- context ----------
const Ctx = createContext(null);

export function StoreProvider({ children }) {
  const [state, rawDispatch] = useReducer(reducer, null, load);
  const latest = useRef(state);
  latest.current = state;
  // Each change is written to the phone before it is shown. If the phone is full the change is
  // not applied and dispatch returns false, so no screen can say "saved" when it was not.
  const dispatch = useCallback((a) => {
    const prev = latest.current;
    if (a.type === 'replace') snapshot(KEY, prev, 'sebelum diganti');
    const next = reducer(prev, a);
    if (next === prev) return true;
    if (!safeSet(KEY, JSON.stringify(next), { critical: true })) return false;
    // anything that takes items away can be taken back for a few seconds (the toast offers "Urungkan")
    const shorter = (o, n) => o && n && Object.entries(n).some(([k, v]) => Array.isArray(v) && Array.isArray(o[k]) && v.length < o[k].length);
    const shrinks = a.type === 'remove' || (a.type === 'set' && shorter(prev, a.patch))
      || (a.type === 'upsert' && shorter((prev[a.coll] || []).find((x) => x.id === a.item?.id), a.item)); // a payment or deposit taken out of a record
    const now = Date.now();
    if (a.type !== 'replace' && (shrinks || (undoable && now - undoable.at < 60))) {
      const u = undoable && now - undoable.at < 60 ? undoable : { prev, at: now, touched: new Set() };
      if (a.type === 'upsert' && a.item?.id) u.touched.add(a.coll + ':' + a.item.id);
      u.at = now;
      u.restore = () => rawDispatchSafe(restoreRemoved(u.prev, latest.current, u.touched));
      undoable = u;
    }
    latest.current = next;
    rawDispatch({ type: 'replace', state: next });
    return true;
  }, []);
  const rawDispatchSafe = (st) => {
    if (!safeSet(KEY, JSON.stringify(st), { critical: true })) return false;
    latest.current = st;
    rawDispatch({ type: 'replace', state: st });
    return true;
  };

  const bal = useMemo(() => computeBalances(state), [state.accounts, state.txns]);
  const worth = useMemo(() => computeWorth(state, bal), [state, bal]);

  useEffect(() => { dailySnapshot(KEY, state); }, [state]);

  // record this month's net worth snapshot
  useEffect(() => {
    if (!state.onboarded) return;
    const k = monthKey(new Date());
    const v = Math.round(worth.net);
    if (state.snapshots[k] !== v) dispatch({ type: 'set', patch: { snapshots: { ...state.snapshots, [k]: v } } });
  }, [worth.net, state.onboarded]);

  useEffect(() => {
    navigator.storage?.persist?.().catch(() => {});
  }, []);

  fmtPrefs.decimals = !!state.settings.decimals;
  fmtPrefs.symbol = state.settings.symbol !== false;
  const api = useMemo(() => {
    const catMap = Object.fromEntries(state.categories.map((c) => [c.id, c]));
    const accMap = Object.fromEntries(state.accounts.map((a) => [a.id, a]));
    return {
      state,
      dispatch,
      bal,
      worth,
      cat: (id) => catMap[id] || { id, name: 'Tanpa kategori', icon: '❔', color: '#8d93a3' },
      acc: (id) => accMap[id],
      s: state.settings,
      upsert: (coll, item) => dispatch({ type: 'upsert', coll, item }),
      remove: (coll, id) => dispatch({ type: 'remove', coll, id }),
      setSettings: (patch) => dispatch({ type: 'settings', patch }),
    };
  }, [state, bal, worth]);

  return <Ctx.Provider value={api}>{children}</Ctx.Provider>;
}

export const useStore = () => useContext(Ctx);
export { empty as emptyState, KEY as STORAGE_KEY };

// true while the sample data is loaded (older installs: recognised by the sample accounts)
export const isDemo = (state) =>
  !!state.demo;

// wipe the sample data but keep the PIN, Google Drive link and look & feel
export function leaveDemoState(state) {
  const e = empty();
  const keep = ['theme', 'drive', 'currency', 'rates', 'ratesAt', 'goldPrice', 'goldSpot', 'goldAt', 'goldAuto', 'goldMarkup', 'marketAt'];
  const settings = { ...e.settings };
  for (const k of keep) if (state.settings[k] !== undefined) settings[k] = state.settings[k];
  return { ...e, onboarded: false, security: state.security, settings };
}

// built-in asset kinds plus the user's own asset categories (hidden built-ins removed)
export function kindsOf(state) {
  const hidden = new Set(state.hiddenAssetKinds || []);
  const out = {};
  for (const [k, v] of Object.entries(ASSET_KINDS)) if (!hidden.has(k)) out[k] = v;
  for (const c of state.assetCats || []) out[c.id] = { label: c.label, icon: c.icon, color: c.color, liquid: !!c.liquid, liability: !!c.liability, custom: true };
  return out;
}
