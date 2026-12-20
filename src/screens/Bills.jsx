
import { useEffect, useMemo, useRef, useState } from 'react';
import { Plus, ChevronLeft, ChevronRight, CalendarDays, List, Pencil, Trash2, Check, Undo2, Info, X, ChevronDown } from 'lucide-react';
import { useStore, toMain } from '../store.jsx';
import { dueIn, nextDues, describe, installmentIndex } from '../schedule.js';
import { useNav, Money, Segmented, Chips, SheetHeader, Field, MoneyInput, NumInput, ColorPicker, Confirm, toast, Empty, Progress } from '../ui.jsx';
import { fmt, diffDays, MONTHS_LONG, MONTHS, ymd, uid, fmtDate, monthKey, pct, DAYS, parseD } from '../lib.js';
import { PALETTE, designById } from '../designs.js';
import { BillInsights } from '../insights.jsx';
import { BillIcon, brandOf } from '../brands.jsx';
import { useFlip, reveal } from '../motion.js';
import { useInfo, BillsDetail } from '../details.jsx';
import { SearchButton } from '../search.jsx';
import { drag, spring, SPRING, project } from '../spring.js';

export const BILL_KINDS = [['subscription', 'Langganan', '🔁'], ['bill', 'Tagihan', '🧾'], ['installment', 'Cicilan', '📆'], ['mortgage', 'KPR', '🏠'], ['borrowed', 'Utang', '🤲'], ['receivable', 'Piutang', '🤝']];

const ICONS = ['🎬', '🎧', '📶', '⚡', '💧', '🩺', '🏍️', '🚗', '🏠', '☁️', '🌐', '📱', '🎮', '📺', '🏋️', '📚', '🧾', '💳', '🛡️', '🎓', '🐾', '🧹', '🍼', '⛽'];

// first guess of the icon (and category) while the name is typed; picking one by hand wins
const ICON_HINTS = [
  [/telkomsel|indosat|\bim3\b|\bxl\b|\baxis\b|\btri\b|smartfren|by\.?u|pulsa|paket data|kuota|\bhalo\b/i, '📱', 'tagihan'],
  [/indihome|biznet|wifi|internet|first ?media|myrepublic|iconnet/i, '📶', 'tagihan'], [/listrik|pln|token/i, '⚡', 'tagihan'], [/pdam|\bair\b/i, '💧', 'tagihan'],
  [/spotify|joox|apple music|youtube music/i, '🎧', 'hiburan'], [/netflix|disney|vidio|prime|youtube|hbo|viu/i, '🎬', 'hiburan'],
  [/icloud|google one|drive|dropbox/i, '☁️', 'hiburan'], [/bpjs|asuransi|prudential|allianz|axa/i, '🩺', 'kesehatan'],
  [/motor/i, '🏍️'], [/mobil/i, '🚗'], [/kpr|kos|kontrakan|sewa|ipl/i, '🏠', 'rumah'], [/gym|fitness/i, '🏋️'], [/sekolah|spp|kuliah|les\b/i, '🎓', 'pendidikan'],
];

export function billsForMonth(state, ref) {
  return state.bills
    .flatMap((b) => dueIn(b, ref).map(({ due, key }) => ({ b, due, key, paid: !!b.paid?.[key], days: diffDays(new Date(), due) })))
    .sort((x, y) => (x.paid - y.paid) || x.due - y.due);
}

export function billStatus(x) {
  if (x.paid) return { label: 'Lunas ✓', cls: 'paid' };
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
  const [sum, setSum] = useState(true); // summary card open
  const [dir, setDir] = useState(0);
  const shift = (k) => { setDir(k); setOff((o) => o + k); setDay(null); navigator.vibrate?.(6); };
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
          <SearchButton />
          <i className="hpill-line" />
          <button className="icon-btn ghost sm" onClick={() => shift(-1)} aria-label="Bulan sebelumnya"><ChevronLeft size={17} /></button>
          <b>{MONTHS[ref.getMonth()]}{ref.getFullYear() !== now.getFullYear() ? ' ' + String(ref.getFullYear()).slice(2) : ''}</b>
          <button className="icon-btn ghost sm" onClick={() => shift(1)} aria-label="Bulan berikutnya"><ChevronRight size={17} /></button>
          <i className="hpill-line" />
          <button className="icon-btn ghost sm" onClick={() => { const cal = view === 'list'; window.scrollTo(0, 0); setView(cal ? 'cal' : 'list'); setSum(!cal); setDay(cal && off === 0 ? (items.some((x) => x.due.getDate() === now.getDate()) ? now.getDate() : items.find((x) => !x.paid && x.days >= 0)?.due.getDate() ?? null) : null); }} aria-label={view === 'list' ? 'Tampilan kalender' : 'Tampilan daftar'}>{view === 'list' ? <CalendarDays size={18} /> : <List size={18} />}</button>
          <button className="icon-btn ghost sm" onClick={() => nav.sheet(() => <BillEditor />, { tall: true })} aria-label="Tambah tagihan"><Plus size={19} /></button>
        </div>
      </div>

      {items.length > 0 && !sum && (
        <button type="button" className="card slim" onClick={() => setSum(true)} aria-expanded="false"><span className="muted grow">Sisa dibayar</span><b><Money v={total - paid} /></b><ChevronDown size={17} className="muted" /></button>
      )}
      {items.length > 0 && sum && (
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

      {view === 'cal' && <BillCalendar ref_={ref} items={items} day={day} setDay={setDay} dir={dir} shift={shift} />}
      {view === 'cal' && day && <div className="day-head" role="status"><span>{DAYS[new Date(ref.getFullYear(), ref.getMonth(), day).getDay()]}, {day} {MONTHS[ref.getMonth()]}</span>{shown.length > 0 && <Money v={shown.reduce((t, x) => t + val(x), 0)} />}</div>}

      {view === 'list' && <BillInsights />}

      {items.length === 0 ? (
        <Empty icon="📅" title="Tidak ada tagihan bulan ini" body="Tambahkan langganan, tagihan listrik/internet, atau cicilan. Kamu akan diingatkan sebelum jatuh tempo." action={<button className="btn primary" onClick={() => nav.sheet(() => <BillEditor />, { tall: true })}>Tambah tagihan</button>} />
      ) : (
        shown.length ? <BillDeck items={shown} /> : <p className="muted center small">Tidak ada tagihan di tanggal {day}.</p>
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
      <BillIcon b={x.b} />
      <div className="grow">
        <div className="bill-name">{x.b.name}</div>
        <div className="bill-sub">
          {fmtDate(x.due)}
          {x.b.kind === 'installment' && x.b.count ? ` · ${idx}/${x.b.count}` : x.b.frequency === 'yearly' ? ' · tahunan' : x.b.frequency === 'once' ? ' · sekali' : x.b.frequency === 'days' || x.b.frequency === 'months' ? ' · ' + describe(x.b).split(',')[0] : ''}
        </div>
      </div>
      <div className="right">
        <Money v={x.b.amount} cur={x.b.currency} className="strong" />
        <span className={'bill-badge ' + st.cls}>{st.label}</span>
      </div>
    </button>
  );
}

// Month grid: each day shows the bill that falls on it, "+2" when there are more. Swipe sideways for another month.
function BillCalendar({ ref_, items, day, setDay, dir, shift }) {
  const y = ref_.getFullYear(), m = ref_.getMonth();
  const lead = (new Date(y, m, 1).getDay() + 6) % 7, dim = new Date(y, m + 1, 0).getDate();
  const cells = Array.from({ length: Math.ceil((lead + dim) / 7) * 7 }, (_, i) => new Date(y, m, i - lead + 1));
  const byDay = useMemo(() => { const g = {}; for (const x of items) if (x.due.getMonth() === m && x.due.getFullYear() === y) (g[x.due.getDate()] ||= []).push(x); return g; }, [items, m, y]);
  const today = ymd(new Date());
  // the month follows the finger 1:1; a flick or half a width turns the page, otherwise it springs back
  const box = useRef(null), anim = useRef(null), shiftRef = useRef(shift);
  shiftRef.current = shift;
  useEffect(() => {
    const el = box.current;
    let base = 0;
    const grid = () => el.querySelector('.cal-month');
    const set = (x) => { const g = grid(); if (g) { g.style.animation = 'none'; g.style.transform = x ? `translateX(${x}px)` : ''; g.style.opacity = String(1 - Math.min(0.6, Math.abs(x) / el.offsetWidth)); } };
    return drag(el, {
      axis: 'x',
      onDown: () => { base = anim.current && !anim.current.done ? anim.current.stop().value : 0; },
      move: (d) => set(base + d),
      end: ({ delta, velocity }) => {
        const x = base + delta, w = el.offsetWidth, land = x + project(velocity, 0.99);
        if (Math.abs(land) > w * 0.3) {
          const dir = land < 0 ? 1 : -1;
          anim.current = spring({ from: x, to: -dir * w * 0.6, velocity, token: SPRING.calendar, onUpdate: set });
          setTimeout(() => { anim.current?.stop(); shiftRef.current(dir); requestAnimationFrame(() => { const g = grid(); if (g) { g.style.transform = ''; g.style.opacity = ''; g.style.animation = ''; } }); }, 120);
        } else anim.current = spring({ from: x, to: 0, velocity, token: SPRING.calendar, onUpdate: set, onDone: () => set(0) });
      },
    });
  }, []);
  return (
    <div className="card cal" ref={box}>
      <b className="cal-title">{MONTHS_LONG[m]} {y}</b>
      <div className="cal-grid" aria-hidden="true">{['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'].map((d) => <span key={d} className="cal-h">{d}</span>)}</div>
      <div className={'cal-grid cal-month' + (dir > 0 ? ' next' : dir < 0 ? ' prev' : '')} key={`${y}-${m}`}>
        {cells.map((date, i) => {
          const d = date.getDate();
          if (date.getMonth() !== m) return <span key={i} className="cal-d out" aria-hidden="true"><span>{d}</span></span>;
          const its = byDay[d] || [], first = its.find((x) => !x.paid) || its[0];
          const allPaid = its.length > 0 && its.every((x) => x.paid);
          return (
            <button key={i} style={{ '--i': Math.min(12, Math.floor(i / 7) * 2 + (i % 7) / 2) }} className={'cal-d' + (ymd(date) === today ? ' today' : '') + (day === d ? ' sel' : '') + (its.length ? ' has' : '') + (allPaid ? ' paid' : '')}
              aria-pressed={day === d} aria-label={`${d} ${MONTHS_LONG[m]}` + (its.length ? `, ${its.map((x) => x.b.name).join(', ')}${allPaid ? ', lunas' : ''}` : '')}
              onClick={() => { navigator.vibrate?.(6); setDay(day === d ? null : d); }}>
              <span>{d}</span>
              {first && <span className="cal-ic"><BillIcon b={first.b} size={27} />{its.length > 1 ? <em>+{its.length - 1}</em> : allPaid && <em className="ok"><Check size={9} strokeWidth={4} /></em>}</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// Bills lie on each other. Tapping one opens it in place: the ones below slide away and uncover it.
function BillDeck({ items }) {
  const [open, setOpen] = useState(null);
  const box = useRef(null);
  const ids = items.map((x) => x.b.id + x.key);
  useFlip(box, [open, ids.join()]);
  useEffect(() => {
    if (open) reveal(box.current?.querySelector(`[data-flip="${open}"]`));
  }, [open]);
  return (
    <div className="bill-stack deck" ref={box}>
      {items.map((x, i) => {
        const id = x.b.id + x.key;
        return <BillCard key={id} id={id} i={i} x={x} open={open === id} toggle={() => { navigator.vibrate?.(8); setOpen(open === id ? null : id); }} />;
      })}
    </div>
  );
}

function BillCard({ id, i, x, open, toggle }) {
  const { state, dispatch, acc, cat } = useStore();
  const nav = useNav();
  const { b, due, key, paid } = x;
  const st = billStatus(x);
  const idx = b.kind === 'installment' ? installmentIndex(b, due) : 0;
  const from = acc(b.accountId);
  const last = state.txns.filter((t) => t.billId === b.id).sort((p, q) => (p.date < q.date ? 1 : -1))[0];
  return (
    <div data-flip={id} className={'bill bill-x' + (paid ? ' is-paid' : '') + (open ? ' open' : '')} style={{ '--c': b.color || '#3e63dd', zIndex: i, '--i': Math.min(i, 12) }}>
      <button className="bill-top" onClick={toggle} aria-expanded={open}>
        <BillIcon b={b} size={42} />
        <span className="grow"><span className="bill-name">{b.name}</span><span className="bill-sub">{cat(b.categoryId).name}{idx && b.count ? ` · ${idx}/${b.count}` : ''}</span></span>
        <span className="right"><Money v={b.amount} cur={b.currency} className="strong" /><span key={st.cls} className={'bill-badge ' + st.cls}>{st.label}</span></span>
      </button>
      {open && (
        <div className="bill-body">
          <div className="bill-facts">
            <div><small>Jatuh tempo</small><b>{DAYS[due.getDay()]}, {fmtDate(due)}</b></div>
            <div className="r"><small>Jadwal</small><b>{describe(b)}</b></div>
            <div><small>{b.kind === 'receivable' ? 'Masuk ke' : 'Dibayar dari'}</small><b>{from?.name || 'Pilih saat bayar'}</b></div>
            {last && <div className="r"><small>Terakhir dibayar</small><b>{fmtDate(last.date)}, {fmt(last.amount, { hide: state.settings.hide, compact: last.amount >= 1e7 })}</b></div>}
          </div>
          <div className="bill-acts">
            {paid
              ? <button className="bill-main" onClick={() => { dispatch({ type: 'unpayBill', billId: b.id, period: key }); toast('Status lunas dibatalkan'); }}><Undo2 size={17} /> Batalkan lunas</button>
              : <button className="bill-main" onClick={() => nav.sheet(() => <PaySheet x={x} />)}><Check size={18} /> Tandai lunas</button>}
            <button className="bill-round" onClick={() => nav.sheet(() => <BillEditor bill={b} />, { tall: true })} aria-label={'Ubah ' + b.name}><Pencil size={18} /></button>
            <button className="bill-round" onClick={() => (() => { dispatch({ type: 'remove', coll: 'bills', id: b.id }); toast('Tagihan dihapus'); })()} aria-label={'Hapus ' + b.name}><Trash2 size={18} /></button>
          </div>
        </div>
      )}
    </div>
  );
}

// "Tandai lunas": one look at the amount, one tap on the check
function PaySheet({ x: { b, due, key } }) {
  const { state, dispatch } = useStore();
  const nav = useNav();
  const accounts = state.accounts.filter((a) => !a.archived);
  const [amount, setAmount] = useState(b.amount);
  const [edit, setEdit] = useState(false);
  const [log, setLog] = useState(true);
  const [accountId, setAccountId] = useState(b.accountId || accounts[0]?.id || '');
  const done = useRef(false), okRef = useRef(null);
  const ok = () => {
    if (done.current) return;
    if (log && !amount) return toast('Isi nominalnya dulu');
    done.current = true;
    dispatch({ type: 'payBill', bill: b, period: key, accountId: log ? accountId : null, amount, date: ymd(new Date()) });
    navigator.vibrate?.([10, 40, 14]);

    nav.close();
    toast(`${b.name} lunas ✓`);
  };
  return (
    <div className="pad pay">
      <BillIcon b={b} size={62} className="pay-ic" />
      <b className="mid">{b.name}</b>
      <small className="muted">Jatuh tempo {fmtDate(due, true)}</small>
      {edit ? <MoneyInput value={amount} onChange={setAmount} cur={b.currency} /> : <button className="pay-amt" onClick={() => setEdit(true)}><Money v={amount} cur={b.currency} /><small>Beda bulan ini? Ketuk untuk mengubah</small></button>}
      {log && <div className="acc-pick">{accounts.map((a) => <button key={a.id} className={'acc-chip' + (a.id === accountId ? ' on' : '')} onClick={() => setAccountId(a.id)}><span className="acc-dot" style={{ background: designById(a.design).bg }} />{a.name}</button>)}</div>}
      <label className="toggle-row"><span>{b.kind === 'receivable' ? 'Catat sebagai pemasukan' : 'Catat sebagai pengeluaran'}</span><input type="checkbox" checked={log} onChange={(e) => setLog(e.target.checked)} /></label>
      <div className="pay-btns"><button className="pay-no" onClick={nav.close} aria-label="Batal"><X size={24} /></button><button className="pay-ok" ref={okRef} onClick={ok} aria-label="Tandai lunas"><Check size={28} strokeWidth={2.8} /></button></div>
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
        <BillIcon b={b} size={50} />
        <div className="grow">
          <div className="bill-name lg">{b.name}</div>
          <div className="bill-sub">{cat(b.categoryId).name} · {describe(b)}{b.kind === 'installment' && b.count ? ` · cicilan ${installmentIndex(b, due)}/${b.count}` : ''}</div>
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
            (() => { dispatch({ type: 'remove', coll: 'bills', id: b.id }); nav.close(); toast('Tagihan dihapus'); })()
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
  const colorOwn = useRef(false);
  const [iconPicked, setIconPicked] = useState(!!bill);
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v?.target ? v.target.value : v }));
  // schedule as the form shows it: once, or every [n] days / months
  const [r, setR] = useState(() => {
    const day = bill?.dueDay || now.getDate();
    const legacy = bill?.frequency === 'yearly' ? ymd(nextDues(bill, 1)[0] || now) : ymd(nextDues({ frequency: 'monthly', dueDay: day }, 1)[0] || now);
    return { once: bill?.frequency === 'once', every: bill?.frequency === 'yearly' ? 12 : ['days', 'months'].includes(bill?.frequency) ? bill.every : 1, unit: bill?.frequency === 'days' ? 'days' : 'months', day, date: bill?.startDate || legacy };
  });
  const loan = f.kind === 'installment' || f.kind === 'mortgage';
  const monthly = !r.once && r.unit === 'months' && Number(r.every || 1) === 1;
  // monthly and yearly keep their old form, so months already marked as paid stay paid
  const plan = (() => {
    const d = parseD(r.date || ymd(now)), every = Math.max(1, Number(r.every) || 1);
    if (r.once) return { frequency: 'once', startDate: r.date, dueDay: d.getDate() };
    if (monthly) return { frequency: 'monthly', dueDay: Math.min(31, Math.max(1, Number(r.day) || now.getDate())) };
    if (r.unit === 'months' && every === 12) return { frequency: 'yearly', dueDay: d.getDate(), month: d.getMonth() };
    return { frequency: r.unit, every, startDate: r.date, dueDay: d.getDate() };
  })();
  const draft = { ...f, every: undefined, startDate: undefined, ...plan };
  const dues = nextDues(draft, 3);
  const save = () => {
    if (!f.name.trim()) return toast('Nama tagihan belum diisi');
    if (!f.amount) return toast('Nominal belum diisi');
    if (!monthly && !r.date) return toast('Isi tanggal jatuh temponya');
    upsert('bills', { ...draft, count: Math.max(1, Number(f.count) || 1), id: f.id || uid(), name: f.name.trim() });
    nav.close();
    toast(bill ? 'Tersimpan' : 'Tagihan ditambahkan');
  };
  const cats = state.categories.filter((c) => c.type === 'expense');
  return (
    <div className="pad">
      <SheetHeader title={bill ? 'Ubah tagihan' : 'Tagihan baru'} />
      <div className="bill-hero" style={{ '--c': f.color }}>
        <BillIcon b={{ ...f, iconOwn: iconPicked && f.iconOwn }} size={50} />
        <div className="grow">
          <div className="bill-name lg">{f.name || 'Nama tagihan'}</div>
          <div className="bill-sub">{describe(draft)}</div>
        </div>
        <b>{fmt(f.amount, { compact: true })}</b>
      </div>
      <Chips value={f.kind} onChange={set('kind')} options={BILL_KINDS.map((k) => [k[0], k[2] + ' ' + k[1]])} />
      {f.kind === 'receivable' && <small className="muted">Piutang: uang yang akan kamu <b>terima</b>, mis. pinjaman ke teman. Saat lunas dicatat sebagai pemasukan.</small>}
      <Field label="Nama"><input value={f.name} onChange={(e) => { const name = e.target.value, hit = iconPicked ? null : ICON_HINTS.find(([re]) => re.test(name)); const br = !bill && !colorOwn.current && brandOf(name), tint = br && [br.bg, br.fg].find((h) => { const v = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)); return Math.max(...v) - Math.min(...v) > 60; }); setF((x) => ({ ...x, name, ...(tint ? { color: tint } : {}), ...(hit ? { icon: hit[1], ...(hit[2] && cats.some((c) => c.id === hit[2]) ? { categoryId: hit[2] } : {}) } : {}) })); }} placeholder="Netflix, Pulsa, Listrik…" /></Field>
      <Field label="Nominal"><MoneyInput value={f.amount} onChange={set('amount')} /></Field>
      <div className="field-label mt12">Jadwal</div>
      <Segmented value={r.once ? 'once' : 'rep'} onChange={(v) => setR({ ...r, once: v === 'once' })} options={[['rep', 'Berulang'], ['once', 'Sekali saja']]} />
      {!r.once && (
        <div className="every">
          <span>Tiap</span>
          <NumInput value={r.every} onChange={(every) => setR({ ...r, every })} min={1} max={r.unit === 'days' ? 730 : 60} aria-label="Berulang tiap berapa" />
          <Segmented small value={r.unit} onChange={(unit) => setR({ ...r, unit, every: unit === 'days' && Number(r.every || 1) === 1 ? 30 : unit === 'months' && Number(r.every) > 24 ? 1 : r.every })} options={[['days', 'hari'], ['months', 'bulan']]} />
        </div>
      )}
      {monthly ? (
        <Field label="Tanggal jatuh tempo (1 sampai 31)"><NumInput value={r.day} onChange={(day) => setR({ ...r, day })} min={1} max={31} /></Field>
      ) : (
        <Field label={r.once ? 'Jatuh tempo' : 'Jatuh tempo berikutnya'}><input type="date" value={r.date} onChange={(e) => setR({ ...r, date: e.target.value })} /></Field>
      )}
      {!r.once && dues.length > 0 && <small className="muted block dues" role="status">Jatuh tempo: {dues.map((d) => fmtDate(d)).join(', ')}, dan seterusnya</small>}
      {!r.once && r.unit === 'months' && !loan && monthly && <button type="button" className="link hint-link" onClick={() => setR({ ...r, unit: 'days', every: 30 })}>Pulsa atau paket data? Pakai tiap 30 hari</button>}
      {f.kind === 'installment' && monthly && (
        <div className="grid2">
          <Field label="Jumlah cicilan (bulan)"><NumInput value={f.count} onChange={set('count')} min={1} max={480} /></Field>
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
        {brandOf(f.name) && <button className={'emoji' + (!f.iconOwn ? ' on' : '')} onClick={() => set('iconOwn')(false)} aria-label="Logo merek"><BillIcon b={{ name: f.name }} size={30} /></button>}
        {ICONS.map((i) => <button key={i} className={'emoji' + (f.icon === i && (f.iconOwn || !brandOf(f.name)) ? ' on' : '')} onClick={() => { setIconPicked(true); setF((x) => ({ ...x, icon: i, iconOwn: true })); }}>{i}</button>)}
      </div>
      <div className="field-label mt8">Warna</div>
      <ColorPicker value={f.color} onChange={(v) => { colorOwn.current = true; set('color')(v); }} colors={PALETTE} />
      <button className="btn primary wide big mt16" onClick={save}>Simpan</button>
    </div>
  );
}
