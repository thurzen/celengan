// Floating search: a small glass magnifier on every screen. Tap it, it grows into a search field,
// type to jump to any screen, action, card, bill, goal, ticket or transaction.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Search, X, CreditCard, CalendarClock, Briefcase, ShoppingCart, Ticket, House, Settings as Gear, Target, ArrowUpDown, ScanLine, Receipt, Sheet as SheetIcon, ShieldCheck, Palette, PieChart, ChevronRight, Users, Calculator, Fuel, Mic } from 'lucide-react';
import { useStore } from './store.jsx';
import { useNav } from './ui.jsx';
import { fmt, fmtDate } from './lib.js';

const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

export function SearchFab({ go, actions }) {
  const { state, cat } = useStore();
  const nav = useNav();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const input = useRef(null);

  useEffect(() => {
    const o = () => { navigator.vibrate?.(7); setOpen(true); };
    window.addEventListener('celengan:search', o);
    return () => window.removeEventListener('celengan:search', o);
  }, []);
  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => input.current?.focus(), 260); // after the grow animation
    const esc = (e) => e.key === 'Escape' && close();
    const onBack = (e) => { if (e.defaultPrevented) return; e.preventDefault(); close(); };
    window.addEventListener('keydown', esc);
    window.addEventListener('celengan:back', onBack);
    return () => { clearTimeout(t); window.removeEventListener('keydown', esc); window.removeEventListener('celengan:back', onBack); };
  }, [open]);
  const close = () => { setOpen(false); setQ(''); input.current?.blur(); };
  const run = (fn) => { navigator.vibrate?.(6); close(); setTimeout(fn, 180); };

  const index = useMemo(() => {
    const L = [];
    const add = (group, title, sub, Icon, fn, words = '') => L.push({ group, title, sub, Icon, fn, key: norm(title + ' ' + (sub || '') + ' ' + words) });
    // screens
    add('Halaman', 'Beranda', 'Ringkasan hari ini', House, () => go('home'), 'home awal');
    add('Halaman', 'Kartu', 'Rekening, kartu kredit, e-wallet', CreditCard, () => go('cards'), 'dompet bank saldo limit');
    add('Halaman', 'Pengeluaran', 'Sisa anggaran, tren, rasio tabungan', PieChart, () => go('stats'), 'ringkasan overview dashboard');
    add('Halaman', 'Pengeluaran per kategori', 'Statistik per kategori', ShoppingCart, () => go('stats'), 'statistik belanja spending');
    add('Halaman', 'Anggaran', 'Batas belanja per kategori', ShoppingCart, () => go('stats'), 'budget');
    add('Halaman', 'Tagihan', 'Langganan, cicilan, KPR', CalendarClock, () => go('bills'), 'bills jatuh tempo');
    add('Halaman', 'Aset', 'Kekayaan bersih: aset dan utang', Briefcase, () => go('worth'), 'kekayaan net worth investasi emas');
    add('Halaman', 'Target', 'Tabungan untuk tujuan', Target, () => go('worth', 'goals'), 'goal nabung');
    add('Halaman', 'Utang & piutang', 'Cicilan, bunga, jatuh tempo, jaminan', Briefcase, () => go('worth', 'debts'), 'hutang utang pinjaman piutang cicilan kredit leasing paylater bunga jaminan');
    add('Aksi', 'Catat utang / piutang', 'Pinjaman baru dengan cicilan', Briefcase, () => actions.add('debt'));
    add('Halaman', 'Catatan bensin', 'km per liter, rupiah per km, riwayat isi', Fuel, () => actions.fuel(), 'bbm bensin pertalite pertamax spbu km liter odometer motor mobil konsumsi');
    add('Aksi', 'Isi bensin', 'Scan struk SPBU atau isi manual', Fuel, () => actions.fuelAdd(), 'bbm pertalite pertamax spbu full tank');
    add('Aksi', 'Catat pakai suara', 'Sebut belanjaannya, langsung terisi', Mic, () => actions.voice(), 'voice mic ngomong bicara');
    add('Halaman', 'Split bill', 'Patungan makan bareng, service dan pajak, siapa yang sudah bayar', Users, () => actions.split(), 'split bill patungan bagi tagihan makan bareng traktir donatur');
    add('Aksi', 'Split bill baru', 'Per item atau bagi rata, bisa scan struk', Users, () => actions.splitNew(), 'split bill patungan struk restoran service pajak ppn pb1');
    add('Aksi', 'Kalkulator split', 'Total dibagi berapa orang, donatur, traktiran', Calculator, () => actions.splitQuick(), 'kalkulator bagi rata per orang patungan donatur');
    for (const b of state.splits || []) add('Split bill', b.title || 'Tagihan', fmtDate(b.date) + ' · ' + (b.people || []).map((p) => p.name).join(', '), Users, () => actions.splitOpen(b.id));
    for (const d of state.debts || []) add(d.dir === 'lend' ? 'Piutang' : 'Utang', d.person, (d.dir === 'lend' ? 'piutang' : 'utang') + (d.note ? ' · ' + d.note : ''), Briefcase, () => go('worth', 'debts'));
    add('Halaman', 'Tiket', 'Boarding pass, kereta, konser', Ticket, () => go('passes'), 'pesawat paspor bioskop member');
    add('Halaman', 'E-money', 'Flazz, e-money Mandiri, BRIZZI, TapCash: saldo & riwayat tap', CreditCard, () => go('passes', 'emoney'), 'emoney flazz brizzi tapcash jakcard kmt tol krl parkir saldo nfc');
    for (const c of state.emoney || []) add('E-money', c.name || c.provider, (c.last4 ? '•••• ' + c.last4 : 'kartu prabayar'), CreditCard, () => go('passes', 'emoney'));
    add('Pengaturan', 'Pengaturan', 'Tema, keamanan, backup', Gear, () => actions.settings(), 'setting');
    add('Pengaturan', 'Google Sheets', 'Sinkron dan cadangan otomatis', SheetIcon, () => actions.sheets(), 'gsheet sync sinkron backup');
    add('Pengaturan', 'Keamanan & PIN', 'Kunci aplikasi, sidik jari', ShieldCheck, () => actions.settings(), 'pin kunci lock face');
    add('Pengaturan', 'Tampilan', 'Tema gelap / terang', Palette, () => actions.settings(), 'theme dark light tema');
    // actions
    add('Aksi', 'Catat transaksi', 'Pemasukan, pengeluaran, transfer', ArrowUpDown, () => actions.addTxn(), 'tambah catat');
    add('Aksi', 'Scan struk', 'Foto struk belanja', ScanLine, () => actions.scan(), 'receipt kamera');
    add('Aksi', 'Scan mutasi rekening', 'Screenshot riwayat bank / e-wallet jadi banyak transaksi', ScanLine, () => actions.statement(), 'mutasi rekening screenshot riwayat bank import otomatis');
    add('Aksi', 'Tambah kartu', 'Rekening atau kartu baru', CreditCard, () => actions.addCard(), 'akun');
    add('Aksi', 'Tambah tagihan', 'Langganan atau cicilan', CalendarClock, () => actions.add('bill'));
    add('Aksi', 'Tambah aset', 'Investasi, emas, properti', Briefcase, () => actions.add('asset'));
    add('Aksi', 'Impor e-tiket', 'Dari Traveloka, Tiket.com, Agoda, PDF atau screenshot', Ticket, () => actions.importTicket(), 'traveloka tiket.com agoda booking hotel pesawat kereta pdf voucher boarding');
    add('Aksi', 'Tambah tiket', 'Tiket atau paspor', Ticket, () => actions.add('pass'));
    // data
    for (const a of state.accounts.filter((x) => !x.archived)) add('Kartu', a.name, [a.institution, a.last4 && '•••• ' + a.last4].filter(Boolean).join(' · '), CreditCard, () => actions.card(a.id));
    for (const b of state.bills) add('Tagihan', (b.icon ? b.icon + ' ' : '') + b.name, fmt(b.amount, { cur: b.currency, hide: state.settings.hide }), CalendarClock, () => go('bills'));
    for (const g of state.goals) add('Target', (g.icon ? g.icon + ' ' : '') + g.name, 'target ' + fmt(g.target, { hide: state.settings.hide }), Target, () => go('worth', 'goals'));
    for (const p of state.passes || []) add('Tiket', p.title, [p.carrier || p.venue, p.date && fmtDate(p.date, true)].filter(Boolean).join(' · '), Ticket, () => go('passes'), [p.from, p.to, p.number, p.ref].join(' '));
    return L;
  }, [state, go, actions]);

  const results = useMemo(() => {
    const n = norm(q).trim();
    if (!n) return index.filter((x) => x.group === 'Aksi' || x.group === 'Halaman').slice(0, 9);
    const words = n.split(/\s+/);
    const hits = index.filter((x) => words.every((w) => x.key.includes(w)));
    // transactions last, newest first
    const tx = state.txns
      .filter((t) => { const c = cat(t.categoryId); const k = norm([t.note, c?.name, t.amount].join(' ')); return words.every((w) => k.includes(w)); })
      .sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 12)
      .map((t) => ({ group: 'Transaksi', title: t.note || cat(t.categoryId)?.name || 'Transaksi', sub: fmtDate(t.date) + ' · ' + fmt(t.amount, { hide: state.settings.hide }), Icon: Receipt, fn: () => actions.txn(t) }));
    return [...hits.slice(0, 24), ...tx];
  }, [q, index, state.txns]);

  const groups = results.reduce((g, r) => ((g[r.group] ||= []).push(r), g), {});
  return (
    <>
      <div className={'sfab-veil' + (open ? ' show' : '')} onClick={close} />
      <div className={'sfab' + (open ? ' open' : '')} role={open ? 'dialog' : undefined} aria-label={open ? 'Cari' : undefined} inert={open ? undefined : ''}>
        {open && (
          <div className="glass sfab-results" role="listbox">
            {Object.entries(groups).map(([g, list]) => (
              <div key={g}>
                <div className="sfab-group">{q ? g : g === 'Aksi' ? 'Aksi cepat' : 'Buka halaman'}</div>
                {list.map((r, i) => (
                  <button key={g + i} className="sfab-row" role="option" onClick={() => run(r.fn)}>
                    <span className="sfab-ic"><r.Icon size={17} aria-hidden="true" /></span>
                    <span className="grow"><b>{r.title}</b>{r.sub && <small>{r.sub}</small>}</span>
                    <ChevronRight size={16} className="muted" aria-hidden="true" />
                  </button>
                ))}
              </div>
            ))}
            {q && !results.length && <p className="sfab-empty">Tidak ada yang cocok dengan "{q}". Coba kata lain, misalnya nama bank atau kategori.</p>}
          </div>
        )}
        <div className="glass sfab-bar">
          <button className="sfab-btn" onClick={() => (open ? input.current?.focus() : (navigator.vibrate?.(7), setOpen(true)))} aria-label="Cari fitur" tabIndex={open ? -1 : 0}>
            <Search size={20} strokeWidth={2.2} aria-hidden="true" />
          </button>
          <input ref={input} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari fitur, kartu, tagihan, transaksi…" aria-label="Kata pencarian" tabIndex={open ? 0 : -1} enterKeyHint="search"
            onKeyDown={(e) => { if (e.key === 'Enter' && results[0]) run(results[0].fn); }} />
          <button className="sfab-close" onClick={close} aria-label="Tutup pencarian" tabIndex={open ? 0 : -1}><X size={18} aria-hidden="true" /></button>
        </div>
      </div>
    </>
  );
}

// the search entry in each tab's header
export function SearchButton() {
  return (
    <button className="icon-btn" aria-label="Cari" onClick={() => window.dispatchEvent(new Event('celengan:search'))}>
      <Search size={20} aria-hidden="true" />
    </button>
  );
}
