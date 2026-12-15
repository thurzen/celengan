// Catat pakai suara: speak (or type) one or more purchases, check the result, save.
// Android app: the phone's speech dialog. Browser: Web Speech API. The sound is handled by the phone's or
// browser's speech service; Celengan only gets the text.
import { useEffect, useRef, useState } from 'react';
import { Mic, Square, Check, X } from 'lucide-react';
import { useStore } from './store.jsx';
import { useNav, SheetHeader, Field, MoneyInput, Segmented, toast } from './ui.jsx';
import { todayStr, fmt } from './lib.js';
import { isNative, Native } from './native.jsx';
import { parseSpeech } from './voice.js';

const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
const WEB_ERR = {
  'not-allowed': 'Izin mikrofon ditolak. Buka izin situs di browser, atau ketik di bawah.',
  'service-not-allowed': 'Browser ini tidak mengizinkan pengenal suara. Ketik di bawah.',
  'no-speech': 'Tidak terdengar suara. Ketuk mikrofon dan coba lagi.',
  'audio-capture': 'Mikrofon tidak ditemukan. Ketik di bawah.',
  network: 'Pengenal suara perlu internet. Coba lagi atau ketik di bawah.',
};

export function VoiceSheet() {
  const { state, dispatch } = useStore();
  const nav = useNav();
  const [on, setOn] = useState(false);
  const [text, setText] = useState('');
  const [err, setErr] = useState('');
  const [rows, setRows] = useState([]);
  const rec = useRef(null);
  const alive = useRef(true);
  const saved = useRef(false);
  const accounts = state.accounts.filter((a) => !a.archived);

  const read = (t) => {
    const got = parseSpeech(t, state);
    if (!got.length) { setErr(t.trim() ? 'Nominalnya belum ketemu. Sebutkan harganya, misalnya “kopi 25 ribu”.' : ''); return; }
    setErr('');
    setRows((r) => [...r, ...got.map((g) => ({ ...g, guess: g.categoryId }))]);
    setText('');
    navigator.vibrate?.(12);
  };
  const start = async () => {
    setErr('');
    if (isNative) {
      setOn(true);
      try {
        const { text: t } = await Native.listen();
        if (alive.current && t) { setText(t); read(t); }
      } catch (e) {
        if (alive.current) setErr((e?.message || 'Pengenal suara gagal') + '. Ketik di bawah.');
      }
      if (alive.current) setOn(false);
      return;
    }
    if (!Rec) { setErr('Browser ini belum mendukung suara. Ketik di bawah, atau pakai mikrofon di keyboard.'); return; }
    const r = new Rec();
    rec.current = r;
    r.lang = 'id-ID';
    r.interimResults = true;
    r.continuous = false;
    let heard = '';
    r.onresult = (e) => { heard = [...e.results].map((x) => x[0].transcript).join(' '); if (alive.current) setText(heard); };
    r.onerror = (e) => { if (alive.current && e.error !== 'aborted') setErr(WEB_ERR[e.error] || 'Suara tidak terbaca. Coba lagi.'); };
    r.onend = () => { if (!alive.current) return; setOn(false); if (heard) read(heard); };
    try { r.start(); setOn(true); } catch { setOn(false); }
  };
  useEffect(() => {
    alive.current = true;
    // a moment later, so the sheet is open (and React's double mount in dev starts only one session)
    const t = isNative || Rec ? setTimeout(start, 350) : 0;
    return () => { clearTimeout(t); alive.current = false; try { rec.current?.abort(); } catch {} };
  }, []);

  const set = (id, patch) => setRows((r) => r.map((x) => (x.id === id ? { ...x, ...patch } : x)));
  const missing = rows.some((r) => !r.amount) ? 'Isi nominal dulu' : rows.some((r) => !r.categoryId) ? 'Pilih kategori dulu' : rows.some((r) => !r.accountId) ? 'Pilih rekening dulu' : '';
  const sum = rows.reduce((s, r) => s + (r.type === 'income' ? -1 : 1) * r.amount, 0);
  const save = () => {
    if (saved.current || missing || !rows.length) return;
    saved.current = true;
    const now = Date.now();
    const txns = rows.map(({ guess, ...r }, i) => ({ ...r, note: r.note.trim(), createdAt: now + i, auto: 'voice' }));
    dispatch({ type: 'set', patch: { txns: [...state.txns, ...txns] } });
    if (rows.length === 1) localStorage.setItem('celengan.lastAcc', rows[0].accountId);
    nav.close();
    toast(rows.length > 1 ? `${rows.length} transaksi dicatat` : 'Tercatat ' + fmt(rows[0].amount));
  };
  return (
    <div className="pad">
      <SheetHeader title="Catat pakai suara" />
      <button className={'voice-mic' + (on ? ' on' : '')} onClick={() => (on ? rec.current?.stop() : start())} aria-label={on ? 'Selesai bicara' : 'Mulai bicara'}>{on ? <Square size={28} /> : <Mic size={34} />}</button>
      <p className="center muted small" role="status">{on ? 'Mendengarkan…' : rows.length ? 'Ketuk mikrofon untuk menambah lagi' : 'Coba: “kopi 25 ribu pakai GoPay, parkir 5 ribu”'}</p>
      {err && <p className="warn-text small center" role="alert">{err}</p>}
      <form className="row gap8 mt8" onSubmit={(e) => { e.preventDefault(); if (text.trim() && !on) read(text); }}>
        <div className="grow field voice-text"><input value={text} onChange={(e) => setText(e.target.value)} placeholder="Atau ketik di sini" aria-label="Kalimat belanja" /></div>
        <button className="btn ghost" disabled={!text.trim() || on}>Baca</button>
      </form>
      {rows.map((r) => {
        const cats = state.categories.filter((c) => (c.type === 'income') === (r.type === 'income')).sort((a, b) => (b.id === r.guess) - (a.id === r.guess));
        return (
          <div key={r.id} className="card voice-item">
            <div className="row between gap8">
              <Segmented small value={r.type} onChange={(type) => set(r.id, { type, categoryId: null, guess: null })} options={[['expense', 'Keluar'], ['income', 'Masuk']]} />
              <button className="icon-btn ghost" onClick={() => setRows((x) => x.filter((y) => y.id !== r.id))} aria-label={'Buang ' + (r.note || 'transaksi')}><X size={18} /></button>
            </div>
            <MoneyInput value={r.amount} onChange={(amount) => set(r.id, { amount })} />
            <Field label="Catatan"><input value={r.note} onChange={(e) => set(r.id, { note: e.target.value })} placeholder="Opsional" /></Field>
            <div className="field-label">{r.categoryId ? 'Kategori' : 'Masuk kategori apa?'}</div>
            <div className="cat-scroll">
              {cats.map((c) => {
                const sel = c.id === r.categoryId;
                return <button key={c.id} aria-pressed={sel} className={'cat-pill' + (sel ? ' on' : '')} style={sel ? { borderColor: c.color, background: c.color + '22' } : null} onClick={() => set(r.id, { categoryId: c.id })}><span>{c.icon}</span>{c.name}</button>;
              })}
            </div>
            <div className="form-grid">
              <div className="half"><Field label={r.type === 'income' ? 'Masuk ke' : 'Dibayar dari'}><select value={r.accountId || ''} onChange={(e) => set(r.id, { accountId: e.target.value })}>{accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></Field></div>
              <div className="half"><Field label="Tanggal"><input type="date" value={r.date} max={todayStr()} onChange={(e) => e.target.value && set(r.id, { date: e.target.value })} /></Field></div>
            </div>
          </div>
        );
      })}
      {rows.length > 0 && <button className="btn primary wide big mt12" onClick={save} disabled={!!missing}><Check size={18} /> {missing || (rows.length > 1 ? `Simpan ${rows.length} transaksi${rows.every((r) => r.type === 'expense') ? ` (${fmt(sum)})` : ''}` : 'Simpan')}</button>}
      <p className="muted small center mt12">Suara diolah oleh pengenal suara {isNative ? 'HP' : 'browser'}-mu, biasanya milik Google. Celengan hanya menerima teksnya.</p>
    </div>
  );
}
