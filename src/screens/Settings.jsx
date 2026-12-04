import { useState } from 'react';
import { Download, Upload, RefreshCw, Trash2, Moon, Sun, FileSpreadsheet, Tags, ChevronRight, Plus, ShieldCheck } from 'lucide-react';
import { SecuritySettings } from '../pin.jsx';
import { useStore, emptyState, demoState } from '../store.jsx';
import { useNav, PageHeader, SheetHeader, Field, MoneyInput, Confirm, toast, Segmented, CatIcon, ColorPicker } from '../ui.jsx';
import { CURRENCIES, todayStr, uid } from '../lib.js';
import { PALETTE } from '../designs.js';

function download(name, text, type = 'application/json') {
  const blob = new Blob([text], { type });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

export function Settings() {
  const { state, s, setSettings, dispatch, cat, acc } = useStore();
  const nav = useNav();
  const [loading, setLoading] = useState(false);

  const fetchRates = async () => {
    setLoading(true);
    try {
      const r = await fetch(`https://open.er-api.com/v6/latest/${s.currency}`);
      const j = await r.json();
      if (j.result !== 'success') throw 0;
      const rates = {};
      for (const c of Object.keys(CURRENCIES)) if (c !== s.currency && j.rates[c]) rates[c] = Math.round((1 / j.rates[c]) * 100) / 100;
      setSettings({ rates: { ...s.rates, ...rates }, ratesAt: todayStr() });
      toast('Kurs diperbarui');
    } catch {
      toast('Gagal mengambil kurs. Cek koneksi.');
    }
    setLoading(false);
  };

  const exportCSV = () => {
    const rows = [['tanggal', 'jenis', 'nominal', 'akun', 'akun_tujuan', 'kategori', 'catatan']];
    for (const t of [...state.txns].sort((a, b) => (a.date < b.date ? -1 : 1)))
      rows.push([t.date, t.type, t.amount, acc(t.accountId)?.name || '', acc(t.toAccountId)?.name || '', t.categoryId ? cat(t.categoryId).name : '', t.note || '']);
    download(`celengan-transaksi-${todayStr()}.csv`, rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n'), 'text/csv');
  };

  const importJSON = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const rd = new FileReader();
    rd.onload = () => {
      try {
        const data = JSON.parse(rd.result);
        if (!data.accounts || !data.txns) throw 0;
        nav.sheet(() => (
          <Confirm
            title="Pulihkan cadangan?"
            body={`Data sekarang akan diganti dengan cadangan berisi ${data.accounts.length} akun dan ${data.txns.length} transaksi.`}
            yes="Pulihkan"
            danger={false}
            onYes={() => {
              dispatch({ type: 'replace', state: { ...emptyState(), ...data, settings: { ...emptyState().settings, ...data.settings } } });
              toast('Data dipulihkan');
            }}
          />
        ));
      } catch {
        toast('File bukan cadangan Celengan');
      }
    };
    rd.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="screen">
      <PageHeader title="Pengaturan" />

      <div className="section-title">Profil</div>
      <div className="card pad">
        <Field label="Nama panggilan"><input value={s.name} onChange={(e) => setSettings({ name: e.target.value })} placeholder="Nama kamu" /></Field>
        <div className="grid2">
          <Field label="Mata uang utama">
            <select value={s.currency} onChange={(e) => setSettings({ currency: e.target.value })}>
              {Object.keys(CURRENCIES).map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </Field>
          <Field label="Tanggal gajian" hint="Siklus anggaran mulai tgl ini">
            <select value={s.payday} onChange={(e) => setSettings({ payday: Number(e.target.value) })}>
              {Array.from({ length: 28 }, (_, i) => i + 1).map((d) => <option key={d} value={d}>{d === 1 ? '1 (bulan kalender)' : d}</option>)}
            </select>
          </Field>
        </div>
        <Field label="Ingatkan jatuh tempo">
          <select value={s.remindDays} onChange={(e) => setSettings({ remindDays: Number(e.target.value) })}>
            {[1, 2, 3, 5, 7].map((d) => <option key={d} value={d}>{d} hari sebelumnya</option>)}
          </select>
        </Field>
      </div>

      <div className="section-title">Keamanan</div>
      <div className="card list">
        <button className="cat-row" onClick={() => nav.page(() => <SecuritySettings />)}>
          <ShieldCheck size={18} />
          <div className="grow"><div className="strong">PIN &amp; kunci aplikasi</div><small className="muted">{state.security?.lock ? (state.security.lockOnOpen ? "Aktif, kunci saat dibuka" : "PIN aktif") : "Belum diatur"}</small></div>
          <ChevronRight size={16} className="muted" />
        </button>
      </div>

      <div className="section-title">Tampilan</div>
      <div className="card pad">
        <div className="row between">
          <span className="row gap8">{s.theme === 'dark' ? <Moon size={17} /> : <Sun size={17} />} Tema</span>
          <Segmented value={s.theme} onChange={(v) => setSettings({ theme: v })} options={[['dark', 'Gelap'], ['light', 'Terang'], ['auto', 'Otomatis']]} small />
        </div>
        <label className="toggle-row mt12">
          <span>Sembunyikan nominal saat dibuka</span>
          <input type="checkbox" checked={!!s.hideOnOpen} onChange={(e) => setSettings({ hideOnOpen: e.target.checked })} />
        </label>
      </div>

      <div className="section-title">Kategori</div>
      <div className="card list">
        <button className="cat-row" onClick={() => nav.page(() => <Categories />)}>
          <Tags size={18} />
          <div className="grow strong">Atur kategori</div>
          <small className="muted">{state.categories.length}</small>
          <ChevronRight size={16} className="muted" />
        </button>
      </div>

      <div className="section-title">Kurs & harga</div>
      <div className="card pad">
        <Field label="Harga emas per gram"><MoneyInput value={s.goldPrice} onChange={(v) => setSettings({ goldPrice: v })} /></Field>
        <div className="field-label mt8">Kurs ke {s.currency} {s.ratesAt && <span className="muted">· {s.ratesAt}</span>}</div>
        <div className="rates">
          {Object.keys(CURRENCIES).filter((c) => c !== s.currency).map((c) => (
            <label key={c} className="rate">
              <span>1 {c}</span>
              <input inputMode="decimal" value={s.rates?.[c] ?? ''} onChange={(e) => setSettings({ rates: { ...s.rates, [c]: Number(e.target.value.replace(',', '.')) || 0 } })} />
            </label>
          ))}
        </div>
        <button className="btn ghost wide mt8" onClick={fetchRates} disabled={loading}>
          <RefreshCw size={16} className={loading ? 'spin' : ''} /> Perbarui kurs dari internet
        </button>
      </div>

      <div className="section-title">Data</div>
      <div className="card list">
        <button className="cat-row" onClick={() => download(`celengan-cadangan-${todayStr()}.json`, JSON.stringify(state))}>
          <Download size={18} /><div className="grow"><div className="strong">Cadangkan data</div><small className="muted">Simpan file .json ke HP / Drive</small></div>
        </button>
        <label className="cat-row">
          <Upload size={18} /><div className="grow"><div className="strong">Pulihkan dari cadangan</div><small className="muted">Pilih file .json</small></div>
          <input type="file" accept="application/json,.json" hidden onChange={importJSON} />
        </label>
        <button className="cat-row" onClick={exportCSV}>
          <FileSpreadsheet size={18} /><div className="grow"><div className="strong">Ekspor transaksi (CSV)</div><small className="muted">Buka di Excel / Google Sheets</small></div>
        </button>
        <button className="cat-row danger" onClick={() => nav.sheet(() => <Confirm title="Hapus semua data?" body="Semua kartu, transaksi, tagihan, aset, dan target akan dihapus dari HP ini. Cadangkan dulu jika perlu." yes="Hapus semua" onYes={() => { dispatch({ type: 'replace', state: { ...emptyState(), onboarded: false } }); nav.close(); }} />)}>
          <Trash2 size={18} /><div className="grow"><div className="strong">Hapus semua data</div></div>
        </button>
      </div>
      <p className="muted small center mt16">Celengan 1.0 · semua data tersimpan di perangkat ini saja.</p>
    </div>
  );
}

function Categories() {
  const { state } = useStore();
  const nav = useNav();
  const [type, setType] = useState('expense');
  const cats = state.categories.filter((c) => c.type === type);
  return (
    <div className="screen">
      <PageHeader title="Kategori" right={<button className="icon-btn" onClick={() => nav.sheet(() => <CatEditor type={type} />)} aria-label="Tambah"><Plus size={20} /></button>} />
      <Segmented value={type} onChange={setType} options={[['expense', 'Pengeluaran'], ['income', 'Pemasukan']]} />
      <div className="card list mt12">
        {cats.map((c) => (
          <button key={c.id} className="cat-row" onClick={() => nav.sheet(() => <CatEditor cat={c} />)}>
            <CatIcon cat={c} size={38} />
            <div className="grow strong">{c.name}</div>
            <ChevronRight size={16} className="muted" />
          </button>
        ))}
      </div>
    </div>
  );
}

const CAT_EMOJI = ['🍜', '☕', '🛒', '🛵', '🚗', '💡', '🎬', '🎮', '💊', '🏠', '📚', '👕', '🎁', '🧾', '📦', '💼', '🎉', '🏪', '📈', '✨', '🐾', '👶', '💄', '✂️', '🏋️', '✈️', '🕌', '⛪', '🙏', '🚬', '🍺', '📱', '💻', '🔧', '🌱', '💸'];

function CatEditor({ cat, type }) {
  const { state, upsert, dispatch } = useStore();
  const nav = useNav();
  const [f, setF] = useState(cat || { name: '', icon: '📦', color: PALETTE[state.categories.length % PALETTE.length], type });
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
      <ColorPicker value={f.color} onChange={(c) => setF({ ...f, color: c })} colors={['#ff8a5b', '#f6c445', '#4fc3f7', '#9b8cff', '#ff6fae', '#5ee0a0', '#7aa2ff', '#c792ea', '#ffb86b', '#ff7a7a', '#a3b18a', '#8d93a3']} />
      <button className="btn primary wide big mt16" onClick={() => { if (!f.name.trim()) return toast('Nama belum diisi'); upsert('categories', { ...f, id: f.id || uid(), name: f.name.trim() }); nav.close(); }}>Simpan</button>
      {cat && (
        <button className="btn ghost danger wide mt8" onClick={() => nav.sheet(() => <Confirm title="Hapus kategori?" body={used ? 'Transaksi dengan kategori ini akan menjadi “Tanpa kategori”.' : 'Kategori akan dihapus.'} onYes={() => { dispatch({ type: 'remove', coll: 'categories', id: cat.id }); nav.close(); }} />)}>
          <Trash2 size={16} /> Hapus
        </button>
      )}
    </div>
  );
}
