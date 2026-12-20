import { useEffect, useMemo, useRef, useState } from 'react';
import { Lock, Eye, EyeOff, Copy, Plus, Pencil, ChevronLeft, ChevronRight, ImagePlus, Trash2, Archive, Receipt, CreditCard, Info, ArrowLeftRight, Camera } from 'lucide-react';
import { useStore, ACCOUNT_TYPES, toMain } from '../store.jsx';
import { useNav, setFlyFrom, useFlyIn, CardVisual, Money, Progress, PageHeader, SheetHeader, Field, MoneyInput, Segmented, Chips, Confirm, toast, Empty, HideToggle, Hint } from '../ui.jsx';
import { fmt, nextDayOfMonth, diffDays, MONTHS_LONG, ymd, fileToDataURL, uid, CURRENCIES, fmtDate, pct, cycleRange } from '../lib.js';
import { DESIGNS, BANK_DESIGNS, ART_DESIGNS, GALLERY, CASH_DESIGNS, designById } from '../designs.js';
import { useCardDrag } from '../cardDrag.js';
import { PhotoButtons } from '../photo.jsx';
import { askPin } from '../pin.jsx';
import { encryptText, decryptText, formatCardNumber } from '../secure.js';
import { parseCardText } from '../cardread.js';
import { TxnGroups, AddTxn } from './Txn.jsx';
import { SearchButton } from '../search.jsx';

const FILTERS = [['all', 'Semua'], ['bank', 'Bank'], ['credit', 'Kredit'], ['ewallet', 'E-Wallet'], ['cash', 'Tunai']];

export function creditInfo(a, bal) {
  const used = Math.max(0, -(bal[a.id] || 0));
  const limit = Number(a.limit) || 0;
  const due = a.dueDay ? nextDayOfMonth(a.dueDay) : null;
  return { used, limit, left: limit - used, due, daysLeft: due ? diffDays(new Date(), due) : null };
}

export function CardsTab() {
  const { state, bal, s } = useStore();
  const nav = useNav();
  const [filter, setFilter] = useState('all');
  const list = state.accounts.filter((a) => !a.archived && (filter === 'all' || a.type === filter));

  const summary = useMemo(() => {
    let money = 0, used = 0, limit = 0;
    for (const a of list) {
      const v = toMain(bal[a.id] || 0, a.currency, s);
      if (a.type === 'credit') { used += Math.max(0, -v); limit += toMain(Number(a.limit) || 0, a.currency, s); }
      else money += v;
    }
    // this month's movement on the shown accounts (transfers between them cancel out)
    const now = new Date(), from = ymd(new Date(now.getFullYear(), now.getMonth(), 1)), to = ymd(now);
    const own = new Map(list.filter((a) => a.type !== 'credit').map((a) => [a.id, a]));
    const conv = (v, id) => toMain(v, own.get(id).currency, s);
    let inn = 0, out = 0;
    for (const t of state.txns) {
      if (t.date < from || t.date > to) continue;
      const a = own.has(t.accountId), b = t.type === 'transfer' && own.has(t.toAccountId);
      if (a && b) continue;
      if (a) { if (t.type === 'income') inn += conv(t.amount, t.accountId); else out += conv(t.amount, t.accountId); }
      if (b) inn += conv(t.toAmount ?? t.amount, t.toAccountId);
    }
    const cur = {};
    for (const a of own.values()) { const k = a.currency || s.currency, v = bal[a.id] || 0; cur[k] = cur[k] || { raw: 0, main: 0 }; cur[k].raw += v; cur[k].main += toMain(v, k, s); }
    return { money, used, limit, inn, out, start: money - inn + out, cur: Object.entries(cur).filter(([, c]) => c.main > 0).sort((a, b) => b[1].main - a[1].main) };
  }, [list, bal, s, state.txns]);

  const onlyCredit = filter === 'credit';
  return (
    <div className="screen">
      <div className="top">
        <h1>Kartu</h1>
        <div className="hpill glass">
          <SearchButton />
          <HideToggle />
          <button className="icon-btn ghost" onClick={() => nav.sheet(() => <AccountEditor />, { tall: true })} aria-label="Tambah kartu"><Plus size={20} /></button>
        </div>
      </div>
      <Chips value={filter} onChange={setFilter} options={FILTERS} />
      <Hint id="cards-open">Ketuk kartu untuk melihat riwayatnya. Di dalam, geser ke samping untuk kartu berikutnya dan tarik ke bawah untuk menutup.</Hint>

      {list.length > 0 && (
        <div className="card hero">
          {onlyCredit ? (
            <>
              <div className="label">Sisa limit</div>
              <div className="row between baseline">
                <Money v={summary.limit - summary.used} className="big" animate />
                <span className="badge">{pct((summary.used / (summary.limit || 1)) * 100)} terpakai</span>
              </div>
              <Progress value={summary.used} max={summary.limit} color={summary.used / (summary.limit || 1) > 0.7 ? 'var(--neg)' : 'var(--accent)'} />
              <div className="row between small muted mt6">
                <span><Money v={summary.used} /> terpakai</span>
                <span>dari <Money v={summary.limit} /></span>
              </div>
            </>
          ) : (
            <>
              <div className="label">{filter === 'all' ? 'Saldo semua akun' : 'Total saldo'}</div>
              <Money v={summary.money} className="big" animate />
              <div className="kv mt6">
                <div><span>Awal bulan</span><Money v={summary.start} /></div>
                <div><span>Masuk</span><Money v={summary.inn} className={summary.inn > 0 ? 'pos' : ''} /></div>
                <div><span>Keluar</span><span>{summary.start > 0 && summary.out > 0 && <small className="muted">{pct((summary.out / summary.start) * 100)} </small>}<Money v={summary.out} /></span></div>
                {summary.used > 0 && <div><span>Tagihan kartu kredit</span><Money v={-summary.used} className="neg" /></div>}
              </div>
              {summary.cur.length > 1 && (
                <div className="curs">
                  <div className="curs-bar" aria-hidden="true">{summary.cur.map(([k, c]) => <i key={k} style={{ flexGrow: c.main }} />)}</div>
                  {summary.cur.map(([k, c]) => <div key={k} className="row between"><span className="row gap8"><i className="curs-dot" />{CURRENCIES[k]?.name || k}</span><b>{s.hide ? '•••••' : fmt(c.raw, { cur: k })}</b></div>)}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {state.accounts.filter((a) => !a.archived).length > 1 && (
        <button className="card slim" onClick={() => nav.sheet(() => <AddTxn initial={{ type: 'transfer' }} />, { tall: true })}><ArrowLeftRight size={18} aria-hidden="true" /><b className="grow">Transfer antar akun</b><ChevronRight size={17} className="muted" /></button>
      )}

      {list.length === 0 ? (
        <Empty
          icon="💳"
          title={filter === 'all' ? 'Dompetmu masih kosong' : 'Belum ada di kategori ini'}
          body="Tambahkan rekening bank, kartu kredit, e-wallet (GoPay, OVO, DANA…) atau uang tunai."
          action={<button className="btn primary" onClick={() => nav.sheet(() => <AccountEditor preset={filter !== 'all' ? filter : 'bank'} />, { tall: true })}>Tambah akun</button>}
        />
      ) : (
        <div className={'stack ' + (s.stack || 'compact')}>
          {list.map((a, i) => {
            const b = bal[a.id] || 0;
            const ci = a.type === 'credit' ? creditInfo(a, bal) : null;
            const due = ci && ci.daysLeft != null && ci.used > 0 && (
              <span className={'due-tag' + (ci.daysLeft <= (s.remindDays || 3) ? ' hot' : '')}>
                {ci.daysLeft === 0 ? 'Jatuh tempo hari ini' : `${ci.daysLeft} hari lagi`}
              </span>
            );
            const inPill = !!(a.photo || designById(a.design).full);
            return (
              <button key={a.id} data-tile={a.id} className="stack-item" style={{ zIndex: i, '--i': i }} onClick={(e) => { setFlyFrom(e.currentTarget.querySelector('.cardv')); nav.page(() => <CardDetail id={a.id} />, { fly: true }); }}>
                <CardVisual
                  account={a}
                  badge={inPill ? due : null}
                  balanceText={
                    s.hide ? '•••••' : ci ? `Sisa ${fmt(ci.left, { cur: a.currency, compact: true })}` : fmt(b, { cur: a.currency })
                  }
                />
                {!inPill && due}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

// One card per page. Swipe the card left for the card above it in the list, right for the one below,
// pull it down to put it back in the stack.
export function CardDetail({ id }) {
  const { state, acc, bal, s } = useStore();
  const nav = useNav();
  const [cid, setCid] = useState(id);
  const [slide, setSlide] = useState('');
  const a = acc(cid);
  const [off, setOff] = useState(0);
  const flyRef = useFlyIn();
  const order = state.accounts.filter((x) => !x.archived);
  const idx = order.findIndex((x) => x.id === cid);
  const goRef = useRef(null);
  useCardDrag(flyRef, { close: nav.close, canStep: (n) => !!order[idx + n], onStep: (n, dir) => goRef.current(n, dir) });
  if (!a) return <div className="screen"><PageHeader title="Akun dihapus" /></div>;

  const go = (step, dir) => {
    const next = order[idx + step];
    if (!next) { navigator.vibrate?.([6, 40, 6]); setSlide(step < 0 ? 'bump-l' : 'bump-r'); setTimeout(() => setSlide(''), 260); return; }
    navigator.vibrate?.(8);
    setSlide(dir || (step < 0 ? 'from-l' : 'from-r'));
    setCid(next.id);
    setTimeout(() => setSlide(''), 380);
  };
  goRef.current = go;

  const now = new Date();
  const m = new Date(now.getFullYear(), now.getMonth() + off, 1);
  const from = ymd(m), to = ymd(new Date(m.getFullYear(), m.getMonth() + 1, 0));
  const txns = state.txns.filter((t) => (t.accountId === cid || t.toAccountId === cid) && t.date >= from && t.date <= to);
  let inflow = 0, outflow = 0;
  const ins = [], outs = [];
  for (const t of txns) {
    if (t.type === 'income' || (t.type === 'transfer' && t.toAccountId === cid)) { inflow += t.type === 'transfer' ? t.toAmount ?? t.amount : t.amount; ins.push(t); }
    else { outflow += t.amount; outs.push(t); }
  }
  const ci = a.type === 'credit' ? creditInfo(a, bal) : null;
  const cur = a.currency;
  const monthName = MONTHS_LONG[m.getMonth()];
  const info = (title, body) => nav.sheet(() => <InfoSheet title={title}>{body}</InfoSheet>, { tall: true });

  return (
    <div className="screen">
      <PageHeader
        title={a.name}
        sub={[ACCOUNT_TYPES[a.type]?.label, a.institution].filter(Boolean).join(' · ')}
        right={
          <button className="icon-btn" onClick={() => nav.sheet(() => <AccountEditor account={a} />, { tall: true })} aria-label="Ubah">
            <Pencil size={18} />
          </button>
        }
      />
      <div
        data-card={cid}
        className={'detail-card swipe ' + slide}
        ref={flyRef}
      >
        <FlipCard key={cid} a={a} lock={state.security?.lock} />
      </div>
      {order.length > 1 && (
        <div className="card-dots" aria-label={`Kartu ${idx + 1} dari ${order.length}`}>
          <button className="icon-btn sm ghost" onClick={() => go(-1)} disabled={idx <= 0} aria-label="Kartu sebelumnya"><ChevronLeft size={16} /></button>
          <div className="dots">{order.map((x, i) => <i key={x.id} className={i === idx ? 'on' : ''} onClick={() => go(i - idx)} />)}</div>
          <button className="icon-btn sm ghost" onClick={() => go(1)} disabled={idx >= order.length - 1} aria-label="Kartu berikutnya"><ChevronRight size={16} /></button>
        </div>
      )}
      {a.secret && state.security?.lock && <CardNumber a={a} lock={state.security.lock} />}

      {ci ? (
        <div className="card hero">
          <button className="tap-info" onClick={() => info('Limit kartu', <LimitInfo a={a} ci={ci} />)}>
            <div className="label">Sisa limit <Info size={13} /></div>
            <div className="row between baseline">
              <Money v={ci.left} cur={cur} className="big" animate />
              <span className="badge">{pct((ci.used / (ci.limit || 1)) * 100)} terpakai</span>
            </div>
            <Progress value={ci.used} max={ci.limit} color={ci.used / (ci.limit || 1) > 0.7 ? 'var(--neg)' : 'var(--accent)'} />
            <div className="row between small muted mt6">
              <span><Money v={ci.used} cur={cur} /> terpakai</span>
              <span>dari <Money v={ci.limit} cur={cur} /></span>
            </div>
          </button>
          {ci.due && (
            <button className="subcard row between tap-info" onClick={() => info('Tagihan berjalan', <DueInfo a={a} ci={ci} />)}>
              <div>
                <div className="label">Tagihan berjalan <Info size={13} /></div>
                <Money v={ci.used} cur={cur} className="mid" />
              </div>
              <div className="right">
                <div className="strong">Jatuh tempo {fmtDate(ci.due)}</div>
                <span className={'pill ' + (ci.daysLeft <= (s.remindDays || 3) ? 'warn' : 'soft')}>
                  {ci.daysLeft === 0 ? 'Hari ini' : `${ci.daysLeft} hari lagi`}
                </span>
              </div>
            </button>
          )}
          <div className="row gap8 mt12">
            <button
              className="btn primary grow"
              onClick={() => {
                const src = state.accounts.find((x) => x.type === 'bank' && !x.archived);
                nav.sheet(() => <AddTxn initial={{ type: 'transfer', accountId: src?.id, toAccountId: a.id, amount: ci.used, note: 'Bayar ' + a.name }} />, { tall: true });
              }}
            >
              <CreditCard size={17} /> Bayar tagihan
            </button>
            <button className="btn ghost grow" onClick={() => nav.sheet(() => <AddTxn initial={{ accountId: a.id }} />, { tall: true })}>
              <Receipt size={17} /> Catat
            </button>
          </div>
        </div>
      ) : (
        <div className="card hero">
          <button className="tap-info" onClick={() => info('Saldo ' + a.name, <BalanceInfo a={a} />)}>
            <div className="label">Saldo <Info size={13} /></div>
            <Money v={bal[a.id] || 0} cur={cur} className="big" animate />
          </button>
          <div className="grid2 mt12">
            <button className="subcard tap-info" onClick={() => info('Uang masuk ' + monthName, <FlowInfo list={ins} total={inflow} cur={cur} kind="in" />)}>
              <div className="label">Masuk {monthName} <Info size={12} /></div>
              <Money v={inflow} cur={cur} className="mid pos" />
            </button>
            <button className="subcard tap-info" onClick={() => info('Uang keluar ' + monthName, <FlowInfo list={outs} total={outflow} cur={cur} kind="out" />)}>
              <div className="label">Keluar {monthName} <Info size={12} /></div>
              <Money v={outflow} cur={cur} className="mid" />
            </button>
          </div>
          <button className="btn ghost wide mt12" onClick={() => nav.sheet(() => <AddTxn initial={{ accountId: a.id }} />, { tall: true })}>
            <Receipt size={17} /> Catat transaksi
          </button>
        </div>
      )}

      <div className="month-nav">
        <button className="icon-btn sm ghost" onClick={() => setOff(off - 1)} aria-label="Bulan sebelumnya"><ChevronLeft size={18} /></button>
        <b>{monthName} {m.getFullYear()}</b>
        <button className="icon-btn sm ghost" disabled={off >= 0} onClick={() => setOff(off + 1)} aria-label="Bulan berikutnya"><ChevronRight size={18} /></button>
      </div>
      <TxnGroups txns={txns} showAccount={false} />
    </div>
  );
}

// ---------- detail sheets behind every number on the card page ----------
function InfoSheet({ title, children }) {
  return (
    <div className="pad info-sheet">
      <SheetHeader title={title} />
      {children}
    </div>
  );
}
const Row = ({ k, v, sub, tone }) => (
  <div className="info-row">
    <div><div>{k}</div>{sub && <small className="muted">{sub}</small>}</div>
    <div className={'strong ' + (tone || '')}>{v}</div>
  </div>
);
const Tip = ({ children, warn }) => <div className={'info-tip' + (warn ? ' warn' : '')}>{children}</div>;

function spendOf(state, accId, start, end) {
  const a = ymd(start), b = ymd(end);
  return state.txns.filter((t) => t.accountId === accId && t.type === 'expense' && t.date >= a && t.date <= b);
}
function byCategory(list, cat) {
  const g = {};
  for (const t of list) {
    const c = t.type === 'transfer' ? { id: 'transfer', name: 'Transfer', icon: '↔️', color: '#8d93a3' } : t.type === 'income' ? { ...(cat(t.categoryId) || {}), id: t.categoryId || 'income' } : cat(t.categoryId) || { id: 'lain', name: 'Lainnya', icon: '•', color: '#8d93a3' };
    const k = c.id || 'lain';
    (g[k] ||= { c, total: 0, n: 0 }).total += t.type === 'transfer' && t.toAmount != null ? t.toAmount : t.amount;
    g[k].n++;
  }
  return Object.values(g).sort((x, y) => y.total - x.total);
}

function LimitInfo({ a, ci }) {
  const { state } = useStore();
  const cur = a.currency;
  const cyc = cycleRange((Number(a.statementDay) || 20) + 1);
  const spent = spendOf(state, a.id, cyc.start, cyc.end);
  const total = spent.reduce((x, t) => x + t.amount, 0);
  const days = Math.max(1, diffDays(cyc.start, new Date()) + 1);
  const left = Math.max(0, diffDays(new Date(), cyc.end));
  const perDay = total / days;
  const proj = total + perDay * left;
  const ratio = ci.used / (ci.limit || 1);
  return (
    <>
      <div className="info-big"><Money v={ci.left} cur={cur} className="big" /><small className="muted">sisa dari limit <Money v={ci.limit} cur={cur} /></small></div>
      <Progress value={ci.used} max={ci.limit} color={ratio > 0.7 ? 'var(--neg)' : 'var(--accent)'} />
      <div className="info-list">
        <Row k="Terpakai" v={<Money v={ci.used} cur={cur} />} sub={pct(ratio * 100) + ' dari limit'} />
        <Row k="Belanja siklus ini" v={<Money v={total} cur={cur} />} sub={`${fmtDate(ymd(cyc.start))} – ${fmtDate(ymd(cyc.end))} · ${spent.length} transaksi`} />
        <Row k="Rata-rata per hari" v={<Money v={perDay} cur={cur} />} />
        <Row k="Perkiraan akhir siklus" v={<Money v={proj} cur={cur} />} sub={`kalau tetap seperti ini, ${left} hari lagi`} tone={proj > ci.limit ? 'neg' : ''} />
        <Row k="Tanggal cetak tagihan" v={'Tiap tgl ' + (a.statementDay || '—')} />
        <Row k="Jatuh tempo" v={'Tiap tgl ' + (a.dueDay || '—')} />
      </div>
      {ratio > 0.3 ? (
        <Tip warn>Pemakaian di atas 30% dari limit. Bank melihat rasio ini saat menilai skor kredit (SLIK OJK). Usahakan di bawah 30%.</Tip>
      ) : (
        <Tip>Pemakaian masih sehat, di bawah 30% dari limit.</Tip>
      )}
    </>
  );
}

function DueInfo({ a, ci }) {
  const { state } = useStore();
  const nav = useNav();
  const cur = a.currency;
  const cyc = cycleRange((Number(a.statementDay) || 20) + 1);
  const spent = spendOf(state, a.id, cyc.start, cyc.end).sort((x, y) => (x.date < y.date ? 1 : -1));
  const minPay = Math.max(Math.min(ci.used, 50000), ci.used * 0.05);
  return (
    <>
      <div className="info-big"><Money v={ci.used} cur={cur} className="big" /><small className="muted">jatuh tempo {fmtDate(ci.due)} · {ci.daysLeft === 0 ? 'hari ini' : ci.daysLeft + ' hari lagi'}</small></div>
      <div className="info-list">
        <Row k="Bayar penuh" v={<Money v={ci.used} cur={cur} />} sub="tanpa bunga" />
        <Row k="Perkiraan bayar minimum" v={<Money v={minPay} cur={cur} />} sub="umumnya 5% (min. Rp50.000)" />
        <Row k="Transaksi siklus ini" v={spent.length + 'x'} sub={`${fmtDate(ymd(cyc.start))} – ${fmtDate(ymd(cyc.end))}`} />
      </div>
      <Tip warn={ci.daysLeft <= 3}>Bayar minimum saja akan kena bunga sekitar 1,75% per bulan dari sisa tagihan. Bayar penuh sebelum {fmtDate(ci.due)} supaya gratis.</Tip>
      {spent.length > 0 && <><div className="label mt12">Transaksi terbaru</div><TxnGroups txns={spent} showAccount={false} limit={8} /></>}
      <button
        className="btn primary wide big mt12"
        onClick={() => {
          const src = state.accounts.find((x) => x.type === 'bank' && !x.archived);
          nav.close();
          setTimeout(() => nav.sheet(() => <AddTxn initial={{ type: 'transfer', accountId: src?.id, toAccountId: a.id, amount: ci.used, note: 'Bayar ' + a.name }} />, { tall: true }), 200);
        }}
      >
        <CreditCard size={17} /> Bayar tagihan
      </button>
    </>
  );
}

function BalanceInfo({ a }) {
  const { state, bal } = useStore();
  const cur = a.currency;
  const now = new Date();
  const months = [];
  for (let i = 5; i >= 0; i--) {
    const m = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const f = ymd(m), t = ymd(new Date(m.getFullYear(), m.getMonth() + 1, 0));
    let inn = 0, out = 0;
    for (const x of state.txns) {
      if (x.date < f || x.date > t) continue;
      if (x.type === 'income' && x.accountId === a.id) inn += x.amount;
      else if (x.type === 'transfer' && x.toAccountId === a.id) inn += x.toAmount ?? x.amount;
      else if (x.accountId === a.id) out += x.amount;
    }
    months.push({ label: MONTHS_LONG[m.getMonth()].slice(0, 3), inn, out });
  }
  const max = Math.max(1, ...months.map((x) => Math.max(x.inn, x.out)));
  const cur0 = months[5];
  const start = (bal[a.id] || 0) - cur0.inn + cur0.out;
  const monthStart = ymd(new Date(now.getFullYear(), now.getMonth(), 1));
  const thisOut = state.txns.filter((x) => x.accountId === a.id && x.type === 'expense' && x.date >= monthStart);
  const biggest = thisOut.reduce((m2, x) => (!m2 || x.amount > m2.amount ? x : m2), null);
  return (
    <>
      <div className="info-big"><Money v={bal[a.id] || 0} cur={cur} className="big" /><small className="muted">saldo sekarang</small></div>
      <div className="info-list">
        <Row k="Awal bulan" v={<Money v={start} cur={cur} />} />
        <Row k="Uang masuk" v={<Money v={cur0.inn} cur={cur} />} tone="pos" />
        <Row k="Terpakai bulan ini" v={<Money v={cur0.out} cur={cur} />} />
        <Row k="Bersih bulan ini" v={<Money v={cur0.inn - cur0.out} cur={cur} />} tone={cur0.inn - cur0.out < 0 ? 'neg' : 'pos'} />
        {biggest && <Row k="Pengeluaran terbesar" v={<Money v={biggest.amount} cur={cur} />} sub={(biggest.note || 'Tanpa catatan') + ' · ' + fmtDate(biggest.date)} />}
      </div>
      <div className="label mt12">6 bulan terakhir</div>
      <div className="mini-bars">
        {months.map((x) => (
          <div key={x.label} className="mb-col">
            <div className="mb-pair">
              <i className="in" style={{ height: (x.inn / max) * 100 + '%' }} />
              <i className="out" style={{ height: (x.out / max) * 100 + '%' }} />
            </div>
            <small>{x.label}</small>
          </div>
        ))}
      </div>
      <div className="row gap12 small muted mt6"><span><i className="lg in" /> Masuk</span><span><i className="lg out" /> Keluar</span></div>
    </>
  );
}

function FlowInfo({ list, total, cur, kind }) {
  const { cat } = useStore();
  const groups = byCategory(list, cat);
  if (!list.length) return <Empty icon={kind === 'in' ? '💸' : '🧾'} title="Belum ada transaksi" body="Belum ada yang tercatat di bulan ini." />;
  return (
    <>
      <div className="info-big"><Money v={total} cur={cur} className={'big ' + (kind === 'in' ? 'pos' : '')} /><small className="muted">{list.length} transaksi</small></div>
      <div className="info-list">
        {groups.map(({ c, total: t, n }) => (
          <div key={c.id || c.name} className="info-row">
            <div className="row gap8"><span className="emoji sm" style={{ background: (c.color || '#888') + '33' }}>{c.icon || '•'}</span><div><div>{c.name || 'Lainnya'}</div><small className="muted">{n} transaksi · {pct((t / (total || 1)) * 100)}</small></div></div>
            <div className="strong"><Money v={t} cur={cur} /></div>
          </div>
        ))}
      </div>
      <div className="label mt12">Semua transaksi</div>
      <TxnGroups txns={list} showAccount={false} />
    </>
  );
}

export function AccountEditor({ account, preset = 'bank' }) {
  const { state, upsert, dispatch, bal, s } = useStore();
  const nav = useNav();
  const editing = !!account;
  const [f, setF] = useState(
    account || { name: '', institution: '', type: preset, last4: '', design: DESIGNS[(state.accounts.length * 3) % DESIGNS.length].id, currency: s.currency, limit: 0, statementDay: 20, dueDay: 5, opening: 0 },
  );
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v?.target ? v.target.value : v }));
  const [showPhoto, setShowPhoto] = useState(false);
  const [fill, setFill] = useState('manual');
  const [reading, setReading] = useState('');
  const isGallery = (id) => [...GALLERY, ...BANK_DESIGNS].some((d) => d.id === id);
  // small cards for the chosen kind: real card art first, then Celengan's own designs (cash gets its own palette)
  const strip = f.type === 'cash' ? CASH_DESIGNS : GALLERY.filter((d) => d.type === f.type);
  // every card of this kind, grouped by bank, in a grid that wraps to the screen
  const seeAll = () => nav.sheet(() => (
    <AllCards type={f.type} current={f.photo ? null : f.design} onPick={(d) => { pickDesign(d); nav.close(); }} onPhoto={() => { nav.close(); setTimeout(() => setShowPhoto(true), 300); }} />
  ), { tall: true });
  const changeType = (type) =>
    setF((x) => {
      const keep = type === 'cash' ? CASH_DESIGNS.some((d) => d.id === x.design) : !isGallery(x.design) ? !CASH_DESIGNS.some((d) => d.id === x.design) : designById(x.design).type === type;
      const design = keep ? x.design : type === 'cash' ? CASH_DESIGNS[0].id : DESIGNS[(state.accounts.length * 3) % DESIGNS.length].id;
      const auto = isGallery(x.design) && !keep; // bank and name were filled in by the card that no longer fits
      return { ...x, type, design, photo: type === 'cash' ? null : x.photo, last4: type === 'bank' || type === 'credit' ? x.last4 : '', institution: type === 'cash' || auto ? '' : x.institution, name: auto || (type === 'cash' && isGallery(x.design)) ? '' : x.name };
    });
  const pickDesign = (d) =>
    setF((x) => d.bank
      ? { ...x, design: d.id, photo: null, institution: d.bank, name: x.name && ![...GALLERY, ...BANK_DESIGNS].some((b) => b.name === x.name || b.bank + ' ' + b.name === x.name) ? x.name : d.type === 'ewallet' ? d.name : d.bank + ' ' + d.name }
      : { ...x, design: d.id, photo: null });
  const readCard = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      setReading('Membaca kartu…');
      const url = await fileToDataURL(file, 1400);
      const { ocrText } = await import('../ocr.js');
      const text = await ocrText(url, (m) => m.status === 'recognizing text' && setReading('Membaca kartu… ' + Math.round((m.progress || 0) * 100) + '%'));
      const got = parseCardText(text, f.type);
      setF((x) => ({ ...x, ...(got.institution && { institution: got.institution }), ...(got.name && !x.name && { name: got.name }), ...(got.last4 && (x.type === 'bank' || x.type === 'credit') && { last4: got.last4 }), ...(got.design && !x.photo && { design: got.design }) }));
      if (got.number && lock) setNum(formatCardNumber(got.number));
      const n = [got.institution, got.last4].filter(Boolean).length;
      toast(n ? 'Terisi dari foto, cek lagi ya' : 'Belum terbaca, isi manual saja');
      if (n) setFill('manual');
    } catch {
      toast('Gagal membaca foto');
    } finally {
      setReading('');
    }
  };
  const curBal = editing ? bal[account.id] || 0 : 0;
  // what the user types: current balance (or current credit used)
  const [current, setCurrent] = useState(editing ? (f.type === 'credit' ? Math.max(0, -curBal) : curBal) : 0);

  const [num, setNum] = useState('');
  const [exp, setExp] = useState('');
  const lock = state.security?.lock;
  const save = async () => {
    if (!f.name.trim() && !f.institution.trim()) return toast('Beri nama dulu');
    let secret = f.secret;
    const digits = num.replace(/\D/g, '');
    if (digits) {
      if (digits.length < 12) return toast('Nomor kartu kurang lengkap');
      const key = await askPin(nav, lock, 'PIN untuk menyimpan nomor', 'Nomor kartu akan dienkripsi dengan PIN ini');
      if (!key) return;
      secret = await encryptText(key, JSON.stringify({ number: digits, exp: exp.trim() }));
      await new Promise((r) => setTimeout(r, 420));
    }
    const item = { ...f, secret, name: f.name.trim() || f.institution.trim(), institution: f.institution.trim() || (f.type === 'cash' ? 'Tunai' : ''), last4: f.type === 'bank' || f.type === 'credit' ? (digits ? digits.slice(-4) : f.last4) : '' };
    if (editing) {
      // shift opening balance so the computed balance equals what the user typed
      const target = f.type === 'credit' ? -current : current;
      const base = account.type === 'credit' ? -(Number(account.opening) || 0) : Number(account.opening) || 0;
      const delta = target - curBal;
      const newBase = base + delta;
      item.opening = f.type === 'credit' ? -newBase : newBase;
    } else {
      item.opening = current;
      item.id = uid();
      item.createdAt = Date.now();
    }
    upsert('accounts', item);
    nav.close();
    toast(editing ? 'Tersimpan' : 'Akun ditambahkan');
  };

  const pickPhoto = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const url = await fileToDataURL(file, 900);
      setF((x) => ({ ...x, photo: url }));
    } catch {
      toast('Gagal membaca foto');
    }
  };

  const used = editing && state.txns.some((t) => t.accountId === account.id || t.toAccountId === account.id);

  return (
    <div className="pad">
      <SheetHeader title={editing ? 'Ubah akun' : 'Akun baru'} />
      <div className="preview-card">
        <CardVisual account={{ ...f, name: f.name || 'Nama akun', institution: f.institution }} balanceText={fmt(current, { cur: f.currency, compact: true })} />
      </div>
      <div className="field-label mt12">Jenis</div>
      <Segmented value={f.type} onChange={changeType} options={Object.entries(ACCOUNT_TYPES).map(([k, v]) => [k, v.short])} />

      <div className="row between mt12">
        <div className="field-label">{f.type === 'cash' ? 'Desain' : 'Pilih kartu'}</div>
        {f.type !== 'cash' && <button className="see-all" onClick={seeAll}>Lihat semua</button>}
      </div>
      <div className="card-strip">
        {strip.map((d) => <Tile key={d.id} d={d} on={!f.photo && f.design === d.id} onPick={pickDesign} />)}
        {f.type !== 'cash' && (
          <>
            <button className={'design-opt more' + (f.photo ? ' photo on' : '')} onClick={() => setShowPhoto((v) => !v)} aria-label="Belum ada? Tambah foto kartu">
              {f.photo ? <img src={f.photo} alt="" /> : <ImagePlus size={18} />}
              {!f.photo && <><b>Belum ada?</b><span>Tambah foto</span></>}
            </button>
            <span className="strip-sep" />
            {DESIGNS.map((d) => <Tile key={d.id} d={d} on={!f.photo && f.design === d.id} onPick={pickDesign} />)}
          </>
        )}
      </div>
      {showPhoto && f.type !== 'cash' && (
        <div className="subcard">
          <div className="strong">Kartumu belum ada?</div>
          <small className="muted block" style={{ marginBottom: 8 }}>Foto kartumu, atau cari gambarnya online lalu salin & tempel di sini.</small>
          <PhotoButtons query={[f.institution, f.name].filter(Boolean).join(' ')} onPhoto={(url) => { setF((x) => ({ ...x, photo: url })); setShowPhoto(false); }} />
          {f.photo && <button className="link mt8" onClick={() => setF((x) => ({ ...x, photo: null }))}>Hapus foto, pakai desain</button>}
        </div>
      )}

      <div className="row between mt16">
        <div className="field-label">Informasi</div>
        {f.type !== 'cash' && <Segmented value={fill} onChange={setFill} options={[['manual', 'Manual'], ['photo', 'Dari foto']]} small />}
      </div>
      {fill === 'photo' && f.type !== 'cash' && (
        <label className="subcard row gap8" style={{ cursor: 'pointer', marginTop: 0 }}>
          <Camera size={18} />
          <div className="grow">
            <div className="strong">{reading || 'Foto bagian depan kartu'}</div>
            <small className="muted">Bank, nama, dan 4 digit terakhir diisi otomatis. Dibaca di HP, tidak dikirim ke mana pun.</small>
          </div>
          <input type="file" accept="image/*" capture="environment" hidden onChange={readCard} disabled={!!reading} />
        </label>
      )}
      {f.type === 'cash' ? (
        <Field label="Nama">
          <input value={f.name} onChange={set('name')} placeholder="Dompet" />
        </Field>
      ) : (
        <div className="grid2">
          <Field label={f.type === 'ewallet' ? 'Penyedia' : 'Bank'}>
            <input value={f.institution} onChange={set('institution')} placeholder={f.type === 'ewallet' ? 'GoPay, OVO, DANA…' : 'BCA, Mandiri…'} />
          </Field>
          <Field label={f.type === 'ewallet' ? 'Nama' : 'Nama kartu'}>
            <input value={f.name} onChange={set('name')} placeholder={f.type === 'ewallet' ? 'GoPay' : f.type === 'credit' ? 'BCA Kredit' : 'BCA Debit'} />
          </Field>
        </div>
      )}
      <div className="grid2">
        {(f.type === 'bank' || f.type === 'credit') && (
          <Field label="4 digit terakhir" hint="Untuk mengenali SMS bank">
            <input inputMode="numeric" maxLength={4} value={f.last4 || ''} onChange={(e) => set('last4')(e.target.value.replace(/\D/g, ''))} placeholder="1234" />
          </Field>
        )}
        <Field label="Mata uang">
          <select value={f.currency || s.currency} onChange={set('currency')}>
            {Object.keys(CURRENCIES).map((c) => <option key={c} value={c}>{c} · {CURRENCIES[c].name}</option>)}
          </select>
        </Field>
      </div>
      <Field label={f.type === 'credit' ? 'Pemakaian saat ini' : editing ? 'Saldo saat ini' : 'Saldo awal'} hint={editing ? 'Ubah untuk menyesuaikan saldo dengan aplikasi bank' : null}>
        <MoneyInput value={current} onChange={setCurrent} cur={f.currency} />
      </Field>
      {f.type === 'credit' && (
        <>
          <Field label="Limit kartu">
            <MoneyInput value={f.limit} onChange={set('limit')} cur={f.currency} />
          </Field>
          <div className="grid2">
            <Field label="Tanggal cetak tagihan">
              <input type="number" min="1" max="31" value={f.statementDay || ''} onChange={(e) => set('statementDay')(Number(e.target.value))} />
            </Field>
            <Field label="Tanggal jatuh tempo">
              <input type="number" min="1" max="31" value={f.dueDay || ''} onChange={(e) => set('dueDay')(Number(e.target.value))} />
            </Field>
          </div>
        </>
      )}
      {f.type !== 'cash' && f.type !== 'ewallet' && (
        <div className="subcard">
          <div className="row between">
            <span className="strong row gap8"><Lock size={15} /> Nomor kartu</span>
            <small className="muted">opsional</small>
          </div>
          {!lock ? (
            <small className="muted block mt6">Buat PIN dulu di Pengaturan → Keamanan untuk menyimpan nomor kartu secara terenkripsi.</small>
          ) : (
            <>
              <small className="muted block mt4">Dienkripsi dengan PIN dan disembunyikan. Butuh PIN untuk melihatnya.{f.secret ? ' Kosongkan untuk mempertahankan nomor yang tersimpan.' : ''}</small>
              <div className="grid2 mt8" style={{ gridTemplateColumns: '2fr 1fr' }}>
                <input className="note-in" inputMode="numeric" autoComplete="off" placeholder={f.secret ? '•••• tersimpan' : '1234 5678 9012 3456'} value={num} onChange={(e) => setNum(formatCardNumber(e.target.value.replace(/\D/g, '').slice(0, 19)))} />
                <input className="note-in" inputMode="numeric" autoComplete="off" placeholder="BB/TT" maxLength={5} value={exp} onChange={(e) => setExp(e.target.value.replace(/[^\d/]/g, ''))} />
              </div>
              {f.secret && <button className="link mt8" onClick={() => setF((x) => ({ ...x, secret: undefined }))}>Hapus nomor tersimpan</button>}
            </>
          )}
        </div>
      )}

      <button className="btn primary wide big mt16" onClick={save}>Simpan</button>
      {editing && (
        <div className="row gap8 mt8">
          <button
            className="btn ghost grow"
            onClick={() => {
              upsert('accounts', { id: account.id, archived: !account.archived });
              nav.close();
              toast(account.archived ? 'Dipulihkan' : 'Diarsipkan');
            }}
          >
            <Archive size={16} /> {account.archived ? 'Pulihkan' : 'Arsipkan'}
          </button>
          <button
            className="btn ghost danger grow"
            onClick={() => !used ? (dispatch({ type: 'set', patch: { accounts: state.accounts.filter((x) => x.id !== account.id) } }), nav.close(), toast('Akun dihapus')) :
              nav.sheet(() => (
                <Confirm
                  title="Hapus akun ini?"
                  body={used ? 'Semua transaksi yang memakai akun ini juga akan terhapus. Pilih Arsipkan jika ingin menyimpan riwayat.' : 'Akun akan dihapus.'}
                  onYes={() => {
                    dispatch({ type: 'set', patch: { accounts: state.accounts.filter((x) => x.id !== account.id), txns: state.txns.filter((t) => t.accountId !== account.id && t.toAccountId !== account.id) } });
                    nav.close();
                    setTimeout(() => nav.close(), 300);
                    toast('Akun dihapus');
                  }}
                />
              ))
            }
          >
            <Trash2 size={16} /> Hapus
          </button>
        </div>
      )}
    </div>
  );
}

// Card number stays hidden; revealing it needs the PIN, and it hides itself again after 30 s.
function CardNumber({ a, lock }) {
  const nav = useNav();
  const [shown, setShown] = useState(null);
  useEffect(() => {
    if (!shown) return;
    const t = setTimeout(() => setShown(null), 30000);
    const hide = () => document.hidden && setShown(null);
    document.addEventListener('visibilitychange', hide);
    return () => { clearTimeout(t); document.removeEventListener('visibilitychange', hide); };
  }, [shown]);
  const reveal = async () => {
    if (shown) return setShown(null);
    const key = await askPin(nav, lock, 'Lihat nomor kartu');
    if (!key) return;
    try {
      setShown(JSON.parse(await decryptText(key, a.secret)));
    } catch {
      toast('Nomor tidak bisa dibuka');
    }
  };
  return (
    <div className="card cardnum">
      <Lock size={16} className="muted" />
      <div className="grow">
        <div className={'cardnum-val' + (shown ? ' reveal' : '')}>
          {shown ? formatCardNumber(shown.number) : '•••• •••• •••• ' + (a.last4 || '••••')}
        </div>
        <small className="muted">{shown ? `Berlaku s/d ${shown.exp || '—'} · tersembunyi lagi dalam 30 dtk` : 'Nomor kartu terenkripsi'}</small>
      </div>
      {shown && (
        <button className="icon-btn sm ghost" aria-label="Salin nomor" onClick={() => { navigator.clipboard?.writeText(shown.number); toast('Nomor disalin'); }}>
          <Copy size={16} />
        </button>
      )}
      <button className="icon-btn sm" aria-label={shown ? 'Sembunyikan' : 'Lihat nomor'} onClick={reveal}>
        {shown ? <EyeOff size={16} /> : <Eye size={16} />}
      </button>
    </div>
  );
}

// Tap the card to flip it: the back shows the (hidden) number, tap again to reveal with PIN / Face ID
function FlipCard({ a, lock }) {
  const nav = useNav();
  const [flip, setFlip] = useState(false);
  const [shown, setShown] = useState(null);
  useEffect(() => {
    if (!shown) return;
    const t = setTimeout(() => setShown(null), 15000);
    return () => clearTimeout(t);
  }, [shown]);
  const canReveal = a.secret && lock;
  const onBack = async (e) => {
    e.stopPropagation();
    if (!canReveal || shown) return setFlip(false);
    const key = await askPin(nav, lock, 'Lihat nomor kartu');
    if (!key) return;
    try { setShown(JSON.parse(await decryptText(key, a.secret))); } catch { toast('Nomor tidak bisa dibuka'); }
  };
  return (
    <div className={'flip' + (flip ? ' on' : '')} onClick={() => { navigator.vibrate?.(8); setFlip(!flip); if (flip) setShown(null); }}>
      <div className="flip-inner">
        <div className="flip-face"><CardVisual account={a} /></div>
        <div className="flip-face flip-back" onClick={onBack}>
          <div className="cb-stripe" />
          <div className="cb-row">
            <div className="cb-sign" />
            <span className="cb-cvv">CVV •••</span>
          </div>
          <div className="cb-num">{shown ? formatCardNumber(shown.number) : '•••• •••• •••• ' + (a.last4 || '••••')}</div>
          <div className="cb-foot">
            <span>{shown ? 'Berlaku ' + (shown.exp || '—') : a.institution || a.name}</span>
            <span>{canReveal ? (shown ? 'Ketuk untuk tutup' : 'Ketuk untuk lihat nomor') : 'Nomor belum disimpan'}</span>
          </div>
        </div>
      </div>
    </div>
  );
}

function Tile({ d, on, onPick }) {
  return (
    <button
      className={'design-opt' + (d.bank ? ' bank' : '') + (d.full ? ' art' : '') + (on ? ' on' : '')}
      style={{ background: d.bg, color: d.fg }}
      aria-label={(d.bank ? d.bank + ' ' : '') + d.name}
      onClick={() => onPick(d)}
    >
      {d.full ? <span className="art-name">{d.name}</span> : d.bank ? <><b>{d.bank}</b><span>{d.name}</span></> : <span>{d.name}</span>}
    </button>
  );
}

function AllCards({ type, current, onPick, onPhoto }) {
  const [q, setQ] = useState('');
  const list = GALLERY.filter((d) => d.type === type && (!q || (d.bank + ' ' + d.name).toLowerCase().includes(q.toLowerCase())));
  const groups = Object.entries(list.reduce((g, d) => ((g[d.bank] ||= []).push(d), g), {}));
  return (
    <div className="pad all-cards">
      <SheetHeader title={type === 'ewallet' ? 'Semua e-wallet' : type === 'credit' ? 'Semua kartu kredit' : 'Semua kartu debit'} />
      <div className="search">
        <input placeholder={type === 'ewallet' ? 'Cari: GoPay, OVO…' : 'Cari bank: BCA, Mandiri…'} value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {/* one card per provider (e-wallets): a single grid reads better than a column of headings */}
      {groups.every(([, items]) => items.length < 2) ? (
        <div className="design-grid mt8">{list.map((d) => <Tile key={d.id} d={d} on={current === d.id} onPick={onPick} />)}</div>
      ) : groups.map(([bank, items]) => (
        <div key={bank}>
          <div className="bank-h">{bank}</div>
          <div className="design-grid">{items.map((d) => <Tile key={d.id} d={d} on={current === d.id} onPick={onPick} />)}</div>
        </div>
      ))}
      <div className="bank-h">Belum ada?</div>
      <div className="design-grid">
        <button className="design-opt more" onClick={onPhoto}><ImagePlus size={18} /><b>Foto kartumu</b><span>atau gambar dari internet</span></button>
      </div>
    </div>
  );
}
