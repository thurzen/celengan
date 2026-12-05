import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { House, CreditCard, PieChart, CalendarClock, Landmark, Plus, Camera } from 'lucide-react';
import { useReceiptCapture } from './receipt.jsx';
import { useSheetsAutoPush } from './sheets.jsx';
import { useStore, demoState } from './store.jsx';
import { useNav, Toaster, toast } from './ui.jsx';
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

const TABS = [
  ['home', 'Beranda', House],
  ['cards', 'Kartu', CreditCard],
  ['stats', 'Statistik', PieChart],
  ['bills', 'Tagihan', CalendarClock],
  ['worth', 'Kekayaan', Landmark],
];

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
    const order = TABS.map((x) => x[0]);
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
      </main>
      <Chrome tab={tab} go={go} onAdd={() => nav.sheet(() => <AddTxn />, { tall: true })} />
      <Toaster />
    </>
  );
}

// Dock that folds down to one icon while scrolling down (unfolds on scroll up),
// plus a compact title bar that replaces the large title.
const SHORT = { worth: 'Aset' };

function Chrome({ tab, go, onAdd }) {
  const [mini, setMini] = useState(false);
  const scan = useReceiptCapture();
  const pill = useRef(null);
  const [ind, setInd] = useState({ opacity: 0 });
  useLayoutEffect(() => {
    const place = () => {
      const el = pill.current?.querySelector('.dock-btn.on');
      if (!el) return;
      setInd({ left: el.offsetLeft, width: el.offsetWidth, opacity: 1 });
    };
    place();
    const t = setTimeout(place, 560);
    window.addEventListener('resize', place);
    return () => { clearTimeout(t); window.removeEventListener('resize', place); };
  }, [tab, mini]);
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
        else if (y > last + 6) setMini(true);
        else if (y < last - 10) setMini(false);
        last = y;
      });
    };
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, [tab]);
  const label = TABS.find((t) => t[0] === tab)?.[1];
  return (
    <>
      <div className={'minibar' + (bar ? ' show' : '')}>{label === 'Statistik' ? 'Pengeluaran' : label}</div>
      <nav className={'dock' + (mini ? ' mini' : '')}>
        <div className="dock-pill" ref={pill} onClick={() => mini && setMini(false)}>
          <span className="dock-ind" style={ind} />
          {TABS.map(([id, l, Icon], i) => [
            i === 2 && (
              <button key="scan" className="dock-scan" aria-label="Scan struk" onClick={(e) => { if (mini) { e.stopPropagation(); setMini(false); return; } navigator.vibrate?.(10); scan.open(false); }} onContextMenu={(e) => { e.preventDefault(); scan.open(true); }}>
                <span className="dock-scan-ring"><Camera size={22} strokeWidth={2.3} /></span>
              </button>
            ),
            <button
              key={id}
              className={'dock-btn' + (tab === id ? ' on' : '')}
              onClick={(e) => {
                if (mini) { e.stopPropagation(); setMini(false); return; }
                if (id === tab) window.scrollTo({ top: 0, behavior: 'smooth' });
                else go(id);
              }}
              aria-label={l}
            >
              <Icon size={21} strokeWidth={tab === id ? 2.4 : 1.9} />
              <span>{SHORT[id] || l}</span>
            </button>,
          ])}
        </div>
        {scan.input}
        <button className="fab" onClick={onAdd} aria-label="Catat transaksi">
          <Plus size={26} strokeWidth={2.6} />
        </button>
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
