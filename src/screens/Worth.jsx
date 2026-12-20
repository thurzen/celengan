import { useEffect, useMemo, useState, useRef } from 'react';
import { useFlip, reveal } from '../motion.js';
import { CardDetail } from './Cards.jsx';
import { Plus, Pencil, Trash2, ChevronRight, TrendingUp, TrendingDown, Info } from 'lucide-react';
import { useStore, ASSET_KINDS, kindsOf, assetValue, toMain } from '../store.jsx';
import { useNav, Money, Segmented, Chips, AreaChart, PageHeader, SheetHeader, Field, MoneyInput, Confirm, toast, Empty, Ring, ColorPicker, HideToggle, Progress } from '../ui.jsx';
import { fmt, pct, MONTHS, monthKey, addMonths, uid, todayStr, fmtDate, diffDays, parseD } from '../lib.js';
import { PALETTE } from '../designs.js';
import { refreshMarket } from '../market.js';
import { useInfo, WorthDetail, GoalsDetail } from '../details.jsx';
import { Debts, DebtEditor } from './Debts.jsx';
import { SearchButton } from '../search.jsx';
import { coins } from '../delight.jsx';

const COINS = [['btc', 'Bitcoin'], ['eth', 'Ethereum'], ['bnb', 'BNB'], ['sol', 'Solana'], ['xrp', 'XRP'], ['usdt', 'Tether'], ['usdc', 'USD Coin'], ['doge', 'Dogecoin'], ['ada', 'Cardano'], ['trx', 'TRON'], ['ton', 'Toncoin'], ['avax', 'Avalanche'], ['dot', 'Polkadot'], ['link', 'Chainlink'], ['matic', 'Polygon'], ['ltc', 'Litecoin'], ['shib', 'Shiba Inu'], ['pepe', 'Pepe']];

export function WorthTab({ initial }) {
  const [view, setView] = useState(initial || 'worth');
  const nav = useNav();
  return (
    <div className="screen">
      <div className="top">
        <h1>{view === 'worth' ? 'Aset' : view === 'debts' ? 'Utang' : 'Target'}</h1>
        <div className="row gap8"><SearchButton />{view === 'goals' && <button className="icon-btn" onClick={() => nav.sheet(() => <GoalEditor />, { tall: true })} aria-label="Target baru"><Plus size={20} /></button>}</div>
      </div>
      <Segmented value={view} onChange={setView} options={[['worth', 'Aset'], ['debts', 'Utang'], ['goals', 'Target']]} />
      {view === 'worth' ? <NetWorth /> : view === 'debts' ? <Debts /> : <Goals />}
    </div>
  );
}

export function useWorthHistory() {
  const { state, worth } = useStore();
  return useMemo(() => {
    const now = new Date();
    const pts = [], labels = [];
    for (let i = 11; i >= 0; i--) {
      const k = monthKey(addMonths(new Date(now.getFullYear(), now.getMonth(), 1), -i));
      const v = i === 0 ? worth.net : state.snapshots[k];
      if (v != null) {
        pts.push(v);
        labels.push(MONTHS[Number(k.slice(5)) - 1]);
      }
    }
    // keep only a few axis labels
    const step = Math.ceil(labels.length / 4);
    const lab = labels.map((l, i) => (i % step === 0 || i === labels.length - 1 ? l : ''));
    const prevKey = monthKey(addMonths(new Date(now.getFullYear(), now.getMonth(), 1), -1));
    const prev = state.snapshots[prevKey];
    return { pts, labels: lab, prev };
  }, [state.snapshots, worth.net]);
}

function NetWorth() {
  const { state, worth, bal, s } = useStore();
  const nav = useNav();
  const [filter, setFilter] = useState('all');
  const { pts, labels, prev } = useWorthHistory();
  const change = prev != null && prev !== 0 ? ((worth.net - prev) / Math.abs(prev)) * 100 : null;

  const groups = useMemo(() => {
    const g = [];
    const accs = state.accounts.filter((a) => !a.archived && a.type !== 'credit');
    if (accs.length)
      g.push({ key: 'accounts', label: 'Kas & bank', icon: '🏦', color: '#2f9e6b', sub: `Likuid · ${accs.length}`, value: worth.cash, liability: false });
    for (const [k, meta] of Object.entries(kindsOf(state))) {
      const items = state.assets.filter((x) => x.kind === k);
      if (!items.length) continue;
      const value = items.reduce((a, x) => a + assetValue(x, s), 0);
      g.push({ key: k, label: meta.label, icon: meta.icon, color: meta.color, sub: `${meta.liability ? 'Utang' : meta.liquid ? 'Likuid' : 'Non-likuid'} · ${items.length}`, value, liability: !!meta.liability });
    }
    const cc = state.accounts.filter((a) => !a.archived && a.type === 'credit' && (bal[a.id] || 0) < 0);
    if (cc.length) g.push({ key: 'credit', label: 'Kartu kredit', icon: '💳', color: '#c2410c', sub: `Utang · ${cc.length}`, value: worth.creditUsed, liability: true });
    return g.sort((a, b) => a.liability - b.liability || b.value - a.value);
  }, [state, worth, bal]);

  const shown = groups.filter((x) => filter === 'all' || (filter === 'debts' ? x.liability : !x.liability));
  const nAssets = groups.filter((x) => !x.liability).length;
  const info = useInfo();
  const [open, setOpen] = useState(null);
  const stack = useRef(null);
  useFlip(stack, [open, shown.length]);
  useEffect(() => { if (open) reveal(stack.current?.querySelector(`[data-flip="${open}"]`)); }, [open]);
  const openWorth = () => info('Kekayaan bersih', <WorthDetail worth={worth} prev={prev} />);

  return (
    <>
      <div className="card hero">
        <div className="row between">
          <div className="label">Kekayaan bersih <Info size={13} aria-hidden="true" /></div>
          <HideToggle />
        </div>
        <button type="button" className="row between baseline tap wide" onClick={openWorth} aria-label="Lihat rincian kekayaan bersih">
          <Money v={worth.net} className="big" animate />
          {change != null && (
            <span className={'delta ' + (change >= 0 ? 'good' : 'bad')}>
              {change >= 0 ? <TrendingUp size={14} /> : <TrendingDown size={14} />} {pct(Math.abs(change), 1)}
            </span>
          )}
        </button>
        <div className="mt12">
          <AreaChart points={pts} labels={labels} height={130} color={worth.net >= (prev ?? worth.net) ? 'var(--accent)' : 'var(--neg)'} />
        </div>
        <button type="button" className="kv mt8 tap wide" onClick={openWorth}>
          <div><span>Aset likuid</span><Money v={worth.cash + worth.liquid} /></div>
          <div><span>Aset non-likuid</span><Money v={worth.nonLiquid} /></div>
          <div><span>Utang</span><Money v={-worth.liabilities} className="neg" /></div>
          {prev != null && <div><span>Sejak {MONTHS[(new Date().getMonth() + 11) % 12]}</span><Money v={worth.net - prev} sign color /></div>}
        </button>
      </div>

      <Chips value={filter} onChange={setFilter} options={[['all', `Semua · ${groups.length}`], ['assets', `Aset · ${nAssets}`], ['debts', `Utang · ${groups.length - nAssets}`]]} />

      {shown.length === 0 ? (
        <Empty icon="📊" title="Belum ada data" body="Tambahkan investasi, emas, properti, kendaraan, atau utang untuk melihat kekayaan bersihmu." action={<button className="btn primary" onClick={() => nav.sheet(() => <AssetEditor />, { tall: true })}>Tambah aset</button>} />
      ) : (
        <div className="worth-stack" ref={stack}>
          {shown.map((g, i) => <WorthTile key={g.key} g={g} i={i} open={open === g.key} toggle={() => { navigator.vibrate?.(8); setOpen(open === g.key ? null : g.key); }} />)}
        </div>
      )}
    </>
  );
}

function WorthTile({ g, i, open, toggle }) {
  const nav = useNav();
  const { state } = useStore();
  const rows = useGroupRows(g.key).sort((a, b) => b.value - a.value);
  const total = rows.reduce((t, x) => t + Math.max(0, x.value), 0) || 1;
  return (
    <div data-flip={g.key} className={'worth-tile wt' + (open ? ' open' : '')} style={{ '--c': g.color, zIndex: i, '--i': i }}>
      <button className="bill-top" onClick={toggle} aria-expanded={open}>
        <span className="worth-ico">{g.icon}</span>
        <span className="grow"><span className="strong block">{g.label}</span><small>{g.sub}</small></span>
        <Money v={g.liability ? -g.value : g.value} className="strong" />
      </button>
      {open && (
        <div className="bill-body">
          {rows.slice(0, 6).map((x) => (
            <button key={x.id} className="wt-row" onClick={() => (x.asset ? nav.sheet(() => <AssetEditor asset={x.asset} />, { tall: true }) : nav.page(() => <CardDetail id={x.id} />))}>
              <span className="grow"><span className="ellipsis block">{x.name}</span><i style={{ '--w': Math.max(2, (Math.max(0, x.value) / total) * 100) + '%' }} /></span><Money v={x.value} />
            </button>
          ))}
          <div className="bill-acts"><button className="bill-main" onClick={() => nav.page(() => <AssetGroup kind={g.key} />)}>{rows.length > 6 ? `Lihat semua ${rows.length}` : 'Lihat rincian'}</button>{!['accounts', 'credit'].includes(g.key) && <button className="bill-round" onClick={() => nav.sheet(() => <AssetEditor kind={g.key} />, { tall: true })} aria-label={'Tambah ' + g.label}><Plus size={20} /></button>}</div>
        </div>
      )}
    </div>
  );
}

function useGroupRows(kind) {
  const { state, bal, s } = useStore();
  let rows;
  if (kind === 'accounts' || kind === 'credit') {
    rows = state.accounts
      .filter((a) => !a.archived && (kind === 'credit' ? a.type === 'credit' : a.type !== 'credit'))
      .map((a) => ({ id: a.id, name: a.name, sub: a.institution, value: toMain(kind === 'credit' ? Math.max(0, -(bal[a.id] || 0)) : bal[a.id] || 0, a.currency, s) }));
  } else {
    rows = state.assets.filter((x) => x.kind === kind).map((x) => ({ id: x.id, name: x.name, sub: x.kind === 'gold' && x.grams ? `${x.grams} gram × ${fmt(s.goldPrice, { compact: true })}` : x.updatedAt ? `Diperbarui ${fmtDate(x.updatedAt)}` : '', value: assetValue(x, s), asset: x }));
  }
  return rows;
}

function AssetGroup({ kind }) {
  const { state } = useStore();
  const nav = useNav();
  const meta = kind === 'accounts' ? { label: 'Kas & bank' } : kind === 'credit' ? { label: 'Kartu kredit' } : kindsOf(state)[kind] || ASSET_KINDS.other;
  const rows = useGroupRows(kind);
  const total = rows.reduce((a, r) => a + r.value, 0);
  return (
    <div className="screen">
      <PageHeader title={meta.label} right={kind !== 'accounts' && kind !== 'credit' ? <button className="icon-btn" onClick={() => nav.sheet(() => <AssetEditor kind={kind} />, { tall: true })} aria-label="Tambah"><Plus size={20} /></button> : null} />
      <div className="card hero">
        <div className="label">Total</div>
        <Money v={total} className="big" animate />
      </div>
      <div className="card list">
        {rows.map((r) => (
          <button key={r.id} className="cat-row" onClick={() => r.asset && nav.sheet(() => <AssetEditor asset={r.asset} />, { tall: true })}>
            <div className="grow">
              <div className="strong">{r.name}</div>
              {r.sub && <small className="muted">{r.sub}</small>}
              {r.asset?.history?.length > 1 && <Spark hist={r.asset.history} />}
            </div>
            <Money v={r.value} className="strong" />
            {r.asset && <ChevronRight size={16} className="muted" />}
          </button>
        ))}
        {rows.length === 0 && <p className="muted small pad">Kosong.</p>}
      </div>
      {(kind === 'accounts' || kind === 'credit') && <p className="muted small center">Saldo dihitung otomatis dari tab Kartu.</p>}
    </div>
  );
}

function Spark({ hist }) {
  const v = hist.map((h) => h.value);
  const first = v[0], last = v[v.length - 1];
  const ch = first ? ((last - first) / first) * 100 : 0;
  return <small className={ch >= 0 ? 'pos' : 'neg'}>{ch >= 0 ? '↑' : '↓'} {pct(Math.abs(ch), 1)} sejak {fmtDate(hist[0].date)}</small>;
}

export function AssetEditor({ asset, kind = 'investment' }) {
  const { state, upsert, remove, s, setSettings } = useStore();
  const nav = useNav();
  const [f, setF] = useState(asset || { name: '', kind, value: 0, grams: 0, history: [] });
  const [gold, setGold] = useState(s.goldPrice);
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v?.target ? v.target.value : v }));
  const meta = kindsOf(state)[f.kind] || ASSET_KINDS.other;
  const save = () => {
    if (!f.name.trim()) return toast('Nama belum diisi');
    const auto = f.kind === 'crypto' && f.coin && f.qty && s.cryptoPrices?.[f.coin];
    const value = f.kind === 'gold' && f.grams ? f.grams * gold : auto ? f.qty * s.cryptoPrices[f.coin] : Number(f.value) || 0;
    if (f.kind === 'crypto' && f.coin && !s.cryptoPrices?.[f.coin]) refreshMarket({ ...s, coins: [...new Set([...(s.coins || []), f.coin])] }, setSettings).catch(() => {});
    const hist = [...(f.history || [])];
    const today = todayStr();
    if (!hist.length || hist[hist.length - 1].value !== value) {
      if (hist.length && hist[hist.length - 1].date === today) hist[hist.length - 1] = { date: today, value };
      else hist.push({ date: today, value });
    }
    if (f.kind === 'gold' && gold !== s.goldPrice) setSettings({ goldPrice: gold });
    upsert('assets', { ...f, id: f.id || uid(), name: f.name.trim(), history: hist.slice(-60), updatedAt: today });
    nav.close();
    toast('Tersimpan');
  };
  return (
    <div className="pad">
      <SheetHeader title={asset ? 'Ubah' : 'Tambah aset / utang'} />
      <div className="kind-grid">
        {Object.entries(kindsOf(state)).map(([k, m]) => (
          <button key={k} className={'kind' + (f.kind === k ? ' on' : '')} style={{ '--c': m.color }} onClick={() => set('kind')(k)}>
            <span>{m.icon}</span>
            {m.label}
          </button>
        ))}
      </div>
      <Field label="Nama">
        <input value={f.name} onChange={set('name')} placeholder={meta?.liability ? 'KPR, Pinjaman kantor…' : f.kind === 'gold' ? 'Emas Antam' : 'Reksa dana, Saham, Rumah…'} />
      </Field>
      {f.kind === 'crypto' && (
        <div className="grid2">
          <Field label="Koin" hint={f.coin && s.cryptoPrices?.[f.coin] ? `1 ${f.coin.toUpperCase()} = ${fmt(s.cryptoPrices[f.coin])}` : 'Harga otomatis tiap hari'}>
            <select value={f.coin || ''} onChange={(e) => { const c = e.target.value; setF((x) => ({ ...x, coin: c })); if (c && !s.cryptoPrices?.[c]) refreshMarket({ ...s, coins: [...new Set([...(s.coins || []), c])] }, setSettings).catch(() => {}); }}>
              <option value="">Manual</option>
              {COINS.map(([k, n]) => <option key={k} value={k}>{k.toUpperCase()} · {n}</option>)}
            </select>
          </Field>
          {f.coin ? (
            <Field label="Jumlah koin"><input inputMode="decimal" value={f.qty ?? ''} onChange={(e) => set('qty')(Number(e.target.value.replace(',', '.')) || 0)} placeholder="0,015" /></Field>
          ) : <span />}
        </div>
      )}
      {f.kind === 'crypto' && f.coin && f.qty > 0 && s.cryptoPrices?.[f.coin] && <p className="muted small">Nilai sekarang: {fmt(f.qty * s.cryptoPrices[f.coin])}</p>}
      {f.kind === 'crypto' && f.coin ? null : f.kind === 'gold' ? (
        <div className="grid2">
          <Field label="Berat (gram)"><input inputMode="decimal" value={f.grams || ''} onChange={(e) => set('grams')(Number(e.target.value.replace(',', '.')) || 0)} /></Field>
          <Field label="Harga per gram"><MoneyInput value={gold} onChange={setGold} /></Field>
        </div>
      ) : (
        <Field label={meta?.liability ? 'Sisa utang' : 'Nilai saat ini'} hint="Perbarui berkala untuk melihat pertumbuhannya">
          <MoneyInput value={f.value} onChange={set('value')} />
        </Field>
      )}
      {f.kind === 'gold' && f.grams > 0 && <p className="muted small">Nilai: {fmt(f.grams * gold)}</p>}
      <button className="btn primary wide big mt16" onClick={save}>Simpan</button>
      {asset && (
        <button className="btn ghost danger wide mt8" onClick={() => (() => { remove('assets', asset.id); nav.close(); toast('Aset dihapus'); })()}>
          <Trash2 size={16} /> Hapus
        </button>
      )}
    </div>
  );
}

// ---------- goals ----------
export const goalSaved = (g) => (g.contributions || []).reduce((a, c) => a + c.amount, 0);

function Goals() {
  const { state } = useStore();
  const nav = useNav();
  const total = state.goals.reduce((a, g) => a + goalSaved(g), 0);
  const target = state.goals.reduce((a, g) => a + g.target, 0);
  const info = useInfo();
  if (!state.goals.length)
    return <Empty icon="🎯" title="Belum ada target" body="Menabung untuk liburan, dana darurat, atau gadget baru? Buat target dan catat setiap setoran." action={<button className="btn primary" onClick={() => nav.sheet(() => <GoalEditor />, { tall: true })}>Buat target</button>} />;
  return (
    <>
      <button type="button" className="card hero tap" onClick={() => info('Semua target', <GoalsDetail goals={state.goals} saved={goalSaved} />)}>
        <div className="label">Terkumpul <Info size={13} aria-hidden="true" /></div>
        <div className="row between baseline">
          <Money v={total} className="big" animate />
          <span className="badge">{pct((total / (target || 1)) * 100)}</span>
        </div>
        <Progress value={total} max={target} />
        <small className="muted mt6 block">dari total target <Money v={target} /></small>
      </button>
      <div className="goal-grid">
        {state.goals.map((g) => {
          const saved = goalSaved(g);
          const done = saved >= g.target;
          return (
            <button key={g.id} className="goal" onClick={() => nav.page(() => <GoalDetail id={g.id} />)}>
              <Ring value={saved} max={g.target} size={64} stroke={6} color={g.color}>
                <span style={{ fontSize: 24 }}>{g.icon}</span>
              </Ring>
              <div className="strong mt8 ellipsis">{g.name}</div>
              <Money v={saved} className="small strong" compact />
              <small className="muted">{done ? 'Tercapai 🎉' : `dari ${fmt(g.target, { compact: true, hide: state.settings.hide })}`}</small>
            </button>
          );
        })}
      </div>
    </>
  );
}

function GoalDetail({ id }) {
  const { state, upsert } = useStore();
  const nav = useNav();
  const g = state.goals.find((x) => x.id === id);
  if (!g) return <div className="screen"><PageHeader title="Target dihapus" /></div>;
  const saved = goalSaved(g);
  const left = Math.max(0, g.target - saved);
  let perMonth = null;
  if (g.deadline && left > 0) {
    const months = Math.max(1, Math.ceil(diffDays(new Date(), parseD(g.deadline)) / 30.4));
    perMonth = left / months;
  }
  const contribs = [...(g.contributions || [])].sort((a, b) => (a.date < b.date ? 1 : -1));
  return (
    <div className="screen">
      <PageHeader title={g.name} sub={g.deadline ? `Target ${fmtDate(g.deadline, true)}` : null} right={<button className="icon-btn" onClick={() => nav.sheet(() => <GoalEditor goal={g} />, { tall: true })} aria-label="Ubah"><Pencil size={18} /></button>} />
      <div className="card goal-hero">
        <Ring value={saved} max={g.target} size={170} stroke={14} color={g.color}>
          <span style={{ fontSize: 40 }}>{g.icon}</span>
          <b>{pct((saved / g.target) * 100)}</b>
        </Ring>
        <Money v={saved} className="big mt12" animate />
        <small className="muted">dari <Money v={g.target} /></small>
        <div className="kv mt12 wide">
          <div><span>Kurang</span><Money v={left} /></div>
          {perMonth && <div><span>Perlu disisihkan</span><b><Money v={perMonth} /> <small className="muted">/ bulan</small></b></div>}
        </div>
        <div className="row gap8 mt12 wide">
          <button className="btn primary grow" onClick={() => nav.sheet(() => <TopUp goal={g} />)}>+ Setor</button>
          <button className="btn ghost grow" onClick={() => nav.sheet(() => <TopUp goal={g} withdraw />)}>Ambil</button>
        </div>
      </div>
      <div className="section-title">Riwayat setoran</div>
      <div className="card list">
        {contribs.map((c) => (
          <div key={c.id} className="cat-row">
            <div className="grow">
              <div className="strong">{c.amount >= 0 ? 'Setoran' : 'Penarikan'}</div>
              <small className="muted">{fmtDate(c.date, true)}{c.note ? ' · ' + c.note : ''}</small>
            </div>
            <Money v={c.amount} sign color />
            <button className="icon-btn sm ghost" aria-label="Hapus setoran" onClick={() => { upsert('goals', { id: g.id, contributions: g.contributions.filter((x) => x.id !== c.id) }); toast('Setoran dihapus'); }}>
              <Trash2 size={15} />
            </button>
          </div>
        ))}
        {!contribs.length && <p className="muted small pad">Belum ada setoran.</p>}
      </div>
    </div>
  );
}

function TopUp({ goal, withdraw }) {
  const { upsert } = useStore();
  const nav = useNav();
  const [v, setV] = useState(0);
  const [note, setNote] = useState('');
  return (
    <div className="pad">
      <SheetHeader title={`${withdraw ? 'Ambil dari' : 'Setor ke'} ${goal.name}`} />
      <Field label="Nominal"><MoneyInput value={v} onChange={setV} /></Field>
      <div className="chips mt8">
        {[50000, 100000, 250000, 500000, 1000000].map((x) => <button key={x} className="chip" onClick={() => setV(x)}>{fmt(x, { compact: true })}</button>)}
      </div>
      <Field label="Catatan"><input value={note} onChange={(e) => setNote(e.target.value)} placeholder="opsional" /></Field>
      <button
        className="btn primary wide big mt16"
        onClick={() => {
          if (!v) return toast('Nominal belum diisi');
          const before = goalSaved(goal), after = before + (withdraw ? -v : v);
          if (!upsert('goals', { id: goal.id, contributions: [...(goal.contributions || []), { id: uid(), date: todayStr(), amount: withdraw ? -v : v, note }] })) return;
          // the one celebration in the app: a goal crossing its target
          const reached = !withdraw && before < goal.target && after >= goal.target;
          if (reached) coins(document.activeElement, 7);
          nav.close();
          toast(withdraw ? 'Penarikan dicatat' : reached ? 'Target tercapai ✓' : 'Setoran dicatat ✓', reached ? goal.icon || '🎯' : undefined);
        }}
      >
        Simpan
      </button>
    </div>
  );
}

const GOAL_ICONS = ['🛟', '🗾', '💻', '🏠', '🚗', '💍', '🎓', '📱', '✈️', '🏍️', '👶', '🕋', '🎸', '📷', '🏖️', '💰'];

export function GoalEditor({ goal }) {
  const { state, upsert, dispatch } = useStore();
  const nav = useNav();
  const [f, setF] = useState(goal || { name: '', icon: '💰', target: 0, deadline: '', color: PALETTE[(state.goals.length * 2 + 3) % PALETTE.length], contributions: [] });
  const [initial, setInitial] = useState(0);
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v?.target ? v.target.value : v }));
  return (
    <div className="pad">
      <SheetHeader title={goal ? 'Ubah target' : 'Target baru'} />
      <div className="emoji-grid">
        {GOAL_ICONS.map((i) => <button key={i} className={'emoji' + (f.icon === i ? ' on' : '')} onClick={() => set('icon')(i)}>{i}</button>)}
      </div>
      <Field label="Nama target"><input value={f.name} onChange={set('name')} placeholder="Dana darurat, Liburan…" /></Field>
      <Field label="Jumlah target"><MoneyInput value={f.target} onChange={set('target')} /></Field>
      {!goal && <Field label="Sudah terkumpul"><MoneyInput value={initial} onChange={setInitial} /></Field>}
      <Field label="Tenggat (opsional)"><input type="date" value={f.deadline || ''} onChange={set('deadline')} /></Field>
      <div className="field-label mt8">Warna</div>
      <ColorPicker value={f.color} onChange={set('color')} colors={PALETTE} />
      <button
        className="btn primary wide big mt16"
        onClick={() => {
          if (!f.name.trim() || !f.target) return toast('Isi nama dan jumlah target');
          const item = { ...f, id: f.id || uid(), name: f.name.trim() };
          if (!goal && initial) item.contributions = [{ id: uid(), date: todayStr(), amount: initial, note: 'Saldo awal' }];
          upsert('goals', item);
          nav.close();
          toast('Tersimpan');
        }}
      >
        Simpan
      </button>
      {goal && (
        <button className="btn ghost danger wide mt8" onClick={() => (() => { dispatch({ type: 'remove', coll: 'goals', id: goal.id }); nav.close(); toast('Target dihapus'); })()}>
          <Trash2 size={16} /> Hapus target
        </button>
      )}
    </div>
  );
}
