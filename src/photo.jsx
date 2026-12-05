import { useEffect, useRef, useState } from 'react';
import { Camera, ImagePlus, Search, ClipboardPaste, Loader2 } from 'lucide-react';
import { useNav, SheetHeader, toast } from './ui.jsx';
import { useStore } from './store.jsx';

const RATIO = 1.586;

// Take a photo, pick from the gallery, find the card art online, or paste a copied image / image link.
export function PhotoButtons({ onPhoto, query }) {
  const nav = useNav();
  const crop = (url, blur = true) => nav.sheet(() => <CardCrop src={url} onDone={onPhoto} blurDefault={blur} />, { tall: true });
  const pick = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    crop(URL.createObjectURL(file));
  };
  const { state } = useStore();
  const cfg = state.settings?.sheets || {};
  const google = () => {
    window.open('https://www.google.com/search?tbm=isch&q=' + encodeURIComponent(((query || '').trim() || 'kartu') + ' card'), '_blank', 'noopener');
    toast('Tekan lama gambarnya → Salin gambar, lalu kembali dan ketuk Tempel');
  };
  const search = () => {
    if (!(cfg.url && cfg.token)) return google();
    nav.sheet(() => <ImageSearch cfg={cfg} query={query} onPick={(url) => crop(url, false)} onFallback={google} />, { tall: true });
  };
  const fromLink = async (link) => {
    try {
      const r = await fetch(link, { mode: 'cors' });
      const b = await r.blob();
      if (!b.type.startsWith('image/')) throw 0;
      crop(URL.createObjectURL(b), false);
    } catch {
      // the site does not allow copying: show the image straight from its link
      onPhoto(link);
      toast('Gambar dipakai dari tautannya');
    }
  };
  const paste = async () => {
    try {
      if (navigator.clipboard?.read) {
        for (const item of await navigator.clipboard.read()) {
          const type = item.types.find((t) => t.startsWith('image/'));
          if (type) return crop(URL.createObjectURL(await item.getType(type)), false);
        }
      }
      const t = (await navigator.clipboard?.readText?.())?.trim();
      if (t && /^https?:\/\//i.test(t)) return fromLink(t);
      toast('Belum ada gambar yang disalin');
    } catch {
      const t = window.prompt('Tempel tautan gambar kartu');
      if (t && /^https?:\/\//i.test(t.trim())) fromLink(t.trim());
    }
  };
  return (
    <div className="photo-btns">
      <label className="btn ghost">
        <Camera size={17} /> Foto kartu
        <input type="file" accept="image/*" capture="environment" hidden onChange={pick} />
      </label>
      <label className="btn ghost">
        <ImagePlus size={17} /> Dari galeri
        <input type="file" accept="image/*" hidden onChange={pick} />
      </label>
      <button type="button" className="btn ghost" onClick={search}>
        <Search size={17} /> Cari online
      </button>
      <button type="button" className="btn ghost" onClick={paste}>
        <ClipboardPaste size={17} /> Tempel gambar
      </button>
    </div>
  );
}

// Search card pictures through the user's own Google server, tap one to crop it.
function ImageSearch({ cfg, query, onPick, onFallback }) {
  const nav = useNav();
  const [q, setQ] = useState(((query || '').trim() + ' card').trim());
  const [items, setItems] = useState(null);
  const [busy, setBusy] = useState(null);
  const call = async (action, payload) => (await import('./sheets.jsx')).sheetsCall(cfg, action, payload);
  const run = async (text) => {
    setItems(null);
    try {
      const r = await call('images', { q: text });
      setItems(r.items || []);
    } catch (e) {
      if (/unknown action/.test(e.message)) {
        toast('Server Google Sheets perlu diperbarui. Sementara pakai Google.');
        nav.close();
        onFallback();
      } else {
        toast(e.message || 'Gagal mencari');
        setItems([]);
      }
    }
  };
  useEffect(() => { run(q); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const pick = async (it) => {
    setBusy(it.url);
    try {
      const r = await call('img', { url: it.url, thumb: it.thumb });
      nav.close();
      onPick('data:' + r.type + ';base64,' + r.data);
    } catch (e) {
      toast(e.message || 'Gambar tidak bisa diambil, coba yang lain');
    }
    setBusy(null);
  };
  return (
    <div className="pad">
      <SheetHeader title="Cari gambar kartu" />
      <form className="search" onSubmit={(e) => { e.preventDefault(); run(q); }}>
        <Search size={17} />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="BCA Black, Mandiri Signature…" enterKeyHint="search" />
      </form>
      {items === null ? (
        <div className="img-grid">{Array.from({ length: 8 }, (_, i) => <div key={i} className="img-opt skel" />)}</div>
      ) : items.length === 0 ? (
        <p className="muted small mt12">Tidak ada hasil. Coba nama lain, misalnya "BCA Visa Black".</p>
      ) : (
        <div className="img-grid">
          {items.map((it) => (
            <button key={it.url} className="img-opt" onClick={() => pick(it)} disabled={!!busy}>
              <img src={it.thumb} alt={it.title} loading="lazy" referrerPolicy="no-referrer" />
              <span>{it.site}</span>
              {busy === it.url && <i className="img-busy"><Loader2 size={22} className="spin" /></i>}
            </button>
          ))}
        </div>
      )}
      <p className="muted small mt12">Pilih gambar, lalu sesuaikan di bingkai kartu. Gambar disimpan di datamu, bukan di aplikasi.</p>
    </div>
  );
}

// Pan / pinch / zoom the photo inside a card-shaped frame, optionally blur the number strip.
function CardCrop({ src, onDone, blurDefault = true }) {
  const nav = useNav();
  const box = useRef(null);
  const imgRef = useRef(null);
  const [nat, setNat] = useState(null);
  const [W, setW] = useState(320);
  const [z, setZ] = useState(1);
  const [o, setO] = useState({ x: 0, y: 0 });
  const [blur, setBlur] = useState(blurDefault);
  const ptrs = useRef(new Map());
  const pinch = useRef(null);

  useEffect(() => {
    const img = new Image();
    img.onload = () => setNat({ w: img.naturalWidth, h: img.naturalHeight });
    img.src = src;
    setW(box.current.offsetWidth);
    return () => URL.revokeObjectURL(src);
  }, [src]);

  const H = W / RATIO;
  const base = nat ? Math.max(W / nat.w, H / nat.h) : 1;
  const s = base * z;
  const clampO = (p, zz = z) => {
    if (!nat) return p;
    const ss = base * zz;
    const mx = Math.max(0, (nat.w * ss - W) / 2), my = Math.max(0, (nat.h * ss - H) / 2);
    return { x: Math.min(mx, Math.max(-mx, p.x)), y: Math.min(my, Math.max(-my, p.y)) };
  };

  const down = (e) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    ptrs.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ptrs.current.size === 2) {
      const [a, b] = [...ptrs.current.values()];
      pinch.current = { d: Math.hypot(a.x - b.x, a.y - b.y), z };
    }
  };
  const move = (e) => {
    const prev = ptrs.current.get(e.pointerId);
    if (!prev) return;
    const cur = { x: e.clientX, y: e.clientY };
    ptrs.current.set(e.pointerId, cur);
    if (ptrs.current.size === 2 && pinch.current) {
      const [a, b] = [...ptrs.current.values()];
      const nz = Math.min(4, Math.max(1, (pinch.current.z * Math.hypot(a.x - b.x, a.y - b.y)) / pinch.current.d));
      setZ(nz);
      setO((p) => clampO(p, nz));
    } else if (ptrs.current.size === 1) {
      setO((p) => clampO({ x: p.x + cur.x - prev.x, y: p.y + cur.y - prev.y }));
    }
  };
  const up = (e) => {
    ptrs.current.delete(e.pointerId);
    if (ptrs.current.size < 2) pinch.current = null;
  };

  const save = () => {
    if (!nat) return;
    const outW = 1000, outH = Math.round(outW / RATIO), k = outW / W;
    const c = document.createElement('canvas');
    c.width = outW; c.height = outH;
    const ctx = c.getContext('2d');
    const dx = (W / 2 + o.x - (nat.w * s) / 2) * k, dy = (H / 2 + o.y - (nat.h * s) / 2) * k;
    const dw = nat.w * s * k, dh = nat.h * s * k;
    ctx.drawImage(imgRef.current, dx, dy, dw, dh);
    if (blur) {
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(outW * 0.06, outH * 0.55, outW * 0.88, outH * 0.17, 16);
      ctx.clip();
      ctx.filter = 'blur(22px)';
      ctx.drawImage(imgRef.current, dx, dy, dw, dh);
      ctx.restore();
    }
    try {
      onDone(c.toDataURL('image/jpeg', 0.85));
      nav.close();
    } catch {
      toast('Gagal memproses foto');
    }
  };

  return (
    <div className="pad">
      <SheetHeader title="Sesuaikan foto kartu" />
      <p className="muted small">Geser dan cubit untuk menyesuaikan kartu di dalam bingkai.</p>
      <div className="crop" ref={box} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        {nat && (
          <img
            ref={imgRef}
            src={src}
            alt=""
            style={{ width: nat.w * s, height: nat.h * s, transform: `translate(calc(-50% + ${o.x}px), calc(-50% + ${o.y}px))` }}
          />
        )}
        {blur && <div className="crop-blur" />}
        <div className="crop-frame" />
      </div>
      <input className="range" type="range" min="1" max="4" step="0.01" value={z} onChange={(e) => { const nz = Number(e.target.value); setZ(nz); setO((p) => clampO(p, nz)); }} aria-label="Perbesar" />
      <label className="toggle-row">
        <span>Samarkan area nomor kartu<br /><small className="muted">Disarankan, supaya nomor tidak ikut tersimpan di foto</small></span>
        <input type="checkbox" checked={blur} onChange={(e) => setBlur(e.target.checked)} />
      </label>
      <button className="btn primary wide big mt8" onClick={save} disabled={!nat}>Pakai foto ini</button>
    </div>
  );
}
