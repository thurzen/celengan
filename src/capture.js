// Bank / e-wallet messages → transactions. Says which parts are sure, so the review page asks only for the rest.
import { parseBankText, uid, ymd } from './lib.js';

export const keyOf = (s) => String(s || '').trim().toLowerCase();
const ruleOf = (state, text) => (state.rules || []).find((r) => r.match && keyOf(text).includes(r.match))?.categoryId;

// { type, amount, merchant, accountId, categoryId, accSure, catSure } or null when no amount can be read
export function guessCapture(state, c) {
  const accounts = state.accounts.filter((a) => !a.archived);
  const p = parseBankText(c.text, accounts);
  if (!p) return null;
  const has = (id) => id && accounts.some((a) => a.id === id);
  // account: card number in the text, then what was picked last time for this app, then the bank's name
  const byNumber = accounts.find((a) => a.last4 && c.text.includes(a.last4))?.id;
  const learned = state.settings.captureAccounts?.[keyOf(c.app)];
  const byApp = c.app && accounts.find((x) => [x.institution, x.name].some((n) => n && keyOf(c.app).includes(keyOf(n))))?.id;
  const found = byNumber || (has(learned) && learned) || p.accountId || byApp || (accounts.length === 1 && accounts[0].id);
  const inType = (id, type) => state.categories.some((x) => x.id === id && (x.type === 'income') === (type === 'income'));
  const ruled = ruleOf(state, p.merchant || c.text);
  const generic = p.type === 'income' ? 'lainnya-in' : 'lainnya';
  const cat = inType(ruled, p.type) ? ruled : inType(p.categoryHint, p.type) && p.categoryHint !== generic ? p.categoryHint : null;
  return { type: p.type, amount: p.amount, merchant: p.merchant, accountId: found || accounts[0]?.id, categoryId: cat || generic, accSure: !!found, catSure: !!cat };
}

export const captureTxn = (c, g) => ({ id: uid(), type: g.type, amount: g.amount, accountId: g.accountId, categoryId: g.categoryId, note: g.merchant || c.app || '', date: ymd(new Date(c.time || Date.now())), createdAt: Date.now(), auto: c.source });

// the same payment can arrive as SMS and notification, or be logged by hand already
export function captureTwin(state, items, c, g, guesses) {
  const day = ymd(new Date(c.time));
  if (items.some((o, i) => o.id !== c.id && o.source !== c.source && guesses[i]?.amount === g.amount && guesses[i]?.type === g.type && o.time < c.time && c.time - o.time < 10 * 60e3)) return 'Mungkin sama dengan pesan lain di daftar ini';
  if (state.txns.some((t) => t.type === g.type && Math.round(t.amount) === Math.round(g.amount) && t.date === day && (!g.accSure || t.accountId === g.accountId))) return 'Mungkin sudah tercatat';
  return '';
}

// what to remember after saving: category per merchant, account per app
export function learnFrom(state, list) {
  let rules = state.rules || [];
  const acc = { ...(state.settings.captureAccounts || {}) };
  for (const { c, g, before } of list) {
    const m = keyOf(g.merchant);
    if (m.length >= 3 && /[a-z]/.test(m) && (!before.catSure || before.categoryId !== g.categoryId)) {
      rules = [{ id: uid(), match: m, categoryId: g.categoryId }, ...rules.filter((r) => r.match !== m)];
    }
    if (c.source === 'notif' && c.app && (!before.accSure || before.accountId !== g.accountId)) acc[keyOf(c.app)] = g.accountId;
  }
  return { rules, settings: { ...state.settings, captureAccounts: acc } };
}
