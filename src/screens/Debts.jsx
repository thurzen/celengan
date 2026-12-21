// Utang & Piutang: money you owe or lent, with installments, interest (flat or annuity), collateral and a
// payment schedule. Remaining balances count in net worth; installments due soon show up in reminders.
import { useMemo, useState } from 'react';
import { Plus, Pencil, Trash2, Check, Info, HandCoins, Handshake, ShieldCheck, CalendarClock, Undo2 } from 'lucide-react';
import { useStore } from '../store.jsx';
import { useNav, PageHeader, SheetHeader, Field, MoneyInput, Segmented, Confirm, toast, Empty, Money, Progress } from '../ui.jsx';
import { fmt, fmtDate, todayStr, uid, diffDays, parseD, pct } from '../lib.js';
import { useInfo, Row, Tip, Big } from '../details.jsx';

import { plan, paidOf, statusOf, addPeriod } from '../debtmath.js';
export { plan, paidOf, statusOf, debtTotals } from '../debtmath.js';

const normPerson = (p) => String(p || '').trim().toLowerCase();

function groupDebts(rows) {
  const map = new Map();
  for (const r of rows) {
    const key = normPerson(r.x.person) || r.x.id;
    let g = map.get(key);
    if (!g) {
      g = { key, name: String(r.x.person || '').trim() || 'Lainnya', items: [], left: 0, total: 0, paid: 0, done: true, late: false, next: null, color: r.x.color };
      map.set(key, g);
    }
    g.items.push(r);
    g.left += r.s.left;
    g.total += r.s.total;
    g.paid += r.s.paid;
    if (!r.s.done) g.done = false;
    if (r.s.late) g.late = true;
    if (!r.s.done && r.s.next && (!g.next || r.s.next.due < g.next.due)) g.next = { x: r.x, s: r.s };
  }
  return [...map.values()].sort((a, b) => a.done - b.done || (a.next?.s.next?.due || '9').localeCompare(b.next?.s.next?.due || '9'));
}

// ---------- list ----------
export function Debts() {
  const { state } = useStore();
  const nav = useNav();
  const info = useInfo();
  const [dir, setDir] = useState('owe');
  const all = state.debts || [];
  const list = all.filter((x) => (x.dir || 'owe') === dir);
  const rows = list.map((x) => ({ x, s: statusOf(x) })).sort((a, b) => a.s.done - b.s.done || (a.s.next?.due || '9').localeCompare(b.s.next?.due || '9'));
  const groups = groupDebts(rows);
  const left = rows.reduce((t, r) => t + r.s.left, 0);
  const nextAll = rows.filter((r) => !r.s.done && r.s.next).sort((a, b) => a.s.next.due.localeCompare(b.s.next.due))[0];
  const add = () => nav.sheet(() => <DebtEditor dir={dir} />, { tall: true });
  return (
    <>
      <Segmented value={dir} onChange={setDir} options={[['owe', 'Utangku'], ['lend', 'Piutang (dipinjam orang)']]} />
      {list.length === 0 ? (
        <Empty icon={dir === 'owe' ? '🤲' : '🤝'} title={dir === 'owe' ? 'Belum ada utang' : 'Belum ada piutang'} body={dir === 'owe' ? 'Catat pinjaman ke bank, leasing, paylater, atau teman: berapa, berapa kali cicil, bunga, dan jaminannya.' : 'Catat uang yang kamu pinjamkan ke orang lain, kapan dikembalikan, dan cicilannya.'} action={<button className="btn primary" onClick={add}>{dir === 'owe' ? 'Catat utang' : 'Catat piutang'}</button>} />
      ) : (
        <>
          <button className="card hero tap" onClick={() => info(dir === 'owe' ? 'Semua utang' : 'Semua piutang', <DebtSummary rows={rows} groups={groups} dir={dir} />)}>
            <div className="label">{dir === 'owe' ? 'Sisa utang' : 'Belum kembali'} <Info size={13} aria-hidden="true" /></div>
            <Money v={left} className={'big ' + (dir === 'owe' ? '' : 'pos')} animate />
            {nextAll && <small className={nextAll.s.late ? 'neg' : 'muted'}>{dir === 'owe' ? 'Cicilan berikutnya' : 'Pembayaran berikutnya'}: {nextAll.x.person} {fmt(nextAll.s.next.amount)} · {dueLabel(nextAll.s)}</small>}
          </button>
          <div className="row between">
            <div className="section-title">
              {groups.length} {dir === 'owe' ? 'pihak' : 'peminjam'}{groups.length !== rows.length ? ` · ${rows.length} catatan` : ''}
            </div>
            <button className="icon-btn" onClick={add} aria-label="Tambah"><Plus size={20} /></button>
          </div>
          <div className="debt-list">
            {groups.map((g) => {
              const single = g.items.length === 1;
              const first = g.items[0];
              const sub = single
                ? (first.s.done ? 'Lunas ✓' : `${first.s.paidCount}/${first.s.rows.length} cicilan · ${fmt(first.s.per)} · ${dueLabel(first.s)}`) + (first.x.note ? ' · ' + first.x.note : '')
                : g.done
                  ? `${g.items.length} catatan · Semua lunas`
                  : `${g.items.length} catatan · ${g.next ? `terdekat ${dueLabel(g.next.s)}` : 'ketuk untuk rincian'}`;
              return (
                <button
                  key={g.key}
                  className={'debt-item' + (g.done ? ' done' : '') + (g.late ? ' late' : '')}
                  onClick={() => nav.page(() => (single ? <DebtDetail id={first.x.id} /> : <DebtVendorGroup personKey={g.key} title={g.name} dir={dir} />))}
                >
                  <span className="debt-ic" style={{ background: (g.color || (dir === 'lend' ? '#3fbf6f' : '#e5484d')) + '26' }} aria-hidden="true">
                    {dir === 'lend' ? <Handshake size={18} /> : <HandCoins size={18} />}
                  </span>
                  <div className="grow">
                    <div className="row between"><b>{g.name}</b><b className={dir === 'lend' ? 'pos' : ''}><Money v={g.left} /></b></div>
                    <Progress value={g.paid} max={g.total} color={g.done ? 'var(--pos)' : dir === 'lend' ? 'var(--pos)' : 'var(--accent)'} h={5} />
                    <small className={g.late ? 'neg' : 'muted'}>{sub}</small>
                  </div>
                </button>
              );
            })}
          </div>
        </>
      )}
    </>
  );
}
const dueLabel = (s) => (s.done ? 'lunas' : !s.next?.due ? 'tanpa tanggal' : s.days < 0 ? `telat ${-s.days} hari` : s.days === 0 ? 'hari ini' : s.days === 1 ? 'besok' : `${fmtDate(s.next.due)} (${s.days} hari lagi)`);

function DebtVendorGroup({ personKey, title, dir }) {
  const { state } = useStore();
  const nav = useNav();
  const owe = dir !== 'lend';
  const rows = (state.debts || [])
    .filter((x) => (x.dir || 'owe') === dir && normPerson(x.person) === personKey)
    .map((x) => ({ x, s: statusOf(x) }))
    .sort((a, b) => a.s.done - b.s.done || (a.s.next?.due || '9').localeCompare(b.s.next?.due || '9'));

  if (!rows.length) return <div className="screen"><PageHeader title={title} /></div>;
  const left = rows.reduce((t, r) => t + r.s.left, 0);
  const total = rows.reduce((t, r) => t + r.s.total, 0);
  const paid = rows.reduce((t, r) => t + r.s.paid, 0);

  return (
    <div className="screen">
      <PageHeader
        title={title}
        sub={`${rows.length} catatan ${owe ? 'utang' : 'piutang'}`}
        right={<button className="icon-btn" onClick={() => nav.sheet(() => <DebtEditor dir={dir} defaultPerson={title} />, { tall: true })} aria-label="Tambah"><Plus size={20} /></button>}
      />
      <div className="card hero">
        <div className="label">{owe ? 'Total sisa utang' : 'Total belum kembali'}</div>
        <Money v={left} className={'big ' + (owe ? '' : 'pos')} animate />
        <Progress value={paid} max={total} color="var(--pos)" />
        <div className="row between small muted">
          <span>Terbayar <Money v={paid} /></span>
          <span>Total <Money v={total} /></span>
        </div>
      </div>
      <div className="section-title">Rincian tiap pinjaman</div>
      <div className="debt-list">
        {rows.map(({ x, s }) => (
          <button key={x.id} className={'debt-item' + (s.done ? ' done' : '') + (s.late ? ' late' : '')} onClick={() => nav.page(() => <DebtDetail id={x.id} />)}>
            <span className="debt-ic" style={{ background: (x.color || (owe ? '#e5484d' : '#3fbf6f')) + '26' }} aria-hidden="true">
              {owe ? <HandCoins size={18} /> : <Handshake size={18} />}
            </span>
            <div className="grow">
              <div className="row between">
                <b>{x.note || (x.firstDue ? fmtDate(x.firstDue, true) : 'Pinjaman')}</b>
                <b className={!owe ? 'pos' : ''}><Money v={s.left} /></b>
              </div>
              <Progress value={s.paid} max={s.total} color={s.done ? 'var(--pos)' : !owe ? 'var(--pos)' : 'var(--accent)'} h={5} />
              <small className={s.late ? 'neg' : 'muted'}>
                Pokok {fmt(Number(x.principal) || 0)} · {s.done ? 'Lunas' : `${s.paidCount}/${s.rows.length} cicilan · ${dueLabel(s)}`}
                {x.note && x.firstDue ? ` · ${fmtDate(x.firstDue, true)}` : ''}
              </small>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}

function DebtSummary({ rows, groups, dir }) {
  const left = rows.reduce((t, r) => t + r.s.left, 0), total = rows.reduce((t, r) => t + r.s.total, 0), paid = rows.reduce((t, r) => t + r.s.paid, 0);
  const interest = rows.reduce((t, r) => t + r.s.interest, 0);
  const monthly = rows.filter((r) => !r.s.done).reduce((t, r) => t + (r.x.freq === 'weekly' ? r.s.per * 4.33 : r.x.freq === 'once' ? 0 : r.s.per), 0);
  const late = rows.filter((r) => r.s.late);
  return (
    <>
      <Big v={left} sub={dir === 'owe' ? 'sisa yang harus dibayar' : 'sisa yang belum kembali'} />
      <Progress value={paid} max={total} color="var(--pos)" />
      <div className="info-list">
        <Row k="Total termasuk bunga" v={<Money v={total} />} />
        <Row k={dir === 'owe' ? 'Sudah dibayar' : 'Sudah kembali'} v={<Money v={paid} />} tone="pos" sub={pct((paid / (total || 1)) * 100)} />
        {interest > 0 && <Row k="Total bunga" v={<Money v={interest} />} tone={dir === 'owe' ? 'neg' : 'pos'} />}
        {monthly > 0 && <Row k={dir === 'owe' ? 'Cicilan per bulan' : 'Diterima per bulan'} v={<Money v={monthly} />} sub="semua yang masih berjalan" />}
      </div>
      {late.length > 0 && <Tip warn>Telat: {late.map((r) => r.x.person).join(', ')}.</Tip>}
      {dir === 'owe' && monthly > 0 && <Tip>Patokan aman: total cicilan per bulan sebaiknya di bawah 30% dari pemasukan bulanan.</Tip>}
      <div className="label mt12">Per {dir === 'owe' ? 'pemberi pinjaman' : 'peminjam'}</div>
      <div className="info-list">{(groups || []).map((g) => <Row key={g.key} k={g.name} sub={g.done ? 'lunas' : `${g.items.length} catatan · ${g.next ? `berikutnya ${dueLabel(g.next.s)}` : ''}`} v={<Money v={g.left} />} tone={g.late ? 'neg' : ''} />)}</div>
    </>
  );
}

// ---------- one debt ----------
function DebtDetail({ id }) {
  const { state, upsert, remove } = useStore();
  const nav = useNav();
  const info = useInfo();
  const x = (state.debts || []).find((d) => d.id === id);
  if (!x) return <div className="screen"><PageHeader title="Sudah dihapus" /></div>;
  const s = statusOf(x);
  const owe = x.dir !== 'lend';
  let acc = 0;
  const sched = s.rows.map((r) => { acc += r.amount; return { ...r, covered: Math.min(r.amount, Math.max(0, s.paid - (acc - r.amount))) }; });
  return (
    <div className="screen">
      <PageHeader title={x.person} sub={owe ? 'Utang' : 'Piutang'} right={<button className="icon-btn" onClick={() => nav.sheet(() => <DebtEditor debt={x} />, { tall: true })} aria-label="Ubah"><Pencil size={18} /></button>} />
      <button className="card hero tap" onClick={() => info('Rincian ' + (owe ? 'utang' : 'piutang'), <DebtInfo x={x} />)}>
        <div className="label">{owe ? 'Sisa utang' : 'Belum kembali'} <Info size={13} aria-hidden="true" /></div>
        <Money v={s.left} className={'big ' + (owe ? '' : 'pos')} animate />
        <Progress value={s.paid} max={s.total} color="var(--pos)" />
        <div className="row between small muted"><span>{s.done ? 'Lunas ✓' : `${s.paidCount} dari ${s.rows.length} cicilan`}</span><span>total <Money v={s.total} /></span></div>
      </button>
      {!s.done && s.next && (
        <div className={'card debt-next' + (s.late ? ' late' : '')}>
          <CalendarClock size={20} aria-hidden="true" />
          <div className="grow"><div className="label">{owe ? 'Cicilan berikutnya' : 'Pembayaran berikutnya'} (ke-{s.next.k})</div><b className="mid"><Money v={s.next.amount - (sched[s.next.k - 1]?.covered || 0)} /></b><small className={s.late ? 'neg' : 'muted'}>{dueLabel(s)}</small></div>
          <button className="btn primary" onClick={() => nav.sheet(() => <PaySheet x={x} amount={Math.round(s.next.amount - (sched[s.next.k - 1]?.covered || 0))} />)}>{owe ? 'Bayar' : 'Terima'}</button>
        </div>
      )}
      {(x.collateral || x.note) && (
        <div className="card">
          {x.collateral && <div className="row gap8"><ShieldCheck size={18} className="muted" aria-hidden="true" /><div><div className="label">Jaminan</div><p className="selectable">{x.collateral}</p></div></div>}
          {x.note && <div className={x.collateral ? 'mt8' : ''}><div className="label">Catatan</div><p className="selectable">{x.note}</p></div>}
        </div>
      )}
      <div className="section-title">Jadwal cicilan</div>
      <div className="card list">
        {sched.map((r) => {
          const full = r.covered >= r.amount - 0.5;
          const days = r.due ? diffDays(new Date(), parseD(r.due)) : null;
          return (
            <div key={r.k} className={'cat-row sched-row' + (full ? ' paid' : '')}>
              <span className="sched-k">{full ? <Check size={14} aria-hidden="true" /> : r.k}</span>
              <div className="grow"><div className="strong">{r.due ? fmtDate(r.due, true) : 'Cicilan ' + r.k}</div><small className={!full && days != null && days < 0 ? 'neg' : 'muted'}>{full ? 'lunas' : r.covered > 0 ? `terbayar ${fmt(r.covered)}` : days == null ? '' : days < 0 ? `telat ${-days} hari` : days === 0 ? 'hari ini' : `${days} hari lagi`}{r.interest > 0 ? ` · pokok ${fmt(r.principal)} + bunga ${fmt(r.interest)}` : ''}</small></div>
              <b><Money v={r.amount} /></b>
            </div>
          );
        })}
      </div>
      {(x.payments || []).length > 0 && (
        <>
          <div className="section-title">Riwayat {owe ? 'pembayaran' : 'penerimaan'}</div>
          <div className="card list">
            {[...x.payments].sort((a, b) => (a.date < b.date ? 1 : -1)).map((p) => (
              <div key={p.id} className="cat-row">
                <div className="grow"><div className="strong">{fmtDate(p.date, true)}</div><small className="muted">{p.note || (p.txnId ? 'tercatat di transaksi' : '')}</small></div>
                <b className="pos"><Money v={p.amount} /></b>
                <button className="icon-btn sm ghost" aria-label="Batalkan pembayaran ini" onClick={() => (() => { if (p.txnId) remove('txns', p.txnId); upsert('debts', { id: x.id, payments: x.payments.filter((q) => q.id !== p.id) }); toast('Pembayaran dihapus'); })()}><Undo2 size={15} /></button>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function DebtInfo({ x }) {
  const s = statusOf(x);
  const owe = x.dir !== 'lend';
  const lastDue = s.rows[s.rows.length - 1]?.due;
  return (
    <>
      <Big v={s.left} sub={`dari total ${fmt(s.total)}`} />
      <div className="info-list">
        <Row k="Pokok pinjaman" v={<Money v={Number(x.principal) || 0} />} />
        <Row k="Bunga" v={x.interest === 'none' || !Number(x.rate) ? 'Tanpa bunga' : `${x.rate}% ${x.interest === 'flat' ? 'per bulan (flat)' : 'per tahun (anuitas)'}`} sub={s.interest > 0 ? 'total bunga ' + fmt(s.interest) : null} tone={s.interest > 0 && owe ? 'neg' : ''} />
        <Row k="Cicilan" v={`${s.rows.length}× ${fmt(s.per)}`} sub={{ monthly: 'tiap bulan', weekly: 'tiap minggu', once: 'sekali bayar' }[x.freq || 'monthly']} />
        {x.firstDue && <Row k="Mulai" v={fmtDate(x.firstDue, true)} />}
        {lastDue && <Row k="Lunas pada" v={fmtDate(lastDue, true)} />}
        <Row k={owe ? 'Sudah dibayar' : 'Sudah kembali'} v={<Money v={s.paid} />} tone="pos" sub={pct((s.paid / (s.total || 1)) * 100)} />
      </div>
      {s.interest > 0 && owe && <Tip>Bunga menambah {pct((s.interest / (Number(x.principal) || 1)) * 100)} dari pokok. Melunasi lebih cepat biasanya mengurangi bunga anuitas; untuk bunga flat, tanyakan aturan pelunasan dipercepat ke pemberi pinjaman.</Tip>}
      {x.collateral && <Tip>Jaminan: {x.collateral}</Tip>}
    </>
  );
}

// ---------- pay / receive ----------
function PaySheet({ x, amount }) {
  const { state, upsert } = useStore();
  const nav = useNav();
  const owe = x.dir !== 'lend';
  const accounts = state.accounts.filter((a) => !a.archived && a.type !== 'credit');
  const [amt, setAmt] = useState(amount);
  const [date, setDate] = useState(todayStr());
  const [record, setRecord] = useState(true);
  const [accountId, setAccountId] = useState(localStorage.getItem('celengan.lastAcc') || accounts[0]?.id);
  const save = () => {
    if (!amt) return toast('Isi nominalnya');
    let txnId;
    if (record && accountId) {
      txnId = uid();
      const cats = state.categories.filter((c) => c.type === (owe ? 'expense' : 'income')).map((c) => c.id);
      const cat = owe ? (cats.includes('tagihan') ? 'tagihan' : cats[0]) : cats.includes('lainnya-in') ? 'lainnya-in' : cats[0];
      upsert('txns', { id: txnId, type: owe ? 'expense' : 'income', amount: Math.round(amt), accountId, categoryId: cat, note: (owe ? 'Cicilan ke ' : 'Pembayaran dari ') + x.person, date, createdAt: Date.now(), auto: 'debt' });
      localStorage.setItem('celengan.lastAcc', accountId);
    }
    upsert('debts', { id: x.id, payments: [...(x.payments || []), { id: uid(), amount: Math.round(amt), date, txnId }] });
    nav.close();
    toast(owe ? 'Pembayaran tercatat' : 'Penerimaan tercatat');
  };
  return (
    <div className="pad">
      <SheetHeader title={owe ? 'Bayar cicilan · ' + x.person : 'Terima dari ' + x.person} />
      <Field label="Nominal"><MoneyInput value={amt} onChange={setAmt} /></Field>
      <Field label="Tanggal"><input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
      <label className="toggle-row"><span>{owe ? 'Catat juga sebagai pengeluaran' : 'Catat juga sebagai pemasukan'}<br /><small className="muted">Saldo rekening ikut {owe ? 'berkurang' : 'bertambah'}</small></span><input type="checkbox" checked={record} onChange={(e) => setRecord(e.target.checked)} /></label>
      {record && (
        <Field label={owe ? 'Dibayar dari' : 'Masuk ke'}>
          <select value={accountId} onChange={(e) => setAccountId(e.target.value)}>{accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select>
        </Field>
      )}
      <button className="btn primary wide big mt12" onClick={save}><Check size={18} /> Simpan</button>
    </div>
  );
}

// ---------- add / edit ----------
export function DebtEditor({ debt, dir = 'owe', defaultPerson = '' }) {
  const { upsert, remove } = useStore();
  const nav = useNav();
  const [f, setF] = useState(debt || { id: uid(), dir, person: defaultPerson, principal: 0, count: 1, freq: 'monthly', firstDue: addPeriod(todayStr(), 'monthly', 1), interest: 'none', rate: '', perOverride: 0, collateral: '', note: '', payments: [] });
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v?.target ? v.target.value : v }));
  const p = useMemo(() => plan({ ...f, perOverride: 0 }), [f.principal, f.count, f.rate, f.interest, f.freq, f.firstDue]);
  const owe = f.dir !== 'lend';
  const save = () => {
    if (!f.person.trim()) return toast(owe ? 'Isi pinjam ke siapa' : 'Isi siapa yang pinjam');
    if (!Number(f.principal)) return toast('Isi jumlah pinjaman');
    upsert('debts', { ...f, person: f.person.trim(), count: Math.max(1, Number(f.count) || 1) });
    nav.close();
    toast(debt ? 'Tersimpan' : owe ? 'Utang dicatat' : 'Piutang dicatat');
  };
  return (
    <div className="pad">
      <SheetHeader title={debt ? 'Ubah' : owe ? 'Utang baru' : 'Piutang baru'} />
      {!debt && <Segmented value={f.dir} onChange={set('dir')} options={[['owe', 'Aku berutang'], ['lend', 'Aku meminjamkan']]} />}
      <Field label={owe ? 'Pinjam ke siapa' : 'Siapa yang pinjam'}><input value={f.person} onChange={set('person')} placeholder={owe ? 'Bank, leasing, paylater, teman…' : 'Nama teman / keluarga'} /></Field>
      <Field label="Jumlah pinjaman (pokok)"><MoneyInput value={f.principal} onChange={set('principal')} /></Field>
      <div className="form-grid">
        <div className="half"><Field label="Berapa kali cicil"><input type="number" min="1" max="360" inputMode="numeric" value={f.count} onChange={set('count')} /></Field></div>
        <div className="half"><Field label="Tiap"><select value={f.freq} onChange={set('freq')}><option value="monthly">Bulan</option><option value="weekly">Minggu</option><option value="once">Sekali bayar</option></select></Field></div>
      </div>
      <Field label={Number(f.count) > 1 ? 'Jatuh tempo cicilan pertama' : 'Jatuh tempo'}><input type="date" value={f.firstDue} onChange={set('firstDue')} /></Field>
      <div className="field-label mt12">Bunga</div>
      <Segmented value={f.interest} onChange={set('interest')} options={[['none', 'Tanpa'], ['flat', 'Flat / bln'], ['annuity', 'Anuitas / thn']]} small />
      {f.interest !== 'none' && (
        <Field label={f.interest === 'flat' ? 'Bunga flat (% per bulan dari pokok)' : 'Bunga efektif (% per tahun)'}><input type="number" step="0.01" min="0" inputMode="decimal" value={f.rate} onChange={set('rate')} placeholder={f.interest === 'flat' ? '1.5' : '11'} /></Field>
      )}
      <div className="debt-calc">
        <div><small>Per cicilan</small><b><Money v={Number(f.perOverride) || p.per} /></b></div>
        <div><small>Total dibayar</small><b><Money v={(Number(f.perOverride) || p.per) * Math.max(1, Number(f.count) || 1)} /></b></div>
        <div><small>Total bunga</small><b className={p.interest > 0 ? 'neg' : ''}><Money v={Math.max(0, (Number(f.perOverride) || p.per) * Math.max(1, Number(f.count) || 1) - (Number(f.principal) || 0))} /></b></div>
        {p.rows.length > 1 && f.firstDue && <div><small>Lunas</small><b>{fmtDate(p.rows[p.rows.length - 1].due, true)}</b></div>}
      </div>
      <Field label="Cicilan per bayar sesuai perjanjian (opsional)"><MoneyInput value={f.perOverride} onChange={set('perOverride')} /></Field>
      <small className="muted block">Isi kalau angka di kontrak berbeda dari hitungan di atas (misalnya ada biaya admin). Kosongkan untuk pakai hitungan otomatis.</small>
      <Field label="Jaminan"><input value={f.collateral} onChange={set('collateral')} placeholder="BPKB motor, sertifikat, tanpa jaminan…" /></Field>
      <Field label="Catatan"><textarea rows={2} value={f.note} onChange={set('note')} placeholder="Keperluan, nomor kontrak, perjanjian…" /></Field>
      <button className="btn primary wide big mt12" onClick={save}>Simpan</button>
      {debt && <button className="btn ghost wide mt8" onClick={() => (() => { remove('debts', debt.id); nav.closeAll(); toast('Dihapus'); })()}><Trash2 size={16} /> Hapus</button>}
    </div>
  );
}

// installments due within `days` (for reminders and Beranda)
export function debtsDueSoon(state, days = 3) {
  return (state.debts || []).map((x) => ({ x, s: statusOf(x) })).filter(({ s }) => !s.done && s.next?.due && s.days <= days && s.days >= -30);
}
