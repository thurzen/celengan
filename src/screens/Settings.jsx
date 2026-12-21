import { useEffect, useState } from 'react';
import {
  ChevronRight, Wand2, Sparkles, User, Fingerprint, CreditCard, ArrowDownLeft, ArrowUpRight, Briefcase, Layers, Tag, ArrowUpDown,
  Cloud, Activity, Zap, TrendingUp, Palette, Flag, Bell, DollarSign, Globe, Info, ListPlus, Share2, Trash2, RefreshCw, ClipboardPaste,
  Smartphone, Share, ShieldCheck, Lock, Sheet, Download } from 'lucide-react';
import { SecuritySettings } from '../pin.jsx';
import { BackupPage } from '../backup.jsx';
import { DemoBanner, enterDemo, exitDemo, inDemoProfile } from '../demo.jsx';
import { useStore, emptyState, demoState, isDemo, leaveDemoState } from '../store.jsx';
import { useNav, PageHeader, Field, MoneyInput, Confirm, toast } from '../ui.jsx';
import { CURRENCIES, fmt } from '../lib.js';
import { refreshMarket } from '../market.js';
import { AppearancePage, StartPagePage, startLabel, ACCENTS } from '../appearance.jsx';
import { CategoriesPage, CardListPage, RulesPage, ImportExportPage, DataHealthPage } from '../manage.jsx';
import { NotificationsPage } from '../notify.jsx';
import { ProfileSheet } from '../profileUI.jsx';
import { activeProfile, activeProfileId, listProfiles, saveProfiles, keyFor, switchProfile, deleteProfile } from '../profiles.js';
import { LanguagePage, LANGS, useT } from '../i18n.jsx';
import { isNative, NativeAutomation, Native } from '../native.jsx';
const NativeUpdateListen = isNative ? (fn) => Native.addListener('update', fn) : null;
import { AiSettingsPage, getAiKey } from '../receipt.jsx';
import { SheetsPage } from '../sheets.jsx';
import { checkAndUpdate, currentVersion, cmpVersion } from '../updater.js';
import { useInstall } from '../install.jsx';

export const VERSION = '5.9';

// one row with a coloured icon tile, label, value and chevron
function Item({ icon: Icon, color, title, value, onClick, danger, right }) {
  return (
    <button className={'set-row set-link' + (danger ? ' danger' : '')} onClick={onClick}>
      <span className="set-ico" style={{ '--c': color }}><Icon size={17} /></span>
      <span className="grow strong">{title}</span>
      {value != null && <small className="muted set-val">{value}</small>}
      {right ?? (!danger && <ChevronRight size={16} className="muted" />)}
    </button>
  );
}

export function Settings() {
  const { state, s, setSettings, dispatch } = useStore();
  const nav = useNav();
  const t = useT();
  const install = useInstall();
  const sec = state.security || {};
  const demoOn = activeProfileId() === 'demo' || isDemo(state);

  const toggleDemo = () => {
    if (!demoOn) return enterDemo(state);
    if (inDemoProfile()) return exitDemo();
    setTimeout(() => nav.closeAll(), 50);
    setTimeout(() => dispatch({ type: 'replace', state: leaveDemoState(state) }), 300);
  };

  return (
    <div className="screen">
      <PageHeader title={t('Pengaturan')} />
      <DemoBanner />

      <button className="card prof-card" onClick={() => nav.sheet(() => <ProfileSheet />, { tall: true })}>
        <span className="prof-ico" style={{ width: 52, height: 52, background: '#3e63dd', fontSize: 24 }}>{(s.name || activeProfile().name || 'C')[0].toUpperCase()}</span>
        <div className="grow">
          <div className="strong">{s.name || 'Tanpa nama'}</div>
          <small className="muted">Profil {activeProfile().name} · {listProfiles().length} profil</small>
        </div>
        <ChevronRight size={16} className="muted" />
      </button>

      <div className="section-title">{t('Pelajari Celengan')}</div>
      <div className="card list">
        <div className="set-row">
          <span className="set-ico" style={{ '--c': '#d6409f' }}><Wand2 size={17} /></span>
          <span className="grow"><span className="strong">{t('Coba demo')}</span><small className="muted block">{demoOn ? t('Matikan untuk kembali ke datamu') : t('Lihat semua fitur dengan isi contoh, datamu tetap aman')}</small></span>
          <label className="toggle-row"><input type="checkbox" checked={demoOn} onChange={toggleDemo} /></label>
        </div>
        <Item icon={Sparkles} color="#f5a623" title={t('Tampilkan lagi semua tips')} onClick={() => { setSettings({ hints: {} }); toast('Tips akan muncul lagi di tempatnya'); }} />
      </div>

      <div className="section-title">{t('Akun & keamanan')}</div>
      <div className="card list">
        <Item icon={User} color="#7a5af8" title={t('Profil')} onClick={() => nav.page(() => <ProfilePage />)} />
        <Item icon={Fingerprint} color="#e5484d" title={t('Kunci aplikasi')} value={sec.lock && sec.lockOnOpen ? (sec.bio ? 'Face ID' : 'PIN') : t('Mati')} onClick={() => nav.page(() => <SecuritySettings />)} />
        <Item icon={CreditCard} color="#2f9e6b" title={t('Detail kartu')} value={sec.lock ? t('Aktif') : t('Mati')} onClick={() => nav.page(() => <CardDetailsInfo />)} />
      </div>

      <div className="section-title">{t('Kelola data')}</div>
      <div className="card list">
        <Item icon={ArrowDownLeft} color="#2f9e6b" title={t('Kategori pemasukan')} onClick={() => nav.page(() => <CategoriesPage initial="income" />)} />
        <Item icon={ArrowUpRight} color="#e5484d" title={t('Kategori pengeluaran')} onClick={() => nav.page(() => <CategoriesPage initial="expense" />)} />
        <Item icon={Briefcase} color="#7a5af8" title={t('Kategori aset')} onClick={() => nav.page(() => <CategoriesPage initial="assets" />)} />
        <Item icon={Layers} color="#3e63dd" title={t('Daftar kartu')} value={state.accounts.length} onClick={() => nav.page(() => <CardListPage />)} />
        <Item icon={Tag} color="#d6409f" title={t('Aturan kategori')} value={(state.rules || []).length || null} onClick={() => nav.page(() => <RulesPage />)} />
        <Item icon={ArrowUpDown} color="#f5a623" title={t('Ekspor & impor')} onClick={() => nav.page(() => <ImportExportPage />)} />
        <Item icon={Sheet} color="#1e8e3e" title={t('Google Sheets')} value={s.sheets?.sheetUrl ? t('Aktif') : null} onClick={() => nav.page(() => <SheetsPage />)} />
        <Item icon={Cloud} color="#0090ff" title={t('Backup & Cloud')} value={s.drive?.enabled ? 'Drive' : null} onClick={() => nav.page(() => <BackupPage />)} />
        <Item icon={Activity} color="#f76b15" title={t('Kesehatan data')} onClick={() => nav.page(() => <DataHealthPage />)} />
      </div>

      <div className="section-title">{t('Otomasi')}</div>
      <div className="card list">
        <Item icon={Sparkles} color="#7a5af8" title={t('Scan struk')} value={{ ai: 'AI', google: 'Google' }[state.settings.scanMode] || 'Standar'} onClick={() => nav.page(() => <AiSettingsPage />)} />
        <Item icon={Zap} color="#12a594" title={t('Otomasi')} onClick={() => nav.page(() => <AutomationPage />)} />
        <Item icon={TrendingUp} color="#f76b15" title={t('Harga otomatis')} onClick={() => nav.page(() => <MarketPage />)} />
      </div>

      <div className="section-title">{t('Preferensi')}</div>
      <div className="card list">
        {install.kind && <Item icon={Download} color="#30a46c" title={t('Pasang aplikasi')} value={install.kind === 'ios' ? 'Bagikan › Tambah ke Layar Utama' : ''} onClick={install.kind === 'android' ? install.go : () => toast('Di Safari: ketuk Bagikan, lalu “Tambah ke Layar Utama”')} />}
        <Item icon={Palette} color="#d6409f" title={t('Tampilan')} value={{ dark: t('Gelap'), light: t('Terang'), auto: t('Sistem') }[s.theme]} onClick={() => nav.page(() => <AppearancePage />)} />
        <Item icon={Flag} color="#7a5af8" title={t('Halaman awal')} value={startLabel(s.startTab)} onClick={() => nav.page(() => <StartPagePage />)} />
        <Item icon={Bell} color="#f76b15" title={t('Notifikasi')} value={s.notify ? t('Aktif') : t('Mati')} onClick={() => nav.page(() => <NotificationsPage />)} />
        <Item icon={DollarSign} color="#0090ff" title={t('Mata uang')} value={s.currency} onClick={() => nav.page(() => <CurrencyPage />)} />
        <Item icon={Globe} color="#2f9e6b" title={t('Bahasa')} value={(LANGS[s.lang] || LANGS.id).name} onClick={() => nav.page(() => <LanguagePage />)} />
      </div>

      <div className="section-title">{t('Tentang')}</div>
      <UpdateCard />
      <div className="card list mt8">
        <Item icon={Info} color="#0090ff" title={t('Tentang Celengan')} onClick={() => nav.page(() => <AboutPage />)} />
        <Item icon={ListPlus} color="#7a5af8" title={t('Apa yang baru')} value={VERSION} onClick={() => nav.page(() => <WhatsNewPage />)} />
        <Item icon={Share2} color="#2f9e6b" title={t('Bagikan Celengan')} onClick={() => {
          const data = { title: 'Celengan', text: 'Aplikasi keuangan pribadi: kartu, tagihan, anggaran, kekayaan.', url: location.origin + location.pathname };
          if (navigator.share) navigator.share(data).catch(() => {});
          else { navigator.clipboard?.writeText(data.url); toast('Tautan disalin'); }
        }} />
      </div>

      <div className="card list mt8">
        <Item icon={Trash2} color="#e5484d" danger title={t('Hapus semua data')} onClick={() => nav.sheet(() => (
          <Confirm title="Hapus semua data?" body="Semua kartu, transaksi, tagihan, aset, dan target di profil ini akan dihapus dari HP. Backup dulu jika perlu." yes="Hapus semua"
            onYes={() => { setTimeout(() => nav.closeAll(), 300); setTimeout(() => dispatch({ type: 'replace', state: { ...emptyState(), onboarded: false } }), 450); }} />
        ))} />
      </div>
      <p className="muted small center mt16">Celengan {VERSION} · {t('semua data tersimpan di perangkat ini saja.')}</p>
    </div>
  );
}

// ---------- sub pages ----------
function ProfilePage() {
  const { s, setSettings } = useStore();
  const nav = useNav();
  return (
    <div className="screen">
      <PageHeader title="Profil" />
      <div className="card pad">
        <Field label="Nama panggilan"><input value={s.name} onChange={(e) => setSettings({ name: e.target.value })} placeholder="Nama kamu" /></Field>
        <Field label="Tanggal gajian" hint="Siklus anggaran mulai tanggal ini">
          <select value={s.payday} onChange={(e) => setSettings({ payday: Number(e.target.value) })}>
            {Array.from({ length: 28 }, (_, i) => i + 1).map((d) => <option key={d} value={d}>{d === 1 ? '1 (bulan kalender)' : d}</option>)}
          </select>
        </Field>
        <label className="toggle-row">
          <span>Sembunyikan nominal saat dibuka</span>
          <input type="checkbox" checked={!!s.hideOnOpen} onChange={(e) => setSettings({ hideOnOpen: e.target.checked })} />
        </label>
      </div>
      <div className="card list">
        <Item icon={User} color="#3e63dd" title="Ganti / tambah profil" value={activeProfile().name} onClick={() => nav.sheet(() => <ProfileSheet />, { tall: true })} />
      </div>
      <p className="muted small center">Celengan tidak punya akun online. Semua profil hanya ada di HP ini.</p>
    </div>
  );
}

function CardDetailsInfo() {
  const { state } = useStore();
  const nav = useNav();
  const n = state.accounts.filter((a) => a.secret).length;
  const steps = [
    ['Simpan sekali', 'Isi nomor kartu saat menambah atau mengubah kartu. Boleh dilewati.'],
    ['Buka untuk melihat', 'Buka kartu lalu ketuk ikon mata. PIN atau Face ID diminta setiap kali.'],
    ['Salin lalu tempel', 'Ketuk ikon salin dan tempel di tempat pembayaran.'],
  ];
  const facts = [
    [Smartphone, '#8d93a3', 'Hanya di HP ini', 'Dienkripsi AES-256 dengan kunci dari PIN-mu. Tanpa PIN tidak bisa dibaca.'],
    [Cloud, '#2f9e6b', 'Ikut backup, tetap terkunci', 'Di file backup nomornya tetap terenkripsi, jadi aman di Google Drive.'],
    [Fingerprint, '#e5484d', 'Buka setiap kali', 'Tampil 30 detik lalu tersembunyi lagi, juga saat aplikasi ditinggal.'],
    [Lock, '#f5a623', 'Tanpa CVV', 'Kode CVV sengaja tidak bisa disimpan.'],
  ];
  return (
    <div className="screen">
      <PageHeader title="Detail kartu" sub={n ? `${n} kartu menyimpan nomor` : 'Belum ada nomor tersimpan'} />
      <div className="card list">
        {steps.map(([a, b], i) => (
          <div key={a} className="set-row"><span className="step-n">{i + 1}</span><div className="grow"><div className="strong">{a}</div><small className="muted">{b}</small></div></div>
        ))}
      </div>
      <div className="section-title">Detailmu tetap privat</div>
      <div className="card list">
        {facts.map(([I, c, a, b]) => (
          <div key={a} className="set-row"><span className="set-ico" style={{ '--c': c }}><I size={17} /></span><div className="grow"><div className="strong">{a}</div><small className="muted">{b}</small></div></div>
        ))}
      </div>
      {!state.security?.lock && <button className="btn primary wide big" onClick={() => nav.page(() => <SecuritySettings />)}>Buat PIN untuk mulai</button>}
    </div>
  );
}

function AutomationPage() {
  const nav = useNav();
  const ua = navigator.userAgent;
  const android = /Android/.test(ua);
  const tiles = [
    [Share, '#d6409f', 'Bagikan ke Celengan', android ? 'Dari SMS / notifikasi bank: tekan lama → Bagikan → Celengan. Transaksinya langsung terisi.' : 'Salin teks SMS/notifikasi bank lalu tempel di Celengan.'],
    [ClipboardPaste, '#0090ff', 'Tempel pesan', 'Saat mencatat, ketuk ikon papan klip lalu tempel. Nominal, merchant, kategori, dan kartu dibaca otomatis.'],
    [Smartphone, '#7a5af8', 'Pintasan layar utama', 'Tekan lama ikon Celengan di layar utama → "Catat transaksi" untuk langsung mencatat.'],
    [Tag, '#f5a623', 'Aturan kategori', 'Kata kunci seperti "indomaret" otomatis masuk kategori yang kamu pilih.'],
  ];
  return (
    <div className="screen">
      <PageHeader title="Otomasi" />
      {isNative && <NativeAutomation />}
      {isNative && <div className="section-title">Cara lain</div>}
      <div className="card list">
        {tiles.map(([I, c, a, b]) => (
          <div key={a} className="set-row"><span className="set-ico" style={{ '--c': c }}><I size={17} /></span><div className="grow"><div className="strong">{a}</div><small className="muted">{b}</small></div></div>
        ))}
      </div>
      <button className="btn ghost wide" onClick={() => nav.page(() => <RulesPage />)}><Tag size={16} /> Atur aturan kategori</button>
      <p className="muted small center">Pesan dan foto tidak pernah dikirim ke mana pun. Membaca notifikasi bank secara otomatis tanpa dibagikan hanya bisa dilakukan aplikasi native, bukan aplikasi web.</p>
    </div>
  );
}

function MarketPage() {
  const { state, s, setSettings } = useStore();
  const [loading, setLoading] = useState(false);
  const coins = state.assets.filter((a) => a.kind === 'crypto' && a.coin);
  const refresh = async () => {
    setLoading(true);
    try {
      await refreshMarket(s, setSettings, [...new Set(coins.map((a) => a.coin))]);
      toast('Harga diperbarui');
    } catch { toast('Gagal mengambil harga. Cek koneksi.'); }
    setLoading(false);
  };
  return (
    <div className="screen">
      <PageHeader title="Harga otomatis" sub="Emas, kripto, dan kurs gratis, tiap hari" />
      <div className="card pad">
        <label className="toggle-row">
          <span>Harga emas otomatis<br /><small className="muted">{s.goldAt ? `Harga dunia ${fmt(s.goldSpot)}/gram · ${s.goldAt}` : 'Diperbarui tiap hari saat online'}</small></span>
          <input type="checkbox" checked={s.goldAuto !== false} onChange={(e) => {
            const auto = e.target.checked;
            setSettings({ goldAuto: auto, ...(auto && s.goldSpot ? { goldPrice: Math.round(s.goldSpot * (1 + (Number(s.goldMarkup) || 0) / 100)) } : {}) });
          }} />
        </label>
        {s.goldAuto !== false ? (
          <div className="grid2">
            <Field label="Harga dipakai / gram"><div className="money-input"><span>Rp</span><b>{Number(s.goldPrice || 0).toLocaleString('id-ID')}</b></div></Field>
            <Field label="Selisih harga toko (%)" hint="mis. 8 untuk mendekati Antam">
              <input inputMode="decimal" value={s.goldMarkup ?? 0} onChange={(e) => {
                const m = Number(e.target.value.replace(',', '.')) || 0;
                setSettings({ goldMarkup: m, ...(s.goldSpot ? { goldPrice: Math.round(s.goldSpot * (1 + m / 100)) } : {}) });
              }} />
            </Field>
          </div>
        ) : (
          <Field label="Harga emas per gram (manual)"><MoneyInput value={s.goldPrice} onChange={(v) => setSettings({ goldPrice: v })} /></Field>
        )}
      </div>
      <div className="section-title">Harga yang dipakai</div>
      <div className="card list">
        <div className="set-row"><span style={{ fontSize: 20 }}>🪙</span><div className="grow strong">Emas / gram</div><b>{fmt(s.goldPrice)}</b></div>
        {coins.map((a) => (
          <div key={a.id} className="set-row"><span style={{ fontSize: 20 }}>₿</span><div className="grow"><div className="strong">{a.name}</div><small className="muted">{a.qty} {a.coin.toUpperCase()}</small></div><b>{s.cryptoPrices?.[a.coin] ? fmt(s.cryptoPrices[a.coin]) : '—'}</b></div>
        ))}
        {!coins.length && <div className="set-row"><small className="muted">Tambahkan aset Kripto dan pilih koinnya agar nilainya ikut harga harian.</small></div>}
      </div>
      <div className="section-title">Kurs ke {s.currency} <small className="muted">{s.ratesAt ? '· ' + s.ratesAt : ''}</small></div>
      <div className="card pad">
        <div className="rates">
          {Object.keys(CURRENCIES).filter((c) => c !== s.currency).map((c) => (
            <label key={c} className="rate">
              <span>1 {c}</span>
              <input inputMode="decimal" value={s.rates?.[c] ?? ''} onChange={(e) => setSettings({ rates: { ...s.rates, [c]: Number(e.target.value.replace(',', '.')) || 0 } })} />
            </label>
          ))}
        </div>
      </div>
      <button className="btn ghost wide" onClick={refresh} disabled={loading}><RefreshCw size={16} className={loading ? 'spin' : ''} /> Perbarui sekarang</button>
      <p className="muted small center">Harga bisa tertunda. Bukan saran investasi.</p>
    </div>
  );
}

function CurrencyPage() {
  const { s, setSettings } = useStore();
  return (
    <div className="screen">
      <PageHeader title="Mata uang utama" sub="Semua total dihitung dalam mata uang ini" />
      <div className="card list">
        {Object.entries(CURRENCIES).map(([c, v]) => (
          <button key={c} className="cat-row" onClick={() => { setSettings({ currency: c, marketAt: null }); toast('Mata uang: ' + c); }}>
            <span className="set-ico" style={{ '--c': '#0090ff' }}><b style={{ fontSize: 12 }}>{v.symbol}</b></span>
            <div className="grow"><div className="strong">{c}</div><small className="muted">{v.name}</small></div>
            {s.currency === c && <span className="accent-text strong">✓</span>}
          </button>
        ))}
      </div>
      <p className="muted small center">Kartu atau dompet boleh punya mata uangnya sendiri; totalnya dikonversi dengan kurs harian.</p>
    </div>
  );
}

function AboutPage() {
  return (
    <div className="screen">
      <PageHeader title="Tentang Celengan" />
      <div className="card goal-hero">
        <img src="./icon.svg" alt="" width={84} height={84} style={{ borderRadius: 24 }} />
        <h2 className="mt12">Celengan</h2>
        <small className="muted">Versi {VERSION}</small>
        <p className="muted small mt12">Aplikasi keuangan pribadi buatanmu sendiri: kartu, tagihan, anggaran, dan kekayaan dalam satu dompet. Tanpa iklan, tanpa server, tanpa menjual data.</p>
      </div>
      <div className="card list">
        <div className="set-row"><span className="grow">Data</span><small className="muted">Hanya di HP ini</small></div>
        <div className="set-row"><span className="grow">Enkripsi</span><small className="muted">AES-256 (PIN)</small></div>
        <div className="set-row"><span className="grow">Backup</span><small className="muted">Google Drive, terenkripsi</small></div>
      </div>
    </div>
  );
}

const CHANGES = [
  ['5.9', ['Utang & piutang otomatis dikelompokkan berdasarkan nama pihak/vendor yang sama, dengan rincian tiap pinjaman tetap tersimpan di dalamnya']],
  ['5.8', ['Transaksi di Beranda dibuat stack vertikal ringkas, ketuk untuk lihat per hari', 'Widget Beranda lebih hemat tempat saat kosong', 'Ikon aplikasi memakai desain flat minimalis', 'Tombol cari di pill header simetris dan seamless']],
  ['5.7', ['Widget Beranda kustom: buat widget lucu untuk catat pengeluaran 1 ketuk, split bill, cek harga emas live, dan pengingat tagihan', 'Sinkronisasi Google Drive memakai folder CELENGAN']],
  ['5.6', ['Tombol + langsung membuka catat transaksi; tahan untuk menu lengkap', 'Cari dari header setiap halaman', 'Mata uang selain rupiah bisa pakai desimal', 'Isian yang belum disimpan tidak hilang saat sheet tertutup', 'Hapus langsung dengan tombol Urungkan untuk semua data', 'Sheet, kartu, dan kalender mengikuti jari dan bisa ditangkap di tengah gerakan', 'Bisa dibuka offline, dan update tidak pernah memotong saat kamu mengetik', 'Peringatan jelas kalau penyimpanan HP penuh', 'Tombol lebih mudah disentuh dan teks lebih kontras']],
  ['5.5', ['Scan struk lebih akurat: kertas struk dipotong dan diperbesar dulu, total dicek silang dengan tunai, kembalian, subtotal, dan pajak', 'Salah baca angka di struk (O jadi 0, Tota1, 25.000,-) dibereskan otomatis', 'Geser kartu ke kiri untuk kartu berikutnya, sama arahnya dengan titik penanda', 'Menarik kartu ke tumpukan sekarang memakai pegas yang mengikuti kecepatan jari, lebih halus', 'Pilih kartu: tombol Lihat semua per bank, dan Belum ada? untuk foto kartu sendiri', 'Hapus sekarang bisa diurungkan: tombol Urungkan muncul beberapa detik', 'Geser transaksi ke kiri untuk hapus, ke kanan untuk mencatatnya lagi hari ini', 'Transaksi yang sering muncul jadi tombol cepat di layar catat', 'Hasil scan menandai bagian yang perlu dicek lagi', 'Cari transaksi lebih pintar: gopay desember >100rb', 'Muncul pemberitahuan saat versi baru siap, dan penanda saat offline', 'Ringkasan minggu lalu di Beranda setiap Senin sampai Rabu', 'Teks kecil sedikit diperbesar agar lebih mudah dibaca']],
  ['5.4', ['Tambah kartu lebih ringkas: pilih jenis, geser deretan kartu kecil, lalu isi informasinya', 'Isi informasi kartu dari foto: bank, nama kartu, dan 4 digit terakhir terbaca otomatis di HP', 'E-wallet tanpa 4 digit terakhir, tunai cukup nama saja', 'Desain baru untuk tunai: Mint, Koral, Lilac, Samudra, Mentari, Malam, Sage, Mono']],
  ['5.3', ['Saat menambah akun, galeri kartu hanya menampilkan kartu sesuai jenisnya: e-wallet saja untuk E-Wallet, kartu kredit saja untuk Kredit, kartu debit saja untuk Debit']],
  ['5.2', ['Tarik kartu yang terbuka ke bawah untuk mengembalikannya ke tumpukan: kartu mengikuti jari, tumpukannya membuka, lalu kartu lain menutup di atasnya. Tiket juga bisa', 'Geser kartu ke samping sekarang mengikuti jari', 'Ikon kategori melompat ke pesan di atas saat transaksi tersimpan, dan koin berhamburan saat tagihan lunas atau uang masuk', 'Tarik layar utama ke bawah, ada yang mengintip', 'Angka yang diketik, pilihan, sakelar, dan pesan kecil bergerak lebih halus']],
  ['5.1', ['Scan struk baru: kamera langsung di dalam Celengan, garis pindai pelangi, dan kata-kata di struk menyala saat terbaca', 'Cahaya warna-warni mengalir di tepi layar selama struk dibaca, lalu hasilnya naik dari bawah', 'Tutup hasilnya untuk langsung memindai struk berikutnya. Ada senter dan pilihan dari galeri', 'Dipakai juga untuk struk bensin dan split bill. E-tiket dan mutasi rekening mendapat animasi yang sama']],
  ['5.0', ['Kalender tagihan kini berisi logo tiap tagihan di tanggalnya, dengan +1 kalau lebih dari satu dan centang kalau sudah lunas. Geser ke samping untuk ganti bulan', 'Kartu tagihan terbuka di tempat: jatuh tempo, jadwal, rekening, lalu Tandai lunas dengan layar konfirmasi baru', 'Logo merek otomatis dari nama tagihan (Netflix, Spotify, Telkomsel, PLN, BPJS, dan puluhan lainnya), tetap bisa diganti emoji', 'Statistik: tombol atur untuk mencari, mengurutkan, dan mengelompokkan transaksi. Pilih kategori di cincin untuk menyaring daftarnya', 'Kekayaan: tiap kelompok aset bisa dibuka di tempat', 'Gerakan di seluruh halaman ini lebih halus dan seragam']],
  ['4.9', ['Tagihan bisa sekali saja, atau berulang tiap berapa hari / bulan yang kamu ketik sendiri. Pulsa tiap 30 hari: 23 Des maju ke 22 Jan', 'Perbaikan: tanggal jatuh tempo bisa dikosongkan dan diketik ulang, tidak lagi tersangkut di angka 1', 'Ikon dan kategori tagihan terisi otomatis dari namanya', 'Halaman Kekayaan tidak lagi bisa tergeser ke kanan', 'Dock lebih rapi: jarak ikon rata dan lingkaran aktif pas dengan ujungnya']],
  ['4.8', ['Tampilan baru: Ringkasan, Statistik, Kartu, dan Tagihan dengan grafik penuh sampai tepi kartu. Geser jari di Tren untuk melihat tiap hari', 'Tombol siang / malam di Beranda dengan animasi cair. Mode malam kini hitam penuh (hemat baterai di layar AMOLED)', 'Dock baru: Beranda, Kartu, +, Dompet, Tiket, dengan tombol + besar dan gerakan yang memantul', 'Catatan bensin cukup difoto: BBM, RON, liter, harga, dan rekening terisi sendiri, juga dari struk pudar atau miring', 'Pilih motor atau mobil lengkap dengan merk, tipe, warna, dan siluetnya. Odometer juga bisa difoto', 'Pemberitahuan versi baru jadi satu baris kecil dengan tombol X, sisanya cukup titik di ikon Pengaturan']],
  ['4.7', ['Catatan bensin: scan struk SPBU, isi km, lalu km per liter dan rupiah per km dihitung dari penuh ke penuh, untuk beberapa kendaraan', 'Catat pakai suara: sebut “kopi 25 ribu pakai GoPay, parkir 5 ribu” dan semuanya terisi, tinggal diperiksa', 'Perbaikan: menggabungkan backup kini ikut membawa tiket, e-money, utang, dan split bill']],
  ['4.6', ['APK: transaksi dari notifikasi dan SMS bank tinggal dipilih kategorinya langsung di daftar Menunggu ditinjau', 'Kategori untuk toko atau orang yang sama, dan rekening untuk aplikasi yang sama, diingat untuk berikutnya', 'Celengan memberi notifikasi tiap ada transaksi baru, ketuk untuk memilih kategori (bisa dimatikan)', 'Pesan OTP dan promo tidak ikut disimpan, dan transaksi yang mungkin dobel diberi tanda', 'Perbaikan: membatalkan Ubah tidak lagi menghapus transaksi dari daftar']],
  ['4.5.2', ['Back kembali ke halaman sebelumnya, bukan selalu ke Beranda, di posisi scroll yang sama', 'Pemberitahuan versi baru hilang begitu update terpasang, dan bisa ditutup dengan tombol X', 'Ketuk pemberitahuan untuk langsung mengunduh dan memasang versi baru']],
  ['4.5.1', ['Tombol/gesture back tidak lagi menutup aplikasi: back menutup halaman atau menu yang terbuka, lalu kembali ke Beranda. Keluar aplikasi hanya lewat tombol home atau swipe ke atas']],
  ['4.5', ['Split bill: bagi per item atau rata, service dan pajak (PB1/PPN) dihitung seperti di restoran, diskon, ongkir, dan pembulatan', 'Tandai teman yang ditraktir atau jadi donatur, lalu centang siapa yang sudah transfer', 'Kirim rincian ke WhatsApp, atau catat bagianmu sendiri sebagai pengeluaran', 'Scan struk langsung jadi daftar item, service dan pajaknya ikut terbaca', 'Kalkulator cepat: total dibagi berapa orang, dikurangi donatur dan yang ditraktir']],
  ['4.4', ['Impor e-tiket lebih pintar: tiket pesawat Traveloka/Tiket.com terbaca lengkap (maskapai, nomor penerbangan, bandara dan terminal, jam berangkat dan tiba, kode PNR, semua penumpang, bagasi)', 'Voucher hotel terbaca lengkap: nama hotel, alamat, check-in dan check-out, jumlah malam, tipe kamar, tamu, permintaan khusus, telepon hotel', 'Tiket pulang-pergi diberi judul "Pulang ke …"', 'Impor tiket yang sama dua kali tidak lagi membuat duplikat']],
  ['4.3.1', ['Perbaikan: Backup sekarang, Bagikan, dan Unduh backup gagal dengan pesan "Maximum call stack size exceeded" saat data sudah besar (foto kartu, gambar tiket)']],
  ['4.3', ['Perbaikan APK: Ekspor ke Excel, template, dan Unduh backup kini tersimpan di folder Download/Celengan', 'APK: backup Google Drive lewat server Google Sheets (folder Celengan Sync), tanpa jendela login Google', 'Web: kalau bagikan backup gagal, otomatis diunduh']],
  ['4.2', ['Utang & Piutang: pinjam ke siapa, berapa, berapa kali cicil, jatuh tempo, jaminan, catatan', 'Hitung otomatis per cicilan, total bunga, dan tanggal lunas (tanpa bunga, flat per bulan, atau anuitas per tahun)', 'Jadwal cicilan lengkap, tombol Bayar / Terima yang bisa ikut tercatat sebagai transaksi', 'Sisa utang dan piutang masuk ke Kekayaan bersih, cicilan yang dekat jatuh tempo diingatkan', 'Ada di menu Uang → Utang dan tombol + → Catat utang / piutang']],
  ['4.1', ['Tombol Cek update di Pengaturan → Tentang: sekali ketuk langsung memperbarui', 'Web: versi baru dimuat otomatis', 'APK: versi terbaru diunduh dari GitHub dan layar pasang terbuka otomatis']],
  ['4.0', ['Aplikasi Android (APK) di GitHub Releases, dibangun otomatis', 'APK: tempel kartu e-money ke HP untuk baca saldo & riwayat (Flazz, e-money Mandiri, TapCash, JakCard, KMT; BRIZZI sebagian)', 'APK: notifikasi tiket tepat waktu walau aplikasi tertutup, tetap jalan setelah HP restart', 'APK: bagikan e-tiket, struk, atau screenshot mutasi (gambar/PDF) langsung ke Celengan', 'APK: pemberitahuan versi baru di Beranda']],
  ['3.5', ['Dompet E-money terpisah: Flazz, e-money Mandiri, BRIZZI, TapCash, JakCard, KMT', 'Catat cepat sekali ketuk: Tol, KRL, MRT, Transjakarta, Parkir, Isi ulang (nominal diingat)', 'Perbarui riwayat dan saldo dari screenshot cek saldo aplikasi bank, atau cocokkan saldo manual', 'Peringatan saldo menipis di kartu dan di Beranda', 'Tab Tiket kini bernama Dompet: Tiket & paspor + E-money']],
  ['3.4', ['Hitung mundur perjalanan langsung di Beranda dan Tiket, berdetak tiap detik', 'Notifikasi tiket: check-in online dibuka, waktunya ke bandara/stasiun, 1 jam sebelum boarding, check-in & check-out hotel', 'Ketuk notifikasi langsung membuka tiketnya', 'Tambah ke Kalender ikut memasang semua pengingat supaya tetap tepat waktu walau Celengan tertutup']],
  ['3.3', ['Impor e-tiket dari Traveloka, Tiket.com, Agoda, KAI Access, maskapai: Bagikan ke Celengan, atau pilih screenshot / PDF', 'Kode QR / barcode asli dipotong dari e-tiket, siap dipindai saat check-in', 'Jenis tiket Hotel: check-in, check-out, malam, kamar, alamat', 'Tombol Kalender (dengan pengingat), Maps, dan lihat e-tiket asli', 'Apa pun yang dibagikan ke Celengan bisa disimpan sebagai tiket, struk, atau mutasi']],
  ['3.2', ['Scan mutasi rekening: screenshot riwayat bank atau e-wallet (BCA, Livin, BRImo, GoPay, dll.), semua baris jadi transaksi sekaligus', 'Bisa pilih beberapa screenshot sekaligus, baris yang sama tidak dobel', 'Kategori ditebak otomatis, transaksi yang sudah tercatat ditandai dan tidak ikut disimpan', 'Ketuk nominal untuk membalik masuk/keluar, ketuk kategori untuk mengganti']],
  ['3.1.1', ['Perbaikan: menu Aset/Tagihan/Pengeluaran tidak lagi membuka menu Tambah yang tersembunyi', 'Tombol kartu selalu membuka halaman Kartu (menambah ada di tombol +)']],
  ['3.1', ['Dock kaca cair baru: 5 tombol (Uang, Kartu, Tambah, Tiket, Beranda), tetesan kaca yang meluncur dengan efek pegas dan bisa digeser', 'Kaca membiaskan isi di belakangnya, kilaunya mengikuti kemiringan HP', 'Kaca pembesar melayang di setiap halaman: cari fitur, kartu, tagihan, transaksi', 'Kembali dari halaman kartu: kartu mengecil kembali ke tumpukan']],
  ['3.0.1', ['Perbaikan: memulihkan data dari HP lain tidak lagi memutus Google Sheets di HP ini']],
  ['3.0', ['Dompet Tiket baru: boarding pass pesawat, tiket kereta, konser, bioskop, paspor, kartu member', 'Kode QR dan barcode siap dipindai, bisa diperbesar', 'Paspor mengingatkan kalau masa berlaku kurang dari 6 bulan', 'Menu Bagian dan tombol + punya Tiket']],
  ['2.10', ['Semua kartu bank kini mirip aslinya: BNI, CIMB Niaga, Permata, Danamon, UOB, Jago, SeaBank, blu, Jenius, OVO, DANA, ShopeePay, Amex, Citi, HSBC, DBS Treasures, dan kartu BCA/Mandiri/BRI lainnya', 'Logo BCA dan Mandiri lebih rapi', 'Kartu yang sudah pakai desain bank lama otomatis ikut berubah']],
  ['2.9', ['Font bawaan HP, huruf lebih ringan dan tidak kaku', 'Semua angka besar bisa diketuk: Ringkasan, Tagihan, Kekayaan bersih, Target membuka rinciannya', 'Ketuk angka tidak lagi memunculkan pencarian Google']],
  ['2.8', ['9 desain kartu vektor mirip aslinya: BCA Black, BCA Prioritas, OCBC Premier, Mandiri Prioritas, Mandiri Bonvoy, BRI Prioritas, DBS live fresh, GoPay, SPayLater', 'Di halaman kartu: geser kiri/kanan untuk pindah kartu', 'Ketuk saldo, limit, tagihan, uang masuk/keluar untuk lihat detailnya']],
  ['2.7', ['Cari gambar kartu langsung di aplikasi: ketik nama kartu, ketuk gambarnya', 'Tempel gambar atau tautan gambar kartu yang kamu salin']],
  ['2.6', ['Dock kaca baru: 3 tombol (Bagian, Tambah, Menu) dengan menu melayang', 'Kaca gelap di tema gelap, kaca bening di tema terang', 'Server Google Sheets lebih aman dari folder ganda']],
  ['2.5', ['Google Sheets sebagai server gratis di akun Google-mu', 'Data otomatis tersalin ke Google Sheet (bisa dibuka di laptop)', 'Sinkron ke HP lain dengan kode sinkron', 'Scan struk pakai Google OCR (gratis)']],
  ['2.4', ['Scan struk Standar: gratis, dibaca langsung di HP', 'Pilih Standar atau AI (Haiku) di Pengaturan → Scan struk', 'Hasil Standar bisa dibaca ulang dengan AI sekali ketuk']],
  ['2.3', ['Scan struk dengan AI Claude Haiku (sekitar Rp10 per scan): tombol kamera di tengah dock', 'Toko, tanggal, total, item, kategori, dan kartu terisi otomatis']],
  ['2.2', ['Pengaman data: salinan otomatis harian + sebelum data diganti, bisa dikembalikan', 'Perbaikan bug demo yang menyembunyikan data asli', 'Coba demo di profil terpisah', 'Impor dari Excel / CSV dengan template', 'Ekspor semua ke Excel', 'Kirim backup ke HP lain (WA, Telegram, Drive), gabungkan atau ganti', 'Dasbor Ringkasan', 'Saran tagihan rutin & peringatan tagihan naik/turun', 'Jenis tagihan: KPR, Utang, Piutang', 'Kartu bisa dibalik untuk melihat nomor', 'Animasi pegas yang lebih halus, tab meluncur, angka bergulir']],
  ['2.0', ['Profil Pribadi / Bisnis', 'Pilihan bahasa: Indonesia, English, 中文, 日本語, Español', 'Streak harian 🔥', 'Tampilan: warna aksen, gaya tumpukan kartu, desimal, simbol, warna nominal', 'Keypad kalkulator', 'Halaman awal pilihan', 'Kategori bergaya grid + kategori aset sendiri', 'Aturan kategori otomatis', 'Impor CSV', 'Kesehatan data', 'Harga kripto otomatis', 'Pengingat tagihan', 'Tur aplikasi']],
  ['1.5', ['Face ID / sidik jari', 'Harga emas & kurs otomatis', 'Keluar dari demo']],
  ['1.4', ['Backup terenkripsi + Google Drive otomatis', 'Pengingat backup 3 hari']],
  ['1.3', ['PIN & kunci aplikasi', 'Nomor kartu terenkripsi', 'Foto kartu asli']],
  ['1.2', ['Animasi ala iOS', 'Preset kartu bank']],
];
function WhatsNewPage() {
  return (
    <div className="screen">
      <PageHeader title="Apa yang baru" />
      {CHANGES.map(([v, items]) => (
        <div key={v} className="card">
          <b>Versi {v}</b>
          <ul className="changes">{items.map((x) => <li key={x}>{x}</li>)}</ul>
        </div>
      ))}
    </div>
  );
}

// ---------- Cek update ----------
function UpdateCard() {
  const [ver, setVer] = useState(VERSION);
  const [st, setSt] = useState({ status: 'idle' }); // idle | checking | latest | updating | downloading | error
  useEffect(() => { currentVersion(VERSION).then(setVer); }, []);
  useEffect(() => {
    if (!isNative || !NativeUpdateListen) return;
    const sub = NativeUpdateListen((d) => setSt(d.ok ? { status: 'install' } : { status: 'error', msg: 'Unduhan gagal, coba lagi' }));
    return () => sub?.then?.((h) => h.remove());
  }, []);
  const run = async () => {
    setSt({ status: 'checking' });
    try {
      const r = await checkAndUpdate(ver);
      setSt(r);
      localStorage.setItem('celengan.lastUpdateCheck', String(Date.now()));
    } catch (e) {
      setSt({ status: 'error', msg: e?.code === 'need-permission' ? 'Izinkan "Pasang aplikasi tak dikenal" untuk Celengan, lalu ketuk Cek update lagi.' : e?.message || 'Gagal memeriksa pembaruan' });
    }
  };
  const waiting = (() => { try { const u = JSON.parse(localStorage.getItem('celengan.upd')); return u && cmpVersion(u.version, ver) > 0 ? u.version : ''; } catch { return ''; } })();
  const msg = {
    idle: isNative && waiting ? `Versi ${waiting} sudah tersedia. Ketuk Cek update untuk memasang.` : isNative ? 'Ketuk untuk memeriksa APK terbaru di GitHub.' : 'Ketuk untuk memuat versi web terbaru.',
    checking: 'Memeriksa…',
    latest: 'Sudah versi terbaru ✓',
    updating: `Memperbarui ke ${st.version}… aplikasi dimuat ulang sebentar lagi`,
    downloading: `Mengunduh Celengan ${st.version}… layar pemasangan akan terbuka otomatis`,
    install: 'Unduhan selesai. Ketuk Pasang di layar Android.',
    error: st.msg,
  }[st.status];
  const busy = st.status === 'checking' || st.status === 'updating' || st.status === 'downloading';
  return (
    <div className="card update-card">
      <div className="row between">
        <div>
          <div className="strong">Celengan {ver}</div>
          <small className="muted">{isNative ? 'Aplikasi Android' : 'Versi web'}</small>
        </div>
        <button className="btn primary" onClick={run} disabled={busy}><RefreshCw size={16} className={busy ? 'spin' : ''} aria-hidden="true" /> {busy ? 'Memeriksa' : 'Cek update'}</button>
      </div>
      <small className={'block mt8 ' + (st.status === 'error' ? 'bad-text' : st.status === 'latest' ? 'good-text' : 'muted')} role="status">{msg}</small>
    </div>
  );
}
