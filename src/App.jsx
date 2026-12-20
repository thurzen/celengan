import { Peek } from './delight.jsx';
import { PassesTab, PassEditor } from './screens/Passes.jsx';
import { LiquidDock } from './dock.jsx';
import { SearchFab } from './search.jsx';
import { useStatementCapture, statementFromFiles } from './statementUI.jsx';
import { ShareChooser, takeSharedFiles, useTicketImport } from './ticketImport.jsx';
import { receiptFromFile } from './receipt.jsx';
import { useTicketAlerts } from './tripAlerts.js';
import { PassDetail } from './screens/Passes.jsx';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Ticket } from 'lucide-react';
import { useReceiptCapture } from './receipt.jsx';
import { useSheetsAutoPush } from './sheets.jsx';
import { useStore, demoState } from './store.jsx';
import { useNav, Toaster, toast } from './ui.jsx';
import { AppStatus } from './status.jsx';
import { Settings, VERSION } from './screens/Settings.jsx';
import { AccountEditor, CardDetail } from './screens/Cards.jsx';
import { BillEditor } from './screens/Bills.jsx';
import { AssetEditor } from './screens/Worth.jsx';
import { DebtEditor } from './screens/Debts.jsx';
import { FuelHome, FuelEditor } from './screens/Fuel.jsx';
import { VoiceSheet } from './voiceUI.jsx';
import { SplitHome, SplitDetail, QuickSplit } from './screens/Split.jsx';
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
import { enterDemo, exitDemo } from './demo.jsx';
import { RecoverCard } from './safety.jsx';
import { useWidgetSync, useNativeActions, InboxPage, takeNativeShared } from './native.jsx';
import { storageKey, activeProfileId } from './profiles.js';
import { safeSet } from './persist.js';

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
  useTicketAlerts();
  useWidgetSync();
  useSheetsAutoPush();
  useNativeActions((a) => {
    if (a === 'add') nav.sheet(() => <AddTxn />, { tall: true });
    else if (a === 'inbox') nav.page(() => <InboxPage />);
    else if (a.startsWith('share:')) nav.sheet(() => <AddTxn shared={a.slice(6)} />, { tall: true });
    else if (a.startsWith('pass:')) { const id = a.slice(5); go('passes'); setTimeout(() => nav.page(() => <PassDetail id={id} />), 300); }
    else if (a === 'sharefiles') takeNativeShared().then((files) => files.length && nav.sheet(() => <ShareChooser files={files} onReceipt={(f) => receiptFromFile(nav, f)} onStatement={(fs) => statementFromFiles(nav, fs)} />));
  });
  useEffect(() => { installTranslator(s.lang); }, [s.lang]);
  // no slideshow on first open: hints appear in place, once, where they are useful (see Hint in ui.jsx)

  // theme
  useEffect(() => {
    const apply = () => {
      const dark = s.theme === 'dark' || (s.theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
      document.documentElement.dataset.theme = dark ? 'dark' : 'light';
      applyAccent(s.accent, dark);
      document.documentElement.dataset.colorAmounts = s.colorAmounts === false ? 'off' : 'on';
      document.querySelectorAll('meta[name=theme-color]').forEach((m) => { m.removeAttribute('media'); m.setAttribute('content', dark ? '#000000' : '#f7f7f5'); });
    };
    apply();
    const mq = matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [s.theme, s.accent, s.colorAmounts]);

  // privacy on open + shared text from bank notifications (PWA share target)
  // Tabs visited before this one, newest last, so back returns to the previous page (and its scroll position)
  const here = useRef({ tab, sub });
  here.current = { tab, sub };
  const trail = useRef([]);
  const scrolls = useRef({});
  const show = (t, sb, y = 0) => {
    setDir(TABS.indexOf(t) >= TABS.indexOf(here.current.tab) ? 'from-right' : 'from-left');
    setTab(t);
    setSub(sb);
    requestAnimationFrame(() => requestAnimationFrame(() => window.scrollTo(0, y)));
  };
  const go = (t, sb = null) => {
    const cur = here.current;
    if (t !== cur.tab || sb !== cur.sub) trail.current = [...trail.current, { ...cur, y: window.scrollY }].slice(-20);
    // each tab comes back where it was left
    scrolls.current[cur.tab + (cur.sub || '')] = window.scrollY;
    show(t, sb, scrolls.current[t + (sb || '')] || 0);
  };
  useEffect(() => {
    const onBack = () => {
      const prev = trail.current.pop();
      if (prev) show(prev.tab, prev.sub, prev.y);
      else if (here.current.tab !== 'home') show('home', null);
    };
    window.addEventListener('celengan:back-root', onBack);
    return () => window.removeEventListener('celengan:back-root', onBack);
  }, []);

  useEffect(() => {
    if (s.hideOnOpen) setSettings({ hide: true });
    const p = new URLSearchParams(location.search);
    const shared = [p.get('title'), p.get('text'), p.get('url')].filter(Boolean).join(' ');
    if (p.get('pass') && state.onboarded) {
      // opened from a ticket notification
      const id = p.get('pass');
      history.replaceState(history.state, '', location.pathname);
      go('passes');
      setTimeout(() => nav.page(() => <PassDetail id={id} />), 300);
    } else if (p.get('sharefiles') && state.onboarded) {
      history.replaceState(history.state, '', location.pathname);
      takeSharedFiles().then((files) => {
        if (!files.length) return toast('File yang dibagikan tidak terbaca');
        nav.sheet(() => <ShareChooser files={files} onReceipt={(f) => receiptFromFile(nav, f)} onStatement={(fs) => statementFromFiles(nav, fs)} />);
      });
    } else if (shared && state.onboarded) {
      history.replaceState(history.state, '', location.pathname);
      setTimeout(() => nav.sheet(() => <AddTxn shared={shared} />, { tall: true }), 200);
    } else if (p.get('add') != null && state.onboarded) {
      history.replaceState(history.state, '', location.pathname);
      setTimeout(() => nav.sheet(() => <AddTxn />, { tall: true }), 200);
    }
  }, []);

  // an emptied demo profile (bug in 2.0) must never hide the real data: go back to it
  if (!state.onboarded && activeProfileId() === 'demo') { exitDemo(); return null; }
  if (!state.onboarded) return <Onboarding />;
  if (locked) return <LockScreen onUnlock={unlock} />;

  return (
    <>
      <main className={'app enter ' + dir} key={tab + (sub || '')}>
        {tab === 'home' && <HomeTab go={go} />}
        {tab === 'cards' && <CardsTab />}
        {tab === 'stats' && <StatsTab />}
        {tab === 'bills' && <BillsTab />}
        {tab === 'worth' && <WorthTab key={sub || 'w'} initial={sub} />}
        {tab === 'passes' && <PassesTab key={sub || 'p'} initial={sub} />}
      </main>
      <Chrome tab={tab} go={go} onAdd={() => nav.sheet(() => <AddTxn />, { tall: true })} />
      <Peek />
      <Toaster />
      <AppStatus version={VERSION} />
    </>
  );
}

// Shell chrome: the liquid glass dock (5 buttons), the floating search, and the title bar that slides in on scroll.
const TITLES = { home: 'Beranda', cards: 'Kartu', stats: 'Pengeluaran', bills: 'Tagihan', worth: 'Aset', passes: 'Dompet' };

function Chrome({ tab, go, onAdd }) {
  const nav = useNav();
  const scan = useReceiptCapture();
  const stmt = useStatementCapture();
  const tix = useTicketImport();
  const [bar, setBar] = useState(false);
  useEffect(() => {
    let raf = 0;
    const on = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const y = window.scrollY;
        document.documentElement.style.setProperty('--tc', Math.min(1, Math.max(0, y / 60)));
        setBar(y > 64);
      });
    };
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, [tab]);

  const sheet = (el) => nav.sheet(() => el, { tall: true });
  const addCard = () => sheet(<AccountEditor />);
  const sheetAdd = (k) => sheet(k === 'bill' ? <BillEditor /> : k === 'asset' ? <AssetEditor /> : k === 'debt' ? <DebtEditor /> : <PassEditor />);
  const actions = useMemo(() => ({
    settings: () => nav.page(() => <Settings />),
    sheets: () => import('./sheets.jsx').then(({ SheetsPage }) => nav.page(() => <SheetsPage />)),
    addTxn: onAdd,
    scan: () => scan.open(false),
    statement: () => stmt.open(),
    importTicket: () => tix.open(),
    fuel: () => nav.page(() => <FuelHome />),
    fuelAdd: () => sheet(<FuelEditor />),
    voice: () => sheet(<VoiceSheet />),
    split: () => nav.page(() => <SplitHome />),
    splitNew: () => import('./screens/Split.jsx').then(({ SplitEditor }) => nav.page(() => <SplitEditor />)),
    splitQuick: () => sheet(<QuickSplit />),
    splitOpen: (id) => nav.page(() => <SplitDetail id={id} />),
    addCard,
    add: sheetAdd,
    card: (id) => { go('cards'); setTimeout(() => nav.page(() => <CardDetail id={id} />), 260); },
    txn: (t) => sheet(<AddTxn initial={t} />),
  }), [go, onAdd]);

  return (
    <>
      <div className={'minibar' + (bar ? ' show' : '')}>{TITLES[tab]}</div>
      <LiquidDock tab={tab} go={go} onAdd={onAdd} onAddCard={addCard} scan={scan} onStatement={stmt.open} onImportTicket={tix.open} sheetAdd={sheetAdd} onSplit={() => nav.page(() => <SplitHome />)} onFuel={() => nav.page(() => <FuelHome />)} onVoice={() => sheet(<VoiceSheet />)} />
      {stmt.input}
      {tix.input}
      <SearchFab go={go} actions={actions} />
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
    safeSet(storageKey(), JSON.stringify(st));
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
      <AppStatus version={VERSION} />
    </div>
  );
}
