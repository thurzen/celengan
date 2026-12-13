// "Scan mutasi": pick one or more screenshots of an account history, read every row,
// review them (tick, category, account), then record them all at once.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, RotateCcw, Sparkles, Images, CopyX } from 'lucide-react';
import { useStore } from './store.jsx';
import { useNav, SheetHeader, toast, Money } from './ui.jsx';
import { fmt, fmtDate, uid, todayStr } from './lib.js';
import { designById } from './designs.js';
import { shrink, scanModeOf, getAiKey } from './receipt.jsx';
import { parseStatementText, withCategory, guessAccount, isDuplicate } from './statement.js';

export function useStatementCapture() {
  const nav = useNav();
  const input = useRef(null);
  const open = () => input.current?.click();
  const onFiles = async (e) => {
    const files = [...(e.target.files || [])].slice(0, 8);
    e.target.value = '';
    if (!files.length) return;
    try {
      const images = await Promise.all(files.map((f) => shrink(f, 2000))); // statements have small text: keep more pixels
      nav.sheet(() => <StatementSheet images={images} again={open} />, { tall: true });
    } catch {
      toast('Gambar tidak bisa dibuka');
    }
  };
  const el = <input ref={input} type="file" accept="image/*" multiple hidden onChange={onFiles} />;
  return { open, input: el };
}

function StatementSheet({ images, again }) {
  const { state, upsert, cat } = useStore();
  const nav = useNav();
  const [mode, setMode] = useState(scanModeOf(state.settings));
  const [rows, setRows] = useState(null);
  const [err, setErr] = useState('');
  const [progress, setProgress] = useState('');
  const [accountId, setAccountId] = useState(null);
  const [picking, setPicking] = useState(null); // row index whose category is being chosen

  const run = async (useMode = mode) => {
    setErr(''); setRows(null); setMode(useMode);
    const all = [];
    let hint = '', aiAcc = '';
    try {
      for (let i = 0; i < images.length; i++) {
        const tag = images.length > 1 ? ` (${i + 1}/${images.length})` : '';
        if (useMode === 'ai') {
          setProgress('Claude sedang membaca mutasi' + tag + '…');
          const { readStatement } = await import('./receipt-ai.js');
          const r = await readStatement(state, images[i], getAiKey());
          hint ||= r.bank_hint; aiAcc ||= r.account_id;
          all.push(...r.items.map((x) => withCategory({ ...x, amount: Math.round(x.amount) }, state)));
        } else {
          let text;
          if (useMode === 'google') {
            setProgress('Google sedang membaca mutasi' + tag + '…');
            const { googleOcr } = await import('./sheets.jsx');
            text = await googleOcr(state, images[i]);
          } else {
            const { ocrText } = await import('./ocr.js');
            text = await ocrText(images[i], (m) => {
              if (m.status === 'recognizing text') setProgress('Membaca teks' + tag + '… ' + Math.round((m.progress || 0) * 100) + '%');
              else if (/loading/.test(m.status)) setProgress('Mengunduh pembaca teks (sekali saja)… ' + Math.round((m.progress || 0) * 100) + '%');
            });
          }
          const r = parseStatementText(text, state);
          hint ||= r.bank_hint;
          all.push(...r.items);
        }
      }
      // screenshots that overlap repeat rows: keep one
      const seen = new Set();
      const unique = all.filter((x) => { const k = x.date + '|' + x.amount + '|' + x.type + '|' + x.description.toLowerCase().slice(0, 14); if (seen.has(k)) return false; seen.add(k); return true; });
      const acc = guessAccount(state, hint, aiAcc);
      setAccountId(acc);
      setRows(unique.map((x) => ({ ...x, id: uid(), dup: isDuplicate(state, acc, x), on: !isDuplicate(state, acc, x) && x.date <= todayStr() })));
      navigator.vibrate?.([10, 40, 10]);
    } catch (e) {
      if (useMode === 'ai') { const { friendlyError } = await import('./receipt-ai.js'); setErr(friendlyError(e)); }
      else if (useMode === 'google') setErr('OCR Google gagal: ' + (e?.message || e));
      else setErr(navigator.onLine ? 'Pembaca teks gagal: ' + (e?.message || e) : 'Pertama kali perlu internet untuk mengunduh pembaca teks.');
    }
  };
  useEffect(() => { run(); }, []);

  // re-check duplicates when the account changes
  const changeAccount = (id) => {
    setAccountId(id);
    setRows((rs) => rs.map((r) => { const dup = isDuplicate(state, id, r); return { ...r, dup, on: dup ? false : r.on }; }));
  };
  const set = (i, patch) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const chosen = (rows || []).filter((r) => r.on);
  const totals = useMemo(() => chosen.reduce((t, r) => ((t[r.type] += r.amount), t), { income: 0, expense: 0 }), [rows]);
  const accounts = state.accounts.filter((a) => !a.archived);

  const save = () => {
    const now = Date.now();
    chosen.forEach((r, k) => upsert('txns', { id: uid(), type: r.type, amount: r.amount, accountId, categoryId: r.category_id, note: r.description, date: r.date, createdAt: now + k, auto: 'statement' }));
    localStorage.setItem('celengan.lastAcc', accountId);
    nav.close();
    toast(`${chosen.length} transaksi tercatat`);
  };

  return (
    <div className="pad statement">
      <SheetHeader title="Scan mutasi" />
      {!rows && !err && (
        <>
          <div className="st-thumbs">{images.map((src, i) => <div key={i} className="rc-photo scanning"><img src={src} alt={'Screenshot ' + (i + 1)} /><div className="rc-beam" /></div>)}</div>
          <p className="center muted small row gap8" style={{ justifyContent: 'center' }}><Sparkles size={15} className="accent-text" aria-hidden="true" /> {progress || 'Menyiapkan…'}</p>
        </>
      )}
      {err && (
        <>
          <p className="bad-text small center">{err}</p>
          <div className="row gap8">
            <button className="btn ghost grow" onClick={() => run()}><RotateCcw size={16} /> Coba lagi</button>
            <button className="btn primary grow" onClick={() => { nav.close(); setTimeout(again, 400); }}><Images size={16} /> Pilih ulang</button>
          </div>
        </>
      )}
      {rows && rows.length === 0 && (
        <>
          <p className="warn-text small center">Tidak ada transaksi yang terbaca. Pastikan screenshot berisi daftar mutasi dengan nominal terlihat jelas.</p>
          {mode !== 'ai' && getAiKey() && <button className="btn ghost wide" onClick={() => run('ai')}><Sparkles size={16} /> Baca dengan AI</button>}
        </>
      )}
      {rows && rows.length > 0 && (
        <>
          <div className="add-label">Mutasi dari rekening</div>
          <div className="acc-pick">
            {accounts.map((a) => (
              <button key={a.id} className={'acc-chip' + (a.id === accountId ? ' on' : '')} onClick={() => changeAccount(a.id)}>
                <span className="acc-dot" style={{ background: a.photo ? '#888' : designById(a.design).bg }} />{a.name}
              </button>
            ))}
          </div>
          <div className="row between mt8">
            <small className="muted">{rows.length} baris terbaca · {chosen.length} dipilih{rows.some((r) => r.dup) ? ` · ${rows.filter((r) => r.dup).length} sudah tercatat` : ''}</small>
            <button className="link" onClick={() => setRows((rs) => { const all = rs.every((r) => r.on || r.dup); return rs.map((r) => ({ ...r, on: r.dup ? r.on : !all })); })}>{rows.every((r) => r.on || r.dup) ? 'Hapus pilihan' : 'Pilih semua'}</button>
          </div>
          <div className="st-list" role="list">
            {rows.map((r, i) => {
              const c = cat(r.category_id);
              return (
                <div key={r.id} className={'st-row' + (r.on ? ' on' : '') + (r.dup ? ' dup' : '')} role="listitem">
                  <button className="st-check" onClick={() => set(i, { on: !r.on })} aria-pressed={r.on} aria-label={(r.on ? 'Batal pilih ' : 'Pilih ') + r.description}>
                    {r.on && <Check size={15} strokeWidth={3} aria-hidden="true" />}
                  </button>
                  <div className="grow st-main">
                    <input className="st-desc" value={r.description} onChange={(e) => set(i, { description: e.target.value })} aria-label="Keterangan" />
                    <div className="st-meta">
                      <small className="muted">{fmtDate(r.date)}</small>
                      <button className="st-cat" onClick={() => setPicking(picking === i ? null : i)} style={{ background: (c?.color || '#888') + '26' }}>{c?.icon} {c?.name || 'Kategori'}</button>
                      {r.dup && <small className="st-dup"><CopyX size={12} aria-hidden="true" /> sudah tercatat</small>}
                    </div>
                    {picking === i && (
                      <div className="st-cats">
                        {state.categories.filter((x) => x.type === r.type).map((x) => (
                          <button key={x.id} className={'cat-pill' + (x.id === r.category_id ? ' on' : '')} onClick={() => { set(i, { category_id: x.id }); setPicking(null); }}>{x.icon} {x.name}</button>
                        ))}
                      </div>
                    )}
                  </div>
                  <button className={'st-amt ' + (r.type === 'income' ? 'pos' : '')} onClick={() => set(i, withCategory({ ...r, type: r.type === 'income' ? 'expense' : 'income', category_id: null }, state))} aria-label={`${r.type === 'income' ? 'Masuk' : 'Keluar'} ${fmt(r.amount)}, ketuk untuk membalik`}>
                    {r.type === 'income' ? '+' : '−'}{fmt(r.amount, { hide: false })}
                  </button>
                </div>
              );
            })}
          </div>
          <div className="st-sum">
            {totals.income > 0 && <span className="pos">Masuk <Money v={totals.income} /></span>}
            {totals.expense > 0 && <span>Keluar <Money v={totals.expense} /></span>}
          </div>
          {mode !== 'ai' && <small className="muted block mt6">{mode === 'google' ? 'Dibaca gratis oleh Google OCR.' : 'Dibaca gratis di HP.'} Periksa nominal dan arah (masuk/keluar) sebelum simpan.{getAiKey() ? ' ' : ''}{getAiKey() && <button className="link" onClick={() => run('ai')}>Baca dengan AI</button>}</small>}
          <button className="btn primary wide big mt12" onClick={save} disabled={!chosen.length || !accountId}><Check size={18} /> Simpan {chosen.length} transaksi</button>
        </>
      )}
    </div>
  );
}

// screenshots shared from another app
export async function statementFromFiles(nav, files) {
  try {
    const images = await Promise.all(files.slice(0, 8).map((f) => shrink(f, 2000)));
    nav.sheet(() => <StatementSheet images={images} again={() => {}} />, { tall: true });
  } catch {
    toast('Gambar tidak bisa dibuka');
  }
}
