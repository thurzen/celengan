// Detail sheets: every big number in the app opens one of these, with the breakdown behind it.
import { useStore, txnsBetween, toMain, kindsOf, assetValue } from './store.jsx';
import { useNav, SheetHeader, Money, Progress, Empty } from './ui.jsx';
import { fmt, pct, ymd, fmtDate, MONTHS, MONTHS_LONG, diffDays, addDays, monthKey, addMonths, parseD } from './lib.js';

export function InfoSheet({ title, children }) {
  return (
    <div className="pad info-sheet">
      <SheetHeader title={title} />
      {children}
    </div>
  );
}
export const Row = ({ k, v, sub, tone }) => (
  <div className="info-row">
    <div className="grow"><div>{k}</div>{sub && <small className="muted">{sub}</small>}</div>
    <div className={'strong ' + (tone || '')}>{v}</div>
  </div>
);
export const Tip = ({ children, warn }) => <div className={'info-tip' + (warn ? ' warn' : '')}>{children}</div>;
export const Big = ({ v, sub, tone, cur }) => (
  <div className="info-big"><Money v={v} cur={cur} className={'big ' + (tone || '')} />{sub && <small className="muted">{sub}</small>}</div>
);

// open a detail sheet from anywhere
export function useInfo() {
  const nav = useNav();
  return (title, body) => nav.sheet(() => <InfoSheet title={title}>{body}</InfoSheet>, { tall: true });
}

// category ranking with share bars
export function CatList({ rows, total }) {
  if (!rows.length) return <Empty icon="🧾" title="Belum ada transaksi" body="Nanti rinciannya muncul di sini." />;
  return (
    <div className="info-list">
      {rows.map((r) => (
        <div key={r.id} className="info-row cat-share">
          <span className="emoji sm" style={{ background: (r.color || '#888') + '33' }} aria-hidden="true">{r.icon || '•'}</span>
          <div className="grow">
            <div className="row between"><span>{r.name}</span><b><Money v={r.total} /></b></div>
            <div className="share"><i style={{ width: Math.max(2, (r.total / (total || 1)) * 100) + '%', background: r.color || 'var(--accent)' }} /></div>
            <small className="muted">{r.n} transaksi · {pct((r.total / (total || 1)) * 100)}{r.budget ? ` · anggaran ${fmt(r.budget, { compact: true })}` : ''}</small>
          </div>
        </div>
      ))}
    </div>
  );
}
export function groupByCat(list, cat, conv) {
  const g = {};
  for (const t of list) {
    const c = cat(t.categoryId) || { id: 'lain', name: 'Lainnya', icon: '•', color: '#8d93a3' };
    const k = c.id || t.categoryId || 'lain';
    (g[k] ||= { id: k, name: c.name, icon: c.icon, color: c.color, budget: c.budget, total: 0, n: 0 }).total += conv(t);
    g[k].n++;
  }
  return Object.values(g).sort((a, b) => b.total - a.total);
}

// ---------- Ringkasan ----------
function useCycle() {
  const { state, s, acc, cat } = useStore();
  const conv = (t) => toMain(t.amount, acc(t.accountId)?.currency, s);
  return { state, s, cat, conv };
}

export function LeftDetail({ d, left }) {
  const { state, s, cat, conv } = useCycle();
  const exp = txnsBetween(state, d.range.start, d.range.end, 'expense');
  const rows = groupByCat(exp, cat, conv);
  const perDay = d.daysLeft ? Math.max(0, left) / d.daysLeft : 0;
  return (
    <>
      <Big v={left} tone={left < 0 ? 'neg' : ''} sub={`${fmtDate(ymd(d.range.start))} – ${fmtDate(ymd(d.range.end))} · ${d.daysLeft} hari lagi`} />
      {d.budget > 0 && <Progress value={d.spent} max={d.budget} color={d.spent > d.budget ? 'var(--neg)' : 'var(--accent)'} />}
      <div className="info-list">
        <Row k={d.budget ? 'Anggaran siklus ini' : 'Pemasukan siklus ini'} v={<Money v={d.budget || d.income} />} />
        <Row k="Sudah terpakai" v={<Money v={d.spent} />} sub={`${exp.length} transaksi`} />
        <Row k="Boleh dipakai per hari" v={<Money v={perDay} />} sub="supaya cukup sampai akhir siklus" />
        <Row k="Gajian / awal siklus" v={'Tiap tgl ' + (s.payday || 1)} />
      </div>
      {left < 0 ? <Tip warn>Sudah lewat {fmt(-left, { hide: s.hide })} dari {d.budget ? 'anggaran' : 'pemasukan'}. Coba tahan belanja yang tidak wajib sampai gajian.</Tip>
        : <Tip>Kalau tetap di bawah {fmt(perDay, { hide: s.hide })} per hari, siklus ini aman.</Tip>}
      <div className="label mt12">Terpakai untuk apa</div>
      <CatList rows={rows} total={d.spent} />
    </>
  );
}

export function TrendDetail({ d }) {
  const { state, s, conv } = useCycle();
  const days = [];
  const exp = txnsBetween(state, d.range.start, d.range.end, 'expense');
  for (let i = d.dayIdx - 1; i >= 0; i--) {
    const day = ymd(addDays(d.range.start, i));
    const list = exp.filter((t) => t.date === day);
    const prevDay = (d.last[i] || 0) - (d.last[i - 1] || 0);
    days.push({ day, total: list.reduce((a, t) => a + conv(t), 0), n: list.length, prev: i < d.last.length ? prevDay : null });
  }
  const max = Math.max(1, ...days.map((x) => x.total));
  const peak = days.reduce((m, x) => (!m || x.total > m.total ? x : m), null);
  const diff = d.spent - d.lastSame;
  return (
    <>
      <Big v={d.spent} sub={`hari ke-${d.dayIdx} dari ${d.totalDays}`} />
      <div className="info-list">
        <Row k="Siklus lalu, di hari yang sama" v={<Money v={d.lastSame} />} />
        <Row k="Selisih" v={<Money v={diff} sign />} tone={diff > 0 ? 'neg' : 'pos'} sub={diff > 0 ? 'lebih boros dari siklus lalu' : 'lebih hemat dari siklus lalu'} />
        {peak && peak.total > 0 && <Row k="Hari paling boros" v={<Money v={peak.total} />} sub={fmtDate(peak.day) + ` · ${peak.n} transaksi`} />}
        <Row k="Rata-rata per hari" v={<Money v={d.spent / Math.max(1, d.dayIdx)} />} />
      </div>
      <div className="label mt12">Per hari</div>
      <div className="day-bars">
        {days.map((x) => (
          <div key={x.day} className="day-bar">
            <small>{fmtDate(x.day)}</small>
            <div className="share grow"><i style={{ width: (x.total / max) * 100 + '%' }} /></div>
            <b><Money v={x.total} compact /></b>
          </div>
        ))}
      </div>
    </>
  );
}

export function TopCatDetail({ d }) {
  const { state, cat, conv } = useCycle();
  const rows = groupByCat(txnsBetween(state, d.range.start, d.range.end, 'expense'), cat, conv);
  return (
    <>
      <Big v={d.spent} sub="total pengeluaran siklus ini" />
      {rows[0] && <Tip>{rows[0].icon} {rows[0].name} paling besar: {pct((rows[0].total / (d.spent || 1)) * 100)} dari semua pengeluaran.</Tip>}
      <CatList rows={rows} total={d.spent} />
    </>
  );
}

export function DailyBudgetDetail({ d, left }) {
  const { state, cat, conv } = useCycle();
  const rows = groupByCat(txnsBetween(state, d.range.start, d.range.end, 'expense'), cat, conv);
  const budgeted = state.categories.filter((c) => c.type === 'expense' && c.budget > 0);
  const pace = d.dayIdx / d.totalDays;
  if (!d.budget) return <Empty icon="🎯" title="Anggaran belum diatur" body="Atur anggaran per kategori di Statistik → Anggaran, nanti jatah harianmu dihitung otomatis." />;
  return (
    <>
      <Big v={Math.max(0, left) / d.daysLeft} sub={`per hari, untuk ${d.daysLeft} hari tersisa`} />
      <div className="info-list">
        <Row k="Anggaran total" v={<Money v={d.budget} />} />
        <Row k="Terpakai" v={<Money v={d.spent} />} sub={pct((d.spent / d.budget) * 100) + ' dari anggaran'} />
        <Row k="Seharusnya terpakai sampai hari ini" v={<Money v={d.budget * pace} />} sub={pct(pace * 100) + ' dari siklus sudah lewat'} />
      </div>
      <div className="label mt12">Per kategori</div>
      <div className="info-list">
        {budgeted.map((c) => {
          const used = rows.find((r) => r.id === c.id)?.total || 0;
          const over = used > c.budget;
          return (
            <div key={c.id} className="info-row cat-share">
              <span className="emoji sm" style={{ background: c.color + '33' }} aria-hidden="true">{c.icon}</span>
              <div className="grow">
                <div className="row between"><span>{c.name}</span><b className={over ? 'neg' : ''}><Money v={c.budget - used} /></b></div>
                <Progress value={used} max={c.budget} color={over ? 'var(--neg)' : used / c.budget > pace ? 'var(--warn)' : 'var(--accent)'} h={5} />
                <small className="muted">{fmt(used, { compact: true })} dari {fmt(c.budget, { compact: true })}{over ? ' · lewat' : ''}</small>
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}

export function FlowDetail({ d }) {
  const { state, cat, conv } = useCycle();
  const inc = groupByCat(txnsBetween(state, d.range.start, d.range.end, 'income'), cat, conv);
  const exp = groupByCat(txnsBetween(state, d.range.start, d.range.end, 'expense'), cat, conv);
  const net = d.income - d.spent;
  return (
    <>
      <Big v={net} tone={net < 0 ? 'neg' : 'pos'} sub="sisa bersih siklus ini" />
      <div className="info-list">
        <Row k="Masuk" v={<Money v={d.income} />} tone="pos" />
        <Row k="Keluar" v={<Money v={d.spent} />} />
        <Row k="Keluar dibanding masuk" v={d.income ? pct((d.spent / d.income) * 100) : '—'} />
      </div>
      <div className="label mt12">Uang masuk dari</div>
      <CatList rows={inc} total={d.income} />
      <div className="label mt12">Uang keluar untuk</div>
      <CatList rows={exp} total={d.spent} />
    </>
  );
}

export function SavingsDetail({ d }) {
  const { state, s, acc } = useStore();
  const now = new Date();
  const conv = (t) => toMain(t.amount, acc(t.accountId)?.currency, s);
  const rows = [];
  for (let i = 5; i >= 0; i--) {
    const m0 = new Date(now.getFullYear(), now.getMonth() - i, 1), m1 = new Date(now.getFullYear(), now.getMonth() - i + 1, 0);
    const inc = txnsBetween(state, m0, m1, 'income').reduce((a, t) => a + conv(t), 0);
    const exp = txnsBetween(state, m0, m1, 'expense').reduce((a, t) => a + conv(t), 0);
    rows.push({ label: MONTHS_LONG[m0.getMonth()], inc, exp, rate: inc ? (inc - exp) / inc : null });
  }
  const rate = d.income ? (d.income - d.spent) / d.income : null;
  return (
    <>
      <div className="info-big"><b className={'big ' + (rate >= 0 ? 'pos' : 'neg')}>{rate == null ? '—' : pct(rate * 100)}</b><small className="muted">bagian pemasukan yang tersisa siklus ini</small></div>
      <Tip warn={rate != null && rate < 0.1}>{rate == null ? 'Catat pemasukan dulu supaya rasio tabungan bisa dihitung.' : rate >= 0.2 ? 'Bagus. Patokan umum: sisihkan minimal 20% dari pemasukan.' : 'Patokan umum: sisihkan minimal 20% dari pemasukan. Lihat kategori terbesar di Pengeluaran.'}</Tip>
      <div className="info-list">
        {rows.map((r) => (
          <Row key={r.label} k={r.label} sub={`masuk ${fmt(r.inc, { compact: true, hide: s.hide })} · keluar ${fmt(r.exp, { compact: true, hide: s.hide })}`} v={r.rate == null ? '—' : pct(r.rate * 100)} tone={r.rate == null ? '' : r.rate >= 0 ? 'pos' : 'neg'} />
        ))}
      </div>
    </>
  );
}

export function ForecastDetail({ d }) {
  const perDay = d.spent / Math.max(1, d.dayIdx);
  const lastTotal = d.last[d.last.length - 1] || 0;
  return (
    <>
      <Big v={d.forecast} sub={`perkiraan total sampai ${d.range.end.getDate()} ${MONTHS[d.range.end.getMonth()]}`} />
      <div className="info-list">
        <Row k="Belanja sejauh ini" v={<Money v={d.spent} />} sub={`${d.dayIdx} hari`} />
        <Row k="Rata-rata per hari" v={<Money v={perDay} />} />
        <Row k="Sisa hari" v={d.daysLeft + ' hari'} sub={`× ${fmt(perDay, { compact: true })} per hari`} />
        {d.budget > 0 && <Row k="Anggaran" v={<Money v={d.budget} />} tone={d.forecast > d.budget ? 'neg' : 'pos'} sub={d.forecast > d.budget ? 'diperkirakan lewat' : 'diperkirakan cukup'} />}
        {lastTotal > 0 && <Row k="Total siklus lalu" v={<Money v={lastTotal} />} />}
      </div>
      <Tip>Perkiraan ini mengalikan rata-rata belanja harian dengan sisa hari. Tagihan besar yang belum dibayar bisa membuatnya naik.</Tip>
    </>
  );
}

// ---------- Tagihan ----------
export function BillsDetail({ items, total, paid, incoming, prevTotal, monthLabel, val }) {
  const { s } = useStore();
  const unpaid = items.filter((x) => !x.paid && x.b.kind !== 'receivable');
  const late = unpaid.filter((x) => x.days < 0);
  const next = unpaid.filter((x) => x.days >= 0).sort((a, b) => a.due - b.due)[0];
  const byKind = {};
  for (const x of items) if (x.b.kind !== 'receivable') (byKind[x.b.kind] ||= { n: 0, total: 0 }), byKind[x.b.kind].n++, (byKind[x.b.kind].total += val(x));
  const KIND = { subscription: 'Langganan', bill: 'Tagihan', installment: 'Cicilan', mortgage: 'KPR', borrowed: 'Utang' };
  return (
    <>
      <Big v={total - paid} sub={`belum dibayar di ${monthLabel} · ${unpaid.length} tagihan`} />
      <Progress value={paid} max={total} color="var(--pos)" />
      {late.length > 0 && <Tip warn>{late.length} tagihan sudah lewat jatuh tempo: {late.map((x) => x.b.name).join(', ')}.</Tip>}
      {next && <Tip>Berikutnya: {x2(next)}.</Tip>}
      <div className="info-list">
        <Row k="Total bulan ini" v={<Money v={total} />} />
        <Row k="Sudah dibayar" v={<Money v={paid} />} tone="pos" sub={pct((paid / (total || 1)) * 100)} />
        {incoming > 0 && <Row k="Akan diterima (piutang)" v={<Money v={incoming} />} tone="pos" />}
        {prevTotal > 0 && <Row k="Bulan lalu" v={<Money v={prevTotal} />} sub={total > prevTotal ? `naik ${fmt(total - prevTotal, { compact: true, hide: s.hide })}` : `turun ${fmt(prevTotal - total, { compact: true, hide: s.hide })}`} />}
      </div>
      <div className="label mt12">Per jenis</div>
      <div className="info-list">
        {Object.entries(byKind).sort((a, b) => b[1].total - a[1].total).map(([k, v]) => (
          <Row key={k} k={KIND[k] || k} sub={v.n + ' tagihan · ' + pct((v.total / (total || 1)) * 100)} v={<Money v={v.total} />} />
        ))}
      </div>
      {unpaid.length > 0 && <>
        <div className="label mt12">Belum dibayar</div>
        <div className="info-list">
          {unpaid.sort((a, b) => a.due - b.due).map((x) => (
            <Row key={x.b.id} k={(x.b.icon ? x.b.icon + ' ' : '') + x.b.name} sub={fmtDate(ymd(x.due)) + (x.days < 0 ? ` · telat ${-x.days} hari` : x.days === 0 ? ' · hari ini' : ` · ${x.days} hari lagi`)} v={<Money v={val(x)} />} tone={x.days < 0 ? 'neg' : ''} />
          ))}
        </div>
      </>}
    </>
  );
  function x2(x) { return `${x.b.name}, ${fmtDate(ymd(x.due))} (${x.days === 0 ? 'hari ini' : x.days + ' hari lagi'})`; }
}

// ---------- Kekayaan ----------
export function WorthDetail({ worth, prev }) {
  const { state, bal, s } = useStore();
  const accs = state.accounts.filter((a) => !a.archived).map((a) => ({ a, v: toMain(bal[a.id] || 0, a.currency, s) }));
  const kinds = kindsOf(state);
  const assets = state.assets.map((x) => ({ x, k: kinds[x.kind] || { label: 'Lainnya', icon: '•' }, v: assetValue(x, s) })).sort((p, q) => q.v - p.v);
  const debtRatio = worth.assets ? worth.liabilities / worth.assets : 0;
  const hist = [];
  const now = new Date();
  for (let i = 5; i >= 0; i--) {
    const k = monthKey(addMonths(new Date(now.getFullYear(), now.getMonth(), 1), -i));
    const v = i === 0 ? worth.net : state.snapshots[k];
    if (v != null) hist.push({ k, label: MONTHS_LONG[Number(k.slice(5)) - 1], v });
  }
  return (
    <>
      <Big v={worth.net} tone={worth.net < 0 ? 'neg' : ''} sub="semua yang kamu punya dikurangi utang" />
      <div className="worth-split" aria-hidden="true">
        <i style={{ flex: worth.cash || 0.0001, background: '#2f9e6b' }} /><i style={{ flex: worth.liquid || 0.0001, background: '#3e63dd' }} /><i style={{ flex: worth.nonLiquid || 0.0001, background: '#f5a623' }} /><i style={{ flex: worth.liabilities || 0.0001, background: 'var(--neg)' }} />
      </div>
      <div className="info-list">
        <Row k="Kas & bank" v={<Money v={worth.cash} />} sub="saldo semua rekening dan e-wallet" />
        <Row k="Investasi likuid" v={<Money v={worth.liquid} />} sub="bisa dicairkan cepat" />
        <Row k="Aset non-likuid" v={<Money v={worth.nonLiquid} />} sub="properti, kendaraan, dan lainnya" />
        <Row k="Utang" v={<Money v={-worth.liabilities} />} tone="neg" sub={`kartu kredit ${fmt(worth.creditUsed, { compact: true, hide: s.hide })} · lainnya ${fmt(worth.liab, { compact: true, hide: s.hide })}`} />
        {prev != null && <Row k="Sejak bulan lalu" v={<Money v={worth.net - prev} sign color />} />}
      </div>
      <Tip warn={debtRatio > 0.5}>Rasio utang {pct(debtRatio * 100)} dari aset. {debtRatio > 0.5 ? 'Di atas 50%, prioritaskan melunasi utang berbunga tinggi.' : 'Masih sehat, di bawah 50%.'}</Tip>
      {hist.length > 1 && <>
        <div className="label mt12">Riwayat</div>
        <div className="info-list">{[...hist].reverse().map((h, i, arr) => <Row key={h.k} k={h.label} v={<Money v={h.v} />} sub={arr[i + 1] ? `${h.v >= arr[i + 1].v ? 'naik' : 'turun'} ${fmt(Math.abs(h.v - arr[i + 1].v), { compact: true, hide: s.hide })}` : null} />)}</div>
      </>}
      <div className="label mt12">Rekening & kartu</div>
      <div className="info-list">{accs.map(({ a, v }) => <Row key={a.id} k={a.name} sub={a.institution || null} v={<Money v={v} />} tone={v < 0 ? 'neg' : ''} />)}</div>
      {assets.length > 0 && <>
        <div className="label mt12">Aset & utang lain</div>
        <div className="info-list">{assets.map(({ x, k, v }) => <Row key={x.id} k={(k.icon ? k.icon + ' ' : '') + x.name} sub={k.label} v={<Money v={k.liability ? -v : v} />} tone={k.liability ? 'neg' : ''} />)}</div>
      </>}
    </>
  );
}

// ---------- Target ----------
export function GoalsDetail({ goals, saved: savedOf }) {
  const { s } = useStore();
  const rows = goals.map((g) => {
    const sv = savedOf(g);
    const left = Math.max(0, g.target - sv);
    const months = g.deadline ? Math.max(1, Math.ceil(diffDays(new Date(), parseD(g.deadline)) / 30.4)) : null;
    return { g, sv, left, perMonth: months && left ? left / months : 0, months };
  });
  const total = rows.reduce((a, r) => a + r.sv, 0), target = rows.reduce((a, r) => a + r.g.target, 0);
  const monthly = rows.reduce((a, r) => a + r.perMonth, 0);
  const soonest = rows.filter((r) => r.g.deadline && r.left > 0).sort((a, b) => (a.g.deadline < b.g.deadline ? -1 : 1))[0];
  return (
    <>
      <Big v={total} sub={`terkumpul dari ${fmt(target, { hide: s.hide })} · ${pct((total / (target || 1)) * 100)}`} />
      <Progress value={total} max={target} />
      <div className="info-list">
        <Row k="Masih kurang" v={<Money v={Math.max(0, target - total)} />} />
        {monthly > 0 && <Row k="Perlu disisihkan" v={<Money v={monthly} />} sub="per bulan, supaya semua target tepat waktu" />}
        <Row k="Tercapai" v={rows.filter((r) => r.left === 0).length + ' dari ' + rows.length} />
      </div>
      {soonest && <Tip warn={soonest.months <= 2}>Paling dekat: {soonest.g.icon} {soonest.g.name}, target {fmtDate(soonest.g.deadline, true)}. Kurang {fmt(soonest.left, { hide: s.hide })}.</Tip>}
      <div className="label mt12">Per target</div>
      <div className="info-list">
        {rows.map((r) => (
          <div key={r.g.id} className="info-row cat-share">
            <span className="emoji sm" style={{ background: (r.g.color || '#888') + '33' }} aria-hidden="true">{r.g.icon}</span>
            <div className="grow">
              <div className="row between"><span>{r.g.name}</span><b><Money v={r.sv} /></b></div>
              <Progress value={r.sv} max={r.g.target} color={r.g.color} h={5} />
              <small className="muted">{pct((r.sv / (r.g.target || 1)) * 100)} dari {fmt(r.g.target, { compact: true, hide: s.hide })}{r.perMonth ? ` · ${fmt(r.perMonth, { compact: true, hide: s.hide })}/bulan` : ''}{r.g.deadline ? ' · ' + fmtDate(r.g.deadline, true) : ''}</small>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
