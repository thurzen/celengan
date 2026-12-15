// Split bill: who ordered what, service and tax added the way restaurants do, treated friends and donors,
// rounding, who has paid, a WhatsApp-ready summary, and a quick "total for N people" calculator.
import { useMemo, useRef, useState } from 'react';
import { Plus, Minus, Pencil, Trash2, Check, Copy, MessageCircle, ScanLine, Calculator, Users, Gift, HandHeart, ReceiptText } from 'lucide-react';
import { useStore } from '../store.jsx';
import { useNav, PageHeader, SheetHeader, Field, MoneyInput, Segmented, Confirm, toast, Empty, Money } from '../ui.jsx';
import { fmt, fmtDate, todayStr, uid } from '../lib.js';
import { Row, Tip } from '../details.jsx';
import { ME, splitBill, quickSplit, lineOf, chargesFromText, guessCharges, CHARGE_LINE } from '../splitmath.js';
import { shrink, scanModeOf, getAiKey } from '../receipt.jsx';

const n = (v) => Number(v) || 0;
const pctTxt = (v) => String(v).replace('.', ',') + '%';
const ROUNDS = [['0', 'Pas'], ['100', '100'], ['500', '500'], ['1000', '1.000']];

export const blankSplit = (patch = {}) => ({ id: uid(), title: '', date: todayStr(), mode: 'items', people: [{ id: ME, name: 'Aku' }], items: [], amount: 0, service: 0, tax: 0, taxOnService: true, discount: 0, fee: 0, round: 0, payer: ME, paid: {}, createdAt: Date.now(), ...patch });

const roleLabel = (p) => (p.role === 'free' ? 'ditraktir' : p.role === 'donor' ? 'donatur ' + fmt(n(p.give)) + (p.alsoShare ? ' + patungan' : '') : '');

// ---------- WhatsApp-ready text ----------
export function shareText(b, r = splitBill(b), meName = '') {
  // friends read this: "Aku" becomes the user's own name when they set one
  const nm = (x) => (x.id === ME && meName ? meName : x.name);
  const payer = nm(b.people.find((p) => p.id === r.payer) || { id: ME, name: 'aku' });
  const out = [`Split bill: ${b.title || 'Tagihan'} (${fmtDate(b.date, true)})`];
  if (r.svc || r.tax || r.discount || r.fee) {
    out.push(`Subtotal ${fmt(r.sub)}`);
    if (r.svc) out.push(`Service ${pctTxt(b.service)}: ${fmt(r.svc)}`);
    if (r.tax) out.push(`Pajak ${pctTxt(b.tax)}: ${fmt(r.tax)}`);
    if (r.discount) out.push(`Diskon: −${fmt(r.discount)}`);
    if (r.fee) out.push(`Biaya lain: ${fmt(r.fee)}`);
  }
  out.push(`Total ${fmt(r.total)}`, '');
  for (const x of r.rows) {
    const tag = x.payer ? ' (yang bayar)' : x.role === 'free' ? '' : x.paid ? ' ✓ lunas' : '';
    out.push(x.role === 'free' && x.pay === 0 ? `${nm(x)}: ditraktir` : `${nm(x)}: ${fmt(x.pay)}${x.role === 'donor' ? ' (donatur)' : ''}${tag}`);
  }
  out.push('', `Transfer ke ${payer} ya. Terima kasih!`);
  return out.join('\n');
}

function ShareButtons({ text }) {
  const copy = async () => { try { await navigator.clipboard.writeText(text); toast('Teks disalin'); } catch { toast('Tidak bisa menyalin di perangkat ini'); } };
  return (
    <div className="row gap8 mt12">
      <a className="btn primary grow" href={'https://wa.me/?text=' + encodeURIComponent(text)} target="_blank" rel="noopener noreferrer"><MessageCircle size={17} /> Kirim ke WhatsApp</a>
      <button className="btn ghost" onClick={copy}><Copy size={16} /> Salin</button>
    </div>
  );
}

// ---------- home ----------
export function SplitHome() {
  const { state } = useStore();
  const nav = useNav();
  const list = [...(state.splits || [])].sort((a, b) => (b.date || '').localeCompare(a.date || '') || n(b.createdAt) - n(a.createdAt));
  const calc = list.map((b) => ({ b, r: splitBill(b) }));
  const owedToMe = calc.filter(({ r }) => r.payer === ME).reduce((s, { r }) => s + r.open, 0);
  const iOwe = calc.filter(({ b, r }) => r.payer !== ME && !(b.paid || {})[ME]).reduce((s, { r }) => s + (r.rows.find((x) => x.id === ME)?.pay || 0), 0);
  return (
    <div className="screen">
      <PageHeader title="Split bill" />
      <div className="split-start">
        <button className="card tap split-go" onClick={() => nav.page(() => <SplitEditor />)}><ReceiptText size={22} aria-hidden="true" /><b>Split bill baru</b><small className="muted">Per item atau bagi rata, service dan pajak dihitung otomatis. Bisa scan struk.</small></button>
        <button className="card tap split-go" onClick={() => nav.sheet(() => <QuickSplit />, { tall: true })}><Calculator size={22} aria-hidden="true" /><b>Kalkulator cepat</b><small className="muted">Total dibagi berapa orang, ada donatur atau yang ditraktir.</small></button>
      </div>
      {list.length === 0 ? (
        <Empty icon="🧾" title="Belum ada split bill" body="Habis makan bareng? Masukkan pesanan tiap orang, service dan pajak, lalu kirim rinciannya ke grup." />
      ) : (
        <>
          {(owedToMe > 0 || iOwe > 0) && (
            <div className="split-owe">
              {owedToMe > 0 && <div className="card"><div className="label">Belum dibayar ke kamu</div><Money v={owedToMe} className="mid pos" /></div>}
              {iOwe > 0 && <div className="card"><div className="label">Kamu belum bayar</div><Money v={iOwe} className="mid neg" /></div>}
            </div>
          )}
          <div className="section-title">{list.length} split bill</div>
          <div className="split-list">
            {calc.map(({ b, r }) => {
              const due = r.rows.filter((x) => !x.payer && x.pay > 0);
              const paid = due.filter((x) => x.paid).length;
              return (
                <button key={b.id} className={'split-item' + (due.length && paid === due.length ? ' done' : '')} onClick={() => nav.page(() => <SplitDetail id={b.id} />)}>
                  <div className="grow"><b>{b.title || 'Tagihan'}</b><small className="muted">{fmtDate(b.date)} · {b.people.length} orang · {due.length ? (paid === due.length ? 'semua lunas' : `${paid}/${due.length} lunas`) : 'tanpa tagihan'}</small></div>
                  <Money v={r.total} />
                </button>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}

// ---------- receipt → items ----------
export async function readReceiptFile(file, state, onMsg) {
  const image = await shrink(file, 1600);
  const mode = scanModeOf(state.settings);
  if (mode === 'ai') { onMsg('Membaca struk…'); const { readReceipt } = await import('../receipt-ai.js'); return readReceipt(state, image, getAiKey()); }
  if (mode === 'google') {
    onMsg('Google sedang membaca struk…');
    const [{ googleOcr }, { parseReceiptText }] = await Promise.all([import('../sheets.jsx'), import('../ocr.js')]);
    return parseReceiptText(await googleOcr(state, image), state);
  }
  const { ocrReceipt } = await import('../ocr.js');
  return ocrReceipt(state, image, (m) => {
    if (m.status === 'recognizing text') onMsg('Membaca teks… ' + Math.round((m.progress || 0) * 100) + '%');
    else if (/loading/.test(m.status || '')) onMsg('Menyiapkan pembaca teks…');
  });
}

// receipt result (from any reader) → split fields
export function splitFromReceipt(out) {
  const raw = (out.items || []).filter((i) => i.name && !CHARGE_LINE.test(i.name) && n(i.price) > 0);
  const total = n(out.total);
  const sumLine = raw.reduce((s, i) => s + n(i.price), 0);
  const sumUnit = raw.reduce((s, i) => s + n(i.price) * (n(i.qty) || 1), 0);
  // readers differ: some give the line amount, some the unit price
  const unit = total > 0 && sumUnit !== sumLine && sumUnit <= total * 1.02 && total - sumUnit < total - sumLine;
  const items = raw.map((i) => { const q = Math.max(1, Math.round(n(i.qty)) || 1); return { id: uid(), name: String(i.name).slice(0, 40), qty: q, price: unit ? n(i.price) : Math.round(n(i.price) / q), who: [] }; });
  const sub = items.reduce((s, i) => s + lineOf(i), 0);
  let charges = out.raw ? chargesFromText(out.raw, sub) : {};
  if (!('service' in charges) && !('tax' in charges) && total) charges = guessCharges(sub, total);
  return { title: out.merchant || '', date: out.date || todayStr(), items, ...charges };
}

// ---------- editor ----------
export function SplitEditor({ split, seed }) {
  const { state, upsert } = useStore();
  const nav = useNav();
  const [b, setB] = useState(() => split ? JSON.parse(JSON.stringify(split)) : blankSplit(seed || {}));
  const [name, setName] = useState('');
  const [busy, setBusy] = useState('');
  const file = useRef(null);
  const r = useMemo(() => splitBill(b), [b]);
  const set = (k) => (v) => setB((x) => ({ ...x, [k]: v?.target ? v.target.value : v }));
  const recent = useMemo(() => {
    const seen = new Set(b.people.map((p) => p.name.toLowerCase()));
    const out = [];
    for (const s of [...(state.splits || [])].reverse()) for (const p of s.people || []) { const k = p.name.toLowerCase(); if (p.id !== ME && !seen.has(k)) { seen.add(k); out.push(p.name); } }
    return out.slice(0, 12);
  }, [state.splits, b.people]);

  const addPerson = (nm) => {
    const v = String(nm || '').trim();
    if (!v) return;
    if (b.people.some((p) => p.name.toLowerCase() === v.toLowerCase())) return toast(v + ' sudah ada');
    setB((x) => ({ ...x, people: [...x.people, { id: uid(), name: v.slice(0, 24) }] }));
    setName('');
  };
  const editPerson = (p) => nav.sheet(() => (
    <PersonSheet p={p} isPayer={b.payer === p.id}
      onSave={(patch) => setB((x) => ({ ...x, people: x.people.map((q) => (q.id === p.id ? { ...q, ...patch } : q)) }))}
      onPayer={() => setB((x) => ({ ...x, payer: p.id }))}
      onRemove={p.id === ME ? null : () => setB((x) => ({ ...x, payer: x.payer === p.id ? ME : x.payer, people: x.people.filter((q) => q.id !== p.id), items: x.items.map((i) => ({ ...i, who: (i.who || []).filter((w) => w !== p.id) })) }))} />
  ));
  const setItem = (id, patch) => setB((x) => ({ ...x, items: x.items.map((i) => (i.id === id ? { ...i, ...patch } : i)) }));
  const toggleWho = (it, pid) => {
    const cur = it.who || [];
    setItem(it.id, { who: pid === 'all' ? [] : cur.includes(pid) ? cur.filter((w) => w !== pid) : [...cur, pid] });
  };
  const addItem = () => setB((x) => ({ ...x, items: [...x.items, { id: uid(), name: '', qty: 1, price: 0, who: [] }] }));

  const onFile = async (e) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    setBusy('Menyiapkan…');
    try {
      const out = await readReceiptFile(f, state, setBusy);
      const got = splitFromReceipt(out);
      if (!got.items.length) { toast('Item di struk tidak terbaca. Isi manual dulu ya.'); return; }
      setB((x) => ({ ...x, ...got, title: x.title || got.title, date: got.date || x.date, items: [...x.items.filter((i) => i.name || n(i.price)), ...got.items], mode: 'items' }));
      toast(`${got.items.length} item terbaca${got.service || got.tax ? ', service/pajak ikut terisi' : ''}. Cek lagi ya.`);
    } catch (err) {
      toast('Struk tidak terbaca: ' + (err?.message || err));
    } finally { setBusy(''); }
  };

  const save = () => {
    if (b.people.length < 2) return toast('Tambahkan minimal satu teman');
    if (!r.total) return toast(b.mode === 'equal' ? 'Isi total tagihan' : 'Isi item dan harganya');
    const clean = { ...b, title: b.title.trim() || 'Tagihan', items: b.mode === 'items' ? b.items.filter((i) => i.name.trim() || n(i.price)) : b.items };
    upsert('splits', clean);
    nav.close();
    if (!split) setTimeout(() => nav.page(() => <SplitDetail id={clean.id} />), 300);
    toast(split ? 'Tersimpan' : 'Split bill disimpan');
  };

  return (
    <div className="screen split-ed">
      <PageHeader title={split ? 'Ubah split bill' : 'Split bill baru'} right={b.mode === 'items' ? <button className="icon-btn" onClick={() => file.current?.click()} aria-label="Scan struk"><ScanLine size={19} /></button> : null} />
      <input ref={file} type="file" accept="image/*" hidden onChange={onFile} />
      <Field label="Nama acara / tempat"><input value={b.title} onChange={set('title')} placeholder="Makan malam di …" /></Field>
      <Field label="Tanggal"><input type="date" value={b.date} onChange={set('date')} /></Field>

      <div className="section-title">Siapa saja ({b.people.length})</div>
      <div className="split-people">
        {b.people.map((p) => (
          <button key={p.id} className={'chip split-pchip' + (p.role ? ' ' + p.role : '')} onClick={() => editPerson(p)}>
            {p.role === 'free' ? <Gift size={13} aria-hidden="true" /> : p.role === 'donor' ? <HandHeart size={13} aria-hidden="true" /> : null}
            {p.name}{b.payer === p.id && <small> · bayar dulu</small>}
          </button>
        ))}
      </div>
      <div className="row gap8 mt8">
        <input className="grow" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addPerson(name); } }} placeholder="Nama teman" aria-label="Nama teman" />
        <button className="btn ghost" onClick={() => addPerson(name)} aria-label="Tambah orang"><Plus size={18} /></button>
      </div>
      {recent.length > 0 && <div className="chips mt8">{recent.map((nm) => <button key={nm} className="chip" onClick={() => addPerson(nm)}>+ {nm}</button>)}</div>}
      <small className="muted block mt8">Ketuk nama untuk menandai ditraktir, donatur, atau siapa yang bayar dulu.</small>

      <div className="section-title">Tagihan</div>
      <Segmented value={b.mode} onChange={set('mode')} options={[['items', 'Per item'], ['equal', 'Bagi rata']]} />
      {b.mode === 'equal' ? (
        <Field label="Total tagihan" hint="Kalau total di struk sudah termasuk service dan pajak, biarkan service dan pajak 0%."><MoneyInput value={b.amount} onChange={set('amount')} /></Field>
      ) : (
        <>
          {busy && <div className="card split-busy" role="status"><ScanLine size={18} aria-hidden="true" /> {busy}</div>}
          <div className="split-items">
            {b.items.map((it, k) => (
              <div key={it.id} className="card split-it">
                <div className="row gap8">
                  <input className="grow" value={it.name} onChange={(e) => setItem(it.id, { name: e.target.value })} placeholder={'Item ' + (k + 1)} aria-label="Nama item" />
                  <button className="icon-btn sm ghost" onClick={() => setB((x) => ({ ...x, items: x.items.filter((i) => i.id !== it.id) }))} aria-label="Hapus item"><Trash2 size={15} /></button>
                </div>
                <div className="row gap8 mt8">
                  <div className="split-qty"><input type="number" min="1" inputMode="numeric" value={it.qty} onChange={(e) => setItem(it.id, { qty: e.target.value })} aria-label="Jumlah" /><span>×</span></div>
                  <div className="grow"><MoneyInput value={it.price} onChange={(v) => setItem(it.id, { price: v })} /></div>
                </div>
                {n(it.qty) > 1 && n(it.price) > 0 && <small className="muted block mt4">= {fmt(lineOf(it))}</small>}
                <div className="chips mt8 split-who">
                  <button className={'chip sm' + (!(it.who || []).length ? ' on' : '')} onClick={() => toggleWho(it, 'all')}>Semua</button>
                  {b.people.map((p) => <button key={p.id} className={'chip sm' + ((it.who || []).includes(p.id) ? ' on' : '')} onClick={() => toggleWho(it, p.id)}>{p.name}</button>)}
                </div>
              </div>
            ))}
          </div>
          <div className="row gap8 mt8">
            <button className="btn ghost grow" onClick={addItem}><Plus size={16} /> Tambah item</button>
            <button className="btn ghost grow" onClick={() => file.current?.click()} disabled={!!busy}><ScanLine size={16} /> Scan struk</button>
          </div>
          {b.items.length === 0 && <small className="muted block mt8">Item yang dipesan bareng (misalnya es teh teko) biarkan "Semua": dibagi rata ke semua orang.</small>}
        </>
      )}

      <div className="section-title">Service & pajak</div>
      <PctPicker label="Service" value={b.service} onChange={set('service')} options={[0, 5, 7, 10]} />
      <PctPicker label="Pajak (PB1 / PPN)" value={b.tax} onChange={set('tax')} options={[0, 10, 11, 12]} />
      {n(b.service) > 0 && n(b.tax) > 0 && (
        <label className="toggle-row mt8"><span>Pajak dihitung dari subtotal + service<br /><small className="muted">Umumnya begitu di restoran</small></span><input type="checkbox" checked={b.taxOnService !== false} onChange={(e) => set('taxOnService')(e.target.checked)} /></label>
      )}
      <div className="form-grid">
        <div className="half"><Field label="Diskon / promo"><MoneyInput value={b.discount} onChange={set('discount')} /></Field></div>
        <div className="half"><Field label="Biaya lain / ongkir"><MoneyInput value={b.fee} onChange={set('fee')} /></Field></div>
      </div>
      <div className="field-label mt12">Bulatkan ke atas per orang</div>
      <Segmented small value={String(b.round || 0)} onChange={(v) => set('round')(Number(v))} options={ROUNDS} />
      <Field label="Yang bayar dulu ke kasir">
        <select value={b.payer} onChange={set('payer')}>{b.people.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
      </Field>

      <div className="section-title">Hasil</div>
      <SplitResult b={b} r={r} />
      <button className="btn primary wide big mt12" onClick={save}><Check size={18} /> Simpan</button>
    </div>
  );
}

function PctPicker({ label, value, onChange, options }) {
  const v = n(value);
  const custom = !options.includes(v);
  return (
    <div className="split-pct">
      <div className="field-label">{label}</div>
      <div className="row gap8">
        <div className="chips grow">
          {options.map((o) => <button key={o} className={'chip sm' + (v === o ? ' on' : '')} onClick={() => onChange(o)}>{o ? o + '%' : 'Tidak ada'}</button>)}
        </div>
        <label className={'split-pct-in' + (custom ? ' on' : '')}><input type="number" min="0" max="50" step="0.5" inputMode="decimal" value={custom ? v : ''} onChange={(e) => onChange(Math.max(0, Math.min(50, Number(e.target.value) || 0)))} placeholder="lain" aria-label={label + ' persen lain'} /><span>%</span></label>
      </div>
    </div>
  );
}

function PersonSheet({ p, isPayer, onSave, onPayer, onRemove }) {
  const nav = useNav();
  const [f, setF] = useState({ name: p.name, role: p.role || 'normal', give: p.give || 0, alsoShare: !!p.alsoShare });
  const done = () => {
    if (!f.name.trim()) return toast('Isi namanya');
    onSave({ name: f.name.trim().slice(0, 24), role: f.role === 'normal' ? undefined : f.role, give: f.role === 'donor' ? n(f.give) : 0, alsoShare: f.role === 'donor' && f.alsoShare });
    nav.close();
  };
  return (
    <div className="pad">
      <SheetHeader title={p.name} />
      <Field label="Nama"><input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
      <div className="field-label mt12">Ikut bayar?</div>
      <Segmented value={f.role} onChange={(v) => setF({ ...f, role: v })} options={[['normal', 'Bayar bagiannya'], ['free', 'Ditraktir'], ['donor', 'Donatur']]} small />
      {f.role === 'free' && <small className="muted block mt8">Tidak bayar. Bagiannya ditanggung rata oleh yang lain.</small>}
      {f.role === 'donor' && (
        <>
          <Field label="Menyumbang berapa"><MoneyInput value={f.give} onChange={(v) => setF({ ...f, give: v })} /></Field>
          <label className="toggle-row mt8"><span>Tetap ikut patungan sisanya<br /><small className="muted">Mati: cukup bayar sumbangannya saja</small></span><input type="checkbox" checked={f.alsoShare} onChange={(e) => setF({ ...f, alsoShare: e.target.checked })} /></label>
        </>
      )}
      <button className="btn primary wide big mt12" onClick={done}><Check size={18} /> Selesai</button>
      {!isPayer && <button className="btn ghost wide mt8" onClick={() => { onPayer(); done(); }}>Dia yang bayar dulu ke kasir</button>}
      {onRemove && <button className="btn ghost wide mt8" onClick={() => { onRemove(); nav.close(); }}><Trash2 size={16} /> Hapus dari daftar</button>}
    </div>
  );
}

// ---------- result (editor and detail) ----------
function SplitResult({ b, r, onToggle, onOpen }) {
  const payerName = b.people.find((p) => p.id === r.payer)?.name || 'Aku';
  return (
    <>
      <div className="card info-list split-sum">
        {(r.svc > 0 || r.tax > 0 || r.discount > 0 || r.fee > 0) && <Row k="Subtotal" v={<Money v={r.sub} />} />}
        {r.svc > 0 && <Row k={'Service ' + pctTxt(b.service)} v={<Money v={r.svc} />} />}
        {r.tax > 0 && <Row k={'Pajak ' + pctTxt(b.tax)} v={<Money v={r.tax} />} sub={n(b.service) > 0 ? (b.taxOnService === false ? 'dari subtotal' : 'dari subtotal + service') : ''} />}
        {r.discount > 0 && <Row k="Diskon" v={<Money v={-r.discount} />} tone="pos" />}
        {r.fee > 0 && <Row k="Biaya lain" v={<Money v={r.fee} />} />}
        <Row k={<b>Total</b>} v={<b><Money v={r.total} /></b>} />
        {r.donations > 0 && <Row k="Dari donatur" v={<Money v={-r.donations} />} tone="pos" sub={'sisa ' + fmt(r.remainder) + ' dibagi ' + r.sharers + ' orang'} />}
      </div>
      <div className="split-rows">
        {r.rows.map((x) => (
          <div key={x.id} className={'split-row' + (x.paid && !x.payer ? ' paid' : '')}>
            {(() => {
              const body = (<><b>{x.name}</b><small className="muted">{x.payer ? 'bayar dulu ' + fmt(r.total) + (x.role === 'free' ? ' · ditraktir' : '') : x.role === 'free' ? 'ditraktir' : x.role === 'donor' ? 'donatur' + (x.part > 0 ? ' + patungan' : '') : x.lines.length ? x.lines.length + ' item' : ''}</small></>);
              return onOpen ? <button className="grow split-row-main" onClick={() => onOpen(x)}>{body}</button> : <div className="grow split-row-main">{body}</div>;
            })()}
            <div className="split-amt">
              {x.role === 'free' && !x.payer ? <span className="muted">Rp0</span> : <Money v={x.pay} />}
              {x.payer && <small className="muted">bagiannya</small>}
            </div>
            {onToggle && !x.payer && x.pay > 0 && (
              <button className={'split-check' + (x.paid ? ' on' : '')} onClick={() => onToggle(x)} aria-label={(x.paid ? 'Tandai belum bayar: ' : 'Tandai sudah bayar: ') + x.name} aria-pressed={x.paid}><Check size={16} /></button>
            )}
          </div>
        ))}
      </div>
      {r.roundExtra > 0.5 && <Tip>Pembulatan: {payerName} menerima lebih {fmt(Math.round(r.roundExtra))}, jadi bagiannya sendiri berkurang.</Tip>}
      {r.surplus > 0 && <Tip warn>Sumbangan donatur lebih {fmt(r.surplus)} dari total tagihan.</Tip>}
      {r.sharers === 0 && r.total > r.donations && <Tip warn>Tidak ada yang ikut patungan. Ubah salah satu orang jadi "Bayar bagiannya".</Tip>}
    </>
  );
}

// ---------- detail ----------
export function SplitDetail({ id }) {
  const { state, upsert, remove } = useStore();
  const nav = useNav();
  const b = (state.splits || []).find((x) => x.id === id);
  if (!b) return <div className="screen"><PageHeader title="Sudah dihapus" /></div>;
  const r = splitBill(b);
  const me = r.rows.find((x) => x.id === ME);
  const payerName = b.people.find((p) => p.id === r.payer)?.name || 'Aku';
  const toggle = (x) => { upsert('splits', { id: b.id, paid: { ...(b.paid || {}), [x.id]: !x.paid } }); navigator.vibrate?.(8); };
  const open = (x) => nav.sheet(() => <PersonBreakdown b={b} r={r} x={x} />);
  const due = r.rows.filter((x) => !x.payer && x.pay > 0);
  return (
    <div className="screen">
      <PageHeader title={b.title || 'Tagihan'} sub={fmtDate(b.date, true) + ' · ' + b.people.length + ' orang'} right={<button className="icon-btn" onClick={() => nav.page(() => <SplitEditor split={b} />)} aria-label="Ubah"><Pencil size={18} /></button>} />
      <div className="card hero">
        {r.payer === ME ? (
          <>
            <div className="label">{r.open > 0 ? 'Belum dibayar ke kamu' : 'Semua sudah bayar'}</div>
            <Money v={r.open} className={'big' + (r.open > 0 ? ' pos' : '')} animate />
            <small className="muted">{due.filter((x) => x.paid).length} dari {due.length} orang lunas · bagianmu sendiri {fmt(me?.pay || 0)}</small>
          </>
        ) : (
          <>
            <div className="label">{(b.paid || {})[ME] ? 'Kamu sudah bayar ke ' + payerName : 'Kamu bayar ke ' + payerName}</div>
            <Money v={me?.pay || 0} className="big" animate />
            <small className="muted">dari total {fmt(r.total)}</small>
          </>
        )}
      </div>
      <SplitResult b={b} r={r} onToggle={toggle} onOpen={open} />
      <small className="muted block mt8">Ketuk centang kalau sudah transfer. Ketuk nama untuk lihat rinciannya.</small>
      <ShareButtons text={shareText(b, r, state.settings.name)} />
      <button className="btn ghost wide mt8" onClick={() => nav.sheet(() => <RecordMine b={b} amount={me?.pay || 0} />)} disabled={!!b.txnId || !(me?.pay > 0)}>
        {b.txnId ? <><Check size={16} /> Bagianku sudah dicatat</> : <><ReceiptText size={16} /> Catat bagianku sebagai pengeluaran</>}
      </button>
      <button className="btn ghost wide mt8" onClick={() => nav.sheet(() => <Confirm title="Hapus split bill ini?" body={b.txnId ? 'Transaksi bagianmu yang sudah dicatat tetap ada.' : 'Rincian dan status bayar ikut terhapus.'} yes="Hapus" danger onYes={() => { remove('splits', b.id); nav.closeAll(); toast('Dihapus'); }} />)}><Trash2 size={16} /> Hapus</button>
    </div>
  );
}

function PersonBreakdown({ b, r, x }) {
  const help = x.part + x.give - x.own; // > 0: covers treated friends; < 0: helped by donors
  return (
    <div className="pad">
      <SheetHeader title={x.name} />
      <div className="info-list">
        {x.lines.map((l, i) => <Row key={i} k={l.name} v={<Money v={l.part} />} sub={l.shared > 1 ? `dibagi ${l.shared} orang` : ''} />)}
        {b.mode === 'equal' && <Row k="Bagian rata" v={<Money v={x.ate} />} />}
        {x.own - x.ate > 0.5 && <Row k="Service, pajak, biaya lain" v={<Money v={x.own - x.ate} />} />}
        {x.ate - x.own > 0.5 && <Row k="Potongan diskon" v={<Money v={x.own - x.ate} />} tone="pos" />}
        {x.role === 'free' && <Row k="Ditraktir" v={<Money v={-x.own} />} tone="pos" />}
        {x.role === 'donor' && <Row k="Sumbangan" v={<Money v={x.give} />} />}
        {x.role === 'normal' && Math.abs(help) > 0.5 && <Row k={r.donations > 0 && b.people.some((p) => p.role === 'free') ? (help < 0 ? 'Dibantu donatur' : 'Ikut menanggung') : help > 0 ? 'Ikut menanggung traktiran' : 'Dibantu donatur'} sub={r.donations > 0 && b.people.some((p) => p.role === 'free') ? 'sumbangan donatur dikurangi bagian yang ditraktir' : ''} v={<Money v={help} />} tone={help < 0 ? 'pos' : ''} />}
        {x.role === 'donor' && x.part > 0 && <Row k="Ikut patungan" v={<Money v={x.part} />} />}
        {Math.abs(x.pay - x.exact) > 0.5 && <Row k="Pembulatan" v={<Money v={x.pay - x.exact} />} />}
        <Row k={<b>{x.payer ? 'Bagiannya sendiri' : 'Dibayar'}</b>} v={<b><Money v={x.pay} /></b>} />
      </div>
    </div>
  );
}

function RecordMine({ b, amount }) {
  const { state, upsert } = useStore();
  const nav = useNav();
  const accounts = state.accounts.filter((a) => !a.archived);
  const cats = state.categories.filter((c) => c.type === 'expense');
  const [amt, setAmt] = useState(Math.round(amount));
  const [accountId, setAccountId] = useState(localStorage.getItem('celengan.lastAcc') || accounts[0]?.id);
  const [categoryId, setCategoryId] = useState(cats.some((c) => c.id === 'makan') ? 'makan' : cats[0]?.id);
  const save = () => {
    if (!amt) return toast('Isi nominalnya');
    if (!accountId) return toast('Tambahkan kartu atau rekening dulu');
    const txnId = uid();
    upsert('txns', { id: txnId, type: 'expense', amount: Math.round(amt), accountId, categoryId, note: 'Split bill: ' + (b.title || 'Tagihan'), date: b.date || todayStr(), createdAt: Date.now(), auto: 'split' });
    upsert('splits', { id: b.id, txnId });
    localStorage.setItem('celengan.lastAcc', accountId);
    nav.close();
    toast('Bagianmu dicatat');
  };
  return (
    <div className="pad">
      <SheetHeader title="Catat bagianku" />
      <Field label="Nominal" hint="Hanya bagianmu, bukan total yang kamu talangi, supaya laporan pengeluaran tetap akurat."><MoneyInput value={amt} onChange={setAmt} /></Field>
      <Field label="Dari"><select value={accountId} onChange={(e) => setAccountId(e.target.value)}>{accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></Field>
      <Field label="Kategori"><select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>{cats.map((c) => <option key={c.id} value={c.id}>{c.icon} {c.name}</option>)}</select></Field>
      <button className="btn primary wide big mt12" onClick={save}><Check size={18} /> Simpan</button>
    </div>
  );
}

// ---------- quick calculator ----------
function Stepper({ label, value, onChange, min = 0, sub }) {
  return (
    <div className="split-step">
      <div className="grow"><b>{label}</b>{sub && <small className="muted block">{sub}</small>}</div>
      <button className="icon-btn sm" onClick={() => onChange(Math.max(min, value - 1))} aria-label={'Kurangi ' + label} disabled={value <= min}><Minus size={16} /></button>
      <input type="number" inputMode="numeric" min={min} value={value} onChange={(e) => onChange(Math.max(min, Math.round(Number(e.target.value) || 0)))} aria-label={label} />
      <button className="icon-btn sm" onClick={() => onChange(value + 1)} aria-label={'Tambah ' + label}><Plus size={16} /></button>
    </div>
  );
}

export function QuickSplit() {
  const nav = useNav();
  const [f, setF] = useState({ total: 0, heads: 2, free: 0, donors: [], service: 0, tax: 0, taxOnService: true, round: 0 });
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }));
  const q = quickSplit(f);
  const nDon = f.donors.filter((d) => n(d.amount) > 0);
  const setDonor = (i, patch) => setF((x) => ({ ...x, donors: x.donors.map((d, k) => (k === i ? { ...d, ...patch } : d)) }));
  const tooMany = n(f.free) + nDon.filter((d) => !d.share).length > n(f.heads);
  const text = [
    `Total ${fmt(q.grand)}${q.svc || q.tax ? ` (termasuk ${[q.svc && 'service ' + pctTxt(f.service), q.tax && 'pajak ' + pctTxt(f.tax)].filter(Boolean).join(' dan ')})` : ''}`,
    ...nDon.map((d, i) => `${d.name || 'Donatur ' + (i + 1)} menyumbang ${fmt(n(d.amount))}${d.share ? ' (ikut patungan)' : ''}`),
    f.free ? `${f.free} orang ditraktir` : '',
    `Sisa ${fmt(q.rest)} dibagi ${q.payers} orang: ${fmt(q.per)} per orang`,
  ].filter(Boolean).join('\n');
  return (
    <div className="pad">
      <SheetHeader title="Kalkulator split" />
      <Field label="Total tagihan"><MoneyInput value={f.total} onChange={set('total')} /></Field>
      <Stepper label="Jumlah orang" value={f.heads} onChange={set('heads')} min={1} sub="semua yang ikut, termasuk kamu" />
      <Stepper label="Ditraktir" value={f.free} onChange={set('free')} sub="tidak bayar sama sekali" />
      <div className="section-title">Donatur</div>
      {f.donors.map((d, i) => (
        <div key={i} className="card split-donor">
          <div className="row gap8">
            <input className="grow" value={d.name} onChange={(e) => setDonor(i, { name: e.target.value })} placeholder={'Donatur ' + (i + 1)} aria-label="Nama donatur" />
            <button className="icon-btn sm ghost" onClick={() => setF((x) => ({ ...x, donors: x.donors.filter((_, k) => k !== i) }))} aria-label="Hapus donatur"><Trash2 size={15} /></button>
          </div>
          <div className="mt8"><MoneyInput value={d.amount} onChange={(v) => setDonor(i, { amount: v })} /></div>
          <label className="toggle-row mt8"><span>Ikut patungan sisanya juga</span><input type="checkbox" checked={!!d.share} onChange={(e) => setDonor(i, { share: e.target.checked })} /></label>
        </div>
      ))}
      <button className="btn ghost wide" onClick={() => setF((x) => ({ ...x, donors: [...x.donors, { name: '', amount: 0, share: false }] }))}><HandHeart size={16} /> Tambah donatur</button>
      <div className="section-title">Service & pajak</div>
      <small className="muted block">Isi kalau total di atas belum termasuk service dan pajak.</small>
      <PctPicker label="Service" value={f.service} onChange={set('service')} options={[0, 5, 7, 10]} />
      <PctPicker label="Pajak" value={f.tax} onChange={set('tax')} options={[0, 10, 11, 12]} />
      <div className="field-label mt12">Bulatkan ke atas</div>
      <Segmented small value={String(f.round)} onChange={(v) => set('round')(Number(v))} options={ROUNDS} />

      <div className="card hero split-quick-out mt12" role="status" aria-live="polite">
        <div className="label">Per orang</div>
        <Money v={q.per} className="big" />
        <small className="muted">
          {q.grand > 0 ? <>({fmt(q.grand)}{q.donated ? ' − ' + fmt(q.donated) + ' donatur' : ''}) ÷ {q.payers} orang</> : 'Isi total tagihan dulu'}
        </small>
        {(q.svc > 0 || q.tax > 0) && <small className="muted block">Termasuk service {fmt(q.svc)} dan pajak {fmt(q.tax)}</small>}
        {q.extra > 0.5 && <small className="muted block">Pembulatan: terkumpul lebih {fmt(Math.round(q.extra))}</small>}
      </div>
      {tooMany && <Tip warn>Yang ditraktir dan donatur lebih banyak dari jumlah orang.</Tip>}
      {q.payers === 0 && !tooMany && q.rest > 0 && <Tip warn>Tidak ada yang tersisa untuk patungan.</Tip>}
      {q.surplus > 0 && <Tip>Sumbangan lebih {fmt(q.surplus)} dari tagihan, tidak ada yang perlu patungan.</Tip>}
      {q.grand > 0 && <ShareButtons text={text} />}
      {q.grand > 0 && (
        <button className="btn ghost wide mt8" onClick={() => { nav.close(); setTimeout(() => nav.page(() => <SplitEditor seed={{ mode: 'equal', amount: n(f.total), service: f.service, tax: f.tax, round: f.round }} />), 300); }}>
          <Users size={16} /> Lanjut pakai nama dan status bayar
        </button>
      )}
    </div>
  );
}
