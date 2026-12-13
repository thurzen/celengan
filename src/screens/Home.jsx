import { Settings as Gear, ChevronRight, ChevronDown, TrendingUp, TrendingDown } from 'lucide-react';
import { useStore, txnsBetween, toMain } from '../store.jsx';
import { useNav, Money, Progress, AreaChart, HideToggle, Ring, Empty } from '../ui.jsx';
import { cycleRange, diffDays, pct, fmt, fmtDate } from '../lib.js';
import { TxnGroups, AllTxns, AddTxn } from './Txn.jsx';
import { billsForMonth, BillTile } from './Bills.jsx';
import { creditInfo, CardDetail } from './Cards.jsx';
import { useWorthHistory, goalSaved } from './Worth.jsx';
import { paceStatus } from './Stats.jsx';
import { Settings } from './Settings.jsx';
import { BackupReminder } from '../backup.jsx';
import { DemoBanner } from '../demo.jsx';
import { TripCountdown } from './Passes.jsx';
import { EmoneyLow } from './Emoney.jsx';
import { UpdateBanner } from '../native.jsx';
import { ProfileSheet, ProfileBadge } from '../profileUI.jsx';
import { activeProfile } from '../profiles.js';
import { StreakChip } from '../streak.jsx';
import { InboxBanner } from '../native.jsx';
import { SyncBanner } from '../sheets.jsx';

function greeting() {
  const h = new Date().getHours();
  if (h < 11) return 'Selamat pagi';
  if (h < 15) return 'Selamat siang';
  if (h < 18) return 'Selamat sore';
  return 'Selamat malam';
}

export function HomeTab({ go }) {
  const { state, worth, bal, s, acc } = useStore();
  const nav = useNav();
  const { pts, prev } = useWorthHistory();
  const change = prev ? ((worth.net - prev) / Math.abs(prev)) * 100 : null;

  // cycle budget
  const range = cycleRange(s.payday, 0);
  const spentList = txnsBetween(state, range.start, range.end, 'expense');
  const conv = (t) => toMain(t.amount, acc(t.accountId)?.currency, s);
  const spent = spentList.reduce((a, t) => a + conv(t), 0);
  const budgetCats = state.categories.filter((c) => c.type === 'expense' && c.budget > 0);
  const budget = budgetCats.reduce((a, c) => a + c.budget, 0);
  const spentBudgeted = spentList.filter((t) => budgetCats.some((c) => c.id === t.categoryId)).reduce((a, t) => a + conv(t), 0);
  const totalDays = diffDays(range.start, range.end) + 1;
  const dayIdx = diffDays(range.start, new Date()) + 1;
  const daysLeft = Math.max(1, totalDays - dayIdx + 1);
  const st = paceStatus(budget ? spentBudgeted / budget : 0, dayIdx / totalDays);
  const income = txnsBetween(state, range.start, range.end, 'income').reduce((a, t) => a + conv(t), 0);

  // upcoming bills (unpaid, overdue or due within 10 days)
  const now = new Date();
  const bills = [...billsForMonth(state, now), ...billsForMonth(state, new Date(now.getFullYear(), now.getMonth() + 1, 1))]
    .filter((x) => !x.paid && x.days <= 10 && x.days >= -31)
    .slice(0, 4);

  const cards = state.accounts
    .filter((a) => a.type === 'credit' && !a.archived)
    .map((a) => ({ a, ...creditInfo(a, bal) }))
    .filter((c) => c.used > 0 && c.daysLeft != null && c.daysLeft <= 10)
    .sort((x, y) => x.daysLeft - y.daysLeft);

  return (
    <div className="screen">
      <div className="top">
        <button className="prof-btn" onClick={() => nav.sheet(() => <ProfileSheet />, { tall: true })}>
          <ProfileBadge p={activeProfile()} size={38} />
          <div>
            <small className="muted">{greeting()}{s.name ? ', ' + s.name : ''}</small>
            <h1 className="h-name row gap8">{activeProfile().name}<ChevronDown size={18} className="muted" /></h1>
          </div>
        </button>
        <div className="row gap8">
          <StreakChip />
          <HideToggle />
          <button className="icon-btn" onClick={() => nav.page(() => <Settings />)} aria-label="Pengaturan">
            <Gear size={19} />
          </button>
        </div>
      </div>

      <UpdateBanner />
      <DemoBanner />
      <InboxBanner />
      <SyncBanner />
      <BackupReminder />
      <TripCountdown home />
      <EmoneyLow go={go} />

      <button className="card hero worth-hero" onClick={() => go('worth')}>
        <div className="row between">
          <div className="label">Kekayaan bersih</div>
          <ChevronRight size={16} className="muted" />
        </div>
        <div className="row between baseline">
          <Money v={worth.net} className="big" animate />
          {change != null && (
            <span className={'delta ' + (change >= 0 ? 'good' : 'bad')}>
              {change >= 0 ? <TrendingUp size={14} /> : <TrendingDown size={14} />} {pct(Math.abs(change), 1)}
            </span>
          )}
        </div>
        {pts.length > 1 && <AreaChart points={pts} height={64} />}
      </button>

      <button className="card hero" onClick={() => go('stats')}>
        <div className="row between">
          <div className="label">{budget ? 'Sisa anggaran siklus ini' : 'Pengeluaran siklus ini'}</div>
          <small className="muted">{fmtDate(range.start)} – {fmtDate(range.end)}</small>
        </div>
        <div className="row between baseline">
          <Money v={budget ? budget - spentBudgeted : spent} className={'big ' + (budget && budget - spentBudgeted < 0 ? 'neg' : '')} />
          {budget > 0 && <span className={'pill ' + st.cls}>{st.label}</span>}
        </div>
        {budget > 0 ? (
          <>
            <Progress value={spentBudgeted} max={budget} marker={dayIdx / totalDays} color={st.color} h={10} />
            <div className="row between small muted mt6">
              <span>Aman <Money v={Math.max(0, budget - spentBudgeted) / daysLeft} /> / hari</span>
              <span>{daysLeft} hari lagi</span>
            </div>
          </>
        ) : (
          <div className="row between small muted mt6">
            <span>Masuk <Money v={income} className="pos" /></span>
            <span className="link">Atur anggaran →</span>
          </div>
        )}
      </button>

      {(bills.length > 0 || cards.length > 0) && (
        <>
          <div className="section-title row between">
            <span>Segera jatuh tempo</span>
            <button className="link" onClick={() => go('bills')}>Semua</button>
          </div>
          {cards.map((c) => (
            <button key={c.a.id} className="due-card" onClick={() => nav.page(() => <CardDetail id={c.a.id} />)}>
              <span className="due-ico">💳</span>
              <div className="grow">
                <div className="strong">{c.a.name}</div>
                <small className="muted">Tagihan kartu · {fmtDate(c.due)}</small>
              </div>
              <div className="right">
                <Money v={c.used} className="strong" />
                <small className={'block ' + (c.daysLeft <= (s.remindDays || 3) ? 'warn-text' : 'muted')}>{c.daysLeft === 0 ? 'Hari ini' : `${c.daysLeft} hari lagi`}</small>
              </div>
            </button>
          ))}
          <div className="bill-stack">
            {bills.map((x) => <BillTile key={x.b.id + x.key} x={x} compact />)}
          </div>
        </>
      )}

      {state.goals.length > 0 && (
        <>
          <div className="section-title row between">
            <span>Target</span>
            <button className="link" onClick={() => go('worth', 'goals')}>Semua</button>
          </div>
          <div className="hscroll">
            {state.goals.map((g) => {
              const sv = goalSaved(g);
              return (
                <button key={g.id} className="mini-goal" onClick={() => go('worth', 'goals')}>
                  <Ring value={sv} max={g.target} size={44} stroke={4.5} color={g.color}><span>{g.icon}</span></Ring>
                  <div>
                    <div className="strong small ellipsis">{g.name}</div>
                    <small className="muted">{pct((sv / g.target) * 100)}</small>
                  </div>
                </button>
              );
            })}
          </div>
        </>
      )}

      <div className="section-title row between">
        <span>Transaksi terakhir</span>
        {state.txns.length > 0 && <button className="link" onClick={() => nav.page(() => <AllTxns />)}>Semua</button>}
      </div>
      {state.accounts.length === 0 ? (
        <Empty icon="👛" title="Mulai dari kartu" body="Tambahkan rekening, e-wallet, atau dompet tunai dulu di tab Kartu." action={<button className="btn primary" onClick={() => go('cards')}>Ke tab Kartu</button>} />
      ) : (
        <TxnGroups txns={state.txns} limit={8} showAccount />
      )}
    </div>
  );
}
