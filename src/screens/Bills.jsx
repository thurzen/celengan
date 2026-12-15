import { useState } from 'react';
import { Plus, ChevronLeft, ChevronRight, CalendarDays, List, Pencil, Trash2, Check, Undo2, Info } from 'lucide-react';
import { useStore, billDueDate, billActive, installmentIndex, toMain } from '../store.jsx';
import { useNav, Money, Segmented, Chips, SheetHeader, Field, MoneyInput, ColorPicker, Confirm, toast, Empty, Progress } from '../ui.jsx';
import { fmt, diffDays, MONTHS_LONG, MONTHS, ymd, uid, fmtDate, monthKey, pct, DAYS } from '../lib.js';
import { PALETTE, designById } from '../designs.js';
import { BillInsights } from '../insights.jsx';
import { useInfo, BillsDetail } from '../details.jsx';

export const BILL_KINDS = [['subscription', 'Langganan', '🔁'], ['bill', 'Tagihan', '🧾'], ['installment', 'Cicilan', '📆'], ['mortgage', 'KPR', '🏠'], ['borrowed', 'Utang', '🤲'], ['receivable', 'Piutang', '🤝']];

const ICONS = ['🎬', '🎧', '📶', '⚡', '💧', '🩺', '🏍️', '🚗', '🏠', '☁️', '🌐', '📱', '🎮', '📺', '🏋️', '📚', '🧾', '💳', '🛡️', '🎓', '🐾', '🧹', '🍼', '⛽'];

function periodKeyFor(bill, ref) {
  return bill.frequency === 'yearly' ? String(ref.getFullYear()) : monthKey(ref);
}

export function billsForMonth(state, ref) {
  return state.bills
    .filter((b) => (b.frequency === 'yearly' ? (b.month ?? 0) === ref.getMonth() : billActive(b, ref)))
    .map((b) => {
      const due = billDueDate(b, ref);
      const key = periodKeyFor(b, ref);
      const paid = !!b.paid?.[key];
      return { b, due, key, paid, days: diffDays(new Date(), due) };
    })
    .sort((x, y) => (x.paid - y.paid) || x.due - y.due);
}

export function billStatus(x) {
  if (x.paid) return { label: 'Lunas', cls: 'paid' };
  if (x.days < 0) return { label: `Telat ${-x.days} hari`, cls: 'late' };
  if (x.days === 0) return { label: 'Hari ini', cls: 'today' };
  if (x.days === 1) return { label: 'Besok', cls: 'soon' };
  return { label: `${x.days} hari lagi`, cls: x.days <= 3 ? 'soon' : '' };
}

export function BillsTab() {
  const { state, s } = useStore();
  const nav = useNav();
  const [off, setOff] = useState(0);
  const [view, setView] = useState('list');
  const [day, setDay] = useState(null);
  const now = new Date();
  const ref = new Date(now.getFullYear(), now.getMonth() + off, Math.min(now.getDate(), 28));
  const items = billsForMonth(state, ref);
  const prevItems = billsForMonth(state, new Date(ref.getFullYear(), ref.getMonth() - 1, 1));
  const val = (x) => toMain(x.b.amount, x.b.currency, s);
  const payable = items.filter((x) => x.b.kind !== 'receivable');
  const total = payable.reduce((a, x) => a + val(x), 0);
  const paid = payable.filter((x) => x.paid).reduce((a, x) => a + val(x), 0);
  const incoming = items.filter((x) => x.b.kind === 'receivable' && !x.paid).reduce((a, x) => a + val(x), 0);
  const prevTotal = prevItems.reduce((a, x) => a + val(x), 0);
  const change = prevTotal ? ((total - prevTotal) / prevTotal) * 100 : null;
  const shown = day ? items.filter((x) => x.due.getDate() === day) : items;
  const info = useInfo();

  return (
    <div className="screen">
      <div className="top">
        <h1>Tagihan</h1>
        <div className="hpill glass">
          <button className="icon-btn ghost sm" onClick={() => { setOff(off - 1); setDay(null); }} aria-label="Bulan sebelumnya"><ChevronLeft size={17} /></button>
          <b>{MONTHS[ref.getMonth()]}{ref.getFullYear() !== now.getFullYear() ? ' ' + String(ref.getFullYear()).slice(2) : ''}</b>
          <button className="icon-btn ghost sm" onClick={() => { setOff(off + 1); setDay(null); }} aria-label="Bulan berikutnya"><ChevronRight size={17} /></button>
          <i className="hpill-line" />
          <button className="icon-btn ghost sm" onClick={() => setView(view === 'list' ? 'cal' : 'list')} aria-label={view === 'list' ? 'Tampilan kalender' : 'Tampilan daftar'}>{view === 'list' ? <CalendarDays size={18} /> : <List size={18} />}</button>
          <button className="icon-btn ghost sm" onClick={() => nav.sheet(() => <BillEditor />, { tall: true })} aria-label="Tambah tagihan"><Plus size={19} /></button>
        </div>
      </div>

      {items.length > 0 && (
        <button type="button" className="card hero tap" onClick={() => info('Tagihan ' + MONTHS_LONG[ref.getMonth()], <BillsDetail items={items} total={total} paid={paid} incoming={incoming} prevTotal={prevTotal} monthLabel={MONTHS_LONG[ref.getMonth()]} val={val} />)}>
          <div className="label">Sisa yang harus dibayar <Info size={13} aria-hidden="true" /></div>
          <div className="row between baseline">
            <Money v={total - paid} className="big" animate />
            <span className="pill good">{pct((paid / (total || 1)) * 100)} lunas</span>
          </div>
          <Progress value={paid} max={total} color="var(--pos)" />
          <div className="kv mt12">
            <div><span>Total</span><Money v={total} /></div>
            <div><span>Sudah dibayar</span><Money v={paid} /></div>
            {incoming > 0 && <div><span>Akan diterima</span><Money v={incoming} className="pos" /></div>}
            {change != null && (
              <div>
                <span>vs {MONTHS[(ref.getMonth() + 11) % 12]}</span>
                {Math.abs(change) < 0.5 ? <b className="muted">sama</b> : <b className={change > 0 ? 'neg' : 'pos'}>{change > 0 ? '↑' : '↓'} {pct(Math.abs(change), 1)}</b>}
              </div>
            )}
          </div>
        </button>
      )}

      {view === 'cal' && <BillCalendar ref_={ref} items={items} day={day} setDay={setDay} />}

      <BillInsights />

      {items.length === 0 ? (
        <Empty icon="📅" title="Tidak ada tagihan bulan ini" body="Tambahkan langganan, tagihan listrik/internet, atau cicilan. Kamu akan diingatkan sebelum jatuh tempo." action={<button className="btn primary" onClick={() => nav.sheet(() => <BillEditor />, { tall: true })}>Tambah tagihan</button>} />
      ) : (
        <div className="bill-stack deck">
          {shown.map((x) => <BillTile key={x.b.id} x={x} />)}
          {day && shown.length === 0 && <p className="muted center small">Tidak ada tagihan di tanggal {day}.</p>}
        </div>
      )}
    </div>
  );
}

export function BillTile({ x, compact }) {
  const nav = useNav();
  const st = billStatus(x);
  const idx = x.b.kind === 'installment' ? installmentIndex(x.b, x.due) : 0;
  return (
    <button
      className={'bill' + (x.paid ? ' is-paid' : '') + (compact ? ' compact' : '')}
      style={{ '--c': x.b.color || '#3e63dd' }}
      onClick={() => nav.sheet(() => <BillSheet billId={x.b.id} due={x.due} periodKey={x.key} />)}
    >
      <span className="bill-ico">{x.b.icon || '🧾'}</span>
      <div className="grow">
        <div className="bill-name">{x.b.name}</div>
        <div className="bill-sub">
          {fmtDate(x.due)}
          {x.b.kind === 'installment' && x.b.count ? ` · ${idx}/${x.b.count}` : x.b.frequency === 'yearly' ? ' · tahunan' : ''}
        </div>
      </div>
      <div className="right">
        <Money v={x.b.amount} cur={x.b.currency} className="strong" />
        <span className={'bill-badge ' + st.cls}>{st.label}</span>
      </div>
    </button>
  );
}

function BillCalendar({ ref_, items, day, setDay }) {
  const y = ref_.getFullYear(), m = ref_.getMonth();
  const first = new Date(y, m, 1);
  const lead = (first.getDay() + 6) % 7;
  const dim = new Date(y, m + 1, 0).getDate();
  const cells = [...Array(lead).fill(null), ...Array.from({ length: dim }, (_, i) => i + 1)];
  const today = new Date();
  return (
    <div className="card cal">
      <div className="cal-grid">
        {['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'].map((d) => <span key={d} className="cal-h">{d}</span>)}
        {cells.map((d, i) => {
          if (!d) return <span key={i} />;
          const its = items.filter((x) => x.due.getDate() === d);
          const isToday = today.getFullYear() === y && today.getMonth() === m && today.getDate() === d;
          return (
            <button key={i} className={'cal-d' + (isToday ? ' today' : '') + (day === d ? ' sel' : '') + (its.length ? ' has' : '')} onClick={() => setDay(day === d ? null : d)}>
              <span>{d}</span>
              <div className="cal-dots">
                {its.slice(0, 3).map((x) => <i key={x.b.id} style={{ background: x.paid ? 'var(--muted)' : x.b.color }} />)}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function BillSheet({ billId, due, periodKey }) {
  const { state, dispatch, acc, cat } = useStore();
  const nav = useNav();
  const b = state.bills.find((x) => x.id === billId);
  const accounts = state.accounts.filter((a) => !a.archived);
  const [accountId, setAccountId] = useState(b?.accountId || accounts[0]?.id || '');
  const [log, setLog] = useState(true);
  const [amount, setAmount] = useState(b?.amount || 0);
  if (!b) return null;
  const paid = b.paid?.[periodKey];
  const days = diffDays(new Date(), due);
  const st = billStatus({ paid, days });
  return (
    <div className="pad">
      <div className="bill-hero" style={{ '--c': b.color || '#3e63dd' }}>
        <span className="bill-ico lg">{b.icon || '🧾'}</span>
        <div className="grow">
          <div className="bill-name lg">{b.name}</div>
          <div className="bill-sub">{cat(b.categoryId).name} · {b.frequency === 'yearly' ? 'Tahunan' : 'Bulanan'}{b.kind === 'installment' && b.count ? ` · cicilan ${installmentIndex(b, due)}/${b.count}` : ''}</div>
        </div>
        <span className={'bill-badge ' + st.cls}>{st.label}</span>
      </div>
      <div className="kv mt12">
        <div><span>Jatuh tempo</span><b>{fmtDate(due, true)}</b></div>
        <div><span>Nominal</span><Money v={b.amount} cur={b.currency} /></div>
        {b.accountId && <div><span>Dibayar dari</span><b>{acc(b.accountId)?.name || '—'}</b></div>}
      </div>

      {paid ? (
        <button className="btn ghost wide big mt16" onClick={() => { dispatch({ type: 'unpayBill', billId: b.id, period: periodKey }); nav.close(); toast('Status lunas dibatalkan'); }}>
          <Undo2 size={17} /> Batalkan lunas
        </button>
      ) : (
        <>
          <label className="toggle-row mt16">
            <span>Catat sebagai pengeluaran</span>
            <input type="checkbox" checked={log} onChange={(e) => setLog(e.target.checked)} />
          </label>
          {log && (
            <>
              <Field label="Nominal dibayar"><MoneyInput value={amount} onChange={setAmount} cur={b.currency} /></Field>
              <div className="acc-pick mt8">
                {accounts.map((a) => (
                  <button key={a.id} className={'acc-chip' + (a.id === accountId ? ' on' : '')} onClick={() => setAccountId(a.id)}>
                    <span className="acc-dot" style={{ background: designById(a.design).bg }} />
                    {a.name}
                  </button>
                ))}
              </div>
            </>
          )}
          <button
            className="btn primary wide big mt16"
            onClick={() => {
              dispatch({ type: 'payBill', bill: b, period: periodKey, accountId: log ? accountId : null, amount, date: ymd(new Date()) });
              navigator.vibrate?.(15);
              nav.close();
              toast(`${b.name} lunas ✓`);
            }}
          >
            <Check size={18} /> Tandai lunas
          </button>
        </>
      )}
      <div className="row gap8 mt8">
        <button className="btn ghost grow" onClick={() => { nav.close(); setTimeout(() => nav.sheet(() => <BillEditor bill={b} />, { tall: true }), 300); }}>
          <Pencil size={16} /> Ubah
        </button>
        <button
          className="btn ghost danger grow"
          onClick={() =>
            nav.sheet(() => (
              <Confirm title="Hapus tagihan?" body="Tagihan berulang ini akan dihapus. Transaksi yang sudah tercatat tetap ada." onYes={() => { dispatch({ type: 'remove', coll: 'bills', id: b.id }); nav.close(); toast('Tagihan dihapus'); }} />
            ))
          }
        >
          <Trash2 size={16} /> Hapus
        </button>
      </div>
    </div>
  );
}

export function BillEditor({ bill }) {
  const { state, upsert, s } = useStore();
  const nav = useNav();
  const now = new Date();
  const [f, setF] = useState(
    bill || { name: '', amount: 0, dueDay: now.getDate(), frequency: 'monthly', month: now.getMonth(), kind: 'subscription', categoryId: 'hiburan', accountId: state.accounts[0]?.id, color: PALETTE[state.bills.length % PALETTE.length], icon: '🎬', count: 12, startMonth: monthKey(now), paid: {} },
  );
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v?.target ? v.target.value : v }));
  const save = () => {
    if (!f.name.trim()) return toast('Nama tagihan belum diisi');
    if (!f.amount) return toast('Nominal belum diisi');
    upsert('bills', { ...f, id: f.id || uid(), name: f.name.trim() });
    nav.close();
    toast(bill ? 'Tersimpan' : 'Tagihan ditambahkan');
  };
  const cats = state.categories.filter((c) => c.type === 'expense');
  return (
    <div className="pad">
      <SheetHeader title={bill ? 'Ubah tagihan' : 'Tagihan baru'} />
      <div className="bill-hero" style={{ '--c': f.color }}>
        <span className="bill-ico lg">{f.icon}</span>
        <div className="grow">
          <div className="bill-name lg">{f.name || 'Nama tagihan'}</div>
          <div className="bill-sub">tiap tgl {f.dueDay}{f.frequency === 'yearly' ? ` ${MONTHS[f.month]}` : ''}</div>
        </div>
        <b>{fmt(f.amount, { compact: true })}</b>
      </div>
      <Chips value={f.kind} onChange={set('kind')} options={BILL_KINDS.map((k) => [k[0], k[2] + ' ' + k[1]])} />
      {f.kind === 'receivable' && <small className="muted">Piutang: uang yang akan kamu <b>terima</b>, mis. pinjaman ke teman. Saat lunas dicatat sebagai pemasukan.</small>}
      <Field label="Nama"><input value={f.name} onChange={set('name')} placeholder="Netflix, Listrik, Cicilan HP…" /></Field>
      <Field label="Nominal"><MoneyInput value={f.amount} onChange={set('amount')} /></Field>
      <div className="grid2">
        <Field label="Frekuensi">
          <select value={f.frequency} onChange={set('frequency')}>
            <option value="monthly">Bulanan</option>
            <option value="yearly">Tahunan</option>
          </select>
        </Field>
        <Field label="Tanggal jatuh tempo">
          <input type="number" min="1" max="31" value={f.dueDay} onChange={(e) => set('dueDay')(Math.min(31, Math.max(1, Number(e.target.value) || 1)))} />
        </Field>
      </div>
      {f.frequency === 'yearly' && (
        <Field label="Bulan">
          <select value={f.month} onChange={(e) => set('month')(Number(e.target.value))}>
            {MONTHS_LONG.map((m, i) => <option key={i} value={i}>{m}</option>)}
          </select>
        </Field>
      )}
      {f.kind === 'installment' && f.frequency === 'monthly' && (
        <div className="grid2">
          <Field label="Jumlah cicilan (bulan)"><input type="number" min="1" value={f.count} onChange={(e) => set('count')(Number(e.target.value))} /></Field>
          <Field label="Mulai bulan"><input type="month" value={f.startMonth} onChange={set('startMonth')} /></Field>
        </div>
      )}
      <div className="grid2">
        <Field label="Kategori">
          <select value={f.categoryId} onChange={set('categoryId')}>
            {cats.map((c) => <option key={c.id} value={c.id}>{c.icon} {c.name}</option>)}
          </select>
        </Field>
        <Field label="Bayar dari">
          <select value={f.accountId || ''} onChange={set('accountId')}>
            <option value="">—</option>
            {state.accounts.filter((a) => !a.archived).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
        </Field>
      </div>
      <div className="field-label mt8">Ikon</div>
      <div className="emoji-grid">
        {ICONS.map((i) => <button key={i} className={'emoji' + (f.icon === i ? ' on' : '')} onClick={() => set('icon')(i)}>{i}</button>)}
      </div>
      <div className="field-label mt8">Warna</div>
      <ColorPicker value={f.color} onChange={set('color')} colors={PALETTE} />
      <button className="btn primary wide big mt16" onClick={save}>Simpan</button>
    </div>
  );
}
