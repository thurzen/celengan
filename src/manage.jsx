import { useEffect, useState } from 'react';
import { Share2, Cloud, Plus, ArrowUpDown, ChevronUp, ChevronDown, Trash2, Archive, RotateCcw, Upload, Download, FileSpreadsheet, Tag, HardDrive, ShieldCheck } from 'lucide-react';
import { useStore, ASSET_KINDS, kindsOf, ACCOUNT_TYPES } from './store.jsx';
import { useNav, PageHeader, SheetHeader, Field, Confirm, toast, Segmented, ColorPicker, CardVisual, Empty } from './ui.jsx';
import { uid, todayStr, parseAmount, fmt } from './lib.js';
import { PALETTE } from './designs.js';
import { BackupPage, shareBackup, restoreFrom } from './backup.jsx';
import { ImportPage, exportXlsx } from './importer.jsx';
import { RecoverCard } from './safety.jsx';
import { isNative, nativeShare, nativeSave } from './native.jsx';

const move = (arr, i, d) => {
  const j = i + d;
  if (j < 0 || j >= arr.length) return arr;
  const a = [...arr];
  [a[i], a[j]] = [a[j], a[i]];
  return a;
};

const CAT_EMOJI = ['🍜', '☕', '🛒', '🛵', '🚗', '💡', '🎬', '🎮', '💊', '🏠', '📚', '👕', '🎁', '🧾', '📦', '💼', '🎉', '🏪', '📈', '✨', '🐾', '👶', '💄', '✂️', '🏋️', '✈️', '🕌', '⛪', '🙏', '🚬', '🍺', '📱', '💻', '🔧', '🌱', '💸', '🏡', '🏍️', '🪙', '💎', '🖼️', '🤝', '🏦', '📊'];
const CAT_COLORS = ['#ff8a5b', '#f6c445', '#4fc3f7', '#9b8cff', '#ff6fae', '#5ee0a0', '#7aa2ff', '#c792ea', '#ffb86b', '#ff7a7a', '#a3b18a', '#8d93a3'];

// ---------- categories (expense / income / assets) ----------
export function CategoriesPage({ initial = 'expense' }) {
  const { state, dispatch } = useStore();
  const nav = useNav();
  const [tab, setTab] = useState(initial);
  const [sort, setSort] = useState(false);
  const title = { expense: 'Kategori pengeluaran', income: 'Kategori pemasukan', assets: 'Kategori aset' }[tab];

  let items;
  if (tab === 'assets') {
    items = Object.entries(kindsOf(state)).map(([id, k]) => ({ id, name: k.label, icon: k.icon, color: k.color, custom: k.custom }));
  } else items = state.categories.filter((c) => c.type === tab);

  const reorder = (i, d) => {
    if (tab === 'assets') {
      const custom = state.assetCats || [];
      const ci = custom.findIndex((c) => c.id === items[i].id);
      if (ci >= 0) dispatch({ type: 'set', patch: { assetCats: move(custom, ci, d) } });
      return;
    }
    const ids = items.map((c) => c.id);
    const nextIds = move(ids, i, d);
    const others = state.categories.filter((c) => c.type !== tab);
    dispatch({ type: 'set', patch: { categories: [...others, ...nextIds.map((id) => state.categories.find((c) => c.id === id))] } });
  };

  return (
    <div className="screen">
      <PageHeader
        title={title}
        right={tab !== 'assets' && <button className={'icon-btn' + (sort ? ' on' : '')} onClick={() => setSort(!sort)} aria-label="Urutkan"><ArrowUpDown size={18} /></button>}
      />
      <Segmented value={tab} onChange={(v) => { setTab(v); setSort(false); }} options={[['expense', 'Pengeluaran'], ['income', 'Pemasukan'], ['assets', 'Aset']]} />
      {sort ? (
        <div className="card list">
          {items.map((c, i) => (
            <div key={c.id} className="cat-row">
              <span className="cat-ico" style={{ width: 36, height: 36, background: c.color + '26', fontSize: 18 }}>{c.icon}</span>
              <div className="grow strong">{c.name}</div>
              <button className="icon-btn sm ghost" disabled={i === 0} onClick={() => reorder(i, -1)} aria-label="Naik"><ChevronUp size={18} /></button>
              <button className="icon-btn sm ghost" disabled={i === items.length - 1} onClick={() => reorder(i, 1)} aria-label="Turun"><ChevronDown size={18} /></button>
            </div>
          ))}
        </div>
      ) : (
        <div className="cat-grid">
          {items.map((c) => (
            <button key={c.id} className="cat-tile" onClick={() => nav.sheet(() => (tab === 'assets' ? <AssetCatEditor id={c.id} /> : <CatEditor cat={c} />))}>
              <span className="cat-ico" style={{ width: 54, height: 54, background: c.color + '26', fontSize: 26 }}>{c.icon}</span>
              <span className="cat-name">{c.name}</span>
            </button>
          ))}
          <button className="cat-tile new" onClick={() => nav.sheet(() => (tab === 'assets' ? <AssetCatEditor /> : <CatEditor type={tab} />))}>
            <Plus size={26} />
            <span>Baru</span>
          </button>
        </div>
      )}
    </div>
  );
}

function CatEditor({ cat, type }) {
  const { state, upsert, dispatch } = useStore();
  const nav = useNav();
  const [f, setF] = useState(cat || { name: '', icon: '📦', color: CAT_COLORS[state.categories.length % CAT_COLORS.length], type });
  const used = cat && state.txns.some((t) => t.categoryId === cat.id);
  return (
    <div className="pad">
      <SheetHeader title={cat ? 'Ubah kategori' : 'Kategori baru'} />
      <Field label="Nama"><input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
      <div className="field-label mt8">Ikon</div>
      <div className="emoji-grid">
        {CAT_EMOJI.map((i) => <button key={i} className={'emoji' + (f.icon === i ? ' on' : '')} onClick={() => setF({ ...f, icon: i })}>{i}</button>)}
      </div>
      <div className="field-label mt8">Warna</div>
      <ColorPicker value={f.color} onChange={(c) => setF({ ...f, color: c })} colors={CAT_COLORS} />
      <button className="btn primary wide big mt16" onClick={() => { if (!f.name.trim()) return toast('Nama belum diisi'); upsert('categories', { ...f, id: f.id || uid(), name: f.name.trim() }); nav.close(); }}>Simpan</button>
      {cat && (
        <button className="btn ghost danger wide mt8" onClick={() => nav.sheet(() => <Confirm title="Hapus kategori?" body={used ? 'Transaksi dengan kategori ini akan menjadi “Tanpa kategori”.' : 'Kategori akan dihapus.'} onYes={() => { dispatch({ type: 'remove', coll: 'categories', id: cat.id }); nav.close(); }} />)}>
          <Trash2 size={16} /> Hapus
        </button>
      )}
    </div>
  );
}

function AssetCatEditor({ id }) {
  const { state, dispatch } = useStore();
  const nav = useNav();
  const all = kindsOf(state);
  const existing = id ? all[id] : null;
  const builtIn = id && !existing?.custom;
  const [f, setF] = useState(existing ? { label: existing.label, icon: existing.icon, color: existing.color, mode: existing.liability ? 'debt' : existing.liquid ? 'liquid' : 'fixed' } : { label: '', icon: '💎', color: PALETTE[3], mode: 'liquid' });
  const used = id && state.assets.some((a) => a.kind === id);
  const save = () => {
    if (!f.label.trim()) return toast('Nama belum diisi');
    const item = { id: id && !builtIn ? id : uid(), label: f.label.trim(), icon: f.icon, color: f.color, liquid: f.mode === 'liquid', liability: f.mode === 'debt' };
    if (builtIn) {
      // customising a built-in: keep its id so existing assets follow
      item.id = id;
    }
    const list = (state.assetCats || []).filter((c) => c.id !== item.id);
    dispatch({ type: 'set', patch: { assetCats: [...list, item] } });
    nav.close();
  };
  const remove = () => {
    if (ASSET_KINDS[id]) {
      dispatch({ type: 'set', patch: { hiddenAssetKinds: [...(state.hiddenAssetKinds || []), id], assetCats: (state.assetCats || []).filter((c) => c.id !== id) } });
    } else dispatch({ type: 'set', patch: { assetCats: (state.assetCats || []).filter((c) => c.id !== id) } });
    nav.close();
  };
  return (
    <div className="pad">
      <SheetHeader title={id ? 'Ubah kategori aset' : 'Kategori aset baru'} />
      <Segmented value={f.mode} onChange={(m) => setF({ ...f, mode: m })} options={[['liquid', 'Likuid'], ['fixed', 'Non-likuid'], ['debt', 'Utang']]} />
      <Field label="Nama"><input value={f.label} onChange={(e) => setF({ ...f, label: e.target.value })} placeholder="Deposito, Tanah, Koleksi…" /></Field>
      <div className="field-label mt8">Ikon</div>
      <div className="emoji-grid">
        {CAT_EMOJI.map((i) => <button key={i} className={'emoji' + (f.icon === i ? ' on' : '')} onClick={() => setF({ ...f, icon: i })}>{i}</button>)}
      </div>
      <div className="field-label mt8">Warna</div>
      <ColorPicker value={f.color} onChange={(c) => setF({ ...f, color: c })} colors={PALETTE} />
      <button className="btn primary wide big mt16" onClick={save}>Simpan</button>
      {id && !used && <button className="btn ghost danger wide mt8" onClick={remove}><Trash2 size={16} /> {ASSET_KINDS[id] ? 'Sembunyikan' : 'Hapus'}</button>}
      {id && used && <p className="muted small center">Masih dipakai oleh aset, jadi belum bisa dihapus.</p>}
    </div>
  );
}

// ---------- card list: order & archive ----------
export function CardListPage() {
  const { state, dispatch, upsert } = useStore();
  const active = state.accounts.filter((a) => !a.archived);
  const archived = state.accounts.filter((a) => a.archived);
  const reorder = (i, d) => {
    const next = move(active, i, d);
    dispatch({ type: 'set', patch: { accounts: [...next, ...archived] } });
  };
  return (
    <div className="screen">
      <PageHeader title="Daftar kartu" sub="Atur urutan di tumpukan kartu" />
      <div className="card list">
        {active.map((a, i) => (
          <div key={a.id} className="cat-row">
            <div className="mini-card"><CardVisual account={a} compact /></div>
            <div className="grow">
              <div className="strong ellipsis">{a.name}</div>
              <small className="muted">{a.institution} · {ACCOUNT_TYPES[a.type]?.label}</small>
            </div>
            <button className="icon-btn sm ghost" disabled={i === 0} onClick={() => reorder(i, -1)} aria-label="Naik"><ChevronUp size={18} /></button>
            <button className="icon-btn sm ghost" disabled={i === active.length - 1} onClick={() => reorder(i, 1)} aria-label="Turun"><ChevronDown size={18} /></button>
          </div>
        ))}
        {!active.length && <p className="muted small pad">Belum ada kartu.</p>}
      </div>
      {archived.length > 0 && (
        <>
          <div className="section-title">Diarsipkan</div>
          <div className="card list">
            {archived.map((a) => (
              <div key={a.id} className="cat-row">
                <Archive size={18} className="muted" />
                <div className="grow strong">{a.name}</div>
                <button className="btn ghost sm" onClick={() => { upsert('accounts', { id: a.id, archived: false }); toast('Dipulihkan'); }}><RotateCcw size={15} /> Pulihkan</button>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

// ---------- category rules ----------
export function RulesPage() {
  const { state, dispatch, cat } = useStore();
  const nav = useNav();
  const rules = state.rules || [];
  return (
    <div className="screen">
      <PageHeader title="Aturan kategori" right={<button className="icon-btn" onClick={() => nav.sheet(() => <RuleEditor />)} aria-label="Tambah"><Plus size={20} /></button>} />
      {!rules.length ? (
        <Empty icon="🏷️" title="Belum ada aturan" body="Ganti kategori sebuah transaksi, lalu Celengan menawarkan aturan otomatis. Atau buat sendiri: kata kunci → kategori." action={<button className="btn primary" onClick={() => nav.sheet(() => <RuleEditor />)}>Buat aturan</button>} />
      ) : (
        <div className="card list">
          {rules.map((r) => {
            const c = cat(r.categoryId);
            return (
              <button key={r.id} className="cat-row" onClick={() => nav.sheet(() => <RuleEditor rule={r} />)}>
                <Tag size={17} className="muted" />
                <div className="grow"><div className="strong">“{r.match}”</div><small className="muted">→ {c.icon} {c.name}</small></div>
              </button>
            );
          })}
        </div>
      )}
      <p className="muted small center">Aturan dipakai saat mengetik catatan dan saat membaca SMS/notifikasi bank.</p>
    </div>
  );
}

function RuleEditor({ rule }) {
  const { state, dispatch } = useStore();
  const nav = useNav();
  const [match, setMatch] = useState(rule?.match || '');
  const [categoryId, setCat] = useState(rule?.categoryId || 'makan');
  const rules = state.rules || [];
  const save = () => {
    if (!match.trim()) return toast('Kata kunci belum diisi');
    const item = { id: rule?.id || uid(), match: match.trim().toLowerCase(), categoryId };
    dispatch({ type: 'set', patch: { rules: [...rules.filter((r) => r.id !== item.id), item] } });
    nav.close();
  };
  return (
    <div className="pad">
      <SheetHeader title={rule ? 'Ubah aturan' : 'Aturan baru'} />
      <Field label="Jika catatan / merchant berisi" hint="mis. indomaret, gojek, netflix"><input value={match} onChange={(e) => setMatch(e.target.value)} /></Field>
      <Field label="Masukkan ke kategori">
        <select value={categoryId} onChange={(e) => setCat(e.target.value)}>
          {state.categories.map((c) => <option key={c.id} value={c.id}>{c.icon} {c.name}{c.type === 'income' ? ' (masuk)' : ''}</option>)}
        </select>
      </Field>
      <button className="btn primary wide big mt8" onClick={save}>Simpan</button>
      {rule && <button className="btn ghost danger wide" onClick={() => { dispatch({ type: 'set', patch: { rules: rules.filter((r) => r.id !== rule.id) } }); nav.close(); }}><Trash2 size={16} /> Hapus aturan</button>}
    </div>
  );
}

// match a note against the rules → category id
export function ruleFor(state, text) {
  const t = String(text || '').toLowerCase();
  if (!t) return null;
  const r = (state.rules || []).find((x) => t.includes(x.match));
  return r ? r.categoryId : null;
}

// ---------- export & import ----------
function download(name, text, type) {
  if (isNative) return nativeSave(name, text, type);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

export function ImportExportPage() {
  const { state, setSettings, dispatch } = useStore();
  const nav = useNav();
  const counts = [
    ['💳', 'Kartu', state.accounts.length],
    ['🗓️', 'Tagihan', state.bills.length],
    ['🧾', 'Transaksi', state.txns.length],
    ['📈', 'Aset & target', state.assets.length + state.goals.length],
  ];
  const Row = ({ icon: I, color, title, sub, onClick, children }) => (
    <button className="set-row set-link" onClick={onClick}>
      <span className="set-ico" style={{ '--c': color }}><I size={17} /></span>
      <div className="grow"><div className="strong">{title}</div><small className="muted">{sub}</small></div>
      {children}
    </button>
  );
  return (
    <div className="screen">
      <PageHeader title="Ekspor & impor" />
      <div className="section-title">Dari laptop / komputer</div>
      <div className="card list">
        <Row icon={FileSpreadsheet} color="#2f9e6b" title="Impor dari Excel / CSV" sub="Pakai template, semua data masuk sekaligus" onClick={() => nav.page(() => <ImportPage />)} />
        <Row icon={Download} color="#0090ff" title="Ekspor semua ke Excel" sub="Kartu, transaksi, tagihan, aset, target" onClick={() => exportXlsx(state)} />
      </div>
      <div className="section-title">Backup & kirim ke HP lain</div>
      <div className="card list">
        <Row icon={Share2} color="#d6409f" title="Kirim / bagikan backup" sub="WhatsApp, Telegram, Google Drive, OneDrive… terenkripsi PIN" onClick={() => shareBackup(nav, state, setSettings, 'share')} />
        <Row icon={Download} color="#f5a623" title="Unduh backup ke HP" sub="Simpan file .json di folder Unduhan" onClick={() => shareBackup(nav, state, setSettings, 'download')} />
        <label className="set-row set-link">
          <span className="set-ico" style={{ '--c': '#7a5af8' }}><Upload size={17} /></span>
          <div className="grow"><div className="strong">Buka backup dari HP lain</div><small className="muted">Pilih file, lalu gabungkan atau ganti</small></div>
          <input type="file" accept="application/json,.json" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) f.text().then((t) => { try { restoreFrom(nav, dispatch, state, JSON.parse(t)); } catch { toast('File bukan backup Celengan'); } }); }} />
        </label>
        <Row icon={Cloud} color="#0090ff" title="Google Drive otomatis" sub={isNative ? (state.settings.sheets?.url ? 'Lewat Google Sheets · aktif' : 'Hubungkan lewat Google Sheets') : state.settings.drive?.enabled ? 'Terhubung' : 'Hubungkan di Backup & Cloud'} onClick={() => nav.page(() => <BackupPage />)} />
      </div>
      <div className="section-title">Isi backup</div>
      <div className="card list">
        {counts.map(([i, l, n]) => <div key={l} className="cat-row"><span style={{ fontSize: 18 }}>{i}</span><div className="grow strong">{l}</div><b>{n}</b></div>)}
      </div>
      <p className="muted small center">Di HP lain: buka Celengan → Pengaturan → Ekspor & impor → Buka backup dari HP lain, lalu masukkan PIN dari HP asal.</p>
    </div>
  );
}

// CSV: detect columns by header names (Indonesian or English)
function parseCSV(text) {
  const rows = [];
  let row = [], cell = '', q = false;
  const sep = (text.split('\n')[0].match(/;/g) || []).length > (text.split('\n')[0].match(/,/g) || []).length ? ';' : ',';
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') q = false;
      else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === sep) { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); cell = '';
      if (row.some((c) => c.trim())) rows.push(row);
      row = [];
    } else cell += ch;
  }
  row.push(cell);
  if (row.some((c) => c.trim())) rows.push(row);
  return rows;
}
const findCol = (h, names) => h.findIndex((x) => names.some((n) => x.toLowerCase().trim().includes(n)));
function toISO(s) {
  s = String(s).trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/);
  if (m) return `${m[3].length === 2 ? '20' + m[3] : m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  return null;
}

function CsvImport({ text }) {
  const { state, dispatch } = useStore();
  const nav = useNav();
  const rows = parseCSV(text);
  const h = rows[0] || [];
  const cDate = findCol(h, ['tanggal', 'date', 'tgl']);
  const cAmt = findCol(h, ['nominal', 'amount', 'jumlah', 'mutasi', 'debit']);
  const cType = findCol(h, ['jenis', 'type', 'db/cr', 'tipe']);
  const cNote = findCol(h, ['catatan', 'note', 'keterangan', 'description', 'deskripsi', 'merchant']);
  const cCat = findCol(h, ['kategori', 'category']);
  const accounts = state.accounts.filter((a) => !a.archived);
  const [accountId, setAcc] = useState(accounts[0]?.id);
  const parsed = rows.slice(1).map((r) => {
    const date = toISO(r[cDate]);
    let amount = parseAmount(String(r[cAmt] || '').replace(/^-/, ''));
    const raw = String(r[cAmt] || '');
    const tt = String(r[cType] ?? '').toLowerCase();
    const type = /income|masuk|cr|kredit/.test(tt) && !/debit|keluar/.test(tt) ? 'income' : /transfer/.test(tt) ? 'expense' : raw.trim().startsWith('-') ? 'expense' : tt ? 'expense' : 'expense';
    const note = (r[cNote] || '').trim();
    const catName = (r[cCat] || '').trim().toLowerCase();
    const c = state.categories.find((x) => x.name.toLowerCase() === catName && x.type === type);
    return date && amount ? { date, amount, type, note, categoryId: c?.id || ruleFor(state, note) || (type === 'income' ? 'lainnya-in' : 'lainnya') } : null;
  }).filter(Boolean);
  const ok = cDate >= 0 && cAmt >= 0;
  return (
    <div className="pad">
      <SheetHeader title="Impor CSV" />
      {!ok ? (
        <p className="muted">Kolom tanggal atau nominal tidak ditemukan. Baris pertama harus berisi judul kolom seperti <b>tanggal</b>, <b>nominal</b>, <b>catatan</b>.</p>
      ) : (
        <>
          <p className="small">Ditemukan <b>{parsed.length}</b> transaksi.</p>
          <Field label="Masukkan ke akun">
            <select value={accountId} onChange={(e) => setAcc(e.target.value)}>
              {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </Field>
          <div className="card list" style={{ maxHeight: 260, overflow: 'auto' }}>
            {parsed.slice(0, 30).map((t, i) => (
              <div key={i} className="cat-row"><div className="grow"><div className="strong ellipsis">{t.note || '—'}</div><small className="muted">{t.date}</small></div><b className={t.type === 'income' ? 'pos' : ''}>{fmt(t.type === 'income' ? t.amount : -t.amount)}</b></div>
            ))}
          </div>
          <button className="btn primary wide big" disabled={!parsed.length || !accountId} onClick={() => {
            const txns = parsed.map((t) => ({ id: uid(), ...t, accountId, createdAt: Date.now() }));
            dispatch({ type: 'set', patch: { txns: [...state.txns, ...txns] } });
            nav.close();
            toast(`${txns.length} transaksi diimpor`);
          }}>Impor {parsed.length} transaksi</button>
        </>
      )}
    </div>
  );
}

// ---------- data health ----------
export function DataHealthPage() {
  const { state, dispatch } = useStore();
  const dispatchRef = (st) => dispatch({ type: 'replace', state: st });
  const [est, setEst] = useState(null);
  const [persist, setPersist] = useState(null);
  useEffect(() => {
    navigator.storage?.estimate?.().then(setEst).catch(() => {});
    navigator.storage?.persisted?.().then(setPersist).catch(() => {});
  }, []);
  const size = (v) => new Blob([JSON.stringify(v ?? null)]).size;
  const parts = [
    ['Kartu, tagihan, dan lainnya', `${state.accounts.length} kartu, ${state.bills.length} tagihan`, size(state.accounts) + size(state.bills) + size(state.categories) + size(state.settings)],
    ['Foto kartu', `${state.accounts.filter((a) => a.photo).length} foto`, state.accounts.reduce((s, a) => s + (a.photo ? a.photo.length : 0), 0)],
    ['Transaksi', `${state.txns.length} entri`, size(state.txns)],
    ['Aset & target', `${state.assets.length} aset, ${state.goals.length} target`, size(state.assets) + size(state.goals)],
    ['Riwayat kekayaan', `${Object.keys(state.snapshots || {}).length} bulan`, size(state.snapshots)],
  ];
  const total = size(state);
  const LIMIT = 5 * 1024 * 1024;
  const kb = (b) => (b >= 1048576 ? (b / 1048576).toFixed(1) + ' MB' : b >= 1024 ? (b / 1024).toFixed(1) + ' KB' : b + ' B');
  const healthy = total < LIMIT * 0.8;
  return (
    <div className="screen">
      <PageHeader title="Kesehatan data" />
      <div className="card hero">
        <div className="row between"><div className="label">Data tersimpan</div><span className={'pill ' + (healthy ? 'good' : 'warn')}>{healthy ? 'Sehat' : 'Hampir penuh'}</span></div>
        <div className="row baseline gap8"><b className="big">{kb(total)}</b><small className="muted">dari ±5 MB</small></div>
        <div className="bar" style={{ height: 8 }}><div className="bar-fill" style={{ width: Math.max(1, (total / LIMIT) * 100) + '%', background: healthy ? 'var(--pos)' : 'var(--warn)' }} /></div>
        <div className="kv mt8">
          <div><span>Backup terakhir</span><b>{state.settings.lastBackup ? new Date(state.settings.lastBackup).toLocaleDateString('id-ID') : 'belum pernah'}</b></div>
          <div><span>Penyimpanan permanen</span><b className={persist ? 'pos' : ''}>{persist == null ? '—' : persist ? 'Aktif' : 'Belum (pasang ke layar utama)'}</b></div>
          {est?.quota && <div><span>Kuota browser</span><b>{kb(est.usage || 0)} / {kb(est.quota)}</b></div>}
        </div>
      </div>
      <RecoverCard onRestore={(st) => dispatchRef(st)} />
      <div className="section-title">Yang memakan tempat</div>
      <div className="card list">
        {parts.map(([t, s2, b]) => (
          <div key={t} className="cat-row"><HardDrive size={17} className="muted" /><div className="grow"><div className="strong">{t}</div><small className="muted">{s2}</small></div><b>{kb(b)}</b></div>
        ))}
      </div>
      <p className="muted small center"><ShieldCheck size={13} style={{ verticalAlign: -2 }} /> Semua data hanya di HP ini. Foto kartu paling besar, hapus yang tidak perlu jika mulai penuh.</p>
    </div>
  );
}
