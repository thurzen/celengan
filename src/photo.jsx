import { useEffect, useRef, useState } from 'react';
import { Camera, ImagePlus } from 'lucide-react';
import { useNav, SheetHeader, toast } from './ui.jsx';

const RATIO = 1.586;

// Two buttons: take a photo with the camera, or pick from the gallery. Opens the crop sheet.
export function PhotoButtons({ onPhoto }) {
  const nav = useNav();
  const pick = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const url = URL.createObjectURL(file);
    nav.sheet(() => <CardCrop src={url} onDone={onPhoto} />, { tall: true });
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
    </div>
  );
}

// Pan / pinch / zoom the photo inside a card-shaped frame, optionally blur the number strip.
function CardCrop({ src, onDone }) {
  const nav = useNav();
  const box = useRef(null);
  const imgRef = useRef(null);
  const [nat, setNat] = useState(null);
  const [W, setW] = useState(320);
  const [z, setZ] = useState(1);
  const [o, setO] = useState({ x: 0, y: 0 });
  const [blur, setBlur] = useState(true);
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
