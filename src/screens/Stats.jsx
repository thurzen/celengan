import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, TrendingDown, TrendingUp } from 'lucide-react';
import { useStore, txnsBetween, toMain } from '../store.jsx';
import { useNav, Donut, Money, Segmented, Chips, Progress, Ring, CatIcon, SheetHeader, Field, MoneyInput, toast, Bars, Empty } from '../ui.jsx';
import { periodRange, rangeLabel, cycleRange, addDays, ymd, diffDays, clamp, fmt, pct, MONTHS, DAYS, fmtDate, addMonths } from '../lib.js';
import { TxnGroups } from './Txn.jsx';
import { Overview } from '../overview.jsx';

export function StatsTab() {
  const [view, setView] = useState('overview');
  return (
    <div className="screen">
      <div className="top">
        <h1>{{ overview: 'Ringkasan', spend: 'Pengeluaran', budget: 'Anggaran' }[view]}</h1>
      </div>
      <Segmented value={view} onChange={setView} options={[['overview', 'Ringkasan'], ['spend', 'Statistik'], ['budget', 'Anggaran']]} />
      {view === 'overview' ? <Overview /> : view === 'spend' ? <Spending /> : <Budget />}
    </div>
  );
}

// amounts in main currency
function useConv() {
  const { acc, s } = useStore();
  return (t) => toMain(t.amount, acc(t.accountId)?.currency, s);
}

function Spending() {
  const { state, cat, s } = useStore();
  const nav = useNav();
  const conv = useConv();
  const [kind, setKind] = useState('month');
  const [off, setOff] = useState(0);
  const [type, setType] = useState('expense');
  const [active, setActive] = useState(null);

  const range = periodRange(kind, off, s.payday);
  const prev = periodRange(kind, off - 1, s.payday);
  const txns = txnsBetween(state, range.start, range.end, type);

  const byCat = useMemo(() => {
    const m = {};
    for (const t of txns) m[t.categoryId] = (m[t.categoryId] || 0) + conv(t);
    return Object.entries(m)
      .map(([id, value]) => ({ id, value, ...cat(id) }))
      .sort((a, b) => b.value - a.value);
  }, [txns]);
  const total = byCat.reduce((a, x) => a + x.value, 0);

  // stats
  const today = new Date();
  const inRange = today >= range.start && today <= addDays(range.end, 1);
  const elapsed = inRange ? diffDays(range.start, today) + 1 : diffDays(range.start, range.end) + 1;
  const todaySum = txns.filter((t) => t.date === ymd(today)).reduce((a, t) => a + conv(t), 0);
  // compare against same number of days in previous period
  const prevSame = txnsBetween(state, prev.start, addDays(prev.start, elapsed - 1), type).reduce((a, t) => a + conv(t), 0);
  const change = prevSame ? ((total - prevSame) / prevSame) * 100 : null;
  const activeCat = active ? byCat.find((c) => c.id === active) : null;

  return (
    <>
      <Chips value={kind} onChange={(k) => { setKind(k); setOff(0); setActive(null); }} options={[['week', 'Minggu'], ['cycle', 'Siklus gaji'], ['month', 'Bulan'], ['quarter', 'Kuartal'], ['year', 'Tahun']]} />
      <div className="month-nav">
        <button className="icon-btn sm ghost" onClick={() => { setOff(off - 1); setActive(null); }} aria-label="Sebelumnya"><ChevronLeft size={18} /></button>
        <b>{rangeLabel(kind, range)}</b>
        <button className="icon-btn sm ghost" disabled={off >= 0} onClick={() => { setOff(off + 1); setActive(null); }} aria-label="Berikutnya"><ChevronRight size={18} /></button>
      </div>

      <div className="card donut-card">
        <Segmented value={type} onChange={(v) => { setType(v); setActive(null); }} options={[['expense', 'Keluar'], ['income', 'Masuk']]} small />
        <Donut data={byCat} active={active} onPick={(id) => setActive(active === id ? null : id)}>
          {activeCat ? (
            <>
              <span className="donut-ico">{activeCat.icon}</span>
              <small>{activeCat.name}</small>
              <Money v={activeCat.value} className="mid" compact={activeCat.value >= 1e8} />
              <small className="muted">{pct((activeCat.value / total) * 100)}</small>
            </>
          ) : (
            <>
              <small>Total</small>
              <Money v={total} className="mid" compact={total >= 1e9} />
              <small className="muted">{txns.length} transaksi</small>
            </>
          )}
        </Donut>
        <div className="legend">
          {byCat.slice(0, 8).map((c) => (
            <button key={c.id} className={'legend-item' + (active && active !== c.id ? ' dim' : '')} onClick={() => setActive(active === c.id ? null : c.id)}>
              <i style={{ background: c.color }} />
              {c.name}
            </button>
          ))}
        </div>
      </div>

      <div className="tiles">
        <div className="tile">
          <div className="label">Hari ini</div>
          <Money v={inRange ? todaySum : 0} className="mid" compact />
          <small className="muted">{inRange ? txns.filter((t) => t.date === ymd(today)).length : 0} transaksi</small>
        </div>
        <div className="tile">
          <div className="label">Rata-rata</div>
          <Money v={total / Math.max(1, elapsed)} className="mid" compact />
          <small className="muted">per hari · {elapsed} hari</small>
        </div>
        <div className="tile">
          <div className="label">vs lalu</div>
          {change == null ? (
            <b className="mid">—</b>
          ) : (
            <span className={'delta ' + ((type === 'expense' ? change <= 0 : change >= 0) ? 'good' : 'bad')}>
              {change >= 0 ? <TrendingUp size={14} /> : <TrendingDown size={14} />}
              {pct(Math.abs(change))}
            </span>
          )}
          <small className="muted">{elapsed} hari yang sama</small>
        </div>
      </div>

      {byCat.length > 0 && (
        <div className="card list">
          {byCat.map((c) => (
            <button key={c.id} className="cat-row" onClick={() => nav.sheet(() => <CatTxns c={c} range={range} type={type} />, { tall: true })}>
              <CatIcon cat={c} size={38} />
              <div className="grow">
                <div className="row between">
                  <span className="strong">{c.name}</span>
                  <Money v={c.value} />
                </div>
                <div className="row gap8 center-y mt4">
                  <Progress value={c.value} max={byCat[0].value} color={c.color} h={5} />
                  <small className="muted w36 right">{pct((c.value / total) * 100)}</small>
                </div>
              </div>
            </button>
          ))}
        </div>
      )}
      {type === 'expense' && <Heatmap />}
      <MonthlyBars type={type} />
    </>
  );
}

function CatTxns({ c, range, type }) {
  const { state } = useStore();
  const txns = txnsBetween(state, range.start, range.end, type).filter((t) => t.categoryId === c.id);
  return (
    <div className="pad">
      <SheetHeader title={<span className="row gap8">{c.icon} {c.name}</span>} />
      <TxnGroups txns={txns} showAccount />
    </div>
  );
}

function Heatmap() {
  const { state } = useStore();
  const conv = useConv();
  const weeks = 18;
  const today = new Date();
  const dow = (today.getDay() + 6) % 7;
  const start = addDays(today, -dow - (weeks - 1) * 7);
  const map = useMemo(() => {
    const m = {};
    const a = ymd(start);
    for (const t of state.txns) if (t.type === 'expense' && t.date >= a) m[t.date] = (m[t.date] || 0) + conv(t);
    return m;
  }, [state.txns]);
  const vals = Object.values(map).sort((a, b) => a - b);
  const q = (p) => vals[Math.floor(p * (vals.length - 1))] || 0;
  const th = [q(0.25), q(0.5), q(0.75), q(0.92)];
  const [sel, setSel] = useState(null);
  const cols = [];
  for (let w = 0; w < weeks; w++) {
    const col = [];
    for (let d = 0; d < 7; d++) {
      const day = addDays(start, w * 7 + d);
      const k = ymd(day);
      const v = map[k] || 0;
      const lvl = day > today ? -1 : v === 0 ? 0 : v <= th[0] ? 1 : v <= th[1] ? 2 : v <= th[2] ? 3 : 4;
      col.push({ k, v, lvl, day });
    }
    cols.push(col);
  }
  return (
    <div className="card">
      <div className="row between">
        <b>Peta pengeluaran</b>
        <small className="muted">{sel ? `${fmtDate(sel.k)} · ${fmt(sel.v, { hide: state.settings.hide })}` : `${weeks} minggu terakhir`}</small>
      </div>
      <div className="heat">
        <div className="heat-days">
          {[1, 3, 5].map((i) => <span key={i} style={{ gridRow: i + 1 }}>{DAYS[i % 7]}</span>)}
        </div>
        <div className="heat-grid">
          {cols.map((col, i) => (
            <div key={i} className="heat-col">
              <span className="heat-m">{col[0].day.getDate() <= 7 ? MONTHS[col[0].day.getMonth()] : ''}</span>
              {col.map((c) => (
                <button key={c.k} className={'hc l' + c.lvl + (c.k === ymd(today) ? ' today' : '') + (sel?.k === c.k ? ' sel' : '')} onClick={() => c.lvl >= 0 && setSel(c)} aria-label={c.k} />
              ))}
            </div>
          ))}
        </div>
      </div>
      <div className="heat-legend">
        <small className="muted">Sedikit</small>
        {[0, 1, 2, 3, 4].map((l) => <i key={l} className={'hc l' + l} />)}
        <small className="muted">Banyak</small>
      </div>
    </div>
  );
}

function MonthlyBars({ type }) {
  const { state } = useStore();
  const conv = useConv();
  const now = new Date();
  const items = [];
  for (let i = 5; i >= 0; i--) {
    const m = addMonths(new Date(now.getFullYear(), now.getMonth(), 1), -i);
    const e = new Date(m.getFullYear(), m.getMonth() + 1, 0);
    items.push({ label: MONTHS[m.getMonth()], value: txnsBetween(state, m, e, type).reduce((a, t) => a + conv(t), 0) });
  }
  const avg = items.slice(0, 5).reduce((a, x) => a + x.value, 0) / 5;
  return (
    <div className="card">
      <div className="row between">
        <b>6 bulan terakhir</b>
        <small className="muted">rata-rata <Money v={avg} compact /></small>
      </div>
      <Bars items={items} highlight={5} />
    </div>
  );
}

// ---------- budget ----------
function Budget() {
  const { state, cat, s, upsert } = useStore();
  const nav = useNav();
  const conv = useConv();
  const [off, setOff] = useState(0);
  const range = cycleRange(s.payday, off);
  const txns = txnsBetween(state, range.start, range.end, 'expense');
  const spentBy = {};
  for (const t of txns) spentBy[t.categoryId] = (spentBy[t.categoryId] || 0) + conv(t);

  const cats = state.categories.filter((c) => c.type === 'expense');
  const budgeted = cats.filter((c) => c.budget > 0);
  const unbudgeted = cats.filter((c) => !(c.budget > 0));
  const totalBudget = budgeted.reduce((a, c) => a + c.budget, 0);
  const spentBudgeted = budgeted.reduce((a, c) => a + (spentBy[c.id] || 0), 0);
  const spentAll = Object.values(spentBy).reduce((a, x) => a + x, 0);

  const today = new Date();
  const totalDays = diffDays(range.start, range.end) + 1;
  const isCurrent = off === 0;
  const dayIdx = isCurrent ? diffDays(range.start, today) + 1 : off < 0 ? totalDays : 0;
  const daysLeft = Math.max(1, totalDays - dayIdx + (isCurrent ? 1 : 0));
  const left = totalBudget - spentBudgeted;
  const timeFrac = dayIdx / totalDays;
  const spendFrac = totalBudget ? spentBudgeted / totalBudget : 0;
  const status = paceStatus(spendFrac, timeFrac);

  return (
    <>
      <div className="month-nav">
        <button className="icon-btn sm ghost" onClick={() => setOff(off - 1)} aria-label="Siklus sebelumnya"><ChevronLeft size={18} /></button>
        <div className="center">
          <b>{fmtDate(range.start)} – {fmtDate(range.end)}</b>
          <small className="muted block">{s.payday > 1 ? `Siklus gaji tgl ${s.payday}` : 'Bulanan'}</small>
        </div>
        <button className="icon-btn sm ghost" disabled={off >= 0} onClick={() => setOff(off + 1)} aria-label="Siklus berikutnya"><ChevronRight size={18} /></button>
      </div>

      {totalBudget > 0 ? (
        <div className="card hero">
          <div className="label">Sisa untuk dibelanjakan</div>
          <div className="row between baseline">
            <Money v={left} className={'big ' + (left < 0 ? 'neg' : '')} animate />
            <span className={'pill ' + status.cls}>{status.label}</span>
          </div>
          <Progress value={spentBudgeted} max={totalBudget} marker={isCurrent ? timeFrac : null} color={status.color} h={10} />
          <div className="row between small muted mt6">
            <span>{pct(spendFrac * 100)} terpakai</span>
            <span>{isCurrent ? `${daysLeft} hari lagi` : off < 0 ? 'Selesai' : ''}</span>
          </div>
          <div className="kv mt12">
            <div><span>Anggaran</span><Money v={totalBudget} /></div>
            <div><span>Terpakai</span><Money v={spentBudgeted} /></div>
            {isCurrent && <div><span>Aman dibelanjakan</span><b><Money v={Math.max(0, left) / daysLeft} /> <small className="muted">/ hari</small></b></div>}
            {spentAll > spentBudgeted && <div><span>Di luar anggaran</span><Money v={spentAll - spentBudgeted} /></div>}
          </div>
        </div>
      ) : (
        <Empty icon="🎯" title="Belum ada anggaran" body="Atur batas per kategori di bawah. Anggaran berulang otomatis tiap siklus." />
      )}

      {budgeted.length > 0 && (
        <>
          <div className="section-title">Kategori</div>
          <div className="card list">
            {budgeted.map((c) => {
              const sp = spentBy[c.id] || 0;
              const st = paceStatus(sp / c.budget, timeFrac);
              const l = c.budget - sp;
              return (
                <button key={c.id} className="budget-row" onClick={() => nav.sheet(() => <BudgetSheet c={c} spent={sp} />)}>
                  <Ring value={sp} max={c.budget} color={st.color} size={46} stroke={4.5}>
                    <span style={{ fontSize: 18 }}>{c.icon}</span>
                  </Ring>
                  <div className="grow">
                    <div className="strong">{c.name}</div>
                    <small className="muted"><Money v={sp} /> dari <Money v={c.budget} compact /></small>
                  </div>
                  <div className="right">
                    <Money v={l} className={l < 0 ? 'neg strong' : 'strong'} />
                    <small className={'block ' + st.cls + '-text'}>{l < 0 ? 'lewat batas' : st.short}</small>
                  </div>
                </button>
              );
            })}
          </div>
        </>
      )}

      <div className="section-title">Belum dianggarkan</div>
      <div className="card list">
        {unbudgeted.map((c) => (
          <button key={c.id} className="budget-row" onClick={() => nav.sheet(() => <BudgetSheet c={c} spent={spentBy[c.id] || 0} />)}>
            <CatIcon cat={c} size={40} />
            <div className="grow">
              <div className="strong">{c.name}</div>
              <small className="muted">{spentBy[c.id] ? <>Terpakai <Money v={spentBy[c.id]} /></> : 'Belum ada pengeluaran'}</small>
            </div>
            <span className="link">+ Atur</span>
          </button>
        ))}
      </div>
    </>
  );
}

export function paceStatus(spendFrac, timeFrac) {
  if (spendFrac > 1) return { label: 'Lewat batas', short: 'lewat batas', cls: 'bad', color: 'var(--neg)' };
  if (spendFrac > timeFrac + 0.12) return { label: 'Terlalu cepat', short: 'terlalu cepat', cls: 'warn', color: 'var(--warn)' };
  if (spendFrac > timeFrac + 0.03) return { label: 'Agak cepat', short: 'agak cepat', cls: 'warn', color: 'var(--warn)' };
  return { label: 'Sesuai jalur', short: 'tersisa', cls: 'good', color: 'var(--pos)' };
}

function BudgetSheet({ c, spent }) {
  const { upsert } = useStore();
  const nav = useNav();
  const [v, setV] = useState(c.budget || 0);
  return (
    <div className="pad">
      <SheetHeader title={<span className="row gap8">{c.icon} Anggaran {c.name}</span>} />
      <Field label="Batas per siklus" hint={spent ? `Siklus ini sudah terpakai ${fmt(spent)}` : null}>
        <MoneyInput value={v} onChange={setV} />
      </Field>
      <div className="chips mt8">
        {[250000, 500000, 1000000, 2000000, 3000000].map((x) => (
          <button key={x} className="chip" onClick={() => setV(x)}>{fmt(x, { compact: true })}</button>
        ))}
      </div>
      <button className="btn primary wide big mt16" onClick={() => { upsert('categories', { id: c.id, budget: v }); nav.close(); toast('Anggaran disimpan'); }}>
        Simpan
      </button>
      {c.budget > 0 && (
        <button className="btn ghost danger wide mt8" onClick={() => { upsert('categories', { id: c.id, budget: 0 }); nav.close(); }}>
          Hapus anggaran
        </button>
      )}
    </div>
  );
}
