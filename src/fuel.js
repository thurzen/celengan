// Fuel log: reads gas station receipts and works out km per liter with the full-to-full method.
// The liters that bring the tank back to full are what the distance since the previous full tank used,
// so partial fills in between are added up and a fill without "full" never gives a number on its own.
const n = (v) => Number(v) || 0;

// name, octane (RON) or cetane (CN), brand, spellings as printed on receipts (letters and digits only)
export const FUELS = [
  ['Pertalite', 'RON 90', 'Pertamina', ['PERTALITE']],
  ['Pertamax', 'RON 92', 'Pertamina', ['PERTAMAX', 'PERTAMAX92']],
  ['Pertamax Green', 'RON 95', 'Pertamina', ['PERTAMAXGREEN', 'PERTAMAXGREEN95', 'PXGREEN']],
  ['Pertamax Turbo', 'RON 98', 'Pertamina', ['PERTAMAXTURBO', 'PXTURBO']],
  ['Biosolar', 'CN 48', 'Pertamina', ['BIOSOLAR', 'SOLAR']],
  ['Dexlite', 'CN 51', 'Pertamina', ['DEXLITE']],
  ['Pertamina Dex', 'CN 53', 'Pertamina', ['PERTAMINADEX', 'PERTADEX']],
  ['Shell Super', 'RON 92', 'Shell', ['SHELLSUPER', 'SUPER92', 'FUELSAVESUPER']],
  ['Shell V-Power', 'RON 95', 'Shell', ['VPOWER']],
  ['Shell V-Power Nitro+', 'RON 98', 'Shell', ['VPOWERNITRO']],
  ['Shell V-Power Diesel', 'CN 51', 'Shell', ['VPOWERDIESEL']],
  ['BP 92', 'RON 92', 'BP', ['BP92']],
  ['BP Ultimate', 'RON 95', 'BP', ['BPULTIMATE', 'ULTIMATE95']],
  ['BP Ultimate Diesel', 'CN 53', 'BP', ['ULTIMATEDIESEL']],
  ['Revvo 90', 'RON 90', 'Vivo', ['REVVO90']],
  ['Revvo 92', 'RON 92', 'Vivo', ['REVVO92']],
  ['Revvo 95', 'RON 95', 'Vivo', ['REVVO95']],
].map(([name, ron, brand, keys]) => ({ name, ron, brand, keys }));
export const ronOf = (name) => FUELS.find((f) => f.name.toLowerCase() === String(name || '').trim().toLowerCase())?.ron || '';

export const sortFills = (list) => [...list].sort((a, b) => (a.date || '').localeCompare(b.date || '') || (n(a.odo) && n(b.odo) ? n(a.odo) - n(b.odo) : 0) || n(a.createdAt) - n(b.createdAt));

// fills of one vehicle, oldest first → [{ f, seg, why }]; seg = { km, liters, cost, kmL, rpKm, fills }
export function segments(list) {
  let prev = null, liters = 0, cost = 0, fills = 0, lastOdo = 0;
  return sortFills(list).map((f) => {
    const odo = n(f.odo);
    const out = { f, seg: null, why: '' };
    if (f.missed) { prev = null; out.why = 'Ada pengisian yang terlewat, hitungan mulai lagi dari sini'; }
    liters += n(f.liters); cost += n(f.total); fills += 1;
    const back = odo > 0 && lastOdo > 0 && odo <= lastOdo;
    if (back) out.why = 'Km lebih kecil dari pengisian sebelumnya, cek lagi';
    else if (f.full && !odo) out.why = 'Km belum diisi';
    else if (!f.full) out.why = out.why || 'Belum penuh, dihitung di pengisian penuh berikutnya';
    else if (!prev) out.why = out.why || 'Titik awal. Hasilnya keluar di pengisian penuh berikutnya';
    else if (liters > 0) {
      const km = odo - prev;
      out.seg = { km, liters, cost, kmL: km / liters, rpKm: cost / km, fills };
    }
    if (odo > lastOdo) lastOdo = odo;
    // a full tank with a valid odometer closes the stretch and starts the next one
    if (f.full && odo && !back) { prev = odo; liters = 0; cost = 0; fills = 0; }
    return out;
  });
}

export function fuelStats(list) {
  const rows = segments(list);
  const segs = rows.filter((r) => r.seg).map((r) => r.seg);
  const km = segs.reduce((s, x) => s + x.km, 0), liters = segs.reduce((s, x) => s + x.liters, 0), cost = segs.reduce((s, x) => s + x.cost, 0);
  const odos = rows.map((r) => n(r.f.odo)).filter(Boolean);
  return { rows, segs, km, liters, cost, kmL: liters ? km / liters : 0, rpKm: km ? cost / km : 0, lastOdo: odos.length ? Math.max(...odos) : 0, last: segs[segs.length - 1] || null, best: segs.length ? Math.max(...segs.map((x) => x.kmL)) : 0 };
}

// liters × price = total: fill in the one that was typed longest ago
export function solveFuel(v, order) {
  const miss = ['liters', 'price', 'total'].sort((a, b) => order.indexOf(a) - order.indexOf(b))[0]; // never typed = -1
  const { liters, price, total } = v;
  if (miss === 'total' && liters && price) return { ...v, total: Math.round(liters * price) };
  if (miss === 'liters' && total && price) return { ...v, liters: Math.round((total / price) * 100) / 100 };
  if (miss === 'price' && total && liters) return { ...v, price: Math.round(total / liters) };
  return v;
}

export const parseDec = (s) => { const t = String(s ?? '').trim().replace(/\s/g, ''); return Number(t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t) || 0; };

// ---------- receipt ----------
// smallest number of wrong letters to find `key` somewhere inside `text`
function misses(text, key) {
  let row = new Array(text.length + 1).fill(0);
  for (let i = 1; i <= key.length; i++) {
    const next = [i];
    for (let j = 1; j <= text.length; j++) next[j] = Math.min(row[j - 1] + (key[i - 1] === text[j - 1] ? 0 : 1), row[j] + 1, next[j - 1] + 1);
    row = next;
  }
  return Math.min(...row);
}
// letters OCR mixes up with digits, folded to one form on both sides
const fold = (t) => t.toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/0/g, 'O').replace(/[1L|]/g, 'I').replace(/5/g, 'S').replace(/8/g, 'B');

// product line → fuel; one wrong letter per five is fine ("PERTAL1TF"), the longest name that fits wins
export function findFuel(text) {
  let best = null;
  for (const line of String(text || '').split('\n')) {
    const l = fold(line);
    if (l.length < 4) continue;
    for (const f of FUELS) for (const k of f.keys) {
      const key = fold(k), allow = /\d/.test(k) ? 0 : Math.floor(key.length / 5), d = misses(l, key);
      if (d > allow) continue;
      const score = key.length - d * 2.5;
      if (!best || score > best.score) best = { f, score };
    }
  }
  return best?.f || null;
}

const STATION = /(pertamina|\bspbu\b|\bshell\b|\bvivo\b|bp[- ]?akr|exxon|indostation)/i;
// "12,400" / "12.400,00" / "16.13" / "16,130" can be money or liters: give every reading of a printed number
const readings = (s) => {
  const t = s.replace(/[.,]$/, '');
  const out = new Set([Number(t.replace(/[.,]/g, ''))]);
  const m = t.match(/^(.*)[.,](\d{1,3})$/);
  if (m) out.add(Number(m[1].replace(/[.,]/g, '') + '.' + m[2]));
  return [...out].filter((x) => x > 0);
};
// "1O,OOO" → "10,000", "42, 500" → "42,500"
const fixDigits = (l) => l.replace(/\S+/g, (w) => {
  const d = (w.match(/\d/g) || []).length, like = (w.match(/[OoQDlI|SsBZ]/g) || []).length, other = (w.match(/[A-Za-z]/g) || []).length - (w.match(/[OoQDlISsBZ]/g) || []).length;
  return d && like && !other ? w.replace(/[OoQD]/g, '0').replace(/[lI|]/g, '1').replace(/[Ss]/g, '5').replace(/B/g, '8').replace(/Z/g, '2') : w;
}).replace(/(\d)\s*([.,])\s+(?=\d{2,3}\b)/g, '$1$2');
const okPrice = (v) => v >= 5000 && v <= 40000;
const okLiters = (v) => v >= 0.3 && v <= 300;
const okTotal = (v) => v >= 5000 && v <= 5e6;

// Everything the receipt says about the fuel. `checked` = liters × price matches the total, so all three are right.
export function parseFuel(text) {
  const raw = String(text || '');
  const fuel = findFuel(raw);
  const st = raw.match(STATION);
  if (!fuel && !st) return null;
  const lines = raw.split('\n').map((l) => fixDigits(l.trim())).filter(Boolean);
  const numsIn = (l) => (l.match(/\d[\d.,]*/g) || []).flatMap(readings);
  // value on the label's line, or alone on the next one
  const near = (re, ok, skip) => {
    const out = [];
    for (let i = 0; i < lines.length; i++) {
      if (!re.test(lines[i]) || skip?.test(lines[i])) continue;
      const rest = lines[i].replace(re, ' ');
      out.push(...numsIn(/\d/.test(rest) ? rest : lines[i + 1] || '').filter(ok));
    }
    return [...new Set(out)];
  };
  const prices = near(/(h[ae]r[gq9]a\s*(?:[/\\|]|per)?\s*[l1i|](?:[i1l|]ter|tr)?\b|h[ae]r[gq9]a\s*satuan|unit\s*price|price\s*\/?\s*l\w*|rp\s*[/\\]\s*l\w*)/i, okPrice);
  const vols = near(/(v[o0][l1i|]u?m[ec]?|\bv[o0][l1i]\b|jumlah\s*liter|\bliter\b|\bqty\b|quantity|\bltr\b)/i, okLiters, /h[ae]r[gq9]a|price|rp\s*[/\\]/i);
  const totals = near(/(t[o0]ta[l1i|]\s*h[ae]r[gq9]a|total\s*bayar|total\s*penjualan|grand\s*total|\bt[o0]ta[l1i|]\b|\bjumlah\b(?!\s*liter))/i, okTotal, /liter|volume/i);
  const all = lines.filter((l) => !/\d[/:-]\d+[/:-]\d/.test(l)).flatMap(numsIn); // no dates and clock times
  const fit = (P, V, T, tol) => {
    let best = null;
    for (const p of P) for (const l of V) for (const t of T) { const d = Math.abs(p * l - t) / t; if (d < tol && (!best || d < best.d)) best = { d, price: p, liters: l, total: t }; }
    return best;
  };
  const anyP = all.filter(okPrice), anyV = all.filter((v) => okLiters(v) && v % 1), anyT = all.filter(okTotal);
  const or = (x, y) => (x.length ? x : y);
  // labels first; if a label was misread, three numbers anywhere that multiply out exactly
  const r = fit(or(prices, anyP), or(vols, anyV), or(totals, anyT), 0.012) || fit(anyP, anyV, anyT, 0.003);
  const brand = st ? (/shell/i.test(st[1]) ? 'Shell' : /vivo/i.test(st[1]) ? 'Vivo' : /bp/i.test(st[1]) ? 'BP' : /exxon|indostation/i.test(st[1]) ? 'Mobil' : 'Pertamina') : fuel.brand;
  const odo = near(/(odo(?:meter)?|kilometer|\bkm\b)/i, (v) => v >= 1 && v < 2e6 && v % 1 === 0)[0] || 0;
  const base = { product: fuel?.name || '', ron: fuel?.ron || (raw.match(/\bRON\s*(8[89]|9[0-8])\b/i) ? 'RON ' + raw.match(/\bRON\s*(8[89]|9[0-8])\b/i)[1] : ''), station: fuel?.brand || brand, odo };
  if (r) return { ...base, liters: r.liters, price: r.price, total: r.total, checked: true };
  const price = prices[0] || 0, total = totals[0] || 0;
  let liters = vols.find((v) => v % 1) || vols[0] || 0;
  // two readable numbers give the third
  if (price && total) liters = Math.round((total / price) * 100) / 100;
  return { ...base, liters, price: price || (liters && total && okPrice(total / liters) ? Math.round(total / liters) : 0), total: total || (liters && price ? Math.round(liters * price) : 0), checked: false };
}

// what is still missing on a receipt, completed from the last fill of the same fuel
export function completeFuel(f, history) {
  const out = { ...f };
  if (!out.price && out.total && out.product) {
    const last = sortFills(history).filter((x) => x.product === out.product && n(x.price)).at(-1);
    if (last) { out.price = last.price; out.liters = Math.round((out.total / last.price) * 100) / 100; out.priceFrom = last.date; }
  }
  return out;
}

// odometer photo: the number that can follow the last known one (a trip meter or a speed cannot)
export function odoFrom(text, last = 0) {
  const c = String(text || '').split('\n').map(fixDigits).flatMap((l) => l.match(/\d[\d.,  ]*\d/g) || []).map((x) => Number(x.replace(/[.,]\d$/, '').replace(/\D/g, ''))).filter((v) => v >= 100 && v < 1e6);
  if (last) { const ok = c.filter((v) => v > last && v - last <= 5000); return ok.length ? Math.min(...ok) : 0; }
  const ok = c.filter((v) => v >= 1000);
  return ok.length ? Math.max(...ok) : 0;
}
