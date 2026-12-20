// The scanner: live camera with a frame, then one continuous move from photo to result.
//   live → flash, the picture freezes, the corners open up → a line sweeps down and every piece of text it
//   passes lights up (found in the photo itself) → light runs around the screen edge while the orb thinks → ✓
// Only transform and opacity animate; the orb is a 64 px canvas.
import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Images, Zap, ZapOff, Camera, RotateCcw } from 'lucide-react';
import { createPortal } from 'react-dom';
import { useNav } from './ui.jsx';
import { calm } from './motion.js';

const HUES = ['#5aa9ff', '#5fd68a', '#ffc83d', '#ff7a6b', '#b18cff'];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- where is text in this picture? ----------
// Small copy, ink = clearly darker than its surroundings, letters joined sideways into words, then boxes (0..1).
export function textBoxes(source, sw, sh, limit = 150) {
  const W = 260, H = Math.round((W * sh) / sw);
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(source, 0, 0, sw, sh, 0, 0, W, H);
  let px;
  try { px = g.getImageData(0, 0, W, H).data; } catch { return []; }
  const lum = new Float32Array(W * H), sum = new Float64Array((W + 1) * (H + 1));
  for (let y = 0; y < H; y++) {
    let row = 0;
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4, v = 0.3 * px[i] + 0.59 * px[i + 1] + 0.11 * px[i + 2];
      lum[y * W + x] = v; row += v;
      sum[(y + 1) * (W + 1) + x + 1] = sum[y * (W + 1) + x + 1] + row;
    }
  }
  const R = 9, ink = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const x0 = Math.max(0, x - R), x1 = Math.min(W, x + R), y0 = Math.max(0, y - R), y1 = Math.min(H, y + R);
    const avg = (sum[y1 * (W + 1) + x1] - sum[y0 * (W + 1) + x1] - sum[y1 * (W + 1) + x0] + sum[y0 * (W + 1) + x0]) / ((x1 - x0) * (y1 - y0));
    if (avg > 95 && lum[y * W + x] < avg * 0.9) ink[y * W + x] = 1; // text sits on bright paper
  }
  for (let y = 0; y < H; y++) for (let x = 1, last = -9; x < W; x++) if (ink[y * W + x] === 1) { if (x - last <= 4) for (let k = last + 1; k < x; k++) ink[y * W + k] = 2; last = x; }
  const seen = new Uint8Array(W * H), out = [], stack = [];
  for (let s = 0; s < W * H; s++) {
    if (!ink[s] || seen[s]) continue;
    let x0 = W, x1 = 0, y0 = H, y1 = 0, n = 0;
    stack.push(s); seen[s] = 1;
    while (stack.length) {
      const p = stack.pop(), x = p % W, y = (p - x) / W;
      n++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      for (const q of [x > 0 ? p - 1 : -1, x < W - 1 ? p + 1 : -1, p - W, p + W]) if (q >= 0 && q < W * H && ink[q] && !seen[q]) { seen[q] = 1; stack.push(q); }
    }
    const w = x1 - x0 + 1, h = y1 - y0 + 1;
    if (w >= 5 && h >= 2 && h <= 16 && w / h > 0.9 && n / (w * h) > 0.25) out.push({ x: x0 / W, y: y0 / H, w: w / W, h: h / H });
  }
  const step = Math.max(1, out.length / limit);
  return Array.from({ length: Math.min(limit, out.length) }, (_, i) => out[Math.floor(i * step)]);
}

// ---------- the orb: one closed curve that keeps becoming another shape ----------
const SHAPES = [[0, 0.24, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0, 0.09], [0, 0, 0, 0.2, 0, 0, 0], [0, 0, 0, 0, 0.075, 0, 0], [0, 0, 0.13, 0, 0, 0, 0], [0, 0.1, 0, 0.07, 0, 0, 0]]; // strength of harmonics 1, 2, 3, 4, 5, 6, 8
const HARM = [1, 2, 3, 4, 5, 6, 8];
export function Orb({ state = 'think', size = 64 }) {
  const ref = useRef(null);
  useEffect(() => {
    if (state !== 'think') return;
    const c = ref.current, dpr = Math.min(3, devicePixelRatio || 1), S = size * 0.62;
    c.width = c.height = S * dpr;
    const g = c.getContext('2d');
    const amp = [...SHAPES[0]], vel = amp.map(() => 0);
    let raf = 0, t0 = performance.now(), last = t0, spin = 0, spinV = 0;
    const draw = (now) => {
      const dt = Math.min(0.032, (now - last) / 1000); last = now;
      const t = (now - t0) / 1000, goal = SHAPES[Math.floor(t / 0.85) % SHAPES.length], beat = (t % 0.85) / 0.85;
      for (let i = 0; i < amp.length; i++) { vel[i] += ((goal[i] - amp[i]) * 190 - vel[i] * 15) * dt; amp[i] += vel[i] * dt; } // springy, overshoots a little
      spinV += ((beat < 0.4 ? 4.2 : 0.7) - spinV) * Math.min(1, dt * 7); spin += spinV * dt;
      const R = (S / 2) * 0.68 * (1 + 0.04 * Math.sin(t * 4));
      g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, S, S); g.translate(S / 2, S / 2); g.rotate(spin);
      g.beginPath();
      for (let k = 0; k <= 96; k++) { const a = (k / 96) * Math.PI * 2; let r = 1; for (let i = 0; i < amp.length; i++) r += amp[i] * Math.cos(HARM[i] * a); g.lineTo(Math.cos(a) * r * R, Math.sin(a) * r * R); }
      g.closePath();
      if (g.createConicGradient) { const f = g.createConicGradient(-spin * 1.6, 0, 0); [...HUES, HUES[0]].forEach((h, i) => f.addColorStop(i / HUES.length, h)); g.fillStyle = f; } else g.fillStyle = HUES[0];
      g.fill();
      if (!calm()) raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [state, size]);
  return (
    <span className={'orb ' + state} style={{ width: size, height: size }} aria-hidden="true">
      <i className="orb-ring" />
      <span className="orb-core">
        {state === 'think' ? <canvas ref={ref} style={{ width: size * 0.62, height: size * 0.62 }} />
          : <svg viewBox="0 0 24 24" width={size * 0.5} height={size * 0.5}>{state === 'ok' ? <path d="M5 12.8 10 17.6 19.2 7.4" /> : <path d="M7 7 17 17 M17 7 7 17" />}</svg>}
      </span>
    </span>
  );
}

// light that runs around the edge of the screen
export function EdgeGlow({ on }) {
  return createPortal(<div className={'edge' + (on ? ' on' : '')} aria-hidden="true"><span className="edge-line"><i /></span><span className="edge-soft"><i /><i /><i /><i /></span></div>, document.body);
}

const Corners = () => <span className="sc-corners" aria-hidden="true"><i /><i /><i /><i /></span>;

// text that lights up as the line passes, then keeps glimmering
function Words({ boxes, sweep }) {
  return <span className={'sc-words' + (sweep ? ' lit' : '')} aria-hidden="true">{boxes.map((b, i) => <i key={i} style={{ left: b.x * 100 - 0.4 + '%', top: b.y * 100 - 0.25 + '%', width: b.w * 100 + 0.8 + '%', height: b.h * 100 + 0.5 + '%', background: HUES[(i * 7 + Math.floor(b.y * 30)) % HUES.length], '--y': b.y.toFixed(3), '--r': ((i * 37) % 100) / 100 }} />)}</span>;
}

function usePhotoBoxes(src) {
  const [boxes, setBoxes] = useState([]);
  useEffect(() => {
    if (!src) return;
    let on = true;
    const img = new Image();
    img.onload = () => on && setBoxes(textBoxes(img, img.naturalWidth, img.naturalHeight, 90));
    img.src = src;
    return () => { on = false; };
  }, [src]);
  return boxes;
}

// ---------- the same look inside a sheet (shared files, e-tickets, statements) ----------
export function Reading({ src, label, images }) {
  const list = images || (src ? [src] : []);
  const boxes = usePhotoBoxes(list[0]);
  return (
    <div className="reading">
      <EdgeGlow on />
      <div className={'rd-pics' + (list.length > 1 ? ' many' : '')}>
        {list.slice(0, 4).map((u, i) => <span key={i} className="rd-pic"><img src={u} alt="" />{i === 0 && <Words boxes={boxes} sweep />}<i className="sc-line loop" /></span>)}
        {!list.length && <span className="rd-none" />}
        <Orb />
      </div>
      <p className="sc-pill" role="status">{label}</p>
    </div>
  );
}

// ---------- full screen scanner ----------
// read(dataUrl, say) → result;  good(result) → is it usable;  onDone(result, dataUrl, { again })
export function ScanFlow({ title = 'Scan struk', hint = 'Posisikan struk di dalam bingkai', file, read, good = () => true, badHint = 'Belum terbaca. Coba lebih dekat, lurus, dan terang.', onDone, what = 'struk' }) {
  const nav = useNav();
  const [phase, setPhase] = useState(file ? 'wait' : 'live'); // wait | live | scan | think | ok | off
  const [msg, setMsg] = useState('');
  const [still, setStill] = useState('');
  const [boxes, setBoxes] = useState([]);
  const [cam, setCam] = useState('ask'); // ask | on | none
  const [torch, setTorch] = useState(null); // null = this phone has no controllable light
  const video = useRef(null), stream = useRef(null), box = useRef(null), pick = useRef(null), shot = useRef(null), alive = useRef(true), busy = useRef(false);

  const stop = () => { stream.current?.getTracks().forEach((t) => t.stop()); stream.current = null; };
  const start = async () => {
    if (stream.current || !alive.current) return;
    if (!navigator.mediaDevices?.getUserMedia) { setCam('none'); return; }
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 2560 }, height: { ideal: 1440 } } });
      if (!alive.current || busy.current) { s.getTracks().forEach((t) => t.stop()); return; }
      stream.current = s;
      if (video.current) { video.current.srcObject = s; video.current.play().catch(() => {}); }
      setTorch(s.getVideoTracks()[0].getCapabilities?.().torch ? false : null);
      setCam('on');
    } catch { if (alive.current) setCam('none'); }
  };
  useEffect(() => {
    alive.current = true;
    if (file) begin(file); else start();
    const vis = () => { if (document.hidden) stop(); else if (!busy.current) start(); };
    document.addEventListener('visibilitychange', vis);
    return () => { alive.current = false; document.removeEventListener('visibilitychange', vis); stop(); };
  }, []);

  const light = async () => { try { await stream.current.getVideoTracks()[0].applyConstraints({ advanced: [{ torch: !torch }] }); setTorch(!torch); } catch { setTorch(null); } };

  // what the frame shows, at full camera resolution
  const grab = (src, sw, sh) => {
    const r = box.current.getBoundingClientRect(), ar = r.width / r.height;
    let w = sw, h = sh;
    if (sw / sh > ar) w = sh * ar; else h = sw / ar;
    const k = Math.min(1, 3200 / Math.max(w, h)), c = document.createElement('canvas');
    c.width = Math.round(w * k); c.height = Math.round(h * k);
    c.getContext('2d').drawImage(src, (sw - w) / 2, (sh - h) / 2, w, h, 0, 0, c.width, c.height);
    return c;
  };
  const snap = async () => {
    const v = video.current;
    if (busy.current || !v?.videoWidth) return;
    busy.current = true;
    navigator.vibrate?.(14);
    const frame = grab(v, v.videoWidth, v.videoHeight);
    v.pause();
    // a real photo is sharper than a video frame: use it for reading when the phone delivers one quickly
    const sharp = (async () => {
      try {
        const blob = await Promise.race([new ImageCapture(stream.current.getVideoTracks()[0]).takePhoto(), wait(1800)]);
        if (!blob) return null;
        const bmp = await createImageBitmap(blob);
        return bmp.width * bmp.height > frame.width * frame.height * 1.3 ? grab(bmp, bmp.width, bmp.height) : null;
      } catch { return null; }
    })();
    const url = frame.toDataURL('image/jpeg', 0.9);
    setBoxes(textBoxes(frame, frame.width, frame.height));
    go(url, sharp.then((c) => { stop(); return c ? c.toDataURL('image/jpeg', 0.88) : url; }));
  };
  const begin = async (f) => {
    busy.current = true;
    stop();
    try {
      const { shrink } = await import('./receipt.jsx');
      const url = await shrink(f, 3200); // the paper is cut out later, so keep the pixels
      const img = new Image();
      await new Promise((ok, no) => { img.onload = ok; img.onerror = no; img.src = url; });
      if (!alive.current) return;
      setBoxes(textBoxes(img, img.naturalWidth, img.naturalHeight));
      go(url, Promise.resolve(url));
    } catch { busy.current = false; setMsg('Foto tidak bisa dibuka.'); setPhase('off'); }
  };
  const go = async (url, image) => {
    shot.current = url;
    setStill(url); setMsg(''); setPhase('scan');
    const say = (m) => alive.current && setMsg(m);
    const reading = image.then((u) => read(u, say)).then((r) => ({ r }), (e) => ({ e }));
    await wait(calm() ? 200 : 1450); // one sweep of the line
    if (!alive.current) return;
    setPhase('think');
    const { r, e } = await reading;
    if (!alive.current) return;
    if (e || !good(r)) {
      navigator.vibrate?.([30, 60, 30]);
      setMsg(e?.message && e.message.length < 120 ? e.message : badHint);
      setPhase('off');
      return;
    }
    navigator.vibrate?.([10, 40, 16]);
    setPhase('ok');
    await wait(calm() ? 120 : 620);
    if (!alive.current) return;
    onDone(r, url, { again });
    setPhase('done');
  };
  const reset = () => { if (!alive.current) return; busy.current = false; setStill(''); setBoxes([]); setMsg(''); setPhase('live'); start(); };

  // after the result sheet is gone; a moment later, because saving closes the sheet and this page together
  const again = () => setTimeout(() => { if (!alive.current) return; if (file) nav.close(); else reset(); }, 80);

  const live = phase === 'live';
  const label = phase === 'live' ? (cam === 'none' ? '' : hint) : phase === 'scan' ? `Memindai ${what}…` : phase === 'think' ? msg || `Membaca ${what}…` : phase === 'ok' ? 'Selesai' : phase === 'off' ? msg : '';
  return (
    <div className={'scan ' + phase}>
      <EdgeGlow on={phase === 'scan' || phase === 'think' || phase === 'ok'} />
      <header><button className="icon-btn" onClick={nav.close} aria-label="Kembali"><ArrowLeft size={20} /></button><b>{title}</b>{torch != null && live ? <button className={'icon-btn' + (torch ? ' on' : '')} onClick={light} aria-label={torch ? 'Matikan senter' : 'Nyalakan senter'} aria-pressed={torch}>{torch ? <Zap size={19} /> : <ZapOff size={19} />}</button> : <span className="sc-gap" />}</header>
      <div className="sc-view" ref={box}>
        {cam !== 'none' && <video ref={video} playsInline muted className={cam === 'on' && live ? 'on' : ''} />}
        {still && <span className="sc-still"><img src={still} alt={'Foto ' + what} /><Words boxes={boxes} sweep={phase !== 'wait'} /></span>}
        {live && cam === 'none' && <div className="sc-none"><Camera size={30} aria-hidden="true" /><b>Kamera belum bisa dipakai</b><p>Izinkan kamera untuk Celengan di setelan HP, atau pilih foto {what} yang sudah ada.</p><button className="btn primary" onClick={() => { pick.current.setAttribute('capture', 'environment'); pick.current.click(); }}>Buka kamera HP</button></div>}
        {!(live && cam === 'none') && <Corners />}
        {(phase === 'scan' || (live && cam === 'on')) && <i className={'sc-line' + (live ? ' loop' : ' once')} key={'l' + phase} />}
        <i className="sc-flash" key={'f' + still} data-on={still && !file ? '1' : ''} />
        {(phase === 'think' || phase === 'ok' || phase === 'off') && <span className="sc-orb"><Orb state={phase === 'think' ? 'think' : phase === 'ok' ? 'ok' : 'bad'} size={76} /></span>}
        {label && <p className="sc-pill" key={'p' + phase} role="status">{label}</p>}
      </div>
      <footer>
        <button className="icon-btn" onClick={() => { pick.current.removeAttribute('capture'); pick.current.click(); }} disabled={!live && phase !== 'off'} aria-label="Pilih dari galeri"><Images size={20} /></button>
        {phase === 'off' ? <button className="sc-again" onClick={reset}><RotateCcw size={18} /> Foto ulang</button> : <button className="sc-shot" onClick={snap} disabled={!live || cam !== 'on'} aria-label={'Foto ' + what}><i /></button>}
        <span className="sc-gap" />
      </footer>
      <input ref={pick} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) begin(f); }} />
    </div>
  );
}

// tells the scanner that the result sheet on top was dismissed, so the camera can come back
export function WhenGone({ fn, children }) {
  const f = useRef(fn);
  f.current = fn;
  useEffect(() => { let on = false; const t = setTimeout(() => (on = true), 50); return () => { clearTimeout(t); if (on) f.current(); }; }, []);
  return children;
}
