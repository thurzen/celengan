import { useState } from 'react';
import { Plus, Pencil, Trash2, RefreshCw, Check } from 'lucide-react';
import { useStore } from './store.jsx';
import { useNav, SheetHeader, Field, MoneyInput, ColorPicker, toast } from './ui.jsx';
import { uid, todayStr, fmt } from './lib.js';
import { refreshMarket } from './market.js';
import { AddTxn } from './screens/Txn.jsx';
import { QuickSplit, SplitHome } from './screens/Split.jsx';
import { billsForMonth, BillEditor } from './screens/Bills.jsx';

export const WIDGET_TYPES = [
  { id: 'quick_expense', label: 'Catat Pengeluaran', emoji: '💸', color: '#FF7A59', desc: '1 ketuk langsung catat jajan atau buka form cepat' },
  { id: 'split_bill', label: 'Split Bill', emoji: '🧾', color: '#6366F1', desc: 'Kalkulator patungan atau daftar tagihan bareng' },
  { id: 'gold_price', label: 'Cek Harga Emas', emoji: '🪙', color: '#F59E0B', desc: 'Harga emas/gram live + hitung cepat 1g, 5g, 10g' },
  { id: 'bill_reminder', label: 'Pengingat Tagihan', emoji: '⏰', color: '#10B981', desc: 'Pantau tagihan terdekat & tambah pengingat cepat' },
];

const WIDGET_EMOJIS = ['☕', '🍜', '🛵', '🛒', '💸', '🧾', '🍕', '🪙', '⏰', '💡', '📱', '🎮', '🎬', '✨'];
const WIDGET_COLORS = ['#FF7A59', '#F59E0B', '#10B981', '#0EA5E9', '#6366F1', '#EC4899'];

function makePreset(type) {
  const t = WIDGET_TYPES.find((x) => x.id === type) || WIDGET_TYPES[0];
  if (type === 'quick_expense') {
    return { id: uid(), type, title: 'Kopi / Jajan', emoji: '☕', color: t.color, amount: 0, categoryId: 'makan', accountId: '' };
  }
  if (type === 'split_bill') {
    return { id: uid(), type, title: 'Split Bill', emoji: '🧾', color: t.color, openMode: 'quick' };
  }
  if (type === 'gold_price') {
    return { id: uid(), type, title: 'Harga Emas', emoji: '🪙', color: t.color };
  }
  return { id: uid(), type: 'bill_reminder', title: 'Pengingat Tagihan', emoji: '⏰', color: t.color };
}

function GoldWidgetBody({ w }) {
  const { s, setSettings } = useStore();
  const [grams, setGrams] = useState(1);
  const [busy, setBusy] = useState(false);
  const price = s.goldPrice || s.goldSpot || 0;

  const reload = async (e) => {
    e.stopPropagation();
    if (busy) return;
    if (!navigator.onLine) return toast('Sedang offline');
    setBusy(true);
    try {
      await refreshMarket(s, setSettings);
      toast('Harga emas diperbarui ✓');
    } catch {
      toast('Gagal memuat harga emas');
    }
    setBusy(false);
  };

  return (
    <>
      <div className="row between gap8">
        <span className="hw-val">{price ? fmt(price * grams, s.currency) : 'Belum ada data'}</span>
        <button type="button" className="hw-mini-btn" onClick={reload} aria-label="Perbarui harga emas">
          <RefreshCw size={13} className={busy ? 'spin' : ''} />
        </button>
      </div>
      <div className="hw-pills" onClick={(e) => e.stopPropagation()}>
        {[1, 5, 10].map((g) => (
          <button
            key={g}
            type="button"
            className={'hw-pill' + (grams === g ? ' on' : '')}
            onClick={() => setGrams(g)}
          >
            {g}g
          </button>
        ))}
        <span className="hw-meta">{s.goldAt ? `Update ${s.goldAt}` : 'Ketuk ↻'}</span>
      </div>
    </>
  );
}

export function HomeWidgets({ go }) {
  const { state, s, dispatch, setSettings } = useStore();
  const nav = useNav();
  const [editing, setEditing] = useState(false);
  const widgets = s.homeWidgets || [];
  const accounts = state.accounts.filter((a) => !a.archived);

  const now = new Date();
  const upcomingBills = [
    ...billsForMonth(state, now),
    ...billsForMonth(state, new Date(now.getFullYear(), now.getMonth() + 1, 1)),
  ].filter((x) => !x.paid && x.days >= -31);

  const saveWidgets = (next) => setSettings({ homeWidgets: next });

  const addQuickPreset = (type) => {
    const item = makePreset(type);
    saveWidgets([...widgets, item]);
    toast(`${item.emoji} Widget ${item.title} ditambahkan`);
  };

  const openCreator = (existing = null) => {
    nav.sheet(() => (
      <WidgetCreatorSheet
        existing={existing}
        onSave={(item) => {
          const exists = widgets.some((x) => x.id === item.id);
          saveWidgets(exists ? widgets.map((x) => (x.id === item.id ? item : x)) : [...widgets, item]);
        }}
        onDelete={existing ? () => saveWidgets(widgets.filter((x) => x.id !== existing.id)) : null}
      />
    ), { tall: true });
  };

  const handleTap = (w) => {
    if (editing) return openCreator(w);
    if (w.type === 'quick_expense') {
      const targetAcc = accounts.find((a) => a.id === w.accountId)?.id || accounts[0]?.id;
      if (w.amount > 0 && targetAcc) {
        dispatch({
          type: 'upsert',
          coll: 'txns',
          item: {
            type: 'expense',
            amount: w.amount,
            accountId: targetAcc,
            categoryId: w.categoryId || 'makan',
            note: w.title,
            date: todayStr(),
            createdAt: Date.now(),
          },
        });
        toast(`${w.emoji} ${w.title} dicatat (${fmt(w.amount, s.currency)}) ✓`);
      } else {
        nav.sheet(() => (
          <AddTxn
            initial={{
              type: 'expense',
              categoryId: w.categoryId || 'makan',
              note: w.title,
              amount: w.amount || undefined,
              accountId: targetAcc,
            }}
          />
        ), { tall: true });
      }
      return;
    }
    if (w.type === 'split_bill') {
      if (w.openMode === 'list') nav.page(() => <SplitHome />);
      else nav.sheet(() => <QuickSplit />, { tall: true });
      return;
    }
    if (w.type === 'gold_price') {
      if (!navigator.onLine) return toast('Sedang offline');
      refreshMarket(s, setSettings)
        .then(() => toast('Harga emas terbaru dimuat ✓'))
        .catch(() => toast('Gagal memuat harga emas'));
      return;
    }
    if (w.type === 'bill_reminder') {
      if (w.openMode === 'new') nav.sheet(() => <BillEditor />, { tall: true });
      else go('bills');
    }
  };

  return (
    <section className="hw-wrap">
      <div className="section-title row between">
        <span>Widget Saya</span>
        <div className="row gap8">
          {widgets.length > 0 && (
            <button type="button" className="link" onClick={() => setEditing((v) => !v)}>
              {editing ? 'Selesai' : 'Atur'}
            </button>
          )}
          <button type="button" className="link row gap4" onClick={() => openCreator(null)}>
            <Plus size={14} /> Buat
          </button>
        </div>
      </div>

      {widgets.length === 0 ? (
        <div className="card pad hw-empty">
          <div className="row between gap8">
            <div>
              <div className="strong">✨ Tambah widget lucu di Beranda</div>
              <small className="muted">Sekali ketuk untuk catat jajan, split bill, harga emas, atau tagihan.</small>
            </div>
            <button type="button" className="btn sm primary" onClick={() => openCreator(null)}>
              <Plus size={14} /> Custom
            </button>
          </div>
          <div className="hw-preset-row">
            {WIDGET_TYPES.map((t) => (
              <button key={t.id} type="button" className="chip sm" onClick={() => addQuickPreset(t.id)}>
                {t.emoji} + {t.label}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="hw-grid">
          {widgets.map((w) => {
            const tint = w.color || '#FF7A59';
            const nearest = upcomingBills[0];
            return (
              <div
                key={w.id}
                role="button"
                tabIndex={0}
                className={'card hw-card' + (w.type === 'gold_price' ? ' wide' : '') + (editing ? ' editing' : '')}
                style={{ '--wc': tint }}
                onClick={() => handleTap(w)}
                onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && handleTap(w)}
              >
                <div className="row between gap8">
                  <span className="hw-ico">{w.emoji || '✨'}</span>
                  {editing ? (
                    <div className="row gap4" onClick={(e) => e.stopPropagation()}>
                      <button type="button" className="hw-mini-btn" onClick={() => openCreator(w)} aria-label="Edit widget">
                        <Pencil size={13} />
                      </button>
                      <button
                        type="button"
                        className="hw-mini-btn danger"
                        onClick={() => {
                          saveWidgets(widgets.filter((x) => x.id !== w.id));
                          toast('Widget dihapus');
                        }}
                        aria-label="Hapus widget"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  ) : (
                    <span className="hw-badge">
                      {w.type === 'quick_expense' && (w.amount > 0 ? '1-tap' : 'Form')}
                      {w.type === 'split_bill' && `${(state.splits || []).length} aktif`}
                      {w.type === 'gold_price' && 'Live'}
                      {w.type === 'bill_reminder' && `${upcomingBills.length} tagihan`}
                    </span>
                  )}
                </div>

                <div className="hw-title ellipsis">{w.title}</div>

                {w.type === 'quick_expense' && (
                  <small className="muted">
                    {w.amount > 0 ? fmt(w.amount, s.currency) : 'Ketuk untuk catat cepat'}
                  </small>
                )}

                {w.type === 'split_bill' && (
                  <small className="muted">
                    {w.openMode === 'list' ? 'Buka daftar patungan' : 'Hitung patungan cepat'}
                  </small>
                )}

                {w.type === 'gold_price' && <GoldWidgetBody w={w} />}

                {w.type === 'bill_reminder' && (
                  <small className="muted ellipsis">
                    {nearest
                      ? `${nearest.b.name} · ${nearest.days <= 0 ? 'Jatuh tempo!' : `${nearest.days} hari lagi`}`
                      : 'Semua tagihan aman ✓'}
                  </small>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

function WidgetCreatorSheet({ existing, onSave, onDelete }) {
  const { state } = useStore();
  const nav = useNav();
  const [type, setType] = useState(existing?.type || 'quick_expense');
  const [title, setTitle] = useState(existing?.title || 'Kopi / Jajan');
  const [emoji, setEmoji] = useState(existing?.emoji || '☕');
  const [color, setColor] = useState(existing?.color || '#FF7A59');
  const [amount, setAmount] = useState(existing?.amount || 0);
  const [categoryId, setCategoryId] = useState(existing?.categoryId || 'makan');
  const [accountId, setAccountId] = useState(existing?.accountId || '');
  const [openMode, setOpenMode] = useState(existing?.openMode || 'quick');

  const expenseCats = state.categories.filter((c) => c.type === 'expense');
  const accounts = state.accounts.filter((a) => !a.archived);

  const pickType = (nextType) => {
    setType(nextType);
    if (!existing) {
      const def = makePreset(nextType);
      setTitle(def.title);
      setEmoji(def.emoji);
      setColor(def.color);
    }
  };

  const submit = (e) => {
    e.preventDefault();
    const cleanTitle = title.trim() || WIDGET_TYPES.find((x) => x.id === type)?.label || 'Widget';
    onSave({
      id: existing?.id || uid(),
      type,
      title: cleanTitle,
      emoji: emoji.trim() || '✨',
      color,
      ...(type === 'quick_expense' ? { amount: Number(amount) || 0, categoryId, accountId } : {}),
      ...(type === 'split_bill' || type === 'bill_reminder' ? { openMode } : {}),
    });
    toast(existing ? 'Widget diperbarui ✓' : `${emoji || '✨'} Widget dibuat!`);
    nav.close();
  };

  return (
    <form className="pad" onSubmit={submit}>
      <SheetHeader title={existing ? 'Edit Widget' : 'Buat Widget Baru'} />

      <Field label="Jenis widget">
        <div className="hw-type-grid">
          {WIDGET_TYPES.map((t) => (
            <button
              key={t.id}
              type="button"
              className={'hw-type-opt' + (type === t.id ? ' on' : '')}
              onClick={() => pickType(t.id)}
            >
              <span className="hw-type-ico">{t.emoji}</span>
              <div className="strong small">{t.label}</div>
            </button>
          ))}
        </div>
      </Field>

      <Field label="Judul widget">
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Misal: Kopi Pagi, Patungan, Emas" maxLength={28} />
      </Field>

      <Field label="Ikon lucu">
        <div className="hw-emoji-row">
          {WIDGET_EMOJIS.map((em) => (
            <button
              key={em}
              type="button"
              className={'hw-emoji-btn' + (emoji === em ? ' on' : '')}
              onClick={() => setEmoji(em)}
            >
              {em}
            </button>
          ))}
          <input
            className="hw-emoji-input"
            value={emoji}
            onChange={(e) => setEmoji(e.target.value)}
            maxLength={4}
            aria-label="Emoji kustom"
          />
        </div>
      </Field>

      <Field label="Warna aksen">
        <ColorPicker value={color} onChange={setColor} colors={WIDGET_COLORS} />
      </Field>

      {type === 'quick_expense' && (
        <>
          <Field label="Nominal otomatis (opsional)" hint="Isi 0 kalau mau buka form catat transaksi saat diketuk">
            <MoneyInput value={amount} onChange={setAmount} />
          </Field>
          <Field label="Kategori">
            <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
              {expenseCats.map((c) => (
                <option key={c.id} value={c.id}>{c.icon} {c.name}</option>
              ))}
            </select>
          </Field>
          {accounts.length > 0 && (
            <Field label="Rekening / dompet">
              <select value={accountId} onChange={(e) => setAccountId(e.target.value)}>
                <option value="">Otomatis (rekening utama)</option>
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>{a.name}</option>
                ))}
              </select>
            </Field>
          )}
        </>
      )}

      {type === 'split_bill' && (
        <Field label="Saat widget diketuk">
          <div className="chips">
            <button type="button" className={'chip' + (openMode === 'quick' ? ' on' : '')} onClick={() => setOpenMode('quick')}>
              Kalkulator cepat
            </button>
            <button type="button" className={'chip' + (openMode === 'list' ? ' on' : '')} onClick={() => setOpenMode('list')}>
              Daftar split bill
            </button>
          </div>
        </Field>
      )}

      {type === 'bill_reminder' && (
        <Field label="Saat widget diketuk">
          <div className="chips">
            <button type="button" className={'chip' + (openMode === 'quick' ? ' on' : '')} onClick={() => setOpenMode('quick')}>
              Buka daftar tagihan
            </button>
            <button type="button" className={'chip' + (openMode === 'new' ? ' on' : '')} onClick={() => setOpenMode('new')}>
              Tambah tagihan baru
            </button>
          </div>
        </Field>
      )}

      <div className="row gap8 mt12">
        {onDelete && (
          <button
            type="button"
            className="btn danger"
            onClick={() => {
              onDelete();
              toast('Widget dihapus');
              nav.close();
            }}
          >
            <Trash2 size={16} /> Hapus
          </button>
        )}
        <button type="submit" className="btn primary grow">
          <Check size={16} /> {existing ? 'Simpan' : 'Pasang Widget'}
        </button>
      </div>
    </form>
  );
}
