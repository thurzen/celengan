import { PassesTab, PassEditor } from './screens/Passes.jsx';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { House, CreditCard, CalendarClock, Plus, Briefcase, ShoppingCart, LayoutGrid, X, ArrowUpDown, ScanLine, Image as ImageIcon, Settings as Gear, Ticket } from 'lucide-react';
import { useReceiptCapture } from './receipt.jsx';
import { useSheetsAutoPush } from './sheets.jsx';
import { useStore, demoState } from './store.jsx';
import { useNav, Toaster, toast } from './ui.jsx';
import { Settings } from './screens/Settings.jsx';
import { AccountEditor } from './screens/Cards.jsx';
import { BillEditor } from './screens/Bills.jsx';
import { AssetEditor } from './screens/Worth.jsx';
import { uid } from './lib.js';
import { HomeTab } from './screens/Home.jsx';
import { CardsTab } from './screens/Cards.jsx';
import { StatsTab } from './screens/Stats.jsx';
import { BillsTab } from './screens/Bills.jsx';
import { WorthTab } from './screens/Worth.jsx';
import { AddTxn } from './screens/Txn.jsx';
import { LockScreen, useAppLock } from './pin.jsx';
import { useAutoDrive } from './backup.jsx';
import { useDailyMarket } from './market.js';
import { applyAccent } from './appearance.jsx';
import { useBillReminders } from './notify.jsx';
import { installTranslator } from './i18n.jsx';
import { Tour } from './tour.jsx';
import { enterDemo, exitDemo } from './demo.jsx';
import { RecoverCard } from './safety.jsx';
import { useWidgetSync, useNativeActions, InboxPage } from './native.jsx';
import { storageKey, activeProfileId } from './profiles.js';

const TABS = ['home', 'cards', 'stats', 'bills', 'worth', 'passes'];

export default function App() {
  const { state, s, setSettings, bal } = useStore();
  const nav = useNav();
  const [tab, setTab] = useState(() => sessionStorage.getItem('celengan.tab') || s.startTab || 'home');
  useEffect(() => sessionStorage.setItem('celengan.tab', tab), [tab]);
  const [sub, setSub] = useState(null);
  const [dir, setDir] = useState('');
  const [locked, unlockApp] = useAppLock();
  const [unlockedAt, setUnlockedAt] = useState(0);
  const unlock = () => { unlockApp(); setUnlockedAt(Date.now()); };
  useAutoDrive(unlockedAt);
  useDailyMarket();
  useBillReminders(bal);
  useWidgetSync();
  useSheetsAutoPush();
  useNativeActions((a) => {
    if (a === 'add') nav.sheet(() => <AddTxn />, { tall: true });
    else if (a === 'inbox') nav.page(() => <InboxPage />);
    else if (a.startsWith('share:')) nav.sheet(() => <AddTxn shared={a.slice(6)} />, { tall: true });
  });
  useEffect(() => { installTranslator(s.lang); }, [s.lang]);
  useEffect(() => {
    if (state.onboarded && !s.tourDone && !locked) setTimeout(() => nav.sheet(() => <Tour onDone={() => setSettings({ tourDone: true })} />, { tall: true }), 600);
  }, [state.onboarded, locked]);

  // theme
  useEffect(() => {
    const apply = () => {
      const dark = s.theme === 'dark' || (s.theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
      document.documentElement.dataset.theme = dark ? 'dark' : 'light';
      applyAccent(s.accent, dark);
      document.documentElement.dataset.colorAmounts = s.colorAmounts === false ? 'off' : 'on';
      document.querySelector('meta[name=theme-color]')?.setAttribute('content', dark ? '#0c0d10' : '#f3f2ee');
    };
    apply();
    const mq = matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [s.theme, s.accent, s.colorAmounts]);

  // privacy on open + shared text from bank notifications (PWA share target)
  useEffect(() => {
    if (s.hideOnOpen) setSettings({ hide: true });
    const p = new URLSearchParams(location.search);
    const shared = [p.get('title'), p.get('text'), p.get('url')].filter(Boolean).join(' ');
    if (shared && state.onboarded) {
      history.replaceState(null, '', location.pathname);
      setTimeout(() => nav.sheet(() => <AddTxn shared={shared} />, { tall: true }), 200);
    } else if (p.get('add') != null && state.onboarded) {
      history.replaceState(null, '', location.pathname);
      setTimeout(() => nav.sheet(() => <AddTxn />, { tall: true }), 200);
    }
  }, []);

  // an emptied demo profile (bug in 2.0) must never hide the real data: go back to it
  if (!state.onboarded && activeProfileId() === 'demo') { exitDemo(); return null; }
  if (!state.onboarded) return <Onboarding />;
  if (locked) return <LockScreen onUnlock={unlock} />;

  const go = (t, sb = null) => {
    const order = TABS;
    setDir(order.indexOf(t) >= order.indexOf(tab) ? 'from-right' : 'from-left');
    navigator.vibrate?.(6);
    setTab(t);
    setSub(sb);
    window.scrollTo(0, 0);
  };

  return (
    <>
      <main className={'app enter ' + dir} key={tab + (sub || '')}>
        {tab === 'home' && <HomeTab go={go} />}
        {tab === 'cards' && <CardsTab />}
        {tab === 'stats' && <StatsTab />}
        {tab === 'bills' && <BillsTab />}
        {tab === 'worth' && <WorthTab key={sub || 'w'} initial={sub} />}
        {tab === 'passes' && <PassesTab />}
      </main>
      <Chrome tab={tab} go={go} onAdd={() => nav.sheet(() => <AddTxn />, { tall: true })} />
      <Toaster />
    </>
  );
}

// Glass dock: three buttons. Left opens the sections (cards, spending, bills, assets),
// the middle one adds things, the right one holds home + settings. Each opens a small
// fan of glass buttons above it. Folds smaller while scrolling down.
const SECTIONS = [
  ['passes', 'Tiket', Ticket],
  ['worth', 'Aset', Briefcase],
  ['bills', 'Tagihan', CalendarClock],
  ['stats', 'Pengeluaran', ShoppingCart],
  ['cards', 'Kartu', CreditCard],
];

function Chrome({ tab, go, onAdd }) {
  const nav = useNav();
  const scan = useReceiptCapture();
  const [mini, setMini] = useState(false);
  const [menu, setMenu] = useState(null); // 'sections' | 'add' | 'more'
  const [bar, setBar] = useState(false);
  useEffect(() => {
    let last = window.scrollY, raf = 0;
    const on = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const y = window.scrollY;
        document.documentElement.style.setProperty('--tc', Math.min(1, Math.max(0, y / 60)));
        setBar(y > 64);
        if (y < 40) setMini(false);
        else if (y > last + 6) { setMini(true); setMenu(null); }
        else if (y < last - 10) setMini(false);
        last = y;
      });
    };
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, [tab]);
  useEffect(() => setMenu(null), [tab]);
  useEffect(() => {
    if (!menu) return;
    const esc = (e) => e.key === 'Escape' && setMenu(null);
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [menu]);

  const toggle = (m) => { navigator.vibrate?.(8); setMini(false); setMenu((x) => (x === m ? null : m)); };
  const pick = (fn) => () => { setMenu(null); navigator.vibrate?.(6); setTimeout(fn, 140); };
  const sheet = (el) => nav.sheet(() => el, { tall: true });

  const current = SECTIONS.find((x) => x[0] === tab);
  const LeftIcon = current ? current[2] : CreditCard;
  const label = tab === 'home' ? 'Beranda' : current?.[1];

  const addItems = [
    ['Catat transaksi', ArrowUpDown, onAdd],
    ['Scan struk', ScanLine, () => scan.open(false)],
    ['Struk dari galeri', ImageIcon, () => scan.open(true)],
    ['Tambah kartu', CreditCard, () => sheet(<AccountEditor />)],
    ['Tambah tagihan', CalendarClock, () => sheet(<BillEditor />)],
    ['Tambah aset', Briefcase, () => sheet(<AssetEditor />)],
    ['Tambah tiket', Ticket, () => sheet(<PassEditor />)],
  ];
  const moreItems = [
    ['Pengaturan', Gear, () => nav.page(() => <Settings />)],
    ['Beranda', House, () => (tab === 'home' ? window.scrollTo({ top: 0, behavior: 'smooth' }) : go('home'))],
  ];

  return (
    <>
      <div className={'minibar' + (bar ? ' show' : '')}>{label}</div>
      <div className={'gdock-veil' + (menu ? ' show' : '')} onClick={() => setMenu(null)} />
      <nav className={'gdock' + (mini ? ' mini' : '') + (menu ? ' open' : '')}>
        <div className="gdock-slot left">
          <div className={'gfan' + (menu === 'sections' ? ' show' : '')}>
            {SECTIONS.map(([id, l, Icon], i) => (
              <button key={id} className={'gfan-row' + (tab === id ? ' on' : '')} style={{ '--i': SECTIONS.length - 1 - i }} onClick={pick(() => (id === tab ? window.scrollTo({ top: 0, behavior: 'smooth' }) : go(id)))}>
                <span className="glass gfan-ic"><Icon size={21} strokeWidth={2.1} /></span>
                <span className="glass gfan-label">{l}</span>
              </button>
            ))}
          </div>
          <button className={'glass gdock-btn' + (current ? ' on' : '')} onClick={() => toggle('sections')} aria-label="Bagian">
            {menu === 'sections' ? <X size={24} strokeWidth={2.2} /> : <LeftIcon size={23} strokeWidth={2.1} />}
          </button>
        </div>

        <div className="gdock-slot mid">
          <div className={'glass gmenu' + (menu === 'add' ? ' show' : '')} role="menu">
            {addItems.map(([l, Icon, fn], i) => (
              <button key={l} className="gmenu-row" style={{ '--i': i }} onClick={pick(fn)} role="menuitem">
                <Icon size={20} strokeWidth={2} /><span>{l}</span>
              </button>
            ))}
          </div>
          <button className={'glass gdock-btn big' + (menu === 'add' ? ' turned' : '')} onClick={() => toggle('add')} onContextMenu={(e) => { e.preventDefault(); setMenu(null); onAdd(); }} aria-label="Tambah">
            <Plus size={28} strokeWidth={2.4} />
          </button>
        </div>

        <div className="gdock-slot right">
          <div className={'gfan right' + (menu === 'more' ? ' show' : '')}>
            {moreItems.map(([l, Icon, fn], i) => (
              <button key={l} className={'gfan-row' + (l === 'Beranda' && tab === 'home' ? ' on' : '')} style={{ '--i': moreItems.length - 1 - i }} onClick={pick(fn)}>
                <span className="glass gfan-label">{l}</span>
                <span className="glass gfan-ic"><Icon size={21} strokeWidth={2.1} /></span>
              </button>
            ))}
          </div>
          <button className={'glass gdock-btn' + (tab === 'home' ? ' on' : '')} onClick={() => toggle('more')} aria-label="Menu">
            {menu === 'more' ? <X size={24} strokeWidth={2.2} /> : <LayoutGrid size={23} strokeWidth={2.1} />}
          </button>
        </div>
        {scan.input}
      </nav>
    </>
  );
}

function Onboarding() {
  const { dispatch, state } = useStore();
  const [name, setName] = useState('');
  const [payday, setPayday] = useState(25);
  const ready = () => ({
    ...state,
    onboarded: true,
    settings: { ...state.settings, name: name.trim(), payday },
    accounts: [{ id: uid(), name: 'Dompet', institution: 'Tunai', type: 'cash', design: 'kertas', opening: 0, currency: 'IDR', createdAt: Date.now() }],
  });
  const start = () => dispatch({ type: 'replace', state: ready() });
  // sample data opens in its own profile; your (still empty) profile is waiting when you leave
  const demo = () => {
    const st = ready();
    localStorage.setItem(storageKey(), JSON.stringify(st));
    enterDemo(st);
  };
  return (
    <div className="onb">
      <div className="onb-art">
        <div className="onb-card c1" />
        <div className="onb-card c2" />
        <div className="onb-card c3" />
        <div className="logo-big">
          <img src="./icon.svg" alt="" />
        </div>
      </div>
      <RecoverCard onRestore={(st) => dispatch({ type: 'replace', state: st })} />
      <h1>Celengan</h1>
      <p className="muted">Kartu, tagihan, anggaran, dan kekayaanmu, dalam satu dompet yang rapi. Data tersimpan di HP kamu saja.</p>
      <label className="field">
        <span className="field-label">Nama panggilan</span>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Opsional" />
      </label>
      <label className="field">
        <span className="field-label">Gajian tiap tanggal</span>
        <select value={payday} onChange={(e) => setPayday(Number(e.target.value))}>
          {Array.from({ length: 28 }, (_, i) => i + 1).map((d) => <option key={d} value={d}>{d === 1 ? '1 (awal bulan)' : d}</option>)}
        </select>
      </label>
      <button className="btn primary wide big" onClick={start}>Mulai</button>
      <button className="btn ghost wide" onClick={demo}>
        Coba demo dulu
      </button>
      <Toaster />
    </div>
  );
}
