// "Ringkasan" dashboard: left to spend, trend vs last month, top category, money flow, savings rate, forecast.
import { useMemo } from 'react';
import { useStore, txnsBetween, toMain } from './store.jsx';
import { Money, Progress } from './ui.jsx';
import { useInfo, LeftDetail, TrendDetail, TopCatDetail, DailyBudgetDetail, FlowDetail, SavingsDetail, ForecastDetail } from './details.jsx';
import { cycleRange, diffDays, addDays, ymd, pct, fmt, MONTHS } from './lib.js';

function Lines({ a, b, h = 70 }) {
  const w = 300;
  const max = Math.max(1, ...a, ...b);
  const path = (arr, n) => arr.map((v, i) => `${i ? 'L' : 'M'}${(i / Math.max(1, n - 1)) * w},${h - (v / max) * (h - 6) - 3}`).join(' ');
  const n = Math.max(a.length, b.length, 2);
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="ov-lines" preserveAspectRatio="none">
      <path d={path(b, n)} fill="none" stroke="var(--muted)" strokeWidth="2" strokeDasharray="4 5" opacity=".6" />
      <path d={path(a, n) + ` L${((a.length - 1) / Math.max(1, n - 1)) * w},${h} L0,${h} Z`} fill="var(--accent)" opacity=".18" />
      <path d={path(a, n)} fill="none" stroke="var(--accent)" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  );
}

export function Overview() {
  const { state, s, acc, cat } = useStore();
  const d = useMemo(() => {
    const conv = (t) => toMain(t.amount, acc(t.accountId)?.currency, s);
    const now = new Date();
    const range = cycleRange(s.payday, 0);
    const prev = cycleRange(s.payday, -1);
    const totalDays = diffDays(range.start, range.end) + 1;
    const dayIdx = Math.min(totalDays, diffDays(range.start, now) + 1);
    const exp = txnsBetween(state, range.start, range.end, 'expense');
    const inc = txnsBetween(state, range.start, range.end, 'income');
    const spent = exp.reduce((a, t) => a + conv(t), 0);
    const income = inc.reduce((a, t) => a + conv(t), 0);
    const budgetCats = state.categories.filter((c) => c.type === 'expense' && c.budget > 0);
    const budget = budgetCats.reduce((a, c) => a + c.budget, 0);
    // cumulative day by day, this cycle vs last cycle
    const cum = (list, start, n) => {
      const per = new Array(n).fill(0);
      for (const t of list) { const i = diffDays(start, new Date(t.date)); if (i >= 0 && i < n) per[i] += conv(t); }
      let acc2 = 0;
      return per.map((v) => (acc2 += v));
    };
    const cur = cum(exp, range.start, dayIdx);
    const last = cum(txnsBetween(state, prev.start, prev.end, 'expense'), prev.start, totalDays);
    const lastSame = last[Math.min(dayIdx, last.length) - 1] || 0;
    const byCat = {};
    for (const t of exp) byCat[t.categoryId] = (byCat[t.categoryId] || 0) + conv(t);
    const top = Object.entries(byCat).sort((a, b) => b[1] - a[1])[0];
    const forecast = dayIdx ? (spent / dayIdx) * totalDays : 0;
    // savings rate for the last months
    const months = [];
    for (let i = 4; i >= 0; i--) {
      const m0 = new Date(now.getFullYear(), now.getMonth() - i, 1), m1 = new Date(now.getFullYear(), now.getMonth() - i + 1, 0);
      const ii = txnsBetween(state, m0, m1, 'income').reduce((a, t) => a + conv(t), 0);
      const ee = txnsBetween(state, m0, m1, 'expense').reduce((a, t) => a + conv(t), 0);
      months.push({ label: MONTHS[m0.getMonth()], rate: ii ? (ii - ee) / ii : 0 });
    }
    return { range, totalDays, dayIdx, spent, income, budget, cur, last, lastSame, top, forecast, months, daysLeft: totalDays - dayIdx + 1 };
  }, [state, s]);

  const left = d.budget ? d.budget - d.spent : d.income - d.spent;
  const trend = d.lastSame ? ((d.spent - d.lastSame) / d.lastSame) * 100 : null;
  const rate = d.income ? (d.income - d.spent) / d.income : 0;
  const topCat = d.top ? cat(d.top[0]) : null;
  const info = useInfo();
  return (
    <div className="ov">
      <button type="button" className="ov-hero tap" onClick={() => info(d.budget ? 'Sisa untuk dibelanjakan' : 'Sisa pemasukan', <LeftDetail d={d} left={left} />)}>
        <small>{d.budget ? 'Sisa untuk dibelanjakan' : 'Sisa pemasukan'} · {d.daysLeft} hari lagi</small>
        <Money v={left} className="big" animate />
        <small>{fmt(d.spent, { compact: true, hide: s.hide })} terpakai · {d.budget ? 'anggaran ' + fmt(d.budget, { compact: true, hide: s.hide }) : 'pemasukan ' + fmt(d.income, { compact: true, hide: s.hide })}</small>
      </button>
      <button type="button" className="card ov-wide tap" onClick={() => info('Tren pengeluaran', <TrendDetail d={d} />)}>
        <div className="row between">
          <div><div className="label">Tren pengeluaran</div><Money v={d.spent} className="mid" compact={d.spent >= 1e7} /></div>
          {trend != null && <span className={'delta ' + (trend <= 0 ? 'good' : 'bad')}>{trend > 0 ? '↑' : '↓'} {pct(Math.abs(trend))} vs siklus lalu</span>}
        </div>
        <Lines a={d.cur} b={d.last} />
        <div className="row between"><small className="muted">Hari ke-{d.dayIdx}</small><small className="muted">- - siklus lalu</small></div>
      </button>
      <div className="ov-grid">
        <button type="button" className="card ov-tile tap" onClick={() => info('Pengeluaran per kategori', <TopCatDetail d={d} />)}>
          <div className="label">Kategori teratas</div>
          {topCat ? <><b className="mid">{topCat.icon} {fmt(d.top[1], { compact: true, hide: s.hide })}</b><small className="muted ellipsis">{topCat.name} · {pct((d.top[1] / (d.spent || 1)) * 100)}</small></> : <small className="muted">Belum ada</small>}
        </button>
        <button type="button" className="card ov-tile tap" onClick={() => info('Jatah per hari', <DailyBudgetDetail d={d} left={left} />)}>
          <div className="label">Anggaran / hari</div>
          <b className="mid">{d.budget ? fmt(Math.max(0, left) / d.daysLeft, { compact: true, hide: s.hide }) : '—'}</b>
          <small className="muted">{d.budget ? (d.spent / d.budget <= d.dayIdx / d.totalDays ? 'Sesuai jalur' : 'Agak cepat') : 'Atur anggaran dulu'}</small>
        </button>
        <button type="button" className="card ov-tile tap" onClick={() => info('Arus uang', <FlowDetail d={d} />)}>
          <div className="label">Arus uang</div>
          <div className="ov-flow">
            <div><i style={{ height: '100%' }} className="in" /><small>Masuk</small></div>
            <div><i style={{ height: (d.income ? Math.min(100, (d.spent / d.income) * 100) : 100) + '%' }} className="out" /><small>Keluar</small></div>
          </div>
          <small className="muted">{d.income ? pct((d.spent / d.income) * 100) + ' dari pemasukan' : fmt(d.spent, { compact: true, hide: s.hide }) + ' keluar'}</small>
        </button>
        <button type="button" className="card ov-tile tap" onClick={() => info('Rasio tabungan', <SavingsDetail d={d} />)}>
          <div className="label">Rasio tabungan</div>
          <b className={'mid ' + (rate >= 0 ? 'pos' : 'neg')}>{d.income ? pct(rate * 100) : '—'}</b>
          <div className="ov-mini">
            {d.months.map((m) => <div key={m.label}><i style={{ height: Math.max(4, Math.min(100, Math.abs(m.rate) * 100)) + '%' }} className={m.rate >= 0 ? 'in' : 'out'} /><small>{m.label}</small></div>)}
          </div>
        </button>
      </div>
      <button type="button" className="card ov-wide forecast tap" onClick={() => info('Perkiraan akhir siklus', <ForecastDetail d={d} />)}>
        <div className="label">Perkiraan akhir siklus · {d.range.end.getDate()} {MONTHS[d.range.end.getMonth()]}</div>
        <Money v={d.forecast} className="mid" />
        {d.budget > 0 && <Progress value={d.forecast} max={d.budget} color={d.forecast > d.budget ? 'var(--neg)' : 'var(--pos)'} h={6} />}
        <small className="muted">{d.budget ? (d.forecast > d.budget ? `Diperkirakan lewat ${fmt(d.forecast - d.budget, { compact: true, hide: s.hide })} dari anggaran` : `Masih aman ${fmt(d.budget - d.forecast, { compact: true, hide: s.hide })} di bawah anggaran`) : 'Kalau kecepatan belanja tetap seperti sekarang'}</small>
      </button>
    </div>
  );
}
