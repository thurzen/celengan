// Import e-tickets from images / PDFs (file picker or the phone's Share menu) and route other shared files.
import { useEffect, useRef, useState } from 'react';
import { Sparkles, Ticket, Receipt, ListChecks, QrCode } from 'lucide-react';
import { useStore } from './store.jsx';
import { useNav, SheetHeader, toast } from './ui.jsx';
import { uid } from './lib.js';
import { scanModeOf, getAiKey } from './receipt.jsx';
import { loadTicketFile, findCode, parseTicketText, thumbnail } from './ticket.js';

export function useTicketImport() {
  const nav = useNav();
  const input = useRef(null);
  const open = () => input.current?.click();
  const onFiles = (e) => {
    const files = [...(e.target.files || [])].slice(0, 6);
    e.target.value = '';
    if (files.length) nav.sheet(() => <TicketReading files={files} />, { tall: true });
  };
  const el = <input ref={input} type="file" accept="image/*,application/pdf,.pdf" multiple hidden onChange={onFiles} />;
  return { open, input: el };
}

// read one file into a draft pass
async function readOne(file, state, mode, say) {
  say('Membuka ' + (file.type === 'application/pdf' ? 'PDF' : 'gambar') + '…');
  const { image, text: pdfText, pdf } = await loadTicketFile(file);
  say('Mencari kode QR / barcode…');
  const code = await findCode(image).catch(() => null);
  let fields;
  if (mode === 'ai') {
    say('Claude sedang membaca tiket…');
    const { readTicket } = await import('./receipt-ai.js');
    fields = await readTicket(image, pdfText, getAiKey());
  } else {
    let text = pdfText;
    if (!pdf || text.replace(/\s/g, '').length < 40) {
      if (mode === 'google') { say('Google sedang membaca tiket…'); const { googleOcr } = await import('./sheets.jsx'); text = await googleOcr(state, image); }
      else {
        const { ocrText } = await import('./ocr.js');
        text = await ocrText(image, (m) => {
          if (m.status === 'recognizing text') say('Membaca teks… ' + Math.round((m.progress || 0) * 100) + '%');
          else if (/loading/.test(m.status)) say('Mengunduh pembaca teks (sekali saja)… ' + Math.round((m.progress || 0) * 100) + '%');
        });
      }
    }
    fields = parseTicketText(text);
  }
  const clean = Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== '' && v != null));
  return {
    id: uid(), color: '', ...clean,
    title: clean.title || '',
    code: code?.value || '', codeType: code ? 'qr' : 'none', codeImage: code?.image, codeFormat: code?.format,
    sourceImage: await thumbnail(image),
  };
}

function TicketReading({ files }) {
  const { state, upsert } = useStore();
  const nav = useNav();
  const [msg, setMsg] = useState('Menyiapkan…');
  const [err, setErr] = useState('');
  const [preview, setPreview] = useState(null);
  const mode = scanModeOf(state.settings);
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const drafts = [];
        for (let i = 0; i < files.length; i++) {
          const tag = files.length > 1 ? ` (${i + 1}/${files.length})` : '';
          if (!preview && files[i].type.startsWith('image/')) setPreview(URL.createObjectURL(files[i]));
          drafts.push(await readOne(files[i], state, mode, (t) => alive && setMsg(t + tag)));
        }
        if (!alive) return;
        navigator.vibrate?.([10, 40, 10]);
        const { PassEditor, PassDetail } = await import('./screens/Passes.jsx');
        nav.close();
        // the same ticket imported again (same kind, date, booking code and flight/venue) is not added twice
        const key = (p) => [p.kind, p.date, String(p.ref || '').toUpperCase(), String(p.number || p.venue || '').toUpperCase()].join('|');
        const have = new Map((state.passes || []).map((p) => [key(p), p]));
        const fresh = drafts.filter((d) => !have.has(key(d)) || !d.ref);
        const skipped = drafts.length - fresh.length;
        if (drafts.length === 1 && !fresh.length) {
          toast('Tiket ini sudah ada di Dompet');
          setTimeout(() => nav.page(() => <PassDetail id={have.get(key(drafts[0])).id} />), 380);
        } else if (drafts.length === 1) setTimeout(() => nav.sheet(() => <PassEditor pass={drafts[0]} draft />, { tall: true }), 380);
        else {
          fresh.forEach((d) => upsert('passes', { ...d, title: d.title || d.venue || d.carrier || 'Tiket' }));
          toast(fresh.length ? `${fresh.length} tiket ditambahkan${skipped ? `, ${skipped} sudah ada` : ''}` : 'Semua tiket ini sudah ada di Dompet');
        }
      } catch (e) {
        if (!alive) return;
        if (mode === 'ai') { const { friendlyError } = await import('./receipt-ai.js'); setErr(friendlyError(e)); }
        else setErr('Tiket tidak terbaca: ' + (e?.message || e));
      }
    })();
    return () => { alive = false; };
  }, []);
  return (
    <div className="pad">
      <SheetHeader title="Membaca tiket" />
      {preview && <div className={'rc-photo' + (!err ? ' scanning' : '')}><img src={preview} alt="E-tiket" />{!err && <div className="rc-beam" />}</div>}
      {!preview && !err && <div className="ticket-reading" aria-hidden="true"><Ticket size={46} /></div>}
      {!err && <p className="center muted small row gap8" style={{ justifyContent: 'center' }}><Sparkles size={15} className="accent-text" aria-hidden="true" /> {msg}</p>}
      {err && <p className="bad-text small center">{err}</p>}
      {!('BarcodeDetector' in window) && !err && <p className="center muted small"><QrCode size={13} aria-hidden="true" /> Browser ini tidak bisa memotong kode QR otomatis. Detail tetap dibaca.</p>}
    </div>
  );
}

// Something was shared to Celengan from another app: ask what it is
export function ShareChooser({ files, onReceipt, onStatement }) {
  const nav = useNav();
  const pdf = files.some((f) => f.type === 'application/pdf');
  const go = (fn) => { nav.close(); setTimeout(fn, 380); };
  return (
    <div className="pad">
      <SheetHeader title="Mau disimpan sebagai apa?" />
      <p className="muted small">{files.length} file diterima dari aplikasi lain.</p>
      <div className="share-opts">
        <button className="card restore-opt" onClick={() => go(() => nav.sheet(() => <TicketReading files={files} />, { tall: true }))}>
          <b><Ticket size={18} aria-hidden="true" /> Tiket atau voucher</b>
          <small className="muted">Pesawat, kereta, hotel, konser, bioskop. Kode QR asli ikut disimpan.</small>
        </button>
        {!pdf && (
          <>
            <button className="card restore-opt" onClick={() => go(() => onReceipt(files[0]))}>
              <b><Receipt size={18} aria-hidden="true" /> Struk belanja</b>
              <small className="muted">Dicatat sebagai satu pengeluaran.</small>
            </button>
            <button className="card restore-opt" onClick={() => go(() => onStatement(files))}>
              <b><ListChecks size={18} aria-hidden="true" /> Mutasi rekening</b>
              <small className="muted">Setiap baris jadi transaksi.</small>
            </button>
          </>
        )}
      </div>
    </div>
  );
}

// files saved by the service worker when something is shared to the installed app
export async function takeSharedFiles() {
  try {
    const cache = await caches.open('celengan-share');
    const keys = await cache.keys();
    const files = [];
    for (const req of keys) {
      const res = await cache.match(req);
      const blob = await res.blob();
      files.push(new File([blob], decodeURIComponent(res.headers.get('x-name') || 'file'), { type: blob.type || res.headers.get('content-type') || '' }));
      await cache.delete(req);
    }
    return files;
  } catch {
    return [];
  }
}
