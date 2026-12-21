import { useState } from 'react';
import { Settings as Gear, ChevronRight, ChevronDown, ChevronUp, TrendingUp, TrendingDown, CreditCard, Receipt } from 'lucide-react';
import { useStore } from '../store.jsx';
import { useNav, Money, AreaChart, HideToggle, Ring, Empty } from '../ui.jsx';
import { pct, fmtDate } from '../lib.js';
import { FlatIcon } from '../icons.jsx';
import { TxnGroups, AllTxns } from './Txn.jsx';
import { billsForMonth, BillTile } from './Bills.jsx';
import { creditInfo, CardDetail } from './Cards.jsx';
import { useWorthHistory, goalSaved } from './Worth.jsx';
import { Settings } from './Settings.jsx';
import { BackupReminder } from '../backup.jsx';
import { DemoBanner } from '../demo.jsx';
import { TripCountdown } from './Passes.jsx';
import { EmoneyLow } from './Emoney.jsx';
import { UpdateBanner, useApkUpdate } from '../native.jsx';
import { ProfileSheet, ProfileBadge } from '../profileUI.jsx';
import { activeProfile } from '../profiles.js';
import { SpendHero, useCycle } from '../overview.jsx';
import { InboxBanner } from '../native.jsx';
import { SyncBanner } from '../sheets.jsx';
import { FirstRecord, WeeklyNote } from '../nudges.jsx';
import { InstallCard } from '../install.jsx';
import { SearchButton } from '../search.jsx';
import { HomeWidgets } from '../widgets.jsx';

function greeting() {
  const h = new Date().getHours();
  if (h < 11) return 'Selamat pagi';
  if (h < 15) return 'Selamat siang';
  if (h < 18) return 'Selamat sore';
  return 'Selamat malam';
}

export function HomeTab({ go }) {
  const { state, worth, bal, s } = useStore();
  const nav = useNav();
  const { pts, prev } = useWorthHistory();
  const change = prev ? ((worth.net - prev) / Math.abs(prev)) * 100 : null;

  const cycle = useCycle();
  const update = useApkUpdate();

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
          <SearchButton />
          <HideToggle />
          <button className="icon-btn" onClick={() => nav.page(() => <Settings />)} aria-label={update.upd ? 'Pengaturan, ada versi baru' : 'Pengaturan'}>
            <Gear size={19} />{update.upd && <i className="dot" />}
          </button>
        </div>
      </div>

      {/* at most one slim banner: the first one that has something to say wins (see .home-banners) */}
      <div className="home-banners">
        <UpdateBanner info={update} />
        <DemoBanner />
        <BackupReminder />
        <InstallCard />
        <SyncBanner />
        <InboxBanner />
        <EmoneyLow go={go} />
        <WeeklyNote />
      </div>

      <FirstRecord />
      <SpendHero d={cycle} onClick={() => go('stats')} />
      <HomeWidgets go={go} />
      {(bills.length > 0 || cards.length > 0) && (
        <>
          <div className="section-title row between">
            <span>Segera jatuh tempo</span>
            <button className="link" onClick={() => go('bills')}>Semua</button>
          </div>
          {cards.map((c) => (
            <button key={c.a.id} className="due-card" onClick={() => nav.page(() => <CardDetail id={c.a.id} />)}>
              <span className="due-ico"><CreditCard size={18} strokeWidth={1.9} /></span>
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
          <div className="bill-stack deck">
            {bills.map((x) => <BillTile key={x.b.id + x.key} x={x} compact />)}
          </div>
        </>
      )}

      <HomeTxnSection txns={state.txns} hasAccounts={state.accounts.length > 0} goCards={() => go('cards')} onAll={() => nav.page(() => <AllTxns />)} />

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
                  <Ring value={sv} max={g.target} size={44} stroke={4.5} color={g.color}><FlatIcon icon={g.icon || 'target'} size={17} style={{ color: g.color }} /></Ring>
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

      <TripCountdown home />
    </div>
  );
}

function HomeTxnSection({ txns, hasAccounts, goCards, onAll }) {
  const [open, setOpen] = useState(false);
  const recent = [...txns].sort((a, b) => (a.date === b.date ? (b.createdAt || 0) - (a.createdAt || 0) : a.date < b.date ? 1 : -1)).slice(0, 8);
  const days = [...new Set(recent.map((t) => t.date))].length;
  const latest = recent[0];

  return (
    <>
      <div className="section-title row between">
        <span>Transaksi terakhir</span>
        <div className="row gap8">
          {txns.length > 0 && (
            <button type="button" className="link" onClick={() => setOpen((v) => !v)}>
              {open ? 'Tutup' : 'Lihat'}
            </button>
          )}
          {txns.length > 0 && <button type="button" className="link" onClick={onAll}>Semua</button>}
        </div>
      </div>
      {!hasAccounts ? (
        <Empty icon="wallet" title="Mulai dari kartu" body="Tambahkan rekening, e-wallet, atau dompet tunai dulu di tab Kartu." action={<button className="btn primary" onClick={goCards}>Ke tab Kartu</button>} />
      ) : !txns.length ? (
        <Empty icon="receipt" title="Belum ada transaksi" body="Tekan tombol + untuk mencatat." />
      ) : open ? (
        <div className="txn-stack-open">
          <TxnGroups txns={txns} limit={8} showAccount />
          <button type="button" className="txn-collapse-btn" onClick={() => setOpen(false)}>
            <ChevronUp size={15} /> Ringkas lagi
          </button>
        </div>
      ) : (
        <button type="button" className="txn-stack-card" onClick={() => setOpen(true)}>
          <div className="txn-stack-layer l2" aria-hidden="true" />
          <div className="txn-stack-layer l1" aria-hidden="true" />
          <div className="card txn-stack-top">
            <span className="due-ico"><Receipt size={18} strokeWidth={1.9} /></span>
            <div className="grow">
              <div className="strong">{recent.length} transaksi terbaru</div>
              <small className="muted">
                {days > 1 ? `Hari ini, kemarin & ${days} hari terakhir` : latest ? fmtDate(latest.date) : 'Ketuk untuk lihat'}
              </small>
            </div>
            <ChevronDown size={17} className="muted" />
          </div>
        </button>
      )}
    </>
  );
}
