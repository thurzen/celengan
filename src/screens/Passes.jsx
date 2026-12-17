// Tickets & passes wallet: boarding passes, train tickets, events, cinema, passport, member cards.
// Stacked like a phone wallet; each pass opens full size with its code ready to scan.
import { setFlyFrom, useFlyIn } from '../ui.jsx';
import { useCardDrag } from '../cardDrag.js';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Plus, Plane, TrainFront, Ticket, Clapperboard, BookUser, IdCard, Pencil, Trash2, Maximize2, Eye, EyeOff, Info, BedDouble, CalendarPlus, MapPin, FileImage, FileUp, Sparkles } from 'lucide-react';
import { useStore } from '../store.jsx';
import { useNav, PageHeader, SheetHeader, Field, Segmented, Confirm, toast, Empty, ColorPicker } from '../ui.jsx';
import { fmtDate, diffDays, parseD, todayStr } from '../lib.js';
import { useInfo, Row, Tip } from '../details.jsx';
import { useTicketImport } from '../ticketImport.jsx';
import { icsFor } from '../ticket.js';
import { milestonesFor, nextTrip, startOf } from '../tripAlerts.js';
import { EmoneySection } from './Emoney.jsx';

export const PASS_KINDS = {
  flight: { label: 'Pesawat', Icon: Plane, color: '#1f4fa8' },
  train: { label: 'Kereta', Icon: TrainFront, color: '#bf4f16' },
  event: { label: 'Acara', Icon: Ticket, color: '#7a2fbf' },
  movie: { label: 'Bioskop', Icon: Clapperboard, color: '#b3122e' },
  hotel: { label: 'Hotel', Icon: BedDouble, color: '#0b6e99' },
  passport: { label: 'Paspor', Icon: BookUser, color: '#123d2c' },
  member: { label: 'Member', Icon: IdCard, color: '#262a33' },
};
const COLORS = ['#1f4fa8', '#0b6e99', '#bf4f16', '#b3122e', '#7a2fbf', '#123d2c', '#2f7d4f', '#262a33', '#8a6d1f', '#b5307f'];

// fields per kind: [key, label, placeholder, width]
const FIELDS = {
  flight: [['carrier', 'Maskapai', 'Garuda Indonesia'], ['from', 'Dari (kode)', 'CGK', 'half'], ['to', 'Ke (kode)', 'DPS', 'half'], ['fromCity', 'Kota asal', 'Jakarta', 'half'], ['toCity', 'Kota tujuan', 'Denpasar', 'half'], ['number', 'No. penerbangan', 'GA 404', 'half'], ['seat', 'Kursi', '12A', 'half'], ['gate', 'Gate', 'B3', 'half'], ['boarding', 'Berangkat (jam)', '06:15', 'half'], ['arrive', 'Tiba (jam)', '09:05', 'half'], ['klass', 'Kelas', 'Ekonomi', 'half'], ['ref', 'Kode booking', 'XK7Q2P', 'half'], ['holder', 'Nama penumpang', 'Sesuai tiket']],
  train: [['carrier', 'Operator', 'KAI'], ['from', 'Dari (kode)', 'GMR', 'half'], ['to', 'Ke (kode)', 'BD', 'half'], ['fromCity', 'Stasiun asal', 'Gambir', 'half'], ['toCity', 'Stasiun tujuan', 'Bandung', 'half'], ['number', 'Kereta', 'Argo Parahyangan', 'half'], ['coach', 'Gerbong', 'EKS 2', 'half'], ['seat', 'Kursi', '8C', 'half'], ['boarding', 'Berangkat (jam)', '07:10', 'half'], ['ref', 'Kode booking', 'ABC1234', 'half'], ['holder', 'Nama penumpang', 'Sesuai tiket', 'half']],
  event: [['venue', 'Tempat', 'GBK, Jakarta'], ['boarding', 'Jam', '19:00', 'half'], ['gate', 'Pintu', 'Gate 5', 'half'], ['section', 'Seksi / tribun', 'CAT 1', 'half'], ['seat', 'Kursi', 'Row F, 12', 'half'], ['ref', 'Kode pesanan', '', 'half'], ['holder', 'Nama', '', 'half']],
  movie: [['venue', 'Bioskop', 'XXI Grand Indonesia'], ['boarding', 'Jam tayang', '19:30', 'half'], ['studio', 'Studio', '5', 'half'], ['seat', 'Kursi', 'F12, F13', 'half'], ['ref', 'Kode booking', '', 'half']],
  hotel: [['venue', 'Nama hotel', 'Nama hotel / villa'], ['address', 'Alamat', 'Jl. …'], ['until', 'Check-out', '', 'half', 'date'], ['boarding', 'Check-in mulai (jam)', '14:00', 'half'], ['nights', 'Malam', '2', 'half'], ['guests', 'Tamu', '2', 'half'], ['room', 'Tipe kamar', 'Deluxe King'], ['ref', 'No. booking', '', 'half'], ['holder', 'Nama tamu', '', 'half']],
  passport: [['holder', 'Nama', 'Sesuai paspor'], ['country', 'Negara', 'Indonesia', 'half'], ['number', 'Nomor paspor', 'X1234567', 'half'], ['issued', 'Tanggal terbit', '', 'half', 'date'], ['expiry', 'Berlaku sampai', '', 'half', 'date'], ['office', 'Kantor penerbit', 'Kanim Jakarta Selatan']],
  member: [['carrier', 'Program / toko', 'GarudaMiles, Starbucks, MAP…'], ['tier', 'Tingkat', 'Gold', 'half'], ['number', 'Nomor member', '', 'half'], ['points', 'Poin', '', 'half'], ['holder', 'Nama', '', 'half']],
};

const dateTime = (p) => (p.date ? parseD(p.date) : null);
function whenText(p) {
  if (!p.date) return '';
  const d = diffDays(new Date(), parseD(p.date));
  if (p.kind === 'hotel' && d <= 0 && p.until && diffDays(new Date(), parseD(p.until)) >= 0) return d === 0 && p.boarding ? 'Check-in ' + p.boarding : 'Check-out ' + fmtDate(p.until);
  if (d < 0) return 'Sudah lewat';
  if (d === 0) return p.boarding ? 'Hari ini, ' + p.boarding : 'Hari ini';
  if (d === 1) return 'Besok' + (p.boarding ? ', ' + p.boarding : '');
  return d + ' hari lagi';
}
const endOf = (p) => (p.kind === 'hotel' && p.until ? p.until : p.date);
const isPast = (p) => p.kind !== 'passport' && p.kind !== 'member' && endOf(p) && diffDays(new Date(), parseD(endOf(p))) < 0;

// ---------- codes ----------
function QR({ value, size = 220 }) {
  const [svg, setSvg] = useState('');
  useEffect(() => {
    let on = true;
    import('qrcode-generator').then(({ default: qrcode }) => {
      const q = qrcode(0, 'M');
      q.addData(value);
      q.make();
      if (on) setSvg(q.createSvgTag({ cellSize: 6, margin: 2, scalable: true }));
    });
    return () => { on = false; };
  }, [value]);
  return <div className="pass-qr" style={{ width: size, height: size }} role="img" aria-label={'Kode QR ' + value} dangerouslySetInnerHTML={{ __html: svg }} />;
}
function Barcode({ value }) {
  const ref = useRef(null);
  useEffect(() => {
    import('jsbarcode').then(({ default: JsBarcode }) => {
      try { JsBarcode(ref.current, value, { format: 'CODE128', displayValue: false, margin: 0, height: 80, width: 2, background: '#ffffff', lineColor: '#111111' }); } catch { /* invalid characters for CODE128 */ }
    });
  }, [value]);
  return <svg ref={ref} className="pass-bar" role="img" aria-label={'Barcode ' + value} />;
}
export const hasCode = (p) => !!(p.codeImage || (p.code && p.codeType !== 'none'));
function Code({ p, big }) {
  if (p.codeImage) return <div className={'pass-code img' + (big ? ' big' : '')}><img src={p.codeImage} alt={'Kode tiket' + (p.code ? ' ' + p.code : '')} /></div>;
  if (!p.code || p.codeType === 'none') return null;
  return (
    <div className={'pass-code' + (big ? ' big' : '')}>
      {p.codeType === 'bar' ? <Barcode value={p.code} /> : <QR value={p.code} size={big ? 280 : 190} />}
      <small>{p.code.length > 28 ? p.code.slice(0, 28) + '…' : p.code}</small>
    </div>
  );
}

// ---------- the pass face ----------
function Face({ p, compact }) {
  const k = PASS_KINDS[p.kind] || PASS_KINDS.event;
  const { Icon } = k;
  const color = p.color || k.color;
  const head = (
    <div className="pass-head">
      <span className="pass-brand"><Icon size={18} strokeWidth={2.2} aria-hidden="true" />{p.carrier || p.venue || k.label}</span>
      <span className="pass-when">{p.kind === 'passport' ? expiryText(p) : p.kind === 'member' ? (p.tier || '') : whenText(p)}</span>
    </div>
  );
  if (p.kind === 'passport') {
    return (
      <div className={'pass passport' + (compact ? ' compact' : '')} style={{ '--pc': color }}>
        {head}
        {!compact && (
          <div className="pp-cover">
            <div className="pp-title">PASPOR<br /><span>{(p.country || 'Indonesia').toUpperCase()}</span></div>
            <svg viewBox="0 0 100 100" className="pp-emblem" aria-hidden="true"><circle cx="50" cy="50" r="34" fill="none" stroke="currentColor" strokeWidth="3" /><path d="M50 24l7 16h17l-14 10 5 17-15-10-15 10 5-17-14-10h17z" fill="currentColor" /></svg>
            <div className="pp-chip" aria-hidden="true" />
            <div className="pp-name">{p.holder || p.title}</div>
          </div>
        )}
      </div>
    );
  }
  const route = (p.kind === 'flight' || p.kind === 'train') && (p.from || p.to);
  const stay = p.kind === 'hotel' && p.date;
  return (
    <div className={'pass ' + p.kind + (compact ? ' compact' : '')} style={{ '--pc': color }}>
      {head}
      {!compact && (
        <>
          {stay ? (
            <>
              <div className="pass-title sm">{p.venue || p.title}</div>
              <div className="pass-route stay">
                <div><small>Check-in</small><b>{fmtDate(p.date)}</b></div>
                <span className="pass-nights"><BedDouble size={20} aria-hidden="true" />{p.nights ? p.nights + ' malam' : ''}</span>
                <div className="r"><small>Check-out</small><b>{p.until ? fmtDate(p.until) : '—'}</b></div>
              </div>
            </>
          ) : route ? (
            <div className="pass-route">
              <div><b>{p.from || '—'}</b><small>{p.fromCity}</small></div>
              <Icon size={26} aria-hidden="true" className="pass-route-ic" />
              <div className="r"><b>{p.to || '—'}</b><small>{p.toCity}</small></div>
            </div>
          ) : (
            <div className="pass-title">{p.title}</div>
          )}
          <div className="pass-grid">
            {gridFor(p).map(([l, v]) => v ? <div key={l}><small>{l}</small><b>{v}</b></div> : null)}
          </div>
          <div className="pass-tear" aria-hidden="true" />
          <Code p={p} />
        </>
      )}
    </div>
  );
}
function gridFor(p) {
  const d = p.date ? fmtDate(p.date, true) : '';
  switch (p.kind) {
    case 'flight': return [['Tanggal', d], ['Berangkat', p.boarding], ['Tiba', p.arrive], ['Gate', p.gate], ['Kursi', p.seat], ['Penerbangan', p.number], ['Kelas', p.klass], ['Penumpang', p.holder], ['Booking', p.ref]];
    case 'train': return [['Tanggal', d], ['Berangkat', p.boarding], ['Kereta', p.number], ['Gerbong', p.coach], ['Kursi', p.seat], ['Booking', p.ref], ['Penumpang', p.holder]];
    case 'event': return [['Tanggal', d], ['Jam', p.boarding], ['Pintu', p.gate], ['Seksi', p.section], ['Kursi', p.seat], ['Nama', p.holder]];
    case 'movie': return [['Tanggal', d], ['Jam', p.boarding], ['Studio', p.studio], ['Kursi', p.seat], ['Booking', p.ref]];
    case 'hotel': return [['Check-in mulai', p.boarding], ['Tamu', p.guests], ['Kamar', p.room], ['Booking', p.ref], ['Atas nama', p.holder]];
    case 'member': return [['Nomor', p.number], ['Poin', p.points], ['Nama', p.holder]];
    default: return [];
  }
}
function monthsLeft(p) { return p.expiry ? diffDays(new Date(), parseD(p.expiry)) / 30.4 : null; }
function expiryText(p) {
  const m = monthsLeft(p);
  if (m == null) return '';
  if (m < 0) return 'Kedaluwarsa';
  return m < 12 ? `Habis ${Math.max(0, Math.floor(m))} bln lagi` : 'Berlaku s/d ' + fmtDate(p.expiry, true);
}

// ---------- wallet list ----------
export function PassesTab({ initial }) {
  const { state } = useStore();
  const [view, setView] = useState(initial === 'emoney' ? 'emoney' : 'tix');
  const nav = useNav();
  const passes = state.passes || [];
  const sorted = useMemo(() => {
    const rank = (p) => (p.kind === 'passport' || p.kind === 'member' ? 2 : isPast(p) ? 3 : 1);
    return [...passes].sort((a, b) => rank(a) - rank(b) || (a.date || '9').localeCompare(b.date || '9'));
  }, [passes]);
  const upcoming = sorted.filter((p) => !isPast(p));
  const past = sorted.filter(isPast);
  const add = () => nav.sheet(() => <PassEditor />, { tall: true });
  const imp = useTicketImport();
  return (
    <div className="screen">
      <div className="top">
        <h1>Dompet</h1>
        {view === 'tix' && <div className="row gap8">
          <button className="icon-btn" onClick={imp.open} aria-label="Impor tiket dari gambar atau PDF"><FileUp size={19} /></button>
          <button className="icon-btn" onClick={add} aria-label="Tambah tiket"><Plus size={20} /></button>
        </div>}
        {imp.input}
      </div>
      <Segmented value={view} onChange={setView} options={[['tix', 'Tiket & paspor'], ['emoney', 'E-money']]} />
      {view === 'emoney' ? <EmoneySection /> : <>
      <TripCountdown />
      {passes.length === 0 ? (
        <Empty icon="🎫" title="Dompet tiketmu masih kosong" body="Simpan boarding pass, tiket kereta, konser, bioskop, paspor, atau kartu member. Kodenya siap dipindai tanpa buka aplikasi lain." action={<div className="row gap8"><button className="btn primary" onClick={imp.open}><FileUp size={16} /> Impor e-tiket</button><button className="btn ghost" onClick={add}>Isi manual</button></div>} />
      ) : null}
      {passes.length === 0 ? (
        <Tip>Dari Traveloka, Tiket.com, Agoda, KAI Access, atau aplikasi maskapai: buka e-tiket, ketuk Bagikan, lalu pilih Celengan. Bisa juga screenshot atau PDF lewat tombol Impor. Kode QR / barcode asli ikut disimpan.</Tip>
      ) : (
        <>
          <div className="pass-stack">
            {upcoming.map((p, i) => (
              <button key={p.id} data-tile={p.id} className={'pass-item' + (i === 0 ? ' front' : ' under')} style={{ '--i': i }} onClick={(e) => { setFlyFrom(e.currentTarget.firstElementChild); nav.page(() => <PassDetail id={p.id} />, { fly: true }); }} aria-label={(p.title || PASS_KINDS[p.kind]?.label) + ', buka'}>
                <Face p={p} compact={i > 0} />
              </button>
            ))}
          </div>
          {past.length > 0 && (
            <>
              <div className="section-title">Sudah lewat</div>
              <div className="pass-stack past">
                {past.map((p, i) => (
                  <button key={p.id} data-tile={p.id} className="pass-item under" style={{ '--i': i }} onClick={(e) => { setFlyFrom(e.currentTarget.firstElementChild); nav.page(() => <PassDetail id={p.id} />, { fly: true }); }}>
                    <Face p={p} compact />
                  </button>
                ))}
              </div>
            </>
          )}
        </>
      )}
      </>}
    </div>
  );
}

// ---------- one pass, full size ----------
export function PassDetail({ id }) {
  const { state } = useStore();
  const nav = useNav();
  const info = useInfo();
  const p = (state.passes || []).find((x) => x.id === id);
  const [showNo, setShowNo] = useState(false);
  const flyRef = useFlyIn();
  useCardDrag(flyRef, { close: nav.close });
  if (!p) return <div className="screen"><PageHeader title="Tiket dihapus" /></div>;
  const k = PASS_KINDS[p.kind] || PASS_KINDS.event;
  const m = monthsLeft(p);
  return (
    <div className="screen">
      <PageHeader title={p.title || k.label} sub={k.label} right={<button className="icon-btn" onClick={() => nav.sheet(() => <PassEditor pass={p} />, { tall: true })} aria-label="Ubah"><Pencil size={18} /></button>} />
      <div className="pass-full" ref={flyRef} data-card={p.id}><Face p={p} /></div>
      {startOf(p) && milestonesFor(p).length > 0 && <Timeline p={p} />}
      {hasCode(p) && (
        <button className="btn ghost wide" onClick={() => nav.sheet(() => <div className="pad code-sheet"><SheetHeader title="Tunjukkan ke petugas" /><Code p={p} big /><small className="muted center block mt12">Naikkan kecerahan layar supaya mudah dipindai.</small></div>)}>
          <Maximize2 size={17} /> Perbesar kode
        </button>
      )}
      {p.kind === 'passport' && (
        <div className="card">
          <button className="tap" onClick={() => info('Masa berlaku paspor', <PassportInfo p={p} />)}>
            <div className="label">Masa berlaku <Info size={13} aria-hidden="true" /></div>
            <b className={'mid ' + (m != null && m < 6 ? 'neg' : '')}>{p.expiry ? fmtDate(p.expiry, true) : 'Belum diisi'}</b>
            {m != null && <small className={m < 6 ? 'neg' : 'muted'}>{m < 0 ? 'Sudah kedaluwarsa' : m < 6 ? 'Kurang dari 6 bulan: banyak negara menolak masuk' : `${Math.floor(m)} bulan lagi`}</small>}
          </button>
          <div className="info-row mt8">
            <div className="grow"><div>Nomor paspor</div><small className="muted">Disembunyikan, ketuk mata untuk lihat</small></div>
            <b className="selectable">{showNo ? p.number || '—' : (p.number ? '•••••' + p.number.slice(-3) : '—')}</b>
            <button className="icon-btn sm" onClick={() => setShowNo(!showNo)} aria-label={showNo ? 'Sembunyikan nomor' : 'Lihat nomor'}>{showNo ? <EyeOff size={16} /> : <Eye size={16} />}</button>
          </div>
        </div>
      )}
      {(p.kind === 'flight' || p.kind === 'train') && p.date && (
        <button className="card tap" onClick={() => info('Persiapan perjalanan', <TripInfo p={p} />)}>
          <div className="label">Perjalanan <Info size={13} aria-hidden="true" /></div>
          <b className="mid">{whenText(p) || fmtDate(p.date, true)}</b>
          <small className="muted">{p.kind === 'flight' ? 'Tiba di bandara 2 jam sebelum berangkat (domestik), 3 jam (internasional)' : 'Tiba di stasiun 30 menit sebelum berangkat'}</small>
        </button>
      )}
      {p.kind !== 'passport' && p.kind !== 'member' && (
        <div className="pass-actions">
          {p.date && <button className="btn ghost" onClick={() => addToCalendar(p)}><CalendarPlus size={17} /> Kalender</button>}
          {placeOf(p) && <a className="btn ghost" href={'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(placeOf(p))} target="_blank" rel="noopener noreferrer"><MapPin size={17} /> Maps</a>}
          {p.sourceImage && <button className="btn ghost" onClick={() => nav.sheet(() => <div className="pad"><SheetHeader title="E-tiket asli" /><img className="src-ticket" src={p.sourceImage} alt="E-tiket asli" /></div>, { tall: true })}><FileImage size={17} /> E-tiket asli</button>}
        </div>
      )}
      {p.kind === 'hotel' && p.date && (
        <button className="card tap" onClick={() => info('Menginap', <StayInfo p={p} />)}>
          <div className="label">Menginap <Info size={13} aria-hidden="true" /></div>
          <b className="mid">{whenText(p) || fmtDate(p.date, true)}</b>
          <small className="muted">{p.nights ? p.nights + ' malam · ' : ''}check-in mulai {p.boarding || '14:00'}, check-out biasanya 12:00</small>
        </button>
      )}
      {p.note && <div className="card"><div className="label">Catatan</div><p className="selectable">{p.note}</p></div>}
    </div>
  );
}

const placeOf = (p) => (p.kind === 'flight' ? (p.from ? `Bandara ${p.from} ${(p.fromCity || '').split(' · ')[0]}` : '') : p.kind === 'train' ? (p.fromCity || p.from ? `Stasiun ${p.fromCity || p.from}` : '') : [p.venue, p.address].filter(Boolean).join(', '));
function addToCalendar(p) {
  const blob = new Blob([icsFor(p, milestonesFor(p))], { type: 'text/calendar' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = (p.title || 'tiket').replace(/[^\w -]/g, '') + '.ics';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  toast('Buka file .ics: pengingat ikut terpasang di kalender');
}

function StayInfo({ p }) {
  const d = p.date ? diffDays(new Date(), parseD(p.date)) : null;
  return (
    <>
      <div className="info-big"><b className="big">{p.venue || p.title}</b><small className="muted">{p.address || ''}</small></div>
      <div className="info-list">
        <Row k="Check-in" v={fmtDate(p.date, true)} sub={(p.boarding ? 'mulai ' + p.boarding : '') + (d == null ? '' : d < 0 ? '' : d === 0 ? ' · hari ini' : ` · ${d} hari lagi`)} />
        {p.until && <Row k="Check-out" v={fmtDate(p.until, true)} sub="biasanya paling lambat 12:00" />}
        {p.nights && <Row k="Lama menginap" v={p.nights + ' malam'} />}
        {p.room && <Row k="Kamar" v={p.room} />}
        {p.guests && <Row k="Tamu" v={p.guests} />}
        {p.ref && <Row k="No. booking" v={p.ref} />}
      </div>
      <Tip>Saat check-in siapkan KTP atau paspor sesuai nama pemesan, dan tunjukkan nomor booking atau voucher. Banyak hotel meminta deposit yang dikembalikan saat check-out.</Tip>
    </>
  );
}

function PassportInfo({ p }) {
  const m = monthsLeft(p);
  const renewBy = p.expiry ? new Date(parseD(p.expiry).getTime() - 183 * 864e5) : null;
  return (
    <>
      <div className="info-big"><b className={'big ' + (m != null && m < 6 ? 'neg' : '')}>{m == null ? '—' : m < 0 ? 'Kedaluwarsa' : Math.floor(m) + ' bulan'}</b><small className="muted">sisa masa berlaku</small></div>
      <div className="info-list">
        <Row k="Berlaku sampai" v={p.expiry ? fmtDate(p.expiry, true) : '—'} />
        {p.issued && <Row k="Terbit" v={fmtDate(p.issued, true)} />}
        {renewBy && <Row k="Perpanjang paling lambat" v={fmtDate(todayStrOf(renewBy), true)} sub="6 bulan sebelum habis" tone={m < 6 ? 'neg' : ''} />}
        {p.office && <Row k="Kantor penerbit" v={p.office} />}
      </div>
      <Tip warn={m != null && m < 9}>Banyak negara (misalnya Thailand, Singapura, Jepang) mensyaratkan paspor masih berlaku minimal 6 bulan saat tiba. Perpanjangan bisa diajukan lewat aplikasi M-Paspor.</Tip>
    </>
  );
}
const todayStrOf = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

function TripInfo({ p }) {
  const d = p.date ? diffDays(new Date(), parseD(p.date)) : null;
  const flight = p.kind === 'flight';
  return (
    <>
      <div className="info-big"><b className="big">{p.from || '—'} → {p.to || '—'}</b><small className="muted">{[p.fromCity, p.toCity].filter(Boolean).join(' ke ')}</small></div>
      <div className="info-list">
        <Row k="Tanggal" v={p.date ? fmtDate(p.date, true) : '—'} sub={d == null ? null : d < 0 ? 'sudah lewat' : d === 0 ? 'hari ini' : d + ' hari lagi'} />
        {p.boarding && <Row k="Berangkat" v={p.boarding} />}
        {p.arrive && <Row k="Tiba" v={p.arrive} />}
        {p.number && <Row k={flight ? 'Penerbangan' : 'Kereta'} v={p.number} />}
        {p.seat && <Row k="Kursi" v={p.seat} />}
        {p.ref && <Row k="Kode booking" v={p.ref} />}
      </div>
      <Tip>{flight ? 'Check-in online biasanya dibuka 24 jam sebelum berangkat dan ditutup 1 jam sebelumnya. Siapkan KTP atau paspor.' : 'Boarding kereta ditutup sekitar 5 menit sebelum berangkat. Siapkan KTP sesuai nama di tiket untuk face recognition atau pemeriksaan.'}</Tip>
    </>
  );
}

// ---------- add / edit ----------
export function PassEditor({ pass, draft }) {
  const { upsert, remove } = useStore();
  const nav = useNav();
  const editing = !!pass && !draft;
  const [f, setF] = useState(pass || { kind: 'flight', title: '', date: todayStr(), codeType: 'qr', code: '', color: '' });
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e?.target ? e.target.value : e }));
  const k = PASS_KINDS[f.kind];
  const save = () => {
    const title = (f.title || '').trim() || (f.kind === 'flight' || f.kind === 'train' ? `${f.from || ''} → ${f.to || ''}`.trim() : f.kind === 'hotel' ? f.venue || 'Hotel' : f.carrier || k.label);
    upsert('passes', { ...f, title, code: (f.code || '').trim() });
    nav.close();
    toast(editing ? 'Tersimpan' : 'Tiket ditambahkan');
  };
  return (
    <div className="pad">
      <SheetHeader title={editing ? 'Ubah tiket' : draft ? 'Periksa tiket' : 'Tiket baru'} />
      {draft && <Tip><Sparkles size={14} aria-hidden="true" /> Dibaca otomatis{f.codeImage ? ', kode asli ikut tersimpan' : ''}. Periksa lagi sebelum simpan.</Tip>}
      <div className="kind-grid pass-kinds">
        {Object.entries(PASS_KINDS).map(([id, v]) => (
          <button key={id} type="button" className={'kind' + (f.kind === id ? ' on' : '')} onClick={() => setF((x) => ({ ...x, kind: id }))} aria-pressed={f.kind === id}>
            <v.Icon size={20} aria-hidden="true" /><span>{v.label}</span>
          </button>
        ))}
      </div>
      <div className="mt12"><Face p={{ ...f, title: f.title || k.label }} /></div>
      <Field label={f.kind === 'passport' ? 'Label' : 'Judul'}><input value={f.title} onChange={set('title')} placeholder={f.kind === 'event' ? 'Nama konser / acara' : f.kind === 'movie' ? 'Judul film' : f.kind === 'passport' ? 'Paspor saya' : f.kind === 'member' ? 'Kartu member' : 'Otomatis dari rute'} /></Field>
      {f.kind !== 'passport' && f.kind !== 'member' && <Field label="Tanggal"><input type="date" value={f.date || ''} onChange={set('date')} /></Field>}
      <div className="form-grid">
        {FIELDS[f.kind].map(([key, label, ph, w, type]) => (
          <div key={key} className={w === 'half' ? 'half' : 'full'}>
            <Field label={label}><input type={type || 'text'} value={f[key] || ''} onChange={set(key)} placeholder={ph} /></Field>
          </div>
        ))}
      </div>
      {f.codeImage && (
        <div className="code-img-edit mt12">
          <div className="field-label">Kode asli dari e-tiket</div>
          <div className="pass-code img"><img src={f.codeImage} alt="Kode tiket" /></div>
          <button className="link" onClick={() => setF((x) => ({ ...x, codeImage: undefined }))}>Hapus gambar kode</button>
        </div>
      )}
      {f.kind !== 'passport' && !f.codeImage && (
        <>
          <div className="row between mt12"><div className="field-label">Kode untuk dipindai</div><Segmented value={f.codeType || 'qr'} onChange={set('codeType')} options={[['qr', 'QR'], ['bar', 'Barcode'], ['none', 'Tidak ada']]} small /></div>
          {f.codeType !== 'none' && <Field label="Isi kode"><input value={f.code || ''} onChange={set('code')} placeholder="Salin dari email / aplikasi tiket" /></Field>}
        </>
      )}
      <div className="field-label mt12">Warna</div>
      <ColorPicker value={f.color || k.color} onChange={set('color')} colors={COLORS} />
      <Field label="Catatan"><textarea rows={2} value={f.note || ''} onChange={set('note')} placeholder="Opsional" /></Field>
      <button className="btn primary wide big mt16" onClick={save}>Simpan</button>
      {editing && (
        <button className="btn ghost wide mt8" onClick={() => nav.sheet(() => <Confirm title="Hapus tiket ini?" body="Tiket dan kodenya akan dihapus." yes="Hapus" danger onYes={() => { remove('passes', pass.id); nav.close(); nav.close(); toast('Tiket dihapus'); }} />)}>
          <Trash2 size={16} /> Hapus
        </button>
      )}
    </div>
  );
}

// ---------- live countdown ----------
function useNow(ms = 1000) {
  const [n, setN] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setN(Date.now()), ms); return () => clearInterval(t); }, [ms]);
  return n;
}
function parts(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return { d: Math.floor(s / 86400), h: Math.floor((s % 86400) / 3600), m: Math.floor((s % 3600) / 60), s: s % 60 };
}
const two = (n) => String(n).padStart(2, '0');

// the next trip, ticking: shown on Beranda and on top of the Tiket wallet
export function TripCountdown({ home }) {
  const { state } = useStore();
  const nav = useNav();
  const now = useNow();
  const nt = nextTrip(state.passes, now);
  if (!nt || (home && nt.start - now > 7 * 864e5)) return null;
  const { p } = nt;
  const k = PASS_KINDS[p.kind] || PASS_KINDS.event;
  const ms = milestonesFor(p);
  const next = ms.find((m) => m.at > now);
  const live = nt.start <= now; // hotel stay under way, or boarding time reached
  const t = parts((next ? next.at : nt.end) - now);
  const big = t.d > 0 ? `${t.d} hari ${two(t.h)}j ${two(t.m)}m` : `${two(t.h)}:${two(t.m)}:${two(t.s)}`;
  return (
    <button className="trip-cd" style={{ '--pc': p.color || k.color }} onClick={() => { if (home) nav.page(() => <PassDetail id={p.id} />); else nav.page(() => <PassDetail id={p.id} />); }} aria-label={`Hitung mundur ${p.title || k.label}, buka tiket`}>
      <div className="trip-cd-top">
        <span className="pass-brand"><k.Icon size={16} aria-hidden="true" />{p.kind === 'flight' || p.kind === 'train' ? `${p.from || ''} → ${p.to || ''}` : p.venue || p.title}</span>
        <small>{live && p.kind === 'hotel' ? 'Sedang menginap' : fmtDate(p.date) + (p.boarding ? ' · ' + p.boarding : '')}</small>
      </div>
      <div className="trip-cd-num" aria-live="off">{big}</div>
      <div className="trip-cd-sub">{next ? `menuju ${next.chip.toLowerCase()}` : live ? 'selesai sebentar lagi' : ''}</div>
      <div className="trip-cd-steps" aria-hidden="true">
        {ms.map((m) => <span key={m.key} className={m.at <= now ? 'done' : m === next ? 'next' : ''}><i />{m.chip}</span>)}
      </div>
    </button>
  );
}

function Timeline({ p }) {
  const now = useNow(30e3);
  const ms = milestonesFor(p);
  const next = ms.find((m) => m.at > now);
  const fmtAt = (at) => { const d = new Date(at); return `${fmtDate(todayStrOf(d))} ${two(d.getHours())}:${two(d.getMinutes())}`; };
  return (
    <div className="card timeline">
      <div className="label">Hitung mundur & pengingat</div>
      <ol>
        {ms.map((m) => (
          <li key={m.key} className={m.at <= now ? 'done' : m === next ? 'next' : ''}>
            <i aria-hidden="true" />
            <div className="grow"><b>{m.chip}</b><small>{m.body}</small></div>
            <small className="muted">{m.at <= now ? 'lewat' : fmtAt(m.at)}</small>
          </li>
        ))}
      </ol>
      <small className="muted block mt6">Notifikasi muncul tepat waktu selama Celengan terbuka atau berjalan di latar. Supaya pasti tepat waktu walau aplikasi tertutup, ketuk Kalender di bawah: semua pengingat ikut terpasang di kalender HP.</small>
    </div>
  );
}
