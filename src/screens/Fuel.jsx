// Catatan bensin: fills per vehicle, km per liter and rupiah per km (full tank to full tank).
import { useMemo, useRef, useState } from 'react';
import { Plus, ScanLine, Check, Trash2, Pencil } from 'lucide-react';
import { useStore } from '../store.jsx';
import { useNav, PageHeader, SheetHeader, Field, MoneyInput, Segmented, Confirm, toast, Empty, Money } from '../ui.jsx';
import { fmt, fmtDate, todayStr, uid, diffDays, parseD } from '../lib.js';
import { useInfo, Row, Tip, Big } from '../details.jsx';
import { fuelStats, sortFills, solveFuel, parseDec, PRODUCTS } from '../fuel.js';
import { readReceiptFile } from './Split.jsx';

const n = (v) => Number(v) || 0;
const dec = (v, d = 1) => n(v).toLocaleString('id-ID', { minimumFractionDigits: 0, maximumFractionDigits: d });
const KmL = ({ v }) => <>{dec(v)}<span className="fuel-unit">km/L</span></>;
const ICON = { motor: '🛵', mobil: '🚗' };
const LAST = 'celengan.lastVehicle';

export function FuelHome() {
  const { state } = useStore();
  const nav = useNav();
  const info = useInfo();
  const vehicles = state.vehicles || [];
  const [pick, setPick] = useState(localStorage.getItem(LAST));
  const v = vehicles.find((x) => x.id === pick) || vehicles[0];
  const st = useMemo(() => fuelStats((state.fuel || []).filter((f) => f.vehicleId === v?.id)), [state.fuel, v?.id]);
  const month = st.rows.filter(({ f }) => diffDays(parseD(f.date), new Date()) < 30);
  const add = () => nav.sheet(() => <FuelEditor vehicleId={v?.id} />, { tall: true });
  const choose = (id) => { setPick(id); localStorage.setItem(LAST, id); };
  const avg = st.kmL;
  return (
    <div className="screen">
      <PageHeader title="Catatan bensin" right={<button className="icon-btn" onClick={add} aria-label="Isi bensin"><Plus size={20} /></button>} />
      {!v ? (
        <Empty icon="⛽" title="Belum ada catatan" body="Scan struk SPBU, isi km di odometer, dan Celengan menghitung berapa km per liter dan rupiah per km." action={<button className="btn primary" onClick={add}>Catat isi bensin</button>} />
      ) : (
        <>
          <div className="chips">
            {vehicles.map((x) => <button key={x.id} className={'chip' + (x.id === v.id ? ' on' : '')} onClick={() => choose(x.id)}>{ICON[x.kind] || '🚗'} {x.name}</button>)}
            <button className="chip" onClick={() => nav.sheet(() => <VehicleSheet onDone={choose} />)}>+ Kendaraan</button>
          </div>
          <button className="card hero tap mt12" onClick={() => info('Konsumsi ' + v.name, <FuelInfo st={st} />)}>
            <div className="label">Rata-rata konsumsi</div>
            <span className="big">{st.segs.length ? <KmL v={avg} /> : 'Belum ada'}</span>
            <small className="muted block">{st.segs.length ? `dari ${dec(st.km, 0)} km dan ${dec(st.liters)} liter, dihitung penuh ke penuh` : 'Keluar setelah dua kali isi penuh dengan km terisi'}</small>
          </button>
          <div className="fuel-grid">
            <button className="card tap" onClick={() => info('Biaya per km', <CostInfo st={st} />)}><small className="muted">Biaya per km</small><b className="mid">{st.segs.length ? <Money v={Math.round(st.rpKm)} /> : 'Belum ada'}</b></button>
            <button className="card tap" onClick={() => info('30 hari terakhir', <MonthInfo rows={month} />)}><small className="muted">30 hari terakhir</small><b className="mid"><Money v={month.reduce((s, r) => s + n(r.f.total), 0)} /></b></button>
          </div>
          <div className="row between"><div className="section-title">Riwayat isi</div><button className="icon-btn" onClick={() => nav.sheet(() => <VehicleSheet v={v} />)} aria-label={'Ubah ' + v.name}><Pencil size={16} /></button></div>
          {!st.rows.length ? <Empty icon="⛽" title="Belum pernah isi" body="Catat pengisian pertama sebagai titik awal." action={<button className="btn primary" onClick={add}>Catat isi bensin</button>} /> : (
            <div className="fuel-list">
              {[...st.rows].reverse().map(({ f, seg, why }) => (
                <button key={f.id} className="fuel-row" onClick={() => nav.sheet(() => <FuelEditor fill={f} />, { tall: true })}>
                  <div className="grow">
                    <b>{fmtDate(f.date)} · {f.product || 'Bensin'}</b>
                    <small className="muted">{dec(f.liters, 2)} L × {fmt(f.price)}{n(f.odo) ? ` · km ${dec(f.odo, 0)}` : ''}</small>
                    {seg ? <small className={seg.kmL >= avg ? 'pos' : 'muted'}>{dec(seg.km, 0)} km sejak penuh terakhir{st.segs.length > 1 && Math.abs(seg.kmL / avg - 1) >= 0.03 ? `, ${seg.kmL > avg ? 'lebih irit' : 'lebih boros'} ${dec(Math.abs(seg.kmL / avg - 1) * 100, 0)}% dari rata-rata` : ''}</small> : <small className="muted">{why}</small>}
                  </div>
                  <div className="fuel-num"><b><Money v={n(f.total)} /></b>{seg && <small><b>{dec(seg.kmL)}</b> km/L</small>}{seg && <small className="muted">{fmt(Math.round(seg.rpKm))}/km</small>}</div>
                </button>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

function FuelInfo({ st }) {
  if (!st.segs.length) return <Tip>Cara hitungnya: isi sampai penuh dan catat km. Saat isi penuh berikutnya, jarak yang ditempuh dibagi liter yang masuk. Isi setengah tangki di antaranya ikut dijumlahkan.</Tip>;
  return (
    <>
      <Big v={Math.round(st.rpKm)} sub="rata-rata biaya bensin per km" />
      <div className="info-list">
        <Row k="Rata-rata" v={dec(st.kmL) + ' km/L'} sub={`${st.segs.length} kali isi penuh`} />
        <Row k="Terakhir" v={dec(st.last.kmL) + ' km/L'} tone={st.last.kmL >= st.kmL ? 'pos' : 'neg'} sub={`${dec(st.last.km, 0)} km dengan ${dec(st.last.liters, 2)} L`} />
        <Row k="Paling irit" v={dec(st.best) + ' km/L'} />
        <Row k="Jarak terhitung" v={dec(st.km, 0) + ' km'} sub={`${dec(st.liters)} liter`} />
      </div>
      <Tip>Hasil satu kali isi bisa naik turun karena tinggi isian tangki tidak selalu sama. Rata-ratanya lebih bisa dipegang.</Tip>
    </>
  );
}
function CostInfo({ st }) {
  if (!st.segs.length) return <Tip>Biaya per km keluar setelah dua kali isi penuh dengan km terisi.</Tip>;
  return (
    <>
      <Big v={Math.round(st.rpKm)} sub="per km, bensin saja" />
      <div className="info-list">{[10, 50, 100, 500].map((k) => <Row key={k} k={`Perjalanan ${k} km`} v={<Money v={Math.round(k * st.rpKm)} />} sub={`sekitar ${dec(k / st.kmL)} liter`} />)}</div>
      <Tip>Belum termasuk servis, ban, parkir, dan tol.</Tip>
    </>
  );
}
function MonthInfo({ rows }) {
  const sum = (k) => rows.reduce((s, r) => s + n(r.f[k]), 0);
  return (
    <>
      <Big v={sum('total')} sub="untuk bensin, 30 hari terakhir" />
      <div className="info-list">
        <Row k="Berapa kali isi" v={rows.length + ' kali'} />
        <Row k="Total liter" v={dec(sum('liters'), 2) + ' L'} />
        {sum('liters') > 0 && <Row k="Harga rata-rata" v={<Money v={Math.round(sum('total') / sum('liters'))} />} sub="per liter" />}
      </div>
    </>
  );
}

function VehicleSheet({ v, onDone }) {
  const { state, upsert, dispatch } = useStore();
  const nav = useNav();
  const [f, setF] = useState(v || { id: uid(), name: '', kind: 'motor' });
  const count = (state.fuel || []).filter((x) => x.vehicleId === f.id).length;
  const save = () => {
    if (!f.name.trim()) return toast('Isi nama kendaraannya');
    upsert('vehicles', { ...f, name: f.name.trim().slice(0, 30) });
    nav.close();
    onDone?.(f.id);
  };
  const del = () => {
    dispatch({ type: 'set', patch: { vehicles: state.vehicles.filter((x) => x.id !== v.id), fuel: (state.fuel || []).filter((x) => x.vehicleId !== v.id) } });
    nav.close();
    toast('Dihapus');
  };
  return (
    <div className="pad">
      <SheetHeader title={v ? 'Ubah kendaraan' : 'Kendaraan baru'} />
      <Segmented value={f.kind} onChange={(kind) => setF({ ...f, kind })} options={[['motor', 'Motor'], ['mobil', 'Mobil']]} />
      <Field label="Nama"><input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Vario, Avanza…" /></Field>
      <button className="btn primary wide big mt12" onClick={save}><Check size={18} /> Simpan</button>
      {v && <button className="btn ghost wide mt8" onClick={() => nav.sheet(() => <Confirm title={`Hapus ${v.name}?`} body={count ? `${count} catatan isi bensinnya ikut terhapus. Transaksi pengeluarannya tetap ada.` : 'Belum ada catatan bensin untuk kendaraan ini.'} yes="Hapus" danger onYes={del} />)}><Trash2 size={16} /> Hapus kendaraan</button>}
    </div>
  );
}

const numTxt = (v) => (v ? String(v).replace('.', ',') : '');

// only known fields from a receipt reader
function pickFuel(x) {
  if (!x) return {};
  const out = {};
  for (const k of ['liters', 'price', 'total', 'odo']) if (n(x[k]) > 0) out[k] = n(x[k]);
  for (const k of ['product', 'station', 'date']) if (x[k]) out[k] = String(x[k]).slice(0, 30);
  return out;
}

export function FuelEditor({ fill, seed, vehicleId }) {
  const { state, dispatch } = useStore();
  const nav = useNav();
  const vehicles = state.vehicles || [];
  const accounts = state.accounts.filter((a) => !a.archived);
  const fuel = state.fuel || [];
  const linked = fill?.txnId && state.txns.find((t) => t.id === fill.txnId);
  const start = vehicles.find((x) => x.id === (fill?.vehicleId || vehicleId || localStorage.getItem(LAST))) || vehicles[0];
  const [f, setF] = useState(() => fill || { id: uid(), vehicleId: start?.id || '', date: todayStr(), liters: 0, price: 0, total: 0, odo: 0, full: true, missed: false, product: sortFills(fuel.filter((x) => x.vehicleId === start?.id)).at(-1)?.product || '', station: '', createdAt: Date.now(), ...pickFuel(seed) });
  const [litersTxt, setLitersTxt] = useState(numTxt(f.liters));
  const [order, setOrder] = useState(() => (f.liters && f.price ? ['total', 'price', 'liters'] : []));
  const [newV, setNewV] = useState({ name: '', kind: 'motor' });
  const [record, setRecord] = useState(fill ? !!linked : true);
  const [accountId, setAccountId] = useState(linked?.accountId || seed?.accountId || localStorage.getItem('celengan.lastAcc') || accounts[0]?.id);
  const [busy, setBusy] = useState('');
  const file = useRef(null);
  const set = (patch) => setF((x) => ({ ...x, ...patch }));
  const others = fuel.filter((x) => x.vehicleId === f.vehicleId && x.id !== f.id);
  const before = fuelStats(others.filter((x) => x.date <= f.date));
  const here = fuelStats([...others, f]).rows.find((r) => r.f.id === f.id);

  const num = (k, v) => {
    const o = [...order.filter((x) => x !== k), k];
    setOrder(o);
    const r = solveFuel({ ...f, [k]: v }, o);
    if (k !== 'liters' && r.liters !== f.liters) setLitersTxt(numTxt(r.liters));
    setF(r);
  };
  const onFile = async (e) => {
    const img = e.target.files?.[0];
    e.target.value = '';
    if (!img) return;
    setBusy('Menyiapkan…');
    try {
      const out = await readReceiptFile(img, state, setBusy);
      const got = pickFuel(out.fuel);
      if (!got.liters) { toast('Liter dan harga tidak terbaca. Isi manual dulu ya.'); return; }
      const ok = out.date && out.date <= todayStr();
      setF((x) => ({ ...x, ...got, date: ok ? out.date : x.date }));
      setLitersTxt(numTxt(got.liters));
      setOrder(['total', 'price', 'liters']);
      if (accounts.some((a) => a.id === out.account_id)) setAccountId(out.account_id);
      toast('Struk terbaca. Tinggal isi km.');
    } catch (err) {
      toast('Struk tidak terbaca: ' + (err?.message || err));
    } finally { setBusy(''); }
  };
  const save = () => {
    if (!vehicles.length && !newV.name.trim()) return toast('Isi nama kendaraannya');
    if (!n(f.liters) || !n(f.total)) return toast('Isi liter dan total bayarnya');
    if (record && !accountId) return toast('Pilih rekening atau kartunya');
    const patch = {};
    let vid = f.vehicleId;
    if (!vehicles.length) { vid = uid(); patch.vehicles = [{ id: vid, name: newV.name.trim().slice(0, 30), kind: newV.kind }]; }
    const cats = state.categories.filter((c) => c.type === 'expense');
    const txnId = record ? linked?.id || uid() : undefined;
    const item = { ...f, vehicleId: vid, odo: Math.round(n(f.odo)), total: Math.round(n(f.total)), txnId };
    patch.fuel = fuel.some((x) => x.id === f.id) ? fuel.map((x) => (x.id === f.id ? item : x)) : [...fuel, item];
    if (record) {
      const base = linked || { id: txnId, type: 'expense', categoryId: cats.some((c) => c.id === 'transport') ? 'transport' : cats[0]?.id, createdAt: Date.now(), auto: 'fuel', note: [f.product || 'Bensin', f.station].filter(Boolean).join(' · ') };
      const t = { ...base, amount: item.total, accountId, date: f.date };
      patch.txns = linked ? state.txns.map((x) => (x.id === t.id ? t : x)) : [...state.txns, t];
      localStorage.setItem('celengan.lastAcc', accountId);
    } else if (linked) patch.txns = state.txns.filter((x) => x.id !== linked.id);
    dispatch({ type: 'set', patch });
    localStorage.setItem(LAST, vid);
    nav.close();
    toast(here?.seg ? `Tersimpan: ${dec(here.seg.kmL)} km/L` : 'Tersimpan');
  };
  const del = () => {
    dispatch({ type: 'set', patch: { fuel: fuel.filter((x) => x.id !== f.id), ...(linked ? { txns: state.txns.filter((x) => x.id !== linked.id) } : {}) } });
    nav.close();
    toast('Dihapus');
  };
  return (
    <div className="pad">
      <SheetHeader title={fill ? 'Ubah isi bensin' : 'Isi bensin'} />
      <input ref={file} type="file" accept="image/*" hidden onChange={onFile} />
      {!fill && <button className="btn ghost wide" onClick={() => file.current?.click()} disabled={!!busy}><ScanLine size={17} /> <span role="status">{busy || 'Scan struk SPBU'}</span></button>}
      {vehicles.length ? (
        <>
          <div className="field-label mt12">Kendaraan</div>
          <div className="chips">{vehicles.map((x) => <button key={x.id} className={'chip' + (x.id === f.vehicleId ? ' on' : '')} onClick={() => set({ vehicleId: x.id })}>{ICON[x.kind] || '🚗'} {x.name}</button>)}</div>
        </>
      ) : (
        <>
          <Field label="Kendaraan"><input value={newV.name} onChange={(e) => setNewV({ ...newV, name: e.target.value })} placeholder="Vario, Avanza…" /></Field>
          <Segmented small value={newV.kind} onChange={(kind) => setNewV({ ...newV, kind })} options={[['motor', 'Motor'], ['mobil', 'Mobil']]} />
        </>
      )}
      <div className="form-grid">
        <div className="half"><Field label="Liter"><input inputMode="decimal" value={litersTxt} onChange={(e) => { const t = e.target.value.replace(/[^\d.,]/g, ''); setLitersTxt(t); num('liters', parseDec(t)); }} placeholder="3,5" /></Field></div>
        <div className="half"><Field label="Harga per liter"><MoneyInput value={f.price} onChange={(v) => num('price', v)} /></Field></div>
      </div>
      <Field label="Total bayar" hint="Isi dua dari tiga, yang ketiga dihitung sendiri."><MoneyInput value={f.total} onChange={(v) => num('total', v)} /></Field>
      <Field label="Km di odometer" hint={before.lastOdo ? `Terakhir dicatat: ${dec(before.lastOdo, 0)} km` : 'Angka total km di speedometer, bukan trip meter.'}><input inputMode="numeric" value={f.odo ? n(f.odo).toLocaleString('id-ID') : ''} onChange={(e) => set({ odo: Number(e.target.value.replace(/\D/g, '').slice(0, 7)) })} placeholder={before.lastOdo ? dec(before.lastOdo, 0) : '12.500'} /></Field>
      <label className="toggle-row mt12"><span>Diisi sampai penuh<br /><small className="muted">km per liter dihitung dari penuh ke penuh</small></span><input type="checkbox" checked={!!f.full} onChange={(e) => set({ full: e.target.checked })} /></label>
      {others.length > 0 && <label className="toggle-row mt12"><span>Ada pengisian yang lupa dicatat<br /><small className="muted">Nyalakan supaya hasilnya tidak terlalu irit</small></span><input type="checkbox" checked={!!f.missed} onChange={(e) => set({ missed: e.target.checked })} /></label>}
      <div className="card hero fuel-out" role="status" aria-live="polite">
        {here?.seg ? (
          <>
            <div className="label">Hasil sejak penuh terakhir</div>
            <span className="big"><KmL v={here.seg.kmL} /></span>
            <small className="muted block">{fmt(Math.round(here.seg.rpKm))} per km · {dec(here.seg.km, 0)} km dengan {dec(here.seg.liters, 2)} L</small>
          </>
        ) : <><div className="label">Hasil</div><small className="muted block">{n(f.liters) ? here?.why : 'Isi liter dan km dulu'}</small></>}
      </div>
      <div className="form-grid">
        <div className="half"><Field label="Tanggal"><input type="date" value={f.date} max={todayStr()} onChange={(e) => e.target.value && set({ date: e.target.value })} /></Field></div>
        <div className="half"><Field label="Jenis BBM"><input list="fuel-products" value={f.product} onChange={(e) => set({ product: e.target.value })} placeholder="Pertalite" /></Field></div>
      </div>
      <datalist id="fuel-products">{PRODUCTS.map((p) => <option key={p} value={p} />)}</datalist>
      <label className="toggle-row mt12"><span>Catat sebagai pengeluaran<br /><small className="muted">{linked && !record ? 'Transaksi yang sudah ada akan dihapus' : 'Masuk ke kategori transportasi'}</small></span><input type="checkbox" checked={record} onChange={(e) => setRecord(e.target.checked)} /></label>
      {record && <Field label="Dibayar dari"><select value={accountId || ''} onChange={(e) => setAccountId(e.target.value)}>{accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></Field>}
      <button className="btn primary wide big mt12" onClick={save}><Check size={18} /> Simpan</button>
      {fill && <button className="btn ghost wide mt8" onClick={() => nav.sheet(() => <Confirm title="Hapus catatan ini?" body={linked ? 'Transaksi pengeluarannya ikut terhapus.' : 'Hitungan km per liter akan disesuaikan.'} yes="Hapus" danger onYes={del} />)}><Trash2 size={16} /> Hapus</button>}
    </div>
  );
}
