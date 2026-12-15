import { isNative, nativeSave } from './native.jsx';
// Import / export with Excel (.xlsx) and CSV, so data can be prepared on a computer.
import { useState } from 'react';
import { FileSpreadsheet, Download, Upload, Check, AlertTriangle } from 'lucide-react';
import { useStore, ACCOUNT_TYPES, kindsOf } from './store.jsx';
import { useNav, PageHeader, SheetHeader, toast } from './ui.jsx';
import { uid, parseAmount, ymd, todayStr } from './lib.js';

const loadXLSX = () => import('xlsx');

// ---------- column layout ----------
export const SHEETS = {
  Transaksi: ['tanggal', 'jenis', 'nominal', 'akun', 'akun_tujuan', 'kategori', 'catatan'],
  Akun: ['nama', 'bank', 'jenis', 'saldo', 'limit', 'digit_terakhir', 'mata_uang', 'jatuh_tempo'],
  Tagihan: ['nama', 'nominal', 'tanggal_jatuh_tempo', 'frekuensi', 'kategori', 'bayar_dari', 'jenis'],
  Aset: ['nama', 'jenis', 'nilai', 'gram'],
  Target: ['nama', 'target', 'terkumpul', 'tenggat'],
};
const ALIASES = {
  Transaksi: ['transaksi', 'transactions', 'transaction', 'mutasi'],
  Akun: ['akun', 'accounts', 'kartu', 'cards', 'rekening'],
  Tagihan: ['tagihan', 'bills', 'langganan'],
  Aset: ['aset', 'assets', 'investasi'],
  Target: ['target', 'goals', 'tabungan'],
};
const TYPE_IN = { keluar: 'expense', pengeluaran: 'expense', expense: 'expense', debit: 'expense', db: 'expense', masuk: 'income', pemasukan: 'income', income: 'income', kredit: 'income', cr: 'income', transfer: 'transfer', pindah: 'transfer' };
const TYPE_OUT = { expense: 'keluar', income: 'masuk', transfer: 'transfer' };
const ACC_IN = { bank: 'bank', debit: 'bank', tabungan: 'bank', kredit: 'credit', credit: 'credit', 'kartu kredit': 'credit', ewallet: 'ewallet', 'e-wallet': 'ewallet', dompet: 'cash', tunai: 'cash', cash: 'cash' };
const ACC_OUT = { bank: 'bank', credit: 'kredit', ewallet: 'ewallet', cash: 'tunai' };

const norm = (h) => String(h || '').toLowerCase().trim().replace(/[\s/-]+/g, '_');
function toISO(v) {
  if (v instanceof Date && !isNaN(v)) return ymd(v);
  const s = String(v || '').trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/);
  if (m) return `${m[3].length === 2 ? '20' + m[3] : m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  return null;
}
const num = (v) => (typeof v === 'number' ? v : parseAmount(String(v || '').replace(/^-/, '')));
const pick = (row, ...keys) => { for (const k of keys) if (row[k] !== undefined && row[k] !== '') return row[k]; return ''; };

// ---------- export ----------
export function stateToSheets(state) {
  const accName = (id) => state.accounts.find((a) => a.id === id)?.name || '';
  const catName = (id) => state.categories.find((c) => c.id === id)?.name || '';
  return {
    Transaksi: [...state.txns].sort((a, b) => (a.date < b.date ? -1 : 1)).map((t) => [t.date, TYPE_OUT[t.type], t.amount, accName(t.accountId), accName(t.toAccountId), catName(t.categoryId), t.note || '']),
    Akun: state.accounts.map((a) => [a.name, a.institution || '', ACC_OUT[a.type], Number(a.opening) || 0, a.limit || '', a.last4 || '', a.currency || 'IDR', a.dueDay || '']),
    Tagihan: state.bills.map((b) => [b.name, b.amount, b.dueDay, b.frequency === 'yearly' ? 'tahunan' : b.frequency === 'once' ? 'sekali ' + b.startDate : b.frequency === 'days' ? `tiap ${b.every} hari dari ${b.startDate}` : b.frequency === 'months' ? `tiap ${b.every} bulan dari ${b.startDate}` : 'bulanan', catName(b.categoryId), accName(b.accountId), b.kind === 'installment' ? 'cicilan' : b.kind === 'bill' ? 'tagihan' : 'langganan']),
    Aset: state.assets.map((x) => [x.name, kindsOf(state)[x.kind]?.label || x.kind, x.value || '', x.grams || '']),
    Target: state.goals.map((g) => [g.name, g.target, (g.contributions || []).reduce((a, c) => a + c.amount, 0), g.deadline || '']),
  };
}

async function workbook(sheets, guide) {
  const XLSX = await loadXLSX();
  const wb = XLSX.utils.book_new();
  if (guide) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(guide), 'Petunjuk');
  for (const [name, rows] of Object.entries(sheets)) {
    const ws = XLSX.utils.aoa_to_sheet([SHEETS[name], ...rows]);
    ws['!cols'] = SHEETS[name].map((h) => ({ wch: Math.max(12, h.length + 4) }));
    XLSX.utils.book_append_sheet(wb, ws, name);
  }
  return XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
}

async function saveFile(name, data, type) {
  // Android app: straight into Download/Celengan (the in-app browser ignores download links)
  if (isNative) {
    try { await nativeSave(name, data, type); } catch (e) { toast('Gagal menyimpan: ' + (e?.message || e)); }
    return;
  }
  const file = new File([data], name, { type });
  // on phones the share sheet lets you send it to WhatsApp, Telegram, Drive…; elsewhere it downloads
  if (navigator.canShare?.({ files: [file] }) && /Android|iPhone|iPad/.test(navigator.userAgent)) {
    try { await navigator.share({ files: [file], title: name }); return; } catch (e) { if (e?.name === 'AbortError') return; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}

const GUIDE = [
  ['Template impor Celengan'],
  [''],
  ['1. Isi sheet Transaksi, Akun, Tagihan, Aset, dan Target. Sheet yang tidak dipakai boleh dibiarkan kosong atau dihapus.'],
  ['2. Baris pertama (judul kolom) jangan diubah.'],
  ['3. tanggal: 2026-12-05 atau 05/12/2026. nominal: angka saja, mis. 25000.'],
  ['4. jenis transaksi: keluar, masuk, atau transfer. Untuk transfer isi akun_tujuan.'],
  ['5. jenis akun: bank, kredit, ewallet, atau tunai. Akun yang belum ada dibuat otomatis.'],
  ['6. kategori: pakai nama kategori di Celengan (mis. Makan & Minum). Yang belum ada dibuat otomatis.'],
  ['7. Simpan, lalu di Celengan: Pengaturan → Ekspor & impor → Impor dari Excel / CSV.'],
];
const EXAMPLE = {
  Transaksi: [[todayStr(), 'keluar', 25000, 'Dompet', '', 'Makan & Minum', 'Nasi padang'], [todayStr(), 'masuk', 5000000, 'BCA', '', 'Gaji', 'Gaji bulanan'], [todayStr(), 'transfer', 500000, 'BCA', 'GoPay', '', 'Isi saldo']],
  Akun: [['BCA', 'BCA', 'bank', 10000000, '', '1234', 'IDR', ''], ['Kartu Kredit', 'BNI', 'kredit', 0, 15000000, '5678', 'IDR', 5], ['GoPay', 'GoPay', 'ewallet', 200000, '', '', 'IDR', ''], ['Dompet', 'Tunai', 'tunai', 300000, '', '', 'IDR', '']],
  Tagihan: [['Netflix', 186000, 3, 'bulanan', 'Hiburan & Langganan', 'Kartu Kredit', 'langganan'], ['Listrik PLN', 400000, 20, 'bulanan', 'Tagihan & Utilitas', 'BCA', 'tagihan']],
  Aset: [['Reksa Dana', 'Investasi', 10000000, ''], ['Emas Antam', 'Emas', '', 5]],
  Target: [['Dana Darurat', 30000000, 5000000, ''], ['Liburan', 15000000, 0, '2027-06-30']],
};

export const downloadTemplateXlsx = async () => saveFile('celengan-template.xlsx', await workbook(EXAMPLE, GUIDE), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
export const downloadTemplateCsv = () => saveFile('celengan-template.csv', [SHEETS.Transaksi, ...EXAMPLE.Transaksi].map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n'), 'text/csv');
export const exportXlsx = async (state) => saveFile(`celengan-${todayStr()}.xlsx`, await workbook(stateToSheets(state), null), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');

// ---------- import ----------
async function readFile(file) {
  const XLSX = await loadXLSX();
  const isCsv = /\.csv$/i.test(file.name) || file.type === 'text/csv';
  const wb = isCsv ? XLSX.read(await file.text(), { type: 'string', cellDates: true, raw: false }) : XLSX.read(await file.arrayBuffer(), { cellDates: true });
  const out = {};
  for (const sn of wb.SheetNames) {
    const target = Object.keys(ALIASES).find((k) => ALIASES[k].includes(sn.toLowerCase().trim())) || (isCsv || wb.SheetNames.length === 1 ? 'Transaksi' : null);
    if (!target) continue;
    const rows = XLSX.utils.sheet_to_json(wb.Sheets[sn], { defval: '', raw: true });
    out[target] = rows.map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [norm(k), v])));
  }
  return out;
}

export function planImport(state, sheets) {
  const warn = [];
  const accounts = [...state.accounts];
  const categories = [...state.categories];
  const newAcc = [], newCat = [];
  const findAcc = (name, typeHint) => {
    const n = String(name || '').trim();
    if (!n) return accounts[0]?.id;
    let a = accounts.find((x) => x.name.toLowerCase() === n.toLowerCase() || (x.institution || '').toLowerCase() === n.toLowerCase());
    if (!a) {
      a = { id: uid(), name: n, institution: n, type: typeHint || 'bank', design: 'grafit', opening: 0, currency: state.settings.currency, createdAt: Date.now() };
      accounts.push(a); newAcc.push(a);
    }
    return a.id;
  };
  const findCat = (name, type) => {
    const n = String(name || '').trim();
    const t = type === 'income' ? 'income' : 'expense';
    if (!n) return t === 'income' ? 'lainnya-in' : 'lainnya';
    let c = categories.find((x) => x.type === t && x.name.toLowerCase() === n.toLowerCase());
    if (!c) {
      c = { id: uid(), name: n, icon: t === 'income' ? '💰' : '🏷️', color: '#8d93a3', type: t };
      categories.push(c); newCat.push(c);
    }
    return c.id;
  };

  // accounts first, so transactions can point at them
  for (const r of sheets.Akun || []) {
    const name = String(pick(r, 'nama', 'name')).trim();
    if (!name) continue;
    const type = ACC_IN[String(pick(r, 'jenis', 'type')).toLowerCase().trim()] || 'bank';
    const existing = accounts.find((x) => x.name.toLowerCase() === name.toLowerCase());
    const opening = num(pick(r, 'saldo', 'saldo_awal', 'balance'));
    if (existing) continue;
    const a = { id: uid(), name, institution: String(pick(r, 'bank', 'institusi') || name), type, design: type === 'credit' ? 'obsidian' : type === 'ewallet' ? 'aurora' : type === 'cash' ? 'kertas' : 'laut', opening, limit: num(pick(r, 'limit')) || 0, last4: String(pick(r, 'digit_terakhir', '4_digit', 'last4')).slice(-4), currency: String(pick(r, 'mata_uang', 'currency') || state.settings.currency).toUpperCase(), dueDay: Number(pick(r, 'jatuh_tempo')) || undefined, createdAt: Date.now() };
    accounts.push(a); newAcc.push(a);
  }

  const seen = new Set(state.txns.map((t) => `${t.date}|${t.amount}|${t.accountId}|${(t.note || '').toLowerCase()}`));
  const txns = [];
  let dup = 0, bad = 0;
  for (const r of sheets.Transaksi || []) {
    const date = toISO(pick(r, 'tanggal', 'date', 'tgl'));
    const raw = pick(r, 'nominal', 'amount', 'jumlah', 'mutasi');
    const amount = num(raw);
    if (!date || !amount) { if (Object.values(r).some((v) => v !== '')) bad++; continue; }
    let type = TYPE_IN[String(pick(r, 'jenis', 'type', 'tipe', 'db/cr')).toLowerCase().trim()];
    if (!type) type = String(raw).trim().startsWith('-') || (typeof raw === 'number' && raw < 0) ? 'expense' : 'expense';
    const accountId = findAcc(pick(r, 'akun', 'account', 'rekening'));
    const t = { id: uid(), type, amount: Math.abs(amount), accountId, note: String(pick(r, 'catatan', 'note', 'keterangan', 'deskripsi', 'description')).trim(), date, createdAt: Date.now() };
    if (type === 'transfer') t.toAccountId = findAcc(pick(r, 'akun_tujuan', 'to_account', 'tujuan'));
    else t.categoryId = findCat(pick(r, 'kategori', 'category'), type);
    const k = `${t.date}|${t.amount}|${t.accountId}|${t.note.toLowerCase()}`;
    if (seen.has(k)) { dup++; continue; }
    seen.add(k);
    txns.push(t);
  }

  // "bulanan", "tahunan", "sekali 2026-12-23", "tiap 30 hari dari 2026-12-23", "tiap 3 bulan"
  const freqOf = (v) => {
    const t = String(v || '').toLowerCase(), date = (t.match(/\d{4}-\d{2}-\d{2}/) || [])[0] || todayStr(), m = t.match(/tiap\s+(\d+)\s*(hari|bulan)/);
    if (/sekali|once/.test(t)) return { frequency: 'once', startDate: date };
    if (m && m[2] === 'hari') return { frequency: 'days', every: Number(m[1]) || 30, startDate: date };
    if (m && Number(m[1]) > 1) return { frequency: 'months', every: Number(m[1]), startDate: date };
    return { frequency: /tahun|year/.test(t) ? 'yearly' : 'monthly' };
  };
  const bills = [];
  for (const r of sheets.Tagihan || []) {
    const name = String(pick(r, 'nama', 'name')).trim();
    const amount = num(pick(r, 'nominal', 'amount'));
    if (!name || !amount || state.bills.some((b) => b.name.toLowerCase() === name.toLowerCase())) continue;
    const kindRaw = String(pick(r, 'jenis', 'kind')).toLowerCase();
    bills.push({ id: uid(), name, amount, dueDay: Math.min(31, Math.max(1, Number(pick(r, 'tanggal_jatuh_tempo', 'jatuh_tempo', 'due')) || 1)), ...freqOf(pick(r, 'frekuensi')), month: new Date().getMonth(), kind: /cicil|install/.test(kindRaw) ? 'installment' : /tagihan|bill/.test(kindRaw) ? 'bill' : 'subscription', categoryId: findCat(pick(r, 'kategori') || 'Tagihan & Utilitas', 'expense'), accountId: pick(r, 'bayar_dari') ? findAcc(pick(r, 'bayar_dari')) : undefined, color: '#3e63dd', icon: '🧾', paid: {} });
  }

  const kinds = kindsOf(state);
  const assets = [];
  for (const r of sheets.Aset || []) {
    const name = String(pick(r, 'nama', 'name')).trim();
    if (!name) continue;
    const kRaw = String(pick(r, 'jenis', 'kind')).toLowerCase();
    const kind = Object.entries(kinds).find(([k, v]) => k === kRaw || v.label.toLowerCase() === kRaw)?.[0] || 'other';
    assets.push({ id: uid(), name, kind, value: num(pick(r, 'nilai', 'value')), grams: Number(String(pick(r, 'gram')).replace(',', '.')) || 0, history: [] });
  }
  const goals = [];
  for (const r of sheets.Target || []) {
    const name = String(pick(r, 'nama', 'name')).trim();
    const target = num(pick(r, 'target'));
    if (!name || !target) continue;
    const saved = num(pick(r, 'terkumpul', 'saved'));
    goals.push({ id: uid(), name, icon: '💰', target, deadline: toISO(pick(r, 'tenggat', 'deadline')) || '', color: '#5ee0a0', contributions: saved ? [{ id: uid(), date: todayStr(), amount: saved, note: 'Impor' }] : [] });
  }
  if (bad) warn.push(`${bad} baris dilewati karena tanggal/nominal tidak terbaca`);
  if (dup) warn.push(`${dup} transaksi sudah ada, dilewati`);
  return { newAcc, newCat, txns, bills, assets, goals, warn, accounts, categories };
}

export function ImportPage() {
  const { state, dispatch } = useStore();
  const nav = useNav();
  const [busy, setBusy] = useState(false);
  const pickFile = async (e) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    setBusy(true);
    try {
      const sheets = await readFile(f);
      const plan = planImport(state, sheets);
      nav.sheet(() => <ImportPreview plan={plan} name={f.name} />, { tall: true });
    } catch (err) {
      toast('File tidak bisa dibaca: ' + (err?.message || ''));
    }
    setBusy(false);
  };
  return (
    <div className="screen">
      <PageHeader title="Impor dari Excel / CSV" sub="Siapkan data di laptop, masuk sekaligus" />
      <div className="card list">
        <div className="set-row"><span className="step-n">1</span><div className="grow"><div className="strong">Unduh template</div><small className="muted">Berisi contoh dan petunjuk. Buka di Excel, Google Sheets, atau WPS.</small></div></div>
        <div className="row gap8 pad-row">
          <button className="btn ghost grow" onClick={downloadTemplateXlsx}><FileSpreadsheet size={16} /> Template Excel</button>
          <button className="btn ghost grow" onClick={downloadTemplateCsv}><FileSpreadsheet size={16} /> Template CSV</button>
        </div>
        <div className="set-row"><span className="step-n">2</span><div className="grow"><div className="strong">Isi datanya</div><small className="muted">Transaksi, akun, tagihan, aset, dan target. Akun & kategori baru dibuat otomatis.</small></div></div>
        <div className="set-row"><span className="step-n">3</span><div className="grow"><div className="strong">Pilih file di sini</div><small className="muted">.xlsx, .xls, atau .csv. Ekspor mutasi bank berformat CSV juga bisa.</small></div></div>
        <div className="pad-row">
          <label className={'btn primary wide big' + (busy ? ' disabled' : '')}>
            <Upload size={18} /> {busy ? 'Membaca…' : 'Pilih file Excel / CSV'}
            <input type="file" accept=".xlsx,.xls,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel" hidden onChange={pickFile} />
          </label>
        </div>
      </div>
      <div className="section-title">Ekspor</div>
      <div className="card list">
        <button className="set-row set-link" onClick={() => exportXlsx(state)}>
          <span className="set-ico" style={{ '--c': '#2f9e6b' }}><Download size={17} /></span>
          <div className="grow"><div className="strong">Ekspor semua ke Excel</div><small className="muted">Bisa diedit di laptop lalu diimpor lagi</small></div>
        </button>
      </div>
      <p className="muted small center">Impor menambahkan data, tidak menghapus yang sudah ada. Transaksi yang sama persis dilewati.</p>
    </div>
  );
}

function ImportPreview({ plan, name }) {
  const { state, dispatch } = useStore();
  const nav = useNav();
  const rows = [
    ['🧾', 'Transaksi', plan.txns.length],
    ['💳', 'Akun baru', plan.newAcc.length],
    ['🏷️', 'Kategori baru', plan.newCat.length],
    ['🗓️', 'Tagihan', plan.bills.length],
    ['📈', 'Aset', plan.assets.length],
    ['🎯', 'Target', plan.goals.length],
  ];
  const total = plan.txns.length + plan.newAcc.length + plan.bills.length + plan.assets.length + plan.goals.length;
  return (
    <div className="pad">
      <SheetHeader title="Siap diimpor" />
      <small className="muted">{name}</small>
      <div className="card list">
        {rows.map(([i, l, n]) => <div key={l} className="cat-row"><span style={{ fontSize: 18 }}>{i}</span><div className="grow strong">{l}</div><b>{n}</b></div>)}
      </div>
      {plan.warn.map((w) => <small key={w} className="warn-text row gap8"><AlertTriangle size={14} /> {w}</small>)}
      <button className="btn primary wide big" disabled={!total} onClick={() => {
        dispatch({ type: 'set', patch: {
          accounts: [...state.accounts, ...plan.newAcc],
          categories: [...state.categories, ...plan.newCat],
          txns: [...state.txns, ...plan.txns],
          bills: [...state.bills, ...plan.bills],
          assets: [...state.assets, ...plan.assets],
          goals: [...state.goals, ...plan.goals],
          onboarded: true,
        } });
        nav.close();
        toast(`Diimpor ✓ ${plan.txns.length} transaksi`);
      }}><Check size={18} /> Impor sekarang</button>
    </div>
  );
}
