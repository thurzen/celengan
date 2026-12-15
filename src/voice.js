// "kopi dua puluh lima ribu pakai gopay kemarin, parkir 5 ribu" → transactions to review.
import { guessCategory, uid, ymd } from './lib.js';

const UNITS = { nol: 0, kosong: 0, satu: 1, se: 1, dua: 2, tiga: 3, empat: 4, lima: 5, enam: 6, tujuh: 7, delapan: 8, sembilan: 9, sepuluh: 10, sebelas: 11 };
const SLANG = { goceng: 5e3, ceban: 1e4, noban: 2e4, goban: 5e4, gocap: 5e4, cepek: 1e5 };
const num = (w) => (/^\d{1,3}([.,]\d{3})+$/.test(w) ? Number(w.replace(/[.,]/g, '')) : /^\d+([.,]\d{1,2})?$/.test(w) ? Number(w.replace(',', '.')) : null);

// find the money amounts: [{ from, to, value, strong }] in word positions
export function amountsIn(words) {
  const out = [];
  for (let i = 0; i < words.length;) {
    const start = i;
    if (words[i] === 'rp' || words[i] === 'idr') i++;
    const rp = i > start;
    let total = 0, cur = 0, seen = false, mult = false, big = false, dec = false;
    for (; i < words.length; i++) {
      const w = words[i], v = num(w);
      if (SLANG[w] && !seen) { total = SLANG[w]; seen = mult = true; i++; break; }
      const glued = w.match(/^(\d+(?:[.,]\d+)?)(rb|ribu|k|jt|juta)$/);
      if (glued && !cur) { const g = Number(glued[1].replace(',', '.')) * (/^(jt|juta)$/.test(glued[2]) ? 1e6 : 1e3); total += g; seen = mult = true; continue; }
      if (v != null) { if (seen && cur && cur % 10 === 0 && v < 10 && !big) cur += v; else if (cur) break; else cur = v; if (v >= 1000) big = true; seen = true; continue; }
      if (w === 'setengah' && /^(juta|jt)$/.test(words[i + 1] || '')) { cur += 0.5; seen = true; continue; }
      if (w in UNITS && w !== 'se') { const u = UNITS[w]; if (dec) { cur += u / 10; dec = false; } else if (cur && cur % 10 === 0 && u < 10 && cur < 1000) cur += u; else if (cur) break; else cur = u; seen = true; continue; }
      if (w === 'koma' && seen && cur) { dec = true; const d = num(words[i + 1] || ''); if (d != null) { cur += d / 10 ** String(d).length; dec = false; i++; } continue; }
      if (w === 'belas' && cur && cur < 10) { cur += 10; continue; }
      if (w === 'puluh' && cur) { cur = (cur - (cur % 10)) + (cur % 10) * 10; continue; }
      if (w === 'seratus') { if (cur) break; cur = 100; seen = true; continue; }
      if (w === 'ratus' && cur) { cur *= 100; continue; }
      if (w === 'seribu') { total += 1000; seen = mult = true; continue; }
      if (/^(ribu|rb|k)$/.test(w) && cur) { total += cur * 1e3; cur = 0; mult = true; continue; }
      if (/^(sejuta)$/.test(w)) { total += 1e6; seen = mult = true; continue; }
      if (/^(juta|jt)$/.test(w) && cur) { total += cur * 1e6; cur = 0; mult = true; if (words[i + 1] === 'setengah') { total += 5e5; i++; } continue; }
      if (w === 'rupiah' && seen) { i++; break; }
      break;
    }
    const value = total + cur;
    if (seen && value > 0) out.push({ from: start, to: i, value, strong: mult || rp || value >= 500 });
    if (i === start || !seen) i = Math.max(i, start + 1);
  }
  return out;
}

const HINTS = [
  [/\b(gaji|payroll)\b/, 'gaji'], [/\b(bonus|thr)\b/, 'bonus'], [/\b(omzet|omset|jualan|freelance|proyek)\b/, 'usaha'], [/\b(dividen|bunga deposito)\b/, 'investasi-in'],
  [/\b(sedekah|zakat|infaq?k?|kado|kondangan|donasi|angpao|amplop)\b/, 'sosial'],
  [/\b(bensin|bbm|pertalite|pertamax|solar|parkir|ojek|ojol|gojek|goride|gocar|grab|maxim|tol|kereta|krl|mrt|lrt|bus|busway|angkot|taksi|bengkel|servis motor|servis mobil|tambal ban)\b/, 'transport'],
  [/\b(listrik|pln|token|pulsa|kuota|paket data|wifi|internet|indihome|pdam|air pam)\b/, 'tagihan'],
  [/\b(obat|dokter|apotek|vitamin|klinik|rumah sakit|periksa)\b/, 'kesehatan'],
  [/\b(nonton|bioskop|film|game|netflix|spotify|youtube|konser|karaoke)\b/, 'hiburan'],
  [/\b(buku|kursus|les|spp|kuliah|sekolah|fotokopi)\b/, 'pendidikan'],
  [/\b(galon|gas|laundry|kos|kontrakan|sewa rumah|perabot|deterjen|art)\b/, 'rumah'],
  [/\b(baju|kaos|celana|sepatu|sandal|jaket|hijab|kerudung|tas)\b/, 'fashion'],
  [/\b(makan|minum|sarapan|jajan|kopi|nasi|bakso|mie|ayam|sate|soto|roti|teh|es|boba|martabak|gorengan|seblak|padang|warteg|cemilan|snack|buah|gofood|grabfood|shopeefood|jus)\b/, 'makan'],
  [/\b(belanja|indomaret|alfamart|supermarket|pasar|shopee|tokopedia|sabun|sampo|skincare)\b/, 'belanja'],
];
const DAYS = ['minggu', 'senin', 'selasa', 'rabu', 'kamis', 'jumat', 'sabtu'];
const INCOME = /\b(gaji(?:an)?|dapat|dapet|terima|diterima|menerima|pemasukan|uang masuk|transfer masuk|masuk|cair|bonus|thr|refund|cashback|dibayar)\b/;
const EXPENSE = /\b(beli|bayar|jajan|belanja|keluar|pengeluaran|habis|isi|ngisi|kirim|transfer ke|makan)\b/;
const FILL = new Set('tolong catat catatin tambah tambahkan tambahin masukin masukkan beli belikan bayar bayarin saya aku gue gua tadi barusan buat untuk seharga sebesar senilai harganya harga habis pengeluaran pemasukan dapat dapet terima nominal totalnya total uang rupiah rp ya dong nih itu yang dan lalu terus kemudian trus juga oke ok'.split(' '));
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function accountIn(t, accounts) {
  const pre = '\\b(?:pakai|pake|menggunakan|dengan|lewat|via|dari|masuk|ke)\\s+(?:ke\\s+)?(?:kartu\\s+|rekening\\s+|saldo\\s+|uang\\s+|debit\\s+|kredit\\s+|qris\\s+)*';
  let best = null;
  for (const a of accounts) {
    const names = [a.name, a.institution, a.name?.split(' ').length > 1 ? a.name.split(' ')[0] : ''].map((x) => String(x || '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim()).filter((x) => x.length >= 3);
    if (a.type === 'cash') { const c = t.match(/(?:\b(?:pakai|pake|bayar|uang) )?\b(?:tunai|cash)\b/); if (c && (!best || best.len < 5)) best = { id: a.id, len: 5, text: c[0] }; }
    for (const nm of names) {
      const m = t.match(new RegExp(pre + esc(nm).replace(/ /g, '\\s*') + '\\b'));
      if (m && (!best || nm.length > best.len)) best = { id: a.id, len: nm.length, text: m[0] };
    }
  }
  return best;
}

function dateIn(t, now) {
  const back = (k) => ymd(new Date(now.getFullYear(), now.getMonth(), now.getDate() - k));
  let m;
  if ((m = t.match(/\bkemar[ie]n (?:lusa|dulu)\b/))) return { date: back(2), text: m[0] };
  if ((m = t.match(/\b(\d{1,2}|dua|tiga|empat|lima|enam|tujuh) hari (?:yang )?lalu\b/))) return { date: back(UNITS[m[1]] ?? Number(m[1])), text: m[0] };
  if ((m = t.match(/\b(?:tadi malam|semalam|kemar[ie]n)\b/))) return { date: back(1), text: m[0] };
  if ((m = t.match(/\bhari ini\b/))) return { date: back(0), text: m[0] };
  if ((m = t.match(/\b(?:tanggal|tgl) (\d{1,2})\b/)) && Number(m[1]) >= 1 && Number(m[1]) <= 31) {
    const d = Number(m[1]); const mo = now.getMonth() - (d > now.getDate() ? 1 : 0);
    return { date: ymd(new Date(now.getFullYear(), mo, Math.min(d, new Date(now.getFullYear(), mo + 1, 0).getDate()))), text: m[0] };
  }
  if ((m = t.match(new RegExp(`\\b(?:hari )(${DAYS.join('|')})(?: (?:lalu|kemarin))?\\b|\\b(${DAYS.join('|')}) (?:lalu|kemarin)\\b`)))) {
    const k = (now.getDay() - DAYS.indexOf(m[1] || m[2]) + 7) % 7;
    return { date: back(k || (/lalu|kemarin/.test(m[0]) ? 7 : 0)), text: m[0] };
  }
  return null;
}

export function parseSpeech(text, state, now = new Date()) {
  let t = ' ' + String(text || '').toLowerCase().replace(/go[ -]pay/g, 'gopay').replace(/shopee[ -]pay/g, 'shopeepay').replace(/\brp\.?\s*(?=\d)/g, 'rp ').replace(/[!?;:"“”]/g, ' ').replace(/[.,]+(?=\s|$)/g, ' | ').replace(/\s+/g, ' ') + ' ';
  const accounts = state.accounts.filter((a) => !a.archived);
  // the day has numbers of its own ("tanggal 12", "dua hari lalu"): take it out before looking for money
  const dates = [];
  for (let d; (d = dateIn(t, now));) { dates.push(d.date); t = t.replace(d.text, ` @d${dates.length - 1} `); }
  const words = t.split(' ').filter(Boolean);
  let am = amountsIn(words);
  // "2 kopi 30 ribu": plain small numbers are counts when a real amount is there, otherwise "kopi 25" means 25 ribu
  if (am.some((a) => a.strong)) am = am.filter((a) => a.strong); else am = am.slice(0, 1).map((a) => ({ ...a, value: a.value < 1000 ? a.value * 1000 : a.value }));
  if (!am.length) return [];
  // cut between amounts: at the last separator after the amount, else right after it
  const SEP = /^(\||dan|terus|trus|lalu|kemudian|plus|sama|tambah)$/;
  const parts = am.map((a, k) => {
    const cutAfter = (j) => { const x = am[j], y = am[j + 1]; for (let i = x.to; i < y.from; i++) if (SEP.test(words[i])) return i; return x.to; };
    return { a, words: words.slice(k ? cutAfter(k - 1) : 0, k < am.length - 1 ? cutAfter(k) : words.length), start: k ? cutAfter(k - 1) : 0 };
  });
  const clean = (ws) => ws.filter((w) => w !== '|').join(' ');
  // "kopi 25 ribu pakai gopay parkir 5 ribu": a payment right after an amount belongs to that amount
  for (let k = 1; k < parts.length; k++) {
    const s = clean(parts[k].words); const acc = accountIn(s, accounts);
    if (acc && s.startsWith(acc.text)) { const c = acc.text.split(' ').length; parts[k - 1].extra = acc; parts[k].words = parts[k].words.slice(c); parts[k].start += c; }
  }
  const found = parts.map((p) => {
    const acc = p.extra || accountIn(clean(p.words), accounts);
    const d = p.words.find((w) => /^@d\d+$/.test(w));
    return { acc, date: d ? dates[Number(d.slice(2))] : null };
  });
  const accIds = [...new Set(found.map((f) => f.acc?.id).filter(Boolean))];
  const last = (() => { try { return localStorage.getItem('celengan.lastAcc'); } catch { return null; } })();
  const fallback = accounts.find((a) => a.id === last)?.id || accounts[0]?.id;
  return parts.map((p, k) => {
    const { acc, date } = found[k];
    let s = clean([...p.words.slice(0, p.a.from - p.start), '|', ...p.words.slice(p.a.to - p.start)]);
    const own = accountIn(s, accounts); if (own) s = s.replace(own.text, ' ');
    s = s.replace(/@d\d+/g, ' ').replace(/\s+/g, ' ').trim();
    const type = INCOME.test(s) && !EXPENSE.test(s) ? 'income' : 'expense';
    const ws = s.split(' ').filter((w) => w && w !== '|' && !FILL.has(w));
    while (ws.length && SEP.test(ws[0])) ws.shift();
    while (ws.length && /^(di|ke|dari|pakai|pake|dengan|lewat|via|oleh|sama|plus|tambah)$/.test(ws[ws.length - 1])) ws.pop();
    const note = ws.join(' ').slice(0, 60);
    const ok = (id) => id && state.categories.some((c) => c.id === id && (c.type === 'income') === (type === 'income'));
    const named = state.categories.find((c) => (c.type === 'income') === (type === 'income') && c.name.length >= 4 && new RegExp('\\b' + esc(c.name.toLowerCase()) + '\\b').test(s))?.id;
    const rule = (state.rules || []).find((r) => r.match && s.includes(r.match))?.categoryId;
    const cat = [rule, named, HINTS.find(([re, id]) => re.test(s) && ok(id))?.[1], guessCategory(s)].find(ok);
    return { id: uid(), type, amount: Math.round(p.a.value), note: note ? note[0].toUpperCase() + note.slice(1) : '', categoryId: cat || null, accountId: acc?.id || (accIds.length === 1 ? accIds[0] : fallback), date: date || (dates.length === 1 ? dates[0] : ymd(now)) };
  });
}
