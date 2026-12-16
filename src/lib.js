// ---------- id & numbers ----------
export const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);

export const CURRENCIES = {
  IDR: { symbol: 'Rp', decimals: 0, name: 'Rupiah' },
  USD: { symbol: '$', decimals: 2, name: 'Dolar AS' },
  SGD: { symbol: 'S$', decimals: 2, name: 'Dolar Singapura' },
  MYR: { symbol: 'RM', decimals: 2, name: 'Ringgit' },
  EUR: { symbol: '€', decimals: 2, name: 'Euro' },
  JPY: { symbol: '¥', decimals: 0, name: 'Yen' },
  SAR: { symbol: 'SR', decimals: 2, name: 'Riyal Saudi' },
  AUD: { symbol: 'A$', decimals: 2, name: 'Dolar Australia' },
};

// display preferences (set from settings by the store)
export const fmtPrefs = { decimals: false, symbol: true };

export function fmt(n, opts = {}) {
  const { cur = 'IDR', compact = false, sign = false, hide = false } = opts;
  const c0 = CURRENCIES[cur] || CURRENCIES.IDR;
  const c = { ...c0, symbol: fmtPrefs.symbol ? c0.symbol : '', decimals: fmtPrefs.decimals ? 2 : c0.decimals, min: fmtPrefs.decimals ? 2 : 0 };
  if (hide) return c.symbol + '•••••';
  const v = Number(n) || 0;
  const neg = v < 0;
  const a = Math.abs(v);
  let body;
  if (compact && a >= 1000) {
    const units = [
      [1e12, ' T'],
      [1e9, ' M'],
      [1e6, ' jt'],
      [1e3, ' rb'],
    ];
    const [d, s] = units.find(([d]) => a >= d);
    const x = a / d;
    body = x.toLocaleString('id-ID', { maximumFractionDigits: x < 10 ? 1 : 0 }) + s;
  } else {
    body = a.toLocaleString('id-ID', {
      minimumFractionDigits: c.min,
      maximumFractionDigits: c.decimals,
    });
  }
  const pre = neg ? '−' : sign ? '+' : '';
  return pre + c.symbol + body;
}

export const pct = (x, d = 0) =>
  (Number.isFinite(x) ? x : 0).toLocaleString('id-ID', { maximumFractionDigits: d }) + '%';

// Parse "1.250.000", "1,250,000.50", "50.000,00", "Rp 12rb" → number
export function parseAmount(s) {
  if (s == null) return 0;
  let t = String(s).trim().toLowerCase().replace(/rp\.?|idr|\s/g, '');
  let mult = 1;
  if (/(rb|ribu|k)$/.test(t)) { mult = 1e3; t = t.replace(/(rb|ribu|k)$/, ''); }
  else if (/(jt|juta)$/.test(t)) { mult = 1e6; t = t.replace(/(jt|juta)$/, ''); }
  const lastDot = t.lastIndexOf('.');
  const lastComma = t.lastIndexOf(',');
  let dec = -1;
  // decimal separator = whichever appears last AND is followed by 1–2 digits
  if (lastComma > lastDot && /,\d{1,2}$/.test(t)) dec = lastComma;
  else if (lastDot > lastComma && /\.\d{1,2}$/.test(t)) dec = lastDot;
  let intPart = dec >= 0 ? t.slice(0, dec) : t;
  let decPart = dec >= 0 ? t.slice(dec + 1) : '';
  intPart = intPart.replace(/[.,]/g, '');
  const v = parseFloat(intPart + (decPart ? '.' + decPart : ''));
  return Number.isFinite(v) ? v * mult : 0;
}

// ---------- dates ----------
const pad = (n) => String(n).padStart(2, '0');
export const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const todayStr = () => ymd(new Date());
export const parseD = (s) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d || 1);
};
export const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
export const addMonths = (d, n) => {
  const day = d.getDate();
  const r = new Date(d.getFullYear(), d.getMonth() + n, 1);
  r.setDate(Math.min(day, daysInMonth(r)));
  return r;
};
export const daysInMonth = (d) => new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
export const diffDays = (a, b) => Math.round((startOf(b) - startOf(a)) / 864e5);
const startOf = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
export const monthKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;

export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
export const MONTHS_LONG = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
export const DAYS = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
export const DAYS_LONG = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

export const fmtDate = (s, withYear = false) => {
  const d = typeof s === 'string' ? parseD(s) : s;
  return `${d.getDate()} ${MONTHS[d.getMonth()]}${withYear ? ' ' + d.getFullYear() : ''}`;
};
export const fmtDayHeader = (s) => {
  const d = parseD(s);
  const t = new Date();
  const dd = diffDays(d, t);
  if (dd === 0) return 'Hari ini';
  if (dd === 1) return 'Kemarin';
  return `${DAYS_LONG[d.getDay()]}, ${d.getDate()} ${MONTHS_LONG[d.getMonth()]}${d.getFullYear() !== t.getFullYear() ? ' ' + d.getFullYear() : ''}`;
};

// Budget cycle that starts on `startDay` each month (1 = calendar month), shifted by `offset` cycles.
export function cycleRange(startDay = 1, offset = 0, ref = new Date()) {
  const sd = Math.min(Math.max(1, startDay), 28);
  let start = new Date(ref.getFullYear(), ref.getMonth(), sd);
  if (ref.getDate() < sd) start = new Date(ref.getFullYear(), ref.getMonth() - 1, sd);
  start = new Date(start.getFullYear(), start.getMonth() + offset, sd);
  const end = addDays(new Date(start.getFullYear(), start.getMonth() + 1, sd), -1);
  return { start, end };
}

// period ranges for analytics
export function periodRange(kind, offset, payday) {
  const now = new Date();
  if (kind === 'week') {
    const dow = (now.getDay() + 6) % 7; // Monday = 0
    const start = addDays(now, -dow + offset * 7);
    return { start, end: addDays(start, 6) };
  }
  if (kind === 'cycle') return cycleRange(payday, offset, now);
  if (kind === 'month') {
    const start = new Date(now.getFullYear(), now.getMonth() + offset, 1);
    return { start, end: new Date(start.getFullYear(), start.getMonth() + 1, 0) };
  }
  if (kind === 'quarter') {
    const q = Math.floor(now.getMonth() / 3) + offset;
    const start = new Date(now.getFullYear(), q * 3, 1);
    return { start, end: new Date(start.getFullYear(), start.getMonth() + 3, 0) };
  }
  const start = new Date(now.getFullYear() + offset, 0, 1);
  return { start, end: new Date(start.getFullYear(), 11, 31) };
}

export function rangeLabel(kind, { start, end }) {
  if (kind === 'month') return `${MONTHS_LONG[start.getMonth()]} ${start.getFullYear()}`;
  if (kind === 'quarter') return `K${Math.floor(start.getMonth() / 3) + 1} ${start.getFullYear()}`;
  if (kind === 'year') return String(start.getFullYear());
  return `${fmtDate(start)} – ${fmtDate(end)}`;
}

// next occurrence of a day-of-month (clamped to month length) on or after `from`
export function nextDayOfMonth(day, from = new Date()) {
  const clamp = (y, m) => Math.min(day, new Date(y, m + 1, 0).getDate());
  let d = new Date(from.getFullYear(), from.getMonth(), clamp(from.getFullYear(), from.getMonth()));
  if (startOf(d) < startOf(from)) {
    const y = from.getFullYear(), m = from.getMonth() + 1;
    d = new Date(y, m, clamp(y, m));
  }
  return d;
}

// ---------- bank SMS / notification parser ----------
const CAT_HINTS = [
  [/(alfa|indomaret|superindo|hypermart|transmart|lotte|giant|hero|toko|mart|tokopedia|shopee|lazada|blibli|tiktok ?shop)/i, 'belanja'],
  [/(gofood|grabfood|shopeefood|resto|cafe|coffee|kopi|starbucks|mcd|kfc|burger|pizza|bakso|warung|makan|sate|soto|nasi|mie |seafood|bakery|roti|martabak|dapur|rumah makan|janji jiwa|fore|chatime|mixue)/i, 'makan'],
  [/(gojek|goride|grab|maxim|bluebird|krl|mrt|transjakarta|kai|tol|parkir|shell|pertamina|spbu|bensin|vivo|bp )/i, 'transport'],
  [/(pln|listrik|pdam|air|telkom|indihome|biznet|firstmedia|myrepublic|pulsa|paket data|token)/i, 'tagihan'],
  [/(netflix|spotify|youtube|disney|vidio|apple|google|steam|playstation|xbox|nintendo|canva|chatgpt|openai|claude|anthropic)/i, 'hiburan'],
  [/(apotek|kimia farma|guardian|watsons|klinik|rumah sakit|rs |dokter|halodoc|bpjs)/i, 'kesehatan'],
  [/(gaji|salary|payroll)/i, 'gaji'],
];

export function parseBankText(text, accounts = []) {
  const t = String(text || '').replace(/\s+/g, ' ').trim();
  if (!t) return null;
  const m =
    t.match(/(?:rp\.?|idr)\s?([\d][\d.,]*)/i) ||
    t.match(/(?:sebesar|nominal|amount|senilai)\s*:?\s*([\d][\d.,]*)/i);
  if (!m) return null;
  const amount = parseAmount(m[1]);
  if (!amount) return null;
  const outRe = /(pembayaran|bayar|pembelian|belanja|debit|tarik|transfer ke|trf ke|kirim|transaksi kartu|kartu kredit|transaksi .*di |purchase|payment|spent|qris)/i;
  const inRe = /(dana masuk|uang masuk|transfer masuk|masuk ke|diterima|menerima|terima|\bcr\b|cashback|refund|gaji|received|top ?up berhasil ke)/i;
  const incoming = inRe.test(t) && !outRe.test(t);
  let merchant = '';
  const stop = '(?=\\s*(?:[.,;:!]|tgl|tanggal|pada|sebesar|senilai|rp|idr|ref|berhasil|sukses|telah|saldo|$))';
  const mm =
    (incoming && t.match(new RegExp(`\\b(?:dari|from)\\s+([A-Za-z0-9&'*.\\- ]{2,40}?)${stop}`, 'i'))) ||
    t.match(new RegExp(`\\b(?:di|at|ke|kepada|pada merchant|merchant)\\s+([A-Za-z0-9&'*.\\- ]{2,40}?)${stop}`, 'i'));
  if (mm) merchant = mm[1].trim();
  let categoryHint = incoming ? 'lainnya-in' : 'lainnya';
  for (const [re, c] of CAT_HINTS) if (re.test(t)) { categoryHint = c; break; }
  let accountId = null;
  for (const a of accounts) {
    if (a.last4 && t.includes(a.last4)) { accountId = a.id; break; }
  }
  if (!accountId) {
    for (const a of accounts) {
      const key = (a.institution || a.name || '').trim();
      if (key.length >= 3 && new RegExp(key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i').test(t)) { accountId = a.id; break; }
    }
  }
  return { amount, type: incoming ? 'income' : 'expense', merchant, categoryHint, accountId };
}

// ---------- image helper ----------
export function fileToDataURL(file, maxW = 900) {
  return new Promise((res, rej) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const s = Math.min(1, maxW / img.width);
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * s);
      c.height = Math.round(img.height * s);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      res(c.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = rej;
    img.src = url;
  });
}

export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

// category id guessed from merchant / receipt text (same hints as the bank SMS reader)
export function guessCategory(text) {
  for (const [re, c] of CAT_HINTS) if (re.test(text || '')) return c;
  return null;
}
