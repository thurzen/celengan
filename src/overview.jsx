// "Ringkasan" dashboard. Each tile owns one calm hue and its chart runs to the tile's edge; labels sit on the
// chart itself. The trend can be scrubbed with a finger.
import { useMemo, useRef, useState } from 'react';
import { useStore, txnsBetween, toMain } from './store.jsx';
import { Money } from './ui.jsx';
import { useInfo, LeftDetail, TrendDetail, TopCatDetail, DailyBudgetDetail, FlowDetail, SavingsDetail, ForecastDetail } from './details.jsx';
import { cycleRange, diffDays, addDays, parseD, pct, fmt, fmtDate, MONTHS, clamp } from './lib.js';

// ---------- numbers for this pay cycle (Beranda uses them too) ----------
export function useCycle() {
  const { state, s, acc } = useStore();
  return useMemo(() => {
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
    const budget = state.categories.filter((c) => c.type === 'expense' && c.budget > 0).reduce((a, c) => a + c.budget, 0);
    // cumulative day by day, this cycle vs last cycle
    const cum = (list, start, n) => {
      const per = new Array(n).fill(0);
      for (const t of list) { const i = diffDays(start, parseD(t.date)); if (i >= 0 && i < n) per[i] += conv(t); }
      let run = 0;
      return per.map((v) => (run += v));
    };
    const cur = cum(exp, range.start, dayIdx);
    const last = cum(txnsBetween(state, prev.start, prev.end, 'expense'), prev.start, totalDays);
    const lastSame = last[Math.min(dayIdx, last.length) - 1] || 0;
    const byCat = {};
    for (const t of exp) byCat[t.categoryId] = (byCat[t.categoryId] || 0) + conv(t);
    const cats = Object.entries(byCat).sort((a, b) => b[1] - a[1]);
    const forecast = dayIdx ? (spent / dayIdx) * totalDays : 0;
    const months = [];
    for (let i = 4; i >= 0; i--) {
      const { start: m0, end: m1 } = cycleRange(s.payday, -i); // pay cycles, like the headline number
      const ii = txnsBetween(state, m0, m1, 'income').reduce((a, t) => a + conv(t), 0);
      const ee = txnsBetween(state, m0, m1, 'expense').reduce((a, t) => a + conv(t), 0);
      months.push({ label: MONTHS[m1.getMonth()], rate: ii ? (ii - ee) / ii : 0, has: ii > 0 });
    }
    return { range, totalDays, dayIdx, spent, income, budget, cur, last, lastSame, cats, top: cats[0], forecast, months, daysLeft: totalDays - dayIdx + 1 };
  }, [state, s]);
}

// ---------- the card that empties as you spend ----------
// Two copies of the same text, dark on light and light on dark, meet at the fill edge.
export function SpendHero({ d, onClick }) {
  const { s } = useStore();
  const c = (v) => fmt(v, { compact: true, hide: s.hide });
  const has = d.budget || d.income;
  const base = d.budget || d.income;
  const left = base - d.spent;
  const frac = has ? clamp(left / base, 0, 1) : 0;
  // one calm card: the amount you can still spend, and a thin bar for how much of the cycle's money is used
  const perDay = has && left > 0 && d.daysLeft > 0 ? left / d.daysLeft : 0;
  return (
    <button type="button" className={'spend' + (left < 0 && has ? ' over' : '')} onClick={onClick}>
      <small>{has ? (d.budget ? 'Sisa untuk dibelanjakan' : 'Sisa pemasukan') : 'Pengeluaran siklus ini'}</small>
      <Money v={has ? left : d.spent} className="big" animate />
      {has && <span className="spend-bar" aria-hidden="true"><i style={{ width: (1 - frac) * 100 + '%' }} /></span>}
      <small className="spend-foot">
        {has ? <><span>{c(d.spent)} terpakai dari {c(base)}</span><span>{perDay ? <>{c(perDay)}<span className="nowrap"> / hari</span></> : d.daysLeft + ' hari lagi'}</span></> : <span>Atur anggaran supaya sisanya kelihatan di sini</span>}
      </small>
    </button>
  );
}

const Tile = ({ hue, title, value, sub, wide, onClick, children, right }) => (
  <button type="button" className={'tx tx-' + hue + (wide ? ' wide' : '')} onClick={onClick}>
    <span className="tx-head">
      <span className="row between"><span className="tx-title">{title}</span>{right}</span>
      <span className="tx-val">{value}</span>
      {sub && <small>{sub}</small>}
    </span>
    {children}
  </button>
);

// ---------- trend: this cycle over last cycle ----------
function Trend({ d, onClick }) {
  const { s } = useStore();
  const [at, setAt] = useState(null);
  const box = useRef(null), drag = useRef(null);
  const n = Math.max(d.last.length, 2), W = 320, H = 120;
  const max = Math.max(1, ...d.cur, ...d.last);
  const X = (i) => (i / (n - 1)) * W, Y = (v) => H - (v / max) * (H - 10);
  const area = (a) => a.map((v, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join('') + `L${X(a.length - 1).toFixed(1)},${H}L0,${H}Z`;
  const line = (a) => a.map((v, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join('');
  const trend = d.lastSame ? ((d.spent - d.lastSame) / d.lastSame) * 100 : null;
  const pick = (e) => { const r = box.current.getBoundingClientRect(); return Math.round(clamp((e.clientX - r.left) / r.width, 0, 1) * (n - 1)); };
  const move = (e) => {
    if (e.pointerType === 'mouse') return setAt(pick(e));
    const g = drag.current;
    if (!g) return;
    if (!g.on && Math.abs(e.clientX - g.x) < 8) return;
    if (!g.on) { g.on = true; e.currentTarget.setPointerCapture?.(e.pointerId); navigator.vibrate?.(5); }
    setAt(pick(e));
  };
  const end = () => { const g = drag.current; drag.current = null; setAt(null); if (g?.on) { box.current.dataset.skip = '1'; setTimeout(() => { if (box.current) box.current.dataset.skip = ''; }, 250); } };
  const c = (v) => fmt(v, { compact: true, hide: s.hide });
  const curAt = at != null && at < d.cur.length ? d.cur[at] : null;
  const endX = ((d.cur.length - 1) / (n - 1)) * 100;
  return (
    <Tile hue="plum" wide title={at == null ? 'Tren pengeluaran' : fmtDate(addDays(d.range.start, at))} onClick={() => { if (box.current?.dataset.skip !== '1') onClick(); }}
      value={at == null ? <Money v={d.spent} compact={d.spent >= 1e8} /> : curAt == null ? 'Belum terjadi' : c(curAt)}
      right={<small className="tx-right">{at != null ? `siklus lalu ${c(d.last[at] || 0)}` : trend != null ? `${trend > 0 ? '↑' : '↓'} ${pct(Math.abs(trend))} vs siklus lalu` : ''}</small>}>
      <span className="tx-plot trend" ref={box} onPointerDown={(e) => (drag.current = { x: e.clientX, on: false })} onPointerMove={move} onPointerUp={end} onPointerCancel={end} onPointerLeave={(e) => e.pointerType === 'mouse' && setAt(null)}>
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
          <path d={area(d.last)} className="a-last" />
          <path d={line(d.last)} className="l-last" vectorEffect="non-scaling-stroke" />
          <path d={area(d.cur)} className="a-cur" />
        </svg>
        {d.last[n - 1] > 0 && <small className="lab" style={{ right: 12, top: Math.max(4, (Y(d.last[n - 1]) / H) * 100) + '%', marginTop: 10 }}>Lalu</small>}
        {at == null && d.cur.length > 1 && <small className="lab" style={endX > 72 ? { right: 100 - endX + '%', marginRight: 6, bottom: ((d.cur.at(-1) / max) * 84) + '%' } : { left: endX + '%', marginLeft: 6, bottom: 8 }}>Sekarang</small>}
        {at != null && <i className="cross" style={{ left: (at / (n - 1)) * 100 + '%' }} />}
      </span>
    </Tile>
  );
}

// ---------- categories as areas ----------
function Cats({ d, cat }) {
  const keep = d.cats.length === 4 ? 4 : 3, top = d.cats.slice(0, keep), rest = d.cats.slice(keep).reduce((a, x) => a + x[1], 0);
  const L = [...top.map(([id, v]) => ({ name: cat(id)?.name || 'Lainnya', v })), ...(rest > 0 ? [{ name: 'Sisanya', v: rest }] : [])];
  if (!L.length) return <span className="tx-plot" />;
  const total = L.reduce((a, x) => a + x.v, 0);
  const left = L.slice(0, 2), right = L.slice(2);
  const Col = ({ list, i0 }) => {
    const sum = list.reduce((a, x) => a + x.v, 0);
    return (
      <span className="tm-col" style={{ flexGrow: sum }}>
        {list.map((x, i) => {
          const share = x.v / total, w = sum / total, h = x.v / sum;
          return <span key={x.name} className={'tm t' + (i0 + i)} style={{ flexGrow: x.v }}>{h > 0.2 && (w > 0.4 && h > 0.31 ? <><b>{x.name.split(' ')[0]}</b><small>{pct(share * 100)}</small></> : w > 0.16 && <small>{pct(share * 100)}</small>)}</span>;
        })}
      </span>
    );
  };
  return <span className="tx-plot tm-box"><Col list={left} i0={0} />{right.length > 0 && <Col list={right} i0={2} />}</span>;
}

export function Overview() {
  const { s, cat } = useStore();
  const d = useCycle();
  const left = d.budget ? d.budget - d.spent : d.income - d.spent;
  const rate = d.income ? (d.income - d.spent) / d.income : 0;
  const topCat = d.top ? cat(d.top[0]) : null;
  const info = useInfo();
  const c = (v) => fmt(v, { compact: true, hide: s.hide });
  const used = d.budget ? clamp(d.spent / d.budget, 0, 1) : 0, time = d.dayIdx / d.totalDays;
  const flowMax = Math.max(d.income, d.spent, 1);
  const rateMax = Math.max(0.2, ...d.months.map((m) => Math.abs(m.rate)));
  const fMax = Math.max(d.budget, d.forecast, 1);
  return (
    <div className="ov">
      <SpendHero d={d} onClick={() => info(d.budget ? 'Sisa untuk dibelanjakan' : 'Sisa pemasukan', <LeftDetail d={d} left={left} />)} />
      <Trend d={d} onClick={() => info('Tren pengeluaran', <TrendDetail d={d} />)} />
      <div className="ov-grid">
        <Tile hue="amber" title="Kategori teratas" value={topCat ? c(d.top[1]) : 'Belum ada'} sub={topCat ? `${topCat.name} · ${pct((d.top[1] / (d.spent || 1)) * 100)}` : 'Catat pengeluaran dulu'} onClick={() => info('Pengeluaran per kategori', <TopCatDetail d={d} />)}>
          <Cats d={d} cat={cat} />
        </Tile>
        <Tile hue="olive" title="Anggaran" value={d.budget ? <>{c(Math.max(0, left) / d.daysLeft)}<em>/ hari</em></> : 'Belum diatur'} sub={d.budget ? (left < 0 ? 'Lewat batas' : d.spent / d.budget <= time ? 'Sesuai jalur' : 'Agak cepat') : 'Ketuk untuk mulai'} onClick={() => info('Jatah per hari', <DailyBudgetDetail d={d} left={left} />)}>
          <span className="tx-plot bud">
            {d.budget > 0 && <><i className="bud-fill" style={{ width: used * 100 + '%' }} /><small className="lab" style={used > 0.3 ? { right: (1 - used) * 100 + '%', marginRight: 8, top: 10 } : { left: used * 100 + '%', marginLeft: 8, top: 10 }}>{pct(used * 100)}</small></>}
            <i className="bud-now" style={{ left: time * 100 + '%' }} /><small className="lab" style={time > 0.6 ? { right: (1 - time) * 100 + '%', marginRight: 8, bottom: 10 } : { left: time * 100 + '%', marginLeft: 8, bottom: 10 }}>Hari ini</small>
          </span>
        </Tile>
        <Tile hue="blue" title="Arus uang" value={<>{c(d.income)}<em>masuk</em></>} sub={d.income ? pct((d.spent / d.income) * 100) + ' sudah keluar' : 'Belum ada pemasukan'} onClick={() => info('Arus uang', <FlowDetail d={d} />)}>
          <span className="tx-plot flow">
            <i className="f-in" style={{ height: Math.max(2, (d.income / flowMax) * 88) + '%' }}><small>Masuk</small></i>
            <i className="f-out" style={{ height: Math.max(2, (d.spent / flowMax) * 88) + '%' }}><small>Keluar</small></i>
          </span>
        </Tile>
        <Tile hue="green" title="Rasio tabungan" value={d.income ? pct(rate * 100) : 'Belum ada'} sub={d.income ? (rate < 0 ? 'Keluar lebih besar' : rate >= 0.2 ? 'Di atas patokan 20%' : 'Patokan umum 20%') : 'Perlu catatan gaji'} onClick={() => info('Rasio tabungan', <SavingsDetail d={d} />)}>
          <span className="tx-plot save">
            {d.months.map((m, i) => <i key={m.label} className={(i === d.months.length - 1 ? 'now' : '') + (m.rate < 0 ? ' neg' : '')}><small>{m.label}</small><b style={{ height: (m.has ? Math.max(3, (Math.abs(m.rate) / rateMax) * 72) : 0) + '%' }} /></i>)}
          </span>
        </Tile>
      </div>
      <Tile hue="violet" wide title={`Perkiraan akhir siklus · ${d.range.end.getDate()} ${MONTHS[d.range.end.getMonth()]}`} value={<Money v={d.forecast} compact={d.forecast >= 1e8} />} sub={d.budget ? (d.forecast > d.budget ? `Diperkirakan lewat ${c(d.forecast - d.budget)} dari anggaran` : `Masih aman ${c(d.budget - d.forecast)} di bawah anggaran`) : 'Kalau kecepatan belanja tetap seperti sekarang'} onClick={() => info('Perkiraan akhir siklus', <ForecastDetail d={d} />)}>
        <span className="tx-plot fore">
          <i className="fo" style={{ width: (d.forecast / fMax) * 100 + '%' }} /><i className="sp" style={{ width: (d.spent / fMax) * 100 + '%' }}><small>Terpakai</small></i>
          {d.budget > 0 && <><i className="bl" style={{ left: `calc(${(d.budget / fMax) * 100}% - 2px)` }} /><small className="lab" style={{ right: 100 - (d.budget / fMax) * 100 + '%', marginRight: 8, top: 8 }}>Anggaran</small></>}
        </span>
      </Tile>
    </div>
  );
}
