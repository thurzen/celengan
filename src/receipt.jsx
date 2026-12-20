// Receipt scanning: photo → Claude (vision + structured output) → a ready-to-save transaction.
// The user's own Anthropic API key is kept on this phone only (not in backups or exports).
import { useEffect, useRef, useState } from 'react';
import { Camera, Images, Sparkles, KeyRound, Check, Pencil, RotateCcw, ExternalLink, Users, Fuel } from 'lucide-react';
import { useStore } from './store.jsx';
import { ScanFlow, Reading, WhenGone } from './scanner.jsx';
import { useNav, SheetHeader, Field, toast, CatIcon, PageHeader } from './ui.jsx';
import { fmt, todayStr, uid } from './lib.js';
import { designById } from './designs.js';
import { safeSet, safeGet } from './persist.js';

const KEY = 'celengan.aiKey';
export const getAiKey = () => localStorage.getItem(KEY) || '';
const setAiKey = (k) => (k ? safeSet(KEY, k) : localStorage.removeItem(KEY));
const ai = () => import('./receipt-ai.js');

// scale so the longer side is at most `max` px, re-encode as JPEG
export function shrink(file, max) {
  return new Promise((res, rej) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * k);
      c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      res(c.toDataURL('image/jpeg', 0.85));
    };
    img.onerror = rej;
    img.src = url;
  });
}

// ---------- capture ----------
// A hidden file input opened by the dock's camera button (camera on phones, file picker elsewhere)
export const scanModeOf = (s) => (s.scanMode === 'ai' && getAiKey() ? 'ai' : s.scanMode === 'google' && s.sheets?.sheetUrl ? 'google' : 'ocr');

export function useReceiptCapture() {
  const nav = useNav();
  const { s } = useStore();
  const input = useRef(null);
  const open = (gallery = false) => {
    if (s.scanMode === 'ai' && !getAiKey()) {
      nav.sheet(() => <AiSetup onDone={() => setTimeout(() => open(gallery), 450)} />, { tall: true });
      return;
    }
    if (gallery) input.current?.click(); else nav.page(() => <ReceiptScan />);
  };
  const onFile = (e) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    nav.page(() => <ReceiptScan file={f} />);
  };
  const el = <input ref={input} type="file" accept="image/*" hidden onChange={onFile} />;
  return { open, input: el };
}

const FUEL_OK = (r) => !!(r.fuel && r.fuel.liters && r.fuel.total && r.fuel.checked !== false);

// camera (or a picked photo) → result sheet over the frozen picture. Closing the sheet brings the camera back.
export function ReceiptScan({ file }) {
  const { state } = useStore();
  const nav = useNav();
  useEffect(() => { if (scanModeOf(state.settings) === 'ocr') import('./ocr.js').then((m) => m.warm()); }, []);
  const read = async (img, say) => (await import('./screens/Split.jsx')).readReceiptFile(img, state, say);
  const onDone = async (r, url, { again }) => {
    const done = () => nav.back(2);
    if (FUEL_OK(r)) {
      const { FuelEditor } = await import('./screens/Fuel.jsx'); // a gas station receipt belongs in the fuel log
      nav.sheet(() => <WhenGone fn={again}><FuelEditor scanned={{ out: r, url }} done={done} /></WhenGone>, { tall: true });
    } else nav.sheet(() => <WhenGone fn={again}><ReceiptSheet image={url} first={r} done={done} retake={() => {}} /></WhenGone>, { tall: true });
  };
  return <ScanFlow file={file} read={read} good={(r) => r.is_receipt !== false && r.total > 0} badHint="Ini belum terbaca sebagai struk. Coba lebih dekat, lurus, dan terang." onDone={onDone} />;
}

// ---------- result sheet ----------
function ReceiptSheet({ image, retake, first, done }) {
  const store = useStore();
  const { state, upsert, cat, acc } = store;
  const nav = useNav();
  const [r, setR] = useState(null);
  const [err, setErr] = useState('');
  const [mode, setMode] = useState(scanModeOf(state.settings));
  const [progress, setProgress] = useState('');
  const [accountId, setAccountId] = useState(null);
  const [categoryId, setCategoryId] = useState(null);
  const apply = (out) => {
    setR(out);
    setCategoryId(out.category_id);
    const guess = state.accounts.find((a) => a.id === out.account_id);
    setAccountId(guess?.id || safeGet('celengan.lastAcc') || state.accounts[0]?.id);
  };
  const run = async (useMode = mode) => {
    setErr(''); setR(null); setMode(useMode); setProgress('');
    try {
      let out;
      if (useMode === 'ai') {
        const { readReceipt } = await ai();
        out = await readReceipt(state, image, getAiKey());
      } else if (useMode === 'google') {
        setProgress('Google sedang membaca struk…');
        const [{ googleOcr }, { parseReceiptText }] = await Promise.all([import('./sheets.jsx'), import('./ocr.js')]);
        out = parseReceiptText(await googleOcr(state, image), state);
      } else {
        const { ocrReceipt } = await import('./ocr.js');
        out = await ocrReceipt(state, image, (m) => {
          if (m.status === 'loading language traineddata' || m.status === 'loading tesseract core') setProgress('Mengunduh pembaca teks (sekali saja)… ' + Math.round((m.progress || 0) * 100) + '%');
          else if (m.status === 'recognizing text') setProgress('Membaca teks… ' + Math.round((m.progress || 0) * 100) + '%');
        });
      }
      // a gas station receipt goes straight to the fuel log: everything is filled, only the odometer is left
      if (FUEL_OK(out)) {
        const { FuelEditor } = await import('./screens/Fuel.jsx');
        const known = state.accounts.some((a) => a.id === out.account_id);
        const seed = { ...out.fuel, date: /^\d{4}-\d{2}-\d{2}$/.test(out.date) && out.date <= todayStr() ? out.date : todayStr(), accountId: known ? out.account_id : undefined };
        nav.close();
        setTimeout(() => nav.sheet(() => <FuelEditor seed={seed} />, { tall: true }), 380);
        toast('Struk bensin terbaca');
        return;
      }
      apply(out);
      navigator.vibrate?.([10, 40, 10]);
    } catch (e) {
      if (useMode === 'ai') {
        const { friendlyError } = await ai();
        setErr(friendlyError(e));
      } else if (useMode === 'google') setErr('OCR Google gagal: ' + (e?.message || e));
      else setErr(navigator.onLine ? 'Pembaca teks gagal: ' + (e?.message || e) : 'Pertama kali perlu internet untuk mengunduh pembaca teks.');
    }
  };
  useEffect(() => { if (first) apply(first); else run(); }, []);
  const accounts = state.accounts.filter((a) => !a.archived);
  const cats = state.categories.filter((c) => c.type === 'expense');
  const txn = () => ({
    id: uid(),
    type: 'expense',
    amount: Math.round(r.total),
    accountId,
    categoryId,
    note: r.merchant || r.note,
    date: /^\d{4}-\d{2}-\d{2}$/.test(r.date) && r.date <= todayStr() ? r.date : todayStr(),
    items: r.items.slice(0, 30),
    createdAt: Date.now(),
    auto: 'receipt',
  });
  const save = () => {
    upsert('txns', txn());
    safeSet('celengan.lastAcc', accountId);
    (done || nav.close)();
    toast('Tercatat ' + fmt(r.total));
  };
  // what the reader is not sure about, so only those get a second look
  const doubt = (() => {
    if (!r || !r.is_receipt) return {};
    const sum = (r.items || []).reduce((a, i) => a + (Number(i.price) || 0), 0);
    const off = sum > 0 && r.total > 0 && Math.abs(sum - r.total) / r.total > 0.15 && sum < r.total * 3;
    return {
      total: !r.total || r.sure === false || (r.sure !== true && off),
      date: !r.date || (mode !== 'ai' && r.raw && r.date === todayStr() && !/\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}/.test(r.raw)),
      merchant: !r.merchant,
      account: !state.accounts.some((a) => a.id === r.account_id),
    };
  })();
  const doubts = [doubt.total && 'total', doubt.date && 'tanggal', doubt.merchant && 'nama toko', doubt.account && 'akun pembayaran'].filter(Boolean);
  return (
    <div className="pad receipt">
      <SheetHeader title="Scan struk" />
      {!r && !err ? <Reading src={image} label={mode === 'ai' ? 'Claude sedang membaca struk…' : progress || 'Membaca struk…'} /> : !first && <div className="rc-photo"><img src={image} alt="Struk" /></div>}
      {err && (
        <>
          <p className="bad-text small center">{err}</p>
          <div className="row gap8">
            <button className="btn ghost grow" onClick={run}><RotateCcw size={16} /> Coba lagi</button>
            <button className="btn primary grow" onClick={() => { nav.close(); setTimeout(retake, 400); }}><Camera size={16} /> Foto ulang</button>
          </div>
        </>
      )}
      {r && !r.is_receipt && (
        <>
          <p className="warn-text small center">Ini sepertinya bukan struk. Foto ulang dengan struk terlihat jelas.</p>
          <button className="btn primary wide" onClick={() => { nav.close(); setTimeout(retake, 400); }}><Camera size={16} /> Foto ulang</button>
        </>
      )}
      {r && mode !== 'ai' && (
        <div className="row between ocr-note">
          <small className="muted">{mode === 'google' ? 'Dibaca gratis oleh Google OCR.' : 'Dibaca gratis di HP (Standar).'} Periksa lagi sebelum simpan.</small>
          {getAiKey() && <button className="link" onClick={() => run('ai')}>Baca dengan AI</button>}
        </div>
      )}
      {r && r.is_receipt && (
        <>
          {doubts.length > 0 && <div className="rc-doubt">Cek lagi: <b>{doubts.join(', ')}</b></div>}
          <div className="card rc-sum">
            <div className="row between baseline">
              <div className="grow">
                <div className={'strong ellipsis' + (doubt.merchant ? ' doubt' : '')}>{r.merchant || 'Tanpa nama'}</div>
                <small className={'muted' + (doubt.date ? ' doubt' : '')}>{r.date || 'Tanggal tidak tertulis'}{doubt.date && r.date ? ' (hari ini)' : ''}{r.currency && r.currency !== state.settings.currency ? ' · ' + r.currency : ''}</small>
              </div>
              <b className={'mid' + (doubt.total ? ' doubt' : '')}>{fmt(r.total, { cur: r.currency in { IDR: 1, USD: 1, SGD: 1, MYR: 1, EUR: 1, JPY: 1, SAR: 1, AUD: 1 } ? r.currency : state.settings.currency })}</b>
            </div>
            {r.items.length > 0 && (
              <div className="rc-items">
                {r.items.slice(0, 12).map((it, i) => (
                  <div key={i} className="row between"><small className="ellipsis grow">{it.qty > 1 ? it.qty + '× ' : ''}{it.name}</small><small className="muted">{fmt(it.price)}</small></div>
                ))}
                {r.items.length > 12 && <small className="muted">+{r.items.length - 12} item lagi</small>}
              </div>
            )}
          </div>
          <div className="add-label">Kategori</div>
          <div className="cat-scroll">
            {cats.map((c) => (
              <button key={c.id} className={'cat-pill' + (categoryId === c.id ? ' on' : '')} onClick={() => setCategoryId(c.id)} style={categoryId === c.id ? { borderColor: c.color, background: c.color + '22' } : null}>
                <span>{c.icon}</span>{c.name}
              </button>
            ))}
          </div>
          <div className="add-label">Dibayar pakai {r.card_hint ? <span className="muted">· struk: {r.card_hint}</span> : null}</div>
          <div className="acc-pick">
            {accounts.map((a) => (
              <button key={a.id} className={'acc-chip' + (a.id === accountId ? ' on' : '')} onClick={() => setAccountId(a.id)}>
                <span className="acc-dot" style={{ background: designById(a.design).bg }} />{a.name}
              </button>
            ))}
          </div>
          <div className="row gap8 mt8">
            <button className="btn ghost grow" onClick={async () => {
              const t = txn();
              (done || nav.close)();
              const { AddTxn } = await import('./screens/Txn.jsx');
              setTimeout(() => nav.sheet(() => <AddTxn initial={{ ...t, id: undefined }} />, { tall: true }), 420);
            }}><Pencil size={16} /> Ubah</button>
            <button className="btn primary grow big" onClick={save} disabled={!accountId || !r.total}><Check size={18} /> Simpan</button>
          </div>
          {r.fuel && (
            <button className="btn ghost wide mt8" onClick={async () => {
              const { FuelEditor } = await import('./screens/Fuel.jsx');
              const seed = { ...r.fuel, date: txn().date, accountId };
              nav.close();
              setTimeout(() => nav.sheet(() => <FuelEditor seed={seed} />, { tall: true }), 380);
            }}><Fuel size={16} /> Masukkan ke catatan bensin</button>
          )}
          {r.items.length > 0 && !r.fuel && (
            <button className="btn ghost wide mt8" onClick={async () => {
              const { SplitEditor, splitFromReceipt } = await import('./screens/Split.jsx');
              const seed = splitFromReceipt(r);
              (done || nav.close)();
              setTimeout(() => nav.page(() => <SplitEditor seed={seed} />), 380);
            }}><Users size={16} /> Split bill struk ini</button>
          )}
        </>
      )}
    </div>
  );
}

// ---------- AI settings ----------
export function AiSetup({ onDone }) {
  const nav = useNav();
  const [k, setK] = useState(getAiKey());
  const [busy, setBusy] = useState(false);
  const save = async () => {
    const key = k.trim();
    if (!key) { setAiKey(''); toast('AI dimatikan'); nav.close(); return; }
    if (!key.startsWith('sk-ant-')) return toast('API key Claude diawali "sk-ant-"');
    setBusy(true);
    try {
      // cheap check that the key works: look up the model
      const { checkKey } = await ai();
      await checkKey(key);
      setAiKey(key);
      toast('AI siap ✓');
      nav.close();
      onDone?.();
    } catch (e) {
      const { friendlyError } = await ai();
      toast(friendlyError(e));
    }
    setBusy(false);
  };
  return (
    <div className="pad">
      <SheetHeader title="Aktifkan scan struk AI" />
      <div className="card ai-hero">
        <Sparkles size={26} className="accent-text" />
        <div>
          <b>Claude membaca struk untukmu</b>
          <p className="muted small">Foto struk → nama toko, tanggal, total, daftar item, kategori, dan kartu yang dipakai terisi otomatis.</p>
        </div>
      </div>
      <ol className="ai-steps small">
        <li>Buka <b>platform.claude.com</b> dan masuk (akun Claude Console, terpisah dari claude.ai).</li>
        <li>Buka <b>Billing → Buy credits</b>, masukkan nominal, bayar dengan kartu. Satu scan cuma sekitar <b>Rp10</b>, jadi isi terkecil sudah cukup untuk ribuan struk. Kredit berlaku 1 tahun dan tidak bisa di-refund.</li>
        <li>Buka <b>API keys → Create key</b>, salin key-nya (diawali <code>sk-ant-</code>), lalu tempel di bawah.</li>
      </ol>
      <a className="btn ghost wide" href="https://platform.claude.com/settings/keys" target="_blank" rel="noreferrer"><ExternalLink size={16} /> Buka Claude Console</a>
      <Field label="API key Claude" hint="Disimpan hanya di HP ini, tidak ikut backup atau ekspor.">
        <input value={k} onChange={(e) => setK(e.target.value)} placeholder="sk-ant-…" autoComplete="off" spellCheck={false} type="password" />
      </Field>
      <button className="btn primary wide big" onClick={save} disabled={busy}><KeyRound size={17} /> {busy ? 'Mengecek…' : 'Simpan & cek'}</button>
      {getAiKey() && <button className="btn ghost danger wide" onClick={() => { setAiKey(''); setK(''); toast('API key dihapus dari HP'); }}>Hapus API key</button>}
      <p className="muted small center">Foto struk dikirim ke Anthropic (Claude) hanya saat kamu scan, beserta nama kategori dan akunmu agar bisa dipilihkan. Data keuangan lain tidak dikirim.</p>
    </div>
  );
}

export function AiSettingsPage() {
  const nav = useNav();
  const { s, setSettings } = useStore();
  const on = !!getAiKey();
  const mode = ['ai', 'google'].includes(s.scanMode) ? s.scanMode : 'ocr';
  const pick = (m) => {
    if (m === 'google' && !s.sheets?.sheetUrl) {
      toast('Hubungkan Google Sheets dulu');
      import('./sheets.jsx').then(({ SheetsPage }) => nav.page(() => <SheetsPage />));
      return;
    }
    if (m === 'ai' && !on) {
      nav.sheet(() => <AiSetup onDone={() => setSettings({ scanMode: 'ai' })} />, { tall: true });
      return;
    }
    setSettings({ scanMode: m });
    toast(m === 'ai' ? 'Scan pakai AI (Haiku)' : m === 'google' ? 'Scan pakai Google OCR (gratis)' : 'Scan pakai Standar (gratis)');
  };
  return (
    <div className="screen">
      <PageHeader title="Scan struk" sub="Pilih cara membaca struk" />
      <div className="card list">
        <button className={'set-row set-link scan-opt' + (mode === 'ocr' ? ' on' : '')} onClick={() => pick('ocr')}>
          <span className="set-ico" style={{ '--c': '#2f9e6b' }}><Images size={17} /></span>
          <div className="grow"><div className="strong">Standar · gratis</div><small className="muted">Dibaca langsung di HP seperti GoPay. Tanpa daftar, data tidak keluar dari HP. Cocok untuk struk yang jelas.</small></div>
          {mode === 'ocr' && <Check size={19} className="accent-text" />}
        </button>
        <button className={'set-row set-link scan-opt' + (mode === 'google' ? ' on' : '')} onClick={() => pick('google')}>
          <span className="set-ico" style={{ '--c': '#1e8e3e' }}><Sparkles size={17} /></span>
          <div className="grow"><div className="strong">Google OCR · gratis, lebih akurat</div><small className="muted">Dibaca oleh Google lewat server Google Sheets milikmu. Butuh internet dan Google Sheets terhubung.</small></div>
          {mode === 'google' && <Check size={19} className="accent-text" />}
        </button>
        <button className={'set-row set-link scan-opt' + (mode === 'ai' ? ' on' : '')} onClick={() => pick('ai')}>
          <span className="set-ico" style={{ '--c': '#7a5af8' }}><Sparkles size={17} /></span>
          <div className="grow"><div className="strong">AI · lebih pintar</div><small className="muted">Claude Haiku 5.5 memahami struk lecek, miring, atau tulisan tangan, plus daftar item yang rapi. Sekitar Rp10 per scan dari kredit Claude-mu.</small></div>
          {mode === 'ai' && <Check size={19} className="accent-text" />}
        </button>
      </div>
      <div className="card pad">
        <div className="row between"><b>Scan struk</b><span className={'pill ' + (on ? 'good' : 'soft')}>{on ? 'Aktif' : 'Belum aktif'}</span></div>
        <small className="muted">Model: Claude Haiku 5.5 (hemat, sekitar Rp10 per scan). Tombol kamera ada di tengah dock bawah.</small>
        <button className="btn primary wide" onClick={() => nav.sheet(() => <AiSetup />, { tall: true })}><KeyRound size={16} /> {on ? 'Ganti / hapus API key' : 'Masukkan API key'}</button>
      </div>
    </div>
  );
}

export { Images as GalleryIcon };

// a receipt image shared from another app
export async function receiptFromFile(nav, file, retake) {
  try {
    const url = await shrink(file, 3200);
    nav.sheet(() => <ReceiptSheet image={url} retake={retake || (() => {})} />, { tall: true });
  } catch {
    toast('Foto tidak bisa dibuka');
  }
}
