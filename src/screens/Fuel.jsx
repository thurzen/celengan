// Catatan bensin: one photo of the receipt fills everything; km per liter and rupiah per km per vehicle
// (full tank to full tank).
import { useEffect, useMemo, useRef, useState } from 'react';
import { Plus, Camera, Images, Check, Trash2, Pencil, Gauge, ChevronRight } from 'lucide-react';
import { useStore } from '../store.jsx';
import { useNav, PageHeader, SheetHeader, Field, MoneyInput, Segmented, Confirm, toast, Money } from '../ui.jsx';
import { fmt, fmtDate, todayStr, uid, diffDays, parseD } from '../lib.js';
import { useInfo, Row, Tip, Big } from '../details.jsx';
import { fuelStats, sortFills, solveFuel, parseDec, completeFuel, odoFrom, FUELS, ronOf } from '../fuel.js';
import { MODELS, brandsOf, BODIES, VEHICLE_COLORS, bodyOf, VehicleArt } from '../vehicles.jsx';
import { readReceiptFile } from './Split.jsx';
import { shrink, scanModeOf, getAiKey } from '../receipt.jsx';
import { ScanFlow, Reading, WhenGone } from '../scanner.jsx';

const n = (v) => Number(v) || 0;
const dec = (v, d = 1) => n(v).toLocaleString('id-ID', { minimumFractionDigits: 0, maximumFractionDigits: d });
const KmL = ({ v }) => <>{dec(v)}<span className="fuel-unit">km/L</span></>;
const LAST = 'celengan.lastVehicle';
const fullName = (v) => [v.brand === 'Lainnya' ? '' : v.brand, v.model].filter(Boolean).join(' ');

// camera or gallery → callback with the photo
function usePhoto(onPhoto) {
  const ref = useRef(null);
  const open = (camera) => { const el = ref.current; if (!el) return; if (camera) el.setAttribute('capture', 'environment'); else el.removeAttribute('capture'); el.click(); };
  const el = <input ref={ref} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onPhoto(f); }} />;
  return [open, el];
}

export function FuelHome() {
  const { state } = useStore();
  const nav = useNav();
  const info = useInfo();
  const vehicles = state.vehicles || [];
  const [pick, setPick] = useState(localStorage.getItem(LAST));
  const v = vehicles.find((x) => x.id === pick) || vehicles[0];
  const st = useMemo(() => fuelStats((state.fuel || []).filter((f) => f.vehicleId === v?.id)), [state.fuel, v?.id]);
  const month = st.rows.filter(({ f }) => diffDays(parseD(f.date), new Date()) < 30);
  const choose = (id) => { setPick(id); localStorage.setItem(LAST, id); };
  const edit = (props) => nav.sheet(() => <FuelEditor vehicleId={v?.id} {...props} />, { tall: true });
  const scan = (file) => nav.page(() => <FuelScan vehicleId={v?.id} file={file} />);
  const [gallery, input] = usePhoto(scan);
  const photo = (camera) => (camera ? scan() : gallery(false));
  const addVehicle = () => nav.sheet(() => <VehicleSheet onDone={choose} />, { tall: true });
  const avg = st.kmL;
  return (
    <div className="screen">
      {input}
      <PageHeader title="Catatan bensin" right={<button className="icon-btn" onClick={addVehicle} aria-label="Tambah kendaraan"><Plus size={20} /></button>} />
      {!v ? (
        <>
          <div className="card fuel-hello">
            <div className="fuel-pair" aria-hidden="true"><VehicleArt v={{ kind: 'motor', body: 'matic', color: '#e0574f' }} /><VehicleArt v={{ kind: 'mobil', body: 'mpv', color: '#4a86d8' }} /></div>
            <b className="mid">Kendaraanmu apa?</b>
            <p className="muted small">Pilih sekali saja. Sesudah itu cukup foto struk SPBU: BBM, RON, liter, dan harganya terbaca sendiri.</p>
            <button className="btn primary wide big" onClick={addVehicle}>Pilih motor atau mobil</button>
          </div>
        </>
      ) : (
        <>
          <div className="veh-row" role="group" aria-label="Kendaraan">
            {vehicles.map((x) => (
              <button key={x.id} className={'veh-card' + (x.id === v.id ? ' on' : '')} style={{ '--vc': x.color || '#8d95a3' }} aria-pressed={x.id === v.id} onClick={() => choose(x.id)}>
                <VehicleArt v={x} />
                <b className="ellipsis">{x.name}</b>
                <small className="muted ellipsis">{fullName(x) && fullName(x) !== x.name ? fullName(x) : BODIES[x.kind === 'mobil' ? 'mobil' : 'motor'].find((b) => b[0] === bodyOf(x))?.[1]}</small>
              </button>
            ))}
          </div>
          <div className="row gap8">
            <button className="btn primary big grow" onClick={() => photo(true)}><Camera size={19} /> Foto struk</button>
            <button className="btn big ghost" onClick={() => photo(false)} aria-label="Pilih struk dari galeri"><Images size={19} /></button>
            <button className="btn big ghost" onClick={() => edit({})}>Manual</button>
          </div>
          <button className="card hero tap" onClick={() => info('Konsumsi ' + v.name, <FuelInfo st={st} />)}>
            <div className="label">Rata-rata konsumsi</div>
            <span className="big">{st.segs.length ? <KmL v={avg} /> : 'Belum ada'}</span>
            <small className="muted block">{st.segs.length ? `dari ${dec(st.km, 0)} km dan ${dec(st.liters)} liter, dihitung penuh ke penuh` : 'Keluar setelah dua kali isi penuh dengan km terisi'}</small>
          </button>
          <div className="fuel-grid">
            <button className="card tap" onClick={() => info('Biaya per km', <CostInfo st={st} />)}><small className="muted">Biaya per km</small><b className="mid">{st.segs.length ? <Money v={Math.round(st.rpKm)} /> : 'Belum ada'}</b></button>
            <button className="card tap" onClick={() => info('30 hari terakhir', <MonthInfo rows={month} />)}><small className="muted">30 hari terakhir</small><b className="mid"><Money v={month.reduce((s, r) => s + n(r.f.total), 0)} /></b></button>
          </div>
          <div className="row between"><div className="section-title">Riwayat isi</div><button className="btn sm ghost" onClick={() => nav.sheet(() => <VehicleSheet v={v} />, { tall: true })}><Pencil size={14} /> Kendaraan</button></div>
          {!st.rows.length ? <p className="muted center small">Belum ada pengisian untuk {v.name}. Foto struk pertama jadi titik awal.</p> : (
            <div className="fuel-list">
              {[...st.rows].reverse().map(({ f, seg, why }) => (
                <button key={f.id} className="fuel-row" onClick={() => edit({ fill: f })}>
                  <div className="grow">
                    <b>{f.product || 'Bensin'}{(f.ron || ronOf(f.product)) && <span className="ron">{f.ron || ronOf(f.product)}</span>}</b>
                    <small className="muted">{fmtDate(f.date)} · {dec(f.liters, 2)} L × {fmt(f.price)}{n(f.odo) ? ` · km ${dec(f.odo, 0)}` : ''}</small>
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

function FuelScan({ vehicleId, file }) {
  const { state } = useStore();
  const nav = useNav();
  useEffect(() => { if (scanModeOf(state.settings) === 'ocr') import('../ocr.js').then((m) => m.warm()); }, []);
  return (
    <ScanFlow title="Struk bensin" file={file} read={(img, say) => readReceiptFile(img, state, say)} good={(r) => !!(r.fuel && (r.fuel.liters || r.fuel.total || r.fuel.product))} badHint="Struk SPBU belum terbaca. Coba lebih dekat, lurus, dan terang."
      onDone={(out, url, { again }) => nav.sheet(() => <WhenGone fn={again}><FuelEditor vehicleId={vehicleId} scanned={{ out, url }} done={() => nav.back(2)} /></WhenGone>, { tall: true })} />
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

// ---------- vehicle: kind → brand → model, with a live drawing ----------
function VehicleSheet({ v, onDone }) {
  const { state, upsert, dispatch } = useStore();
  const nav = useNav();
  const [f, setF] = useState(v || { id: uid(), kind: 'motor', brand: '', model: '', body: 'matic', color: '#e0574f', name: '' });
  const [named, setNamed] = useState(!!v);
  const set = (p) => setF((x) => ({ ...x, ...p }));
  const kind = f.kind === 'mobil' ? 'mobil' : 'motor';
  const models = MODELS.filter((m) => m.kind === kind && m.brand === f.brand);
  const auto = (p) => setF((x) => { const y = { ...x, ...p }; return { ...y, name: named ? y.name : y.model || y.brand || '' }; });
  const count = (state.fuel || []).filter((x) => x.vehicleId === f.id).length;
  const save = () => {
    const name = (f.name || fullName(f) || (kind === 'motor' ? 'Motor' : 'Mobil')).trim().slice(0, 30);
    upsert('vehicles', { ...f, kind, body: bodyOf(f), name });
    localStorage.setItem(LAST, f.id);
    nav.close();
    onDone?.(f.id);
    if (!v) toast(name + ' ditambahkan');
  };
  const del = () => {
    dispatch({ type: 'set', patch: { vehicles: state.vehicles.filter((x) => x.id !== v.id), fuel: (state.fuel || []).filter((x) => x.vehicleId !== v.id) } });
    nav.close();
    toast('Dihapus');
  };
  return (
    <div className="pad">
      <SheetHeader title={v ? 'Ubah kendaraan' : 'Kendaraan baru'} />
      <div className="veh-stage" style={{ '--vc': f.color }}>
        <VehicleArt key={kind + bodyOf(f)} v={f} className="veh-in" />
        <b>{fullName(f) || (kind === 'motor' ? 'Motor' : 'Mobil')}</b>
      </div>
      <Segmented value={kind} onChange={(k) => auto({ kind: k, brand: '', model: '', body: k === 'mobil' ? 'mpv' : 'matic' })} options={[['motor', 'Motor'], ['mobil', 'Mobil']]} />
      <div className="field-label mt12">Merk</div>
      <div className="chips">
        {brandsOf(kind).map((b) => <button key={b} className={'chip' + (f.brand === b ? ' on' : '')} onClick={() => auto({ brand: b, model: '' })}>{b}</button>)}
        <button className={'chip' + (f.brand && !brandsOf(kind).includes(f.brand) ? ' on' : '')} onClick={() => auto({ brand: 'Lainnya', model: '' })}>Lainnya</button>
      </div>
      {f.brand && (
        <>
          {models.length > 0 && (
            <>
              <div className="field-label mt12">Tipe</div>
              <div className="chips veh-models">{models.map((m) => <button key={m.model} className={'chip sm' + (f.model === m.model ? ' on' : '')} onClick={() => auto({ model: m.model, body: m.body })}>{m.model}</button>)}</div>
            </>
          )}
          <Field label={models.length ? 'Tidak ada di daftar? Tulis tipenya' : 'Merk dan tipe'}><input value={models.some((m) => m.model === f.model) ? '' : f.model} onChange={(e) => auto({ model: e.target.value.slice(0, 30) })} placeholder={kind === 'motor' ? 'Beat 2019' : 'Avanza 2021'} /></Field>
        </>
      )}
      <div className="field-label mt12">Bentuk</div>
      <div className="veh-bodies">
        {BODIES[kind].map(([id, l]) => <button key={id} className={bodyOf(f) === id ? 'on' : ''} aria-pressed={bodyOf(f) === id} onClick={() => set({ body: id })}><VehicleArt v={{ ...f, body: id, brand: '', model: '', name: l }} /><small>{l}</small></button>)}
      </div>
      <div className="field-label mt12">Warna</div>
      <div className="row veh-colors">{VEHICLE_COLORS.map((c, i) => <button key={c} style={{ background: c }} className={f.color === c ? 'on' : ''} aria-label={'Warna ' + (i + 1)} aria-pressed={f.color === c} onClick={() => set({ color: c })} />)}</div>
      <Field label="Nama panggilan (opsional)"><input value={f.name} onChange={(e) => { setNamed(true); set({ name: e.target.value }); }} placeholder="Motor kantor" /></Field>
      <button className="btn primary wide big mt12" onClick={save}><Check size={18} /> Simpan</button>
      {v && <button className="btn ghost wide mt8" onClick={() => nav.sheet(() => <Confirm title={`Hapus ${v.name}?`} body={count ? `${count} catatan isi bensinnya ikut terhapus. Transaksi pengeluarannya tetap ada.` : 'Belum ada catatan bensin untuk kendaraan ini.'} yes="Hapus" danger onYes={del} />)}><Trash2 size={16} /> Hapus kendaraan</button>}
    </div>
  );
}

const numTxt = (v) => (v ? String(v).replace('.', ',') : '');
function pickFuel(x) {
  if (!x) return {};
  const out = {};
  for (const k of ['liters', 'price', 'total', 'odo']) if (n(x[k]) > 0) out[k] = n(x[k]);
  for (const k of ['product', 'ron', 'station', 'date']) if (x[k]) out[k] = String(x[k]).slice(0, 30);
  return out;
}

// ---------- one fill: photo → ticket → km → save ----------
export function FuelEditor({ fill, seed, vehicleId, photo, scanned, done }) {
  const { state, dispatch } = useStore();
  const nav = useNav();
  const vehicles = state.vehicles || [];
  const accounts = state.accounts.filter((a) => !a.archived);
  const fuel = state.fuel || [];
  const linked = fill?.txnId && state.txns.find((t) => t.id === fill.txnId);
  const start = vehicles.find((x) => x.id === (fill?.vehicleId || vehicleId || localStorage.getItem(LAST))) || vehicles[0];
  const lastFill = sortFills(fuel.filter((x) => x.vehicleId === start?.id)).at(-1);
  const [f, setF] = useState(() => fill || { id: uid(), vehicleId: start?.id || '', date: todayStr(), liters: 0, price: 0, total: 0, odo: 0, full: true, missed: false, product: photo || seed || scanned ? '' : lastFill?.product || '', station: '', createdAt: Date.now(), ...pickFuel(seed) });
  const [litersTxt, setLitersTxt] = useState(numTxt(f.liters));
  const [order, setOrder] = useState(() => (f.liters && f.price ? ['total', 'price', 'liters'] : []));
  const [manual, setManual] = useState(!photo && !scanned && !(f.liters && f.total && !fill));
  const [more, setMore] = useState(!!fill);
  const [record, setRecord] = useState(fill ? !!linked : true);
  const [accountId, setAccountId] = useState(linked?.accountId || seed?.accountId || localStorage.getItem('celengan.lastAcc') || accounts[0]?.id);
  const [shot, setShot] = useState('');
  const [busy, setBusy] = useState('');
  const [note, setNote] = useState('');
  const lastPhoto = useRef(null);
  const set = (patch) => setF((x) => ({ ...x, ...patch }));
  const others = fuel.filter((x) => x.vehicleId === f.vehicleId && x.id !== f.id);
  const before = fuelStats(others.filter((x) => x.date <= f.date));
  const here = fuelStats([...others, f]).rows.find((r) => r.f.id === f.id);
  const mode = scanModeOf(state.settings);

  const num = (k, v) => {
    const o = [...order.filter((x) => x !== k), k];
    setOrder(o);
    const r = solveFuel({ ...f, [k]: v }, o);
    if (k !== 'liters' && r.liters !== f.liters) setLitersTxt(numTxt(r.liters));
    setF(r);
  };

  const readPhoto = async (img, useMode, ready) => {
    lastPhoto.current = img;
    if (!ready) setBusy('Menyiapkan foto…');
    setNote('');
    setShot((u) => { if (u?.startsWith('blob:')) URL.revokeObjectURL(u); return typeof img === 'string' ? img : URL.createObjectURL(img); });
    try {
      const st = useMode ? { ...state, settings: { ...state.settings, scanMode: useMode } } : state;
      const out = ready || await readReceiptFile(img, st, setBusy);
      const got = completeFuel(pickFuel({ ...out.fuel, ron: out.fuel?.ron || ronOf(out.fuel?.product) }), fuel);
      const ok = out.date && out.date <= todayStr() && diffDays(parseD(out.date), new Date()) < 400;
      setF((x) => ({ ...x, ...got, priceFrom: undefined, date: ok ? out.date : x.date }));
      setLitersTxt(numTxt(got.liters));
      setOrder(['total', 'price', 'liters']);
      if (accounts.some((a) => a.id === out.account_id)) setAccountId(out.account_id);
      const done = got.liters && got.price && got.total;
      setManual(!done);
      setNote(!done ? (got.total || got.price || got.product ? 'Sebagian angkanya pudar. Lengkapi yang kosong, atau foto ulang lebih dekat dan terang.' : 'Struknya belum terbaca. Foto ulang lebih dekat, lurus, dan terang, atau isi manual.')
        : got.priceFrom ? `Harga per liter tidak terbaca, dipakai harga ${got.product} tanggal ${fmtDate(got.priceFrom)}. Cek lagi ya.`
        : out.fuel?.checked === false ? 'Salah satu angkanya dihitung dari dua yang lain. Cek lagi ya.' : '');
      navigator.vibrate?.([10, 40, 10]);
    } catch (err) {
      setManual(true);
      setNote('Struk tidak terbaca: ' + (err?.message || err));
    } finally { setBusy(''); }
  };
  useEffect(() => { if (scanned) readPhoto(scanned.url, null, scanned.out); else if (photo) readPhoto(photo); }, []);
  const [pickPhoto, photoInput] = usePhoto((img) => readPhoto(img));
  const openPhoto = (camera) => (camera && scanned ? nav.close() : pickPhoto(camera)); // back to the scanner underneath

  const [odoBusy, setOdoBusy] = useState(false);
  const readOdo = async (img) => {
    setOdoBusy(true);
    try {
      const url = await shrink(img, 1400);
      const text = mode === 'google' ? await (await import('../sheets.jsx')).googleOcr(state, url) : await (await import('../ocr.js')).ocrText(url);
      const km = odoFrom(text, before.lastOdo);
      if (km) { set({ odo: km }); toast(`Terbaca ${dec(km, 0)} km. Cocokkan dulu ya.`); } else toast('Angka km belum terbaca. Ketik saja ya.');
    } catch { toast('Angka km belum terbaca. Ketik saja ya.'); }
    setOdoBusy(false);
  };
  const [openOdo, odoInput] = usePhoto(readOdo);

  const save = () => {
    if (!n(f.liters) || !n(f.total)) { setManual(true); return toast('Isi liter dan total bayarnya'); }
    if (record && !accountId) { setMore(true); return toast('Pilih rekening atau kartunya'); }
    const patch = {};
    let vid = f.vehicleId;
    if (!vehicles.length) { vid = uid(); patch.vehicles = [{ id: vid, name: 'Kendaraanku', kind: 'motor', body: 'matic', color: '#e0574f' }]; }
    const cats = state.categories.filter((c) => c.type === 'expense');
    const txnId = record ? linked?.id || uid() : undefined;
    const item = { ...f, vehicleId: vid, ron: ronOf(f.product) || f.ron || '', odo: Math.round(n(f.odo)), total: Math.round(n(f.total)), txnId };
    patch.fuel = fuel.some((x) => x.id === f.id) ? fuel.map((x) => (x.id === f.id ? item : x)) : [...fuel, item];
    if (record) {
      const base = linked || { id: txnId, type: 'expense', categoryId: cats.some((c) => c.id === 'transport') ? 'transport' : cats[0]?.id, createdAt: Date.now(), auto: 'fuel', note: [f.product || 'Bensin', f.station].filter(Boolean).join(' · ') };
      const t = { ...base, amount: item.total, accountId, date: f.date };
      patch.txns = linked ? state.txns.map((x) => (x.id === t.id ? t : x)) : [...state.txns, t];
      localStorage.setItem('celengan.lastAcc', accountId);
    } else if (linked) patch.txns = state.txns.filter((x) => x.id !== linked.id);
    dispatch({ type: 'set', patch });
    localStorage.setItem(LAST, vid);
    (done || nav.close)();
    toast(here?.seg ? `Tersimpan: ${dec(here.seg.kmL)} km/L` : 'Tersimpan');
  };
  const del = () => {
    dispatch({ type: 'set', patch: { fuel: fuel.filter((x) => x.id !== f.id), ...(linked ? { txns: state.txns.filter((x) => x.id !== linked.id) } : {}) } });
    nav.close();
    toast('Dihapus');
  };
  const ron = ronOf(f.product) || f.ron;
  const acc = accounts.find((a) => a.id === accountId);

  return (
    <div className="pad fuel-ed">
      <SheetHeader title={fill ? 'Ubah isi bensin' : 'Isi bensin'} />
      {photoInput}{odoInput}
      {busy ? (
        <Reading src={shot} label={busy} />
      ) : (
        <>
          {!manual && (
            <div className="fuel-ticket">
              <div className="row between gap8">
                <div className="grow"><small>{f.station || 'SPBU'} · {fmtDate(f.date)}</small><b className="fuel-name">{f.product || 'Bensin'}{ron && <span className="ron">{ron}</span>}</b></div>
                {shot && <img src={shot} alt="Foto struk" className="fuel-thumb" />}
              </div>
              <div className="fuel-ticket-num">
                <div><small>Liter</small><b>{dec(f.liters, 2)}</b></div>
                <div><small>Harga per liter</small><b>{fmt(f.price)}</b></div>
                <div><small>Total</small><b>{fmt(f.total)}</b></div>
              </div>
            </div>
          )}
          {note && <p className="warn-text small" role="alert">{note}</p>}
          {!fill && (manual || note) && (
            <div className="row gap8 fuel-again">
              <button className="btn ghost grow" onClick={() => openPhoto(true)}><Camera size={17} /> {shot ? 'Foto ulang' : 'Foto struk'}</button>
              <button className="btn ghost" onClick={() => openPhoto(false)} aria-label="Pilih struk dari galeri"><Images size={17} /></button>
              {shot && note && mode !== 'ai' && getAiKey() && <button className="btn ghost" onClick={() => readPhoto(lastPhoto.current, 'ai')}>Baca dengan AI</button>}
              {shot && note && mode === 'ocr' && !getAiKey() && state.settings.sheets?.sheetUrl && <button className="btn ghost" onClick={() => readPhoto(lastPhoto.current, 'google')}>Baca dengan Google</button>}
            </div>
          )}
          {manual && (
            <>
              <div className="field-label mt12">BBM</div>
              <div className="chips fuel-kinds">{FUELS.map((p) => <button key={p.name} className={'chip' + (p.name === f.product ? ' on' : '')} onClick={() => set({ product: p.name, ron: p.ron, station: f.station || p.brand })}>{p.name}<small>{p.ron}</small></button>)}</div>
              <div className="form-grid">
                <div className="half"><Field label="Liter"><input inputMode="decimal" value={litersTxt} onChange={(e) => { const t = e.target.value.replace(/[^\d.,]/g, ''); setLitersTxt(t); num('liters', parseDec(t)); }} placeholder="3,5" /></Field></div>
                <div className="half"><Field label="Harga per liter"><MoneyInput value={f.price} onChange={(v) => num('price', v)} /></Field></div>
              </div>
              <Field label="Total bayar" hint="Isi dua dari tiga, yang ketiga dihitung sendiri."><MoneyInput value={f.total} onChange={(v) => num('total', v)} /></Field>
            </>
          )}
          {vehicles.length > 1 && (
            <div className="chips mt12">{vehicles.map((x) => <button key={x.id} className={'chip veh-chip' + (x.id === f.vehicleId ? ' on' : '')} onClick={() => set({ vehicleId: x.id })}><VehicleArt v={x} /> {x.name}</button>)}</div>
          )}
          <Field label="Km di odometer" hint={before.lastOdo ? `Terakhir dicatat: ${dec(before.lastOdo, 0)} km` : 'Angka total km di speedometer, bukan trip meter.'}>
            <div className="row gap8">
              <input className="grow" inputMode="numeric" value={f.odo ? n(f.odo).toLocaleString('id-ID') : ''} onChange={(e) => set({ odo: Number(e.target.value.replace(/\D/g, '').slice(0, 7)) })} placeholder={before.lastOdo ? dec(before.lastOdo, 0) : '12.500'} aria-label="Km di odometer" />
              <button type="button" className="btn ghost fuel-odo" disabled={odoBusy} onClick={(e) => { e.preventDefault(); openOdo(true); }}><Gauge size={18} /> {odoBusy ? 'Membaca…' : 'Foto'}</button>
            </div>
          </Field>
          <label className="toggle-row mt12"><span>Diisi sampai penuh<br /><small className="muted">km per liter dihitung dari penuh ke penuh</small></span><input type="checkbox" checked={!!f.full} onChange={(e) => set({ full: e.target.checked })} /></label>
          <div className="card hero fuel-out" role="status" aria-live="polite">
            {here?.seg ? (
              <>
                <div className="label">Hasil sejak penuh terakhir</div>
                <span className="big"><KmL v={here.seg.kmL} /></span>
                <small className="muted block">{fmt(Math.round(here.seg.rpKm))} per km · {dec(here.seg.km, 0)} km dengan {dec(here.seg.liters, 2)} L</small>
              </>
            ) : <><div className="label">Hasil</div><small className="muted block">{n(f.liters) ? (here?.why === 'Km belum diisi' ? 'Isi km supaya konsumsinya bisa dihitung. Boleh menyusul.' : here?.why) : 'Isi liter dan km dulu'}</small></>}
          </div>
          <button className="set-row set-link fuel-more" aria-expanded={more} onClick={() => { setMore(!more); if (!more && !manual) setManual(true); }}>
            <span className="grow"><b>{more ? 'Rincian' : 'Ubah rincian'}</b><small className="muted block">{fmtDate(f.date)} · {record ? 'dicatat ke ' + (acc?.name || 'rekening') : 'tidak masuk pengeluaran'}</small></span>
            <ChevronRight size={17} className={'muted' + (more ? ' turn' : '')} />
          </button>
          {more && (
            <>
              <Field label="Tanggal"><input type="date" value={f.date} max={todayStr()} onChange={(e) => e.target.value && set({ date: e.target.value })} /></Field>
              {others.length > 0 && <label className="toggle-row mt12"><span>Ada pengisian yang lupa dicatat<br /><small className="muted">Nyalakan supaya hasilnya tidak terlalu irit</small></span><input type="checkbox" checked={!!f.missed} onChange={(e) => set({ missed: e.target.checked })} /></label>}
              <label className="toggle-row mt12"><span>Catat sebagai pengeluaran<br /><small className="muted">{linked && !record ? 'Transaksi yang sudah ada akan dihapus' : 'Masuk ke kategori transportasi'}</small></span><input type="checkbox" checked={record} onChange={(e) => setRecord(e.target.checked)} /></label>
              {record && <Field label="Dibayar dari"><select value={accountId || ''} onChange={(e) => setAccountId(e.target.value)}>{accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></Field>}
            </>
          )}
          <button className="btn primary wide big mt12" onClick={save}><Check size={18} /> Simpan</button>
          {fill && <button className="btn ghost wide mt8" onClick={() => nav.sheet(() => <Confirm title="Hapus catatan ini?" body={linked ? 'Transaksi pengeluarannya ikut terhapus.' : 'Hitungan km per liter akan disesuaikan.'} yes="Hapus" danger onYes={del} />)}><Trash2 size={16} /> Hapus</button>}
        </>
      )}
    </div>
  );
}
