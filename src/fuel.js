// Fuel log: reads gas station receipts and works out km per liter with the full-to-full method.
// The liters that bring the tank back to full are what the distance since the previous full tank used,
// so partial fills in between are added up and a fill without "full" never gives a number on its own.
const n = (v) => Number(v) || 0;

export const PRODUCTS = ['Pertalite', 'Pertamax', 'Pertamax Green', 'Pertamax Turbo', 'Biosolar', 'Dexlite', 'Pertamina Dex', 'Shell Super', 'Shell V-Power', 'BP 92', 'BP Ultimate', 'Revvo 92', 'Revvo 95'];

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
const STATION = /(pertamina|\bspbu\b|\bshell\b|\bvivo\b|bp[- ]?akr|\bbp\b|exxon|mobil indostation)/i;
const PRODUCT_RE = [[/pertamax\s*turbo/i, 'Pertamax Turbo'], [/pertamax\s*green/i, 'Pertamax Green'], [/pertamax/i, 'Pertamax'], [/pertal[il1]te/i, 'Pertalite'], [/pertamina\s*dex|\bpertadex\b/i, 'Pertamina Dex'], [/dexl[il1]te/i, 'Dexlite'], [/bio\s*solar|\bsolar\b/i, 'Biosolar'], [/v[- ]?power/i, 'Shell V-Power'], [/shell\s*super|super\s*92/i, 'Shell Super'], [/bp\s*ultimate/i, 'BP Ultimate'], [/bp\s*92/i, 'BP 92'], [/revvo\s*9[05]/i, 'Revvo 95'], [/revvo/i, 'Revvo 92']];
// "12,400" / "12.400,00" / "16.13" / "16,130" can be money or liters: give every reading of a printed number
const readings = (s) => {
  const t = s.replace(/[.,]$/, '');
  const out = new Set([Number(t.replace(/[.,]/g, ''))]);
  const m = t.match(/^(.*)[.,](\d{1,3})$/);
  if (m) out.add(Number(m[1].replace(/[.,]/g, '') + '.' + m[2]));
  return [...out].filter((x) => x > 0);
};
const okPrice = (v) => v >= 5000 && v <= 40000;
const okLiters = (v) => v >= 0.3 && v <= 300;

export function parseFuel(text) {
  const raw = String(text || '');
  const product = PRODUCT_RE.find(([re]) => re.test(raw))?.[1] || '';
  const st = raw.match(STATION);
  if (!product && !st) return null;
  const lines = raw.split('\n').map((l) => l.trim()).filter(Boolean);
  // value on the label's line, or alone on the next one
  const near = (re, ok, skip) => {
    for (let i = 0; i < lines.length; i++) {
      if (!re.test(lines[i]) || skip?.test(lines[i])) continue;
      for (const l of [lines[i].replace(re, ' '), /\d/.test(lines[i].replace(re, '')) ? '' : lines[i + 1] || '']) {
        const c = (l.match(/\d[\d.,]*/g) || []).flatMap(readings).filter(ok);
        if (c.length) return c;
      }
    }
    return [];
  };
  const prices = near(/(harga\s*(?:\/|per)?\s*l(?:iter|tr)?\b|harga\s*satuan|unit\s*price|price\s*\/?\s*l\w*|rp\s*\/\s*l\w*)/i, okPrice);
  const vols = near(/(volume|\bvol\b|jumlah\s*liter|\bliter\b(?!\s*:?\s*rp)|\bqty\b|quantity)/i, okLiters, /harga|price|rp\s*\//i);
  const totals = near(/(total\s*harga|total\s*bayar|total\s*penjualan|grand\s*total|\btotal\b|\bjumlah\b(?!\s*liter))/i, (v) => v >= 5000 && v <= 5e6);
  // the three numbers must agree: liters × price = total
  const all = lines.flatMap((l) => l.match(/\d[\d.,]*/g) || []).flatMap(readings);
  const P = prices.length ? prices : all.filter(okPrice), V = vols.length ? vols : all.filter((v) => okLiters(v) && v % 1), T = totals.length ? totals : all.filter((v) => v >= 5000 && v <= 5e6);
  let best = null;
  for (const p of P) for (const l of V) for (const t of T) { const d = Math.abs(p * l - t) / t; if (d < 0.015 && (!best || d < best.d)) best = { d, price: p, liters: l, total: t }; }
  let r = best;
  if (!r && prices.length && totals.length) r = { price: prices[0], total: totals[0], liters: Math.round((totals[0] / prices[0]) * 100) / 100 };
  if (!r && vols.length && totals.length) r = { liters: vols[0], total: totals[0], price: Math.round(totals[0] / vols[0]) };
  if (!r || !okPrice(r.price)) return null;
  const odo = near(/(odo(?:meter)?|\bkm\b|kilometer)/i, (v) => v >= 1 && v < 2e6 && v % 1 === 0)[0] || 0;
  const name = st ? st[1].toLowerCase() : 'pertamina';
  return { liters: r.liters, price: r.price, total: r.total, product, odo, station: /shell/.test(name) ? 'Shell' : /vivo/.test(name) ? 'Vivo' : /bp/.test(name) ? 'BP' : 'Pertamina', checked: !!best };
}
