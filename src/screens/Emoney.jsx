// E-money wallet: prepaid chip cards (Flazz, e-money Mandiri, BRIZZI, TapCash, JakCard, KMT).
// Kept apart from Celengan's own records: not counted in spending, budgets or net worth.
import { useEffect, useRef, useState } from 'react';
import { Plus, Pencil, Trash2, Car, TrainFront, Bus, ParkingSquare, ArrowDownToLine, CircleDot, ImageUp, Scale, AlertTriangle, Check, Info, Nfc } from 'lucide-react';
import { useStore } from '../store.jsx';
import { useNav, PageHeader, SheetHeader, Field, MoneyInput, Confirm, toast, Empty, Money } from '../ui.jsx';
import { fmt, fmtDate, todayStr, uid, MONTHS_LONG } from '../lib.js';
import { EMONEY } from '../cardart.js';
import { useInfo, Row, Tip, Big } from '../details.jsx';
import { shrink, scanModeOf, getAiKey } from '../receipt.jsx';
import { isNative, Native } from '../native.jsx';

const design = (id) => EMONEY.find((d) => d.id === id) || EMONEY[EMONEY.length - 1];
export const emoneyBalance = (c) => (Number(c.opening) || 0) + (c.entries || []).reduce((s, e) => s + (e.type === 'pay' ? -e.amount : e.amount), 0);
const QUICK = [
  ['Tol', Car, 15000], ['KRL', TrainFront, 5000], ['MRT', TrainFront, 14000], ['Transjakarta', Bus, 3500], ['Parkir', ParkingSquare, 5000],
];
const nowHM = () => { const d = new Date(); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };

function CardFace({ c, balance, compact }) {
  const d = design(c.provider);
  const low = balance < (Number(c.low) || 0);
  return (
    <div className={'cardv photo em-card' + (compact ? ' compact' : '')} style={{ background: d.bg }}>
      <div className="cardv-sheen" />
      {!compact && (
        <div className="cardv-photo-row">
          {low && <span className="due-tag hot"><AlertTriangle size={12} aria-hidden="true" /> Saldo menipis</span>}
          <div className="cardv-photo-bal">{fmt(balance)}</div>
        </div>
      )}
    </div>
  );
}

// ---------- list (inside the Dompet tab) ----------
export function EmoneySection() {
  const { state } = useStore();
  const nav = useNav();
  const cards = state.emoney || [];
  const add = () => nav.sheet(() => <EmoneyEditor />, { tall: true });
  const total = cards.reduce((s, c) => s + emoneyBalance(c), 0);
  if (!cards.length)
    return (
      <>
        <Empty icon="💳" title="Belum ada kartu e-money" body="Simpan Flazz, e-money Mandiri, BRIZZI, TapCash, JakCard atau KMT. Saldonya terpisah dari catatan keuangan Celengan, jadi tidak ikut dihitung di pengeluaran atau kekayaan." action={<button className="btn primary" onClick={add}>Tambah kartu e-money</button>} />
        {isNative ? <button className="btn primary wide" onClick={() => nav.sheet(() => <TapSheet />)}><Nfc size={18} /> Tempel kartu ke HP</button>
          : <Tip>Membaca kartu langsung dengan NFC (tempel kartu ke HP) hanya ada di aplikasi Android (APK). Di versi web, perbarui saldo dari screenshot cek saldo di aplikasi bank.</Tip>}
      </>
    );
  return (
    <>
      <div className="row between">
        <div><div className="label">Total saldo e-money</div><Money v={total} className="mid" /></div>
        <div className="row gap8">
          {isNative && <button className="icon-btn" onClick={() => nav.sheet(() => <TapSheet />)} aria-label="Tempel kartu ke HP"><Nfc size={20} /></button>}
          <button className="icon-btn" onClick={add} aria-label="Tambah kartu e-money"><Plus size={20} /></button>
        </div>
      </div>
      {isNative && <button className="btn primary wide" onClick={() => nav.sheet(() => <TapSheet />)}><Nfc size={18} /> Tempel kartu untuk cek saldo</button>}
      <div className="em-list">
        {cards.map((c) => {
          const b = emoneyBalance(c);
          return (
            <button key={c.id} className="em-item" onClick={() => nav.page(() => <EmoneyDetail id={c.id} />)} aria-label={`${c.name || design(c.provider).name}, saldo ${fmt(b)}`}>
              <CardFace c={c} balance={b} />
              <div className="em-cap"><b>{c.name || design(c.provider).name}</b><small>{c.last4 ? '•••• ' + c.last4 : design(c.provider).bank}</small></div>
            </button>
          );
        })}
      </div>
    </>
  );
}

// ---------- one card ----------
function EmoneyDetail({ id }) {
  const { state, upsert } = useStore();
  const nav = useNav();
  const info = useInfo();
  const c = (state.emoney || []).find((x) => x.id === id);
  const shot = useRef(null);
  if (!c) return <div className="screen"><PageHeader title="Kartu dihapus" /></div>;
  const d = design(c.provider);
  const b = emoneyBalance(c);
  const low = b < (Number(c.low) || 0);
  const entries = [...(c.entries || [])].sort((x, y) => (x.date + (x.time || '') < y.date + (y.time || '') ? 1 : -1));
  const groups = entries.reduce((g, e) => ((g[e.date] ||= []).push(e), g), {});
  const quickAmt = (k, def) => c.quick?.[k] ?? def;
  const log = (preset) => nav.sheet(() => <EntrySheet card={c} preset={preset} />);
  const onShot = async (e) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    nav.sheet(() => <ShotSheet card={c} file={f} />, { tall: true });
  };
  return (
    <div className="screen">
      <PageHeader title={c.name || d.name} sub={[d.bank, c.last4 && '•••• ' + c.last4].filter(Boolean).join(' · ')} right={<button className="icon-btn" onClick={() => nav.sheet(() => <EmoneyEditor card={c} />, { tall: true })} aria-label="Ubah kartu"><Pencil size={18} /></button>} />
      <div className="detail-card"><CardFace c={c} balance={b} /></div>
      <button className="card hero tap" onClick={() => info('Saldo ' + (c.name || d.name), <BalanceSheet c={c} />)}>
        <div className="label">Saldo di kartu <Info size={13} aria-hidden="true" /></div>
        <Money v={b} className={'big ' + (low ? 'neg' : '')} animate />
        <small className={low ? 'neg' : 'muted'}>{low ? `Di bawah batas ${fmt(c.low)}: isi ulang sebelum ke gerbang tol / stasiun` : c.checkedAt ? 'Dicocokkan terakhir ' + fmtDate(c.checkedAt) : 'Cocokkan dengan saldo asli lewat tombol di bawah'}</small>
      </button>
      <div className="label">Catat cepat</div>
      <div className="em-quick">
        {QUICK.map(([k, Icon, def]) => (
          <button key={k} className="em-q" onClick={() => log({ type: 'pay', place: k, amount: quickAmt(k, def) })}>
            <Icon size={20} aria-hidden="true" /><b>{k}</b><small>{fmt(quickAmt(k, def))}</small>
          </button>
        ))}
        <button className="em-q" onClick={() => log({ type: 'pay', place: '', amount: 0 })}><CircleDot size={20} aria-hidden="true" /><b>Lainnya</b><small>bayar</small></button>
        <button className="em-q topup" onClick={() => log({ type: 'topup', place: 'Isi ulang', amount: quickAmt('topup', 100000) })}><ArrowDownToLine size={20} aria-hidden="true" /><b>Isi ulang</b><small>{fmt(quickAmt('topup', 100000))}</small></button>
      </div>
      {isNative && <button className="btn primary wide" onClick={() => nav.sheet(() => <TapSheet card={c} />)}><Nfc size={18} /> Tempel kartu: perbarui saldo & riwayat</button>}
      <div className="row gap8">
        <button className="btn ghost grow" onClick={() => shot.current?.click()}><ImageUp size={17} /> Dari screenshot</button>
        <button className="btn ghost grow" onClick={() => nav.sheet(() => <AdjustSheet card={c} balance={b} />)}><Scale size={17} /> Cocokkan saldo</button>
        <input ref={shot} type="file" accept="image/*" hidden onChange={onShot} />
      </div>
      <small className="muted block">Cek saldo dengan NFC di aplikasi bank (Livin, BCA mobile, BRImo, BNI Mobile), lalu screenshot riwayatnya dan pilih "Dari screenshot".</small>
      <div className="section-title">Riwayat</div>
      {entries.length === 0 ? <p className="muted small">Belum ada catatan. Ketuk Tol, KRL, atau Parkir setiap kali tap kartu.</p> : Object.entries(groups).map(([day, list]) => (
        <div key={day}>
          <div className="em-day">{fmtDate(day, true)}</div>
          <div className="card list">
            {list.map((e) => (
              <button key={e.id} className="cat-row em-row" onClick={() => nav.sheet(() => <EntrySheet card={c} entry={e} />)}>
                <span className={'em-ic ' + e.type}>{e.type === 'topup' ? <ArrowDownToLine size={16} aria-hidden="true" /> : e.type === 'adjust' ? <Scale size={16} aria-hidden="true" /> : <CircleDot size={16} aria-hidden="true" />}</span>
                <div className="grow"><div className="strong">{e.place || (e.type === 'topup' ? 'Isi ulang' : e.type === 'adjust' ? 'Penyesuaian saldo' : 'Pembayaran')}</div><small className="muted">{e.time || ''}{e.note ? ' · ' + e.note : ''}</small></div>
                <b className={e.type === 'pay' ? '' : 'pos'}>{e.type === 'pay' ? '−' : e.amount < 0 ? '−' : '+'}{fmt(Math.abs(e.amount))}</b>
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function BalanceSheet({ c }) {
  const now = new Date();
  const mk = todayStr().slice(0, 7);
  const month = (c.entries || []).filter((e) => e.date.startsWith(mk));
  const spent = month.filter((e) => e.type === 'pay').reduce((s, e) => s + e.amount, 0);
  const topups = month.filter((e) => e.type === 'topup').reduce((s, e) => s + e.amount, 0);
  const byPlace = Object.entries(month.filter((e) => e.type === 'pay').reduce((g, e) => ((g[e.place || 'Lainnya'] = (g[e.place || 'Lainnya'] || 0) + e.amount), g), {})).sort((a, b) => b[1] - a[1]);
  const days = now.getDate();
  const perDay = spent / days;
  const b = emoneyBalance(c);
  return (
    <>
      <Big v={b} sub="saldo menurut catatan" />
      <div className="info-list">
        <Row k={'Terpakai ' + MONTHS_LONG[now.getMonth()]} v={<Money v={spent} />} sub={month.filter((e) => e.type === 'pay').length + ' kali tap'} />
        <Row k="Diisi ulang" v={<Money v={topups} />} tone="pos" />
        <Row k="Rata-rata per hari" v={<Money v={perDay} />} />
        {perDay > 0 && <Row k="Perkiraan cukup untuk" v={Math.floor(b / perDay) + ' hari'} sub="kalau pemakaian tetap seperti bulan ini" />}
      </div>
      {byPlace.length > 0 && <><div className="label mt12">Paling sering dipakai untuk</div><div className="info-list">{byPlace.map(([k, v]) => <Row key={k} k={k} v={<Money v={v} />} />)}</div></>}
      <Tip>Saldo e-money terpisah dari Celengan: tidak dihitung di pengeluaran, anggaran, atau kekayaan bersih.</Tip>
    </>
  );
}

// ---------- add / edit an entry ----------
function EntrySheet({ card, preset, entry }) {
  const { upsert } = useStore();
  const nav = useNav();
  const [e, setE] = useState(entry || { id: uid(), date: todayStr(), time: nowHM(), ...preset });
  const save = () => {
    if (!e.amount) return toast('Isi nominalnya dulu');
    const entries = entry ? card.entries.map((x) => (x.id === e.id ? e : x)) : [...(card.entries || []), e];
    // remember the amount for this quick button next time
    const key = e.type === 'topup' ? 'topup' : e.place;
    const quick = QUICK.some((q) => q[0] === key) || key === 'topup' ? { ...(card.quick || {}), [key]: e.amount } : card.quick;
    upsert('emoney', { id: card.id, entries, quick });
    nav.close();
    toast(e.type === 'topup' ? 'Isi ulang tercatat' : 'Tercatat ' + fmt(e.amount));
  };
  return (
    <div className="pad">
      <SheetHeader title={entry ? 'Ubah catatan' : e.type === 'topup' ? 'Isi ulang' : e.place ? 'Bayar ' + e.place : 'Bayar'} />
      <Field label="Nominal"><MoneyInput value={Math.abs(e.amount || 0)} onChange={(v) => setE((x) => ({ ...x, amount: x.type === 'adjust' && x.amount < 0 ? -v : v }))} /></Field>
      <Field label="Tempat"><input value={e.place || ''} onChange={(ev) => setE((x) => ({ ...x, place: ev.target.value }))} placeholder="Gerbang tol, stasiun, parkir mal…" /></Field>
      <div className="form-grid">
        <div className="half"><Field label="Tanggal"><input type="date" value={e.date} onChange={(ev) => setE((x) => ({ ...x, date: ev.target.value }))} /></Field></div>
        <div className="half"><Field label="Jam"><input type="time" value={e.time || ''} onChange={(ev) => setE((x) => ({ ...x, time: ev.target.value }))} /></Field></div>
      </div>
      <button className="btn primary wide big mt12" onClick={save}><Check size={18} /> Simpan</button>
      {entry && <button className="btn ghost wide mt8" onClick={() => { upsert('emoney', { id: card.id, entries: card.entries.filter((x) => x.id !== entry.id) }); nav.close(); toast('Catatan dihapus'); }}><Trash2 size={16} /> Hapus</button>}
    </div>
  );
}

// set the recorded balance to what the card really holds
function AdjustSheet({ card, balance }) {
  const { upsert } = useStore();
  const nav = useNav();
  const [real, setReal] = useState(balance);
  const diff = real - balance;
  return (
    <div className="pad">
      <SheetHeader title="Cocokkan saldo" />
      <p className="muted small">Masukkan saldo asli dari aplikasi bank atau mesin cek saldo.</p>
      <Field label="Saldo asli di kartu"><MoneyInput value={real} onChange={setReal} /></Field>
      <div className="info-list">
        <Row k="Menurut catatan" v={fmt(balance)} />
        <Row k="Selisih" v={(diff >= 0 ? '+' : '−') + fmt(Math.abs(diff))} tone={diff < 0 ? 'neg' : diff > 0 ? 'pos' : ''} sub={diff < 0 ? 'ada pemakaian yang belum tercatat' : diff > 0 ? 'ada isi ulang yang belum tercatat' : 'sudah cocok'} />
      </div>
      <button className="btn primary wide big mt12" onClick={() => {
        const entries = diff ? [...(card.entries || []), { id: uid(), type: 'adjust', amount: diff, place: 'Penyesuaian saldo', date: todayStr(), time: nowHM() }] : card.entries;
        upsert('emoney', { id: card.id, entries, checkedAt: todayStr() });
        nav.close();
        toast(diff ? 'Saldo disesuaikan' : 'Saldo sudah cocok');
      }}><Check size={18} /> Simpan</button>
    </div>
  );
}

// history screenshot from a bank app's NFC balance check → entries
function ShotSheet({ card, file }) {
  const { state, upsert } = useStore();
  const nav = useNav();
  const [rows, setRows] = useState(null);
  const [msg, setMsg] = useState('Membaca screenshot…');
  const [err, setErr] = useState('');
  useEffect(() => {
    (async () => {
      try {
        const image = await shrink(file, 2000);
        const mode = scanModeOf(state.settings);
        let items, saldo = null;
        if (mode === 'ai') {
          setMsg('Claude sedang membaca riwayat…');
          const { readStatement } = await import('../receipt-ai.js');
          items = (await readStatement(state, image, getAiKey())).items;
        } else {
          let text;
          if (mode === 'google') { const { googleOcr } = await import('../sheets.jsx'); text = await googleOcr(state, image); }
          else { const { ocrText } = await import('../ocr.js'); text = await ocrText(image, (m) => m.status === 'recognizing text' && setMsg('Membaca teks… ' + Math.round((m.progress || 0) * 100) + '%')); }
          const { parseStatementText } = await import('../statement.js');
          items = parseStatementText(text, state).items;
          const m = text.match(/saldo[^\d\n]{0,20}(?:rp\.?\s*)?(\d{1,3}(?:[.,]\d{3})+)/i);
          if (m) saldo = Number(m[1].replace(/[.,]/g, ''));
        }
        const have = new Set((card.entries || []).map((e) => e.date + '|' + e.amount + '|' + e.type));
        const list = items.map((x) => ({ id: uid(), date: x.date, time: '', place: x.description, amount: Math.round(x.amount), type: x.type === 'income' ? 'topup' : 'pay' }));
        setRows(list.map((r) => ({ ...r, dup: have.has(r.date + '|' + r.amount + '|' + r.type), on: !have.has(r.date + '|' + r.amount + '|' + r.type) })));
        if (saldo) setRows((rs) => rs.map((r) => ({ ...r })).concat([{ id: 'saldo', saldo }]));
      } catch (e) { setErr('Screenshot tidak terbaca: ' + (e?.message || e)); }
    })();
  }, []);
  const saldo = rows?.find((r) => r.id === 'saldo')?.saldo;
  const list = (rows || []).filter((r) => r.id !== 'saldo');
  const chosen = list.filter((r) => r.on);
  const save = () => {
    const entries = [...(card.entries || []), ...chosen.map(({ dup, on, ...e }) => e)];
    const patch = { id: card.id, entries };
    if (saldo != null) {
      const diff = saldo - ((Number(card.opening) || 0) + entries.reduce((s, e) => s + (e.type === 'pay' ? -e.amount : e.amount), 0));
      if (diff) patch.entries = [...entries, { id: uid(), type: 'adjust', amount: diff, place: 'Penyesuaian saldo', date: todayStr(), time: nowHM() }];
      patch.checkedAt = todayStr();
    }
    upsert('emoney', patch);
    nav.close();
    toast(`${chosen.length} catatan ditambahkan${saldo != null ? ', saldo dicocokkan' : ''}`);
  };
  return (
    <div className="pad statement">
      <SheetHeader title="Riwayat dari screenshot" />
      {!rows && !err && <p className="center muted small">{msg}</p>}
      {err && <p className="bad-text small center">{err}</p>}
      {rows && (
        <>
          {saldo != null && <Tip>Saldo terbaca: <b>{fmt(saldo)}</b>. Saldo di Celengan akan disamakan.</Tip>}
          {list.length === 0 && <p className="muted small">Tidak ada riwayat transaksi yang terbaca.</p>}
          <div className="st-list">
            {list.map((r) => (
              <div key={r.id} className={'st-row' + (r.on ? ' on' : '') + (r.dup ? ' dup' : '')}>
                <button className="st-check" onClick={() => setRows((rs) => rs.map((x) => (x.id === r.id ? { ...x, on: !x.on } : x)))} aria-pressed={r.on} aria-label={(r.on ? 'Batal pilih ' : 'Pilih ') + r.place}>{r.on && <Check size={15} strokeWidth={3} aria-hidden="true" />}</button>
                <div className="grow st-main"><b className="st-desc">{r.place}</b><div className="st-meta"><small className="muted">{fmtDate(r.date)}</small>{r.dup && <small className="st-dup">sudah tercatat</small>}</div></div>
                <span className={'st-amt ' + (r.type === 'topup' ? 'pos' : '')}>{r.type === 'topup' ? '+' : '−'}{fmt(r.amount)}</span>
              </div>
            ))}
          </div>
          <button className="btn primary wide big mt12" onClick={save} disabled={!chosen.length && saldo == null}><Check size={18} /> Simpan</button>
        </>
      )}
    </div>
  );
}

// ---------- add / edit a card ----------
export function EmoneyEditor({ card }) {
  const { upsert, remove } = useStore();
  const nav = useNav();
  const [f, setF] = useState(card || { id: uid(), provider: 'flazz', name: '', last4: '', opening: 0, low: 50000, entries: [] });
  const save = () => {
    upsert('emoney', { ...f, name: f.name.trim() });
    nav.close();
    toast(card ? 'Tersimpan' : 'Kartu e-money ditambahkan');
  };
  return (
    <div className="pad">
      <SheetHeader title={card ? 'Ubah kartu e-money' : 'Kartu e-money baru'} />
      <div className="em-pick">
        {EMONEY.map((d) => (
          <button key={d.id} className={'design-opt bank art' + (f.provider === d.id ? ' on' : '')} style={{ background: d.bg }} onClick={() => setF((x) => ({ ...x, provider: d.id }))} aria-pressed={f.provider === d.id} aria-label={d.name}>
            <span className="art-name">{d.name}</span>
          </button>
        ))}
      </div>
      <div className="form-grid mt12">
        <div className="half"><Field label="Nama"><input value={f.name} onChange={(e) => setF((x) => ({ ...x, name: e.target.value }))} placeholder={design(f.provider).name} /></Field></div>
        <div className="half"><Field label="4 digit terakhir"><input inputMode="numeric" maxLength={4} value={f.last4} onChange={(e) => setF((x) => ({ ...x, last4: e.target.value.replace(/\D/g, '') }))} placeholder="1234" /></Field></div>
      </div>
      {!card && <Field label="Saldo sekarang"><MoneyInput value={f.opening} onChange={(v) => setF((x) => ({ ...x, opening: v }))} /></Field>}
      <Field label="Ingatkan kalau saldo di bawah"><MoneyInput value={f.low} onChange={(v) => setF((x) => ({ ...x, low: v }))} /></Field>
      <button className="btn primary wide big mt12" onClick={save}>Simpan</button>
      {card && <button className="btn ghost wide mt8" onClick={() => nav.sheet(() => <Confirm title="Hapus kartu e-money ini?" body="Kartu dan semua riwayatnya dihapus dari Celengan." yes="Hapus" danger onYes={() => { remove('emoney', card.id); nav.closeAll(); toast('Kartu dihapus'); }} />)}><Trash2 size={16} /> Hapus kartu</button>}
    </div>
  );
}

// small warning on Beranda when a card runs low
export function EmoneyLow({ go }) {
  const { state } = useStore();
  const low = (state.emoney || []).map((c) => ({ c, b: emoneyBalance(c) })).filter(({ c, b }) => b < (Number(c.low) || 0));
  if (!low.length) return null;
  return (
    <button className="card em-low" onClick={() => go('passes', 'emoney')}>
      <AlertTriangle size={18} aria-hidden="true" />
      <div className="grow"><b>Saldo e-money menipis</b><small className="muted block">{low.map(({ c, b }) => `${c.name || design(c.provider).name} ${fmt(b)}`).join(' · ')}</small></div>
    </button>
  );
}

// ---------- NFC tap (Android app) ----------
const nfcErr = (e) => (e?.code === 'nfc-off' ? 'NFC belum aktif. Nyalakan NFC di pengaturan HP.' : e?.code === 'no-nfc' ? 'HP ini tidak punya NFC.' : e?.message || 'Kartu tidak terbaca');
function TapSheet({ card }) {
  const { state, upsert } = useStore();
  const nav = useNav();
  const [st, setSt] = useState('wait'); // wait | done | err
  const [res, setRes] = useState(null);
  const [err, setErr] = useState('');
  const [code, setCode] = useState('');
  useEffect(() => {
    let alive = true;
    Native.readEmoney().then((r) => { if (!alive) return; navigator.vibrate?.([20, 60, 20]); setRes(r); setSt('done'); }).catch((e) => { if (!alive || e?.code === 'cancel') return; setErr(nfcErr(e)); setCode(e?.code || ''); setSt('err'); });
    return () => { alive = false; Native.stopEmoney().catch(() => {}); };
  }, []);
  // which saved card this is: the one opened, else same number, else a new one
  const cards = state.emoney || [];
  const target = res && (card || cards.find((c) => res.number && c.number === res.number) || cards.find((c) => res.number && c.last4 && res.number.endsWith(c.last4) && c.provider === res.provider));
  const save = () => {
    const now = new Date();
    const hist = (res.history || []).map((h) => { const d = new Date(h.time); return { id: uid(), date: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, time: String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'), amount: h.amount, type: h.type, place: h.terminal ? 'Terminal ' + h.terminal : h.type === 'topup' ? 'Isi ulang' : 'Pembayaran', chip: true }; });
    let c = target || { id: uid(), provider: res.provider, name: '', last4: (res.number || '').slice(-4), number: res.number || '', opening: 0, low: 50000, entries: [] };
    const have = new Set((c.entries || []).map((e) => e.date + '|' + (e.time || '') + '|' + e.amount + '|' + e.type));
    let entries = [...(c.entries || []), ...hist.filter((h) => !have.has(h.date + '|' + h.time + '|' + h.amount + '|' + h.type))];
    if (res.balance != null) {
      const cur = (Number(c.opening) || 0) + entries.reduce((s, e) => s + (e.type === 'pay' ? -e.amount : e.amount), 0);
      const diff = res.balance - cur;
      if (diff) entries = [...entries, { id: uid(), type: 'adjust', amount: diff, place: target ? 'Penyesuaian saldo (tap kartu)' : 'Saldo awal dari kartu', date: todayStr(), time: nowHM() }];
    }
    upsert('emoney', { ...c, number: c.number || res.number || '', last4: c.last4 || (res.number || '').slice(-4), entries, checkedAt: todayStr() });
    nav.close();
    toast(target ? 'Saldo & riwayat diperbarui' : 'Kartu e-money ditambahkan');
  };
  return (
    <div className="pad tap-sheet">
      <SheetHeader title={st === 'done' ? 'Kartu terbaca' : 'Tempel kartu'} />
      {st === 'wait' && (
        <div className="tap-wait">
          <div className="tap-ring" aria-hidden="true"><Nfc size={44} /></div>
          <b>Tempelkan kartu e-money ke bagian belakang HP</b>
          <small className="muted">Tahan sampai HP bergetar. Bisa Flazz, e-money Mandiri, TapCash, JakCard, KMT, dan BRIZZI (saldo BRIZZI belum tentu terbaca).</small>
        </div>
      )}
      {st === 'err' && (
        <>
          <p className="bad-text center">{err}</p>
          {code === 'nfc-off' ? <button className="btn primary wide" onClick={() => Native.openNfcSettings()}>Buka pengaturan NFC</button> : <button className="btn primary wide" onClick={() => { nav.close(); setTimeout(() => nav.sheet(() => <TapSheet card={card} />), 380); }}>Coba lagi</button>}
        </>
      )}
      {st === 'done' && res && (
        <>
          <div className="detail-card"><CardFace c={{ provider: res.provider, low: target?.low || 0 }} balance={res.balance ?? 0} /></div>
          <div className="info-list">
            <Row k="Jenis" v={design(res.provider).name} />
            {res.number && <Row k="Nomor kartu" v={'•••• ' + res.number.slice(-4)} />}
            <Row k="Saldo di chip" v={res.balance != null ? fmt(res.balance) : 'tidak terbaca'} tone={res.balance == null ? 'neg' : ''} />
            <Row k="Riwayat di chip" v={(res.history || []).length + ' transaksi'} />
          </div>
          {res.note && <Tip warn>{res.note}</Tip>}
          {(res.history || []).length > 0 && <div className="info-list mt8">{res.history.slice(0, 6).map((h, i) => <Row key={i} k={h.type === 'topup' ? 'Isi ulang' : h.terminal ? 'Terminal ' + h.terminal : 'Pembayaran'} sub={new Date(h.time).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} v={(h.type === 'topup' ? '+' : '−') + fmt(h.amount)} tone={h.type === 'topup' ? 'pos' : ''} />)}</div>}
          <button className="btn primary wide big mt12" onClick={save}><Check size={18} /> {target ? 'Perbarui ' + (target.name || design(target.provider).name) : 'Simpan sebagai kartu baru'}</button>
        </>
      )}
    </div>
  );
}
