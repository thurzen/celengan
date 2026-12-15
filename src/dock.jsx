// Liquid glass dock: one floating pill, five round buttons.
// The glass bends what is behind its rim (SVG displacement as a backdrop filter), its highlight follows the
// phone's tilt, and a glass drop slides between buttons on a spring: it stretches with speed and can be dragged.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Wallet, CreditCard, Plus, Ticket, House, Briefcase, CalendarClock, ShoppingCart, ArrowUpDown, ScanLine, Image as ImageIcon, X, ListChecks, FileUp, HandCoins, Users, Mic, Fuel } from 'lucide-react';

const MONEY = [
  ['worth', 'Aset', Briefcase],
  ['bills', 'Tagihan', CalendarClock],
  ['stats', 'Pengeluaran', ShoppingCart],
  ['debts', 'Utang', HandCoins],
];
const slotOf = (tab) => (tab === 'cards' ? 1 : tab === 'passes' ? 3 : tab === 'home' ? 4 : MONEY.some((m) => m[0] === tab) ? 0 : -1);

// displacement map for a rounded pill: pixels near the rim push the backdrop inward, like thick glass
function rimMap(w, h, rim = 16) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  const img = g.createImageData(w, h);
  const r = h / 2;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      // nearest point on the pill's centre line
      const cx = Math.min(Math.max(x, r), w - r), cy = r;
      let dx = x - cx, dy = y - cy;
      const dist = Math.hypot(dx, dy);
      const edge = r - dist; // distance to the rim
      let ox = 0, oy = 0;
      if (edge < rim && dist > 0) {
        const k = Math.pow(1 - Math.max(0, edge) / rim, 2);
        ox = (-dx / dist) * k; oy = (-dy / dist) * k;
      }
      const i = (y * w + x) * 4;
      img.data[i] = 128 + ox * 127;
      img.data[i + 1] = 128 + oy * 127;
      img.data[i + 2] = 128;
      img.data[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  return c.toDataURL();
}

function useTilt(ref) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let tx = 0.3, ty = 0.15, x = tx, y = ty, raf = 0;
    const loop = () => {
      x += (tx - x) * 0.08; y += (ty - y) * 0.08;
      el.style.setProperty('--lx', (x * 100).toFixed(1) + '%');
      el.style.setProperty('--ly', (y * 100).toFixed(1) + '%');
      if (Math.abs(tx - x) + Math.abs(ty - y) > 0.002) raf = requestAnimationFrame(loop); else raf = 0;
    };
    const kick = () => { if (!raf) raf = requestAnimationFrame(loop); };
    const ori = (e) => {
      if (e.gamma == null) return;
      tx = 0.5 + Math.max(-1, Math.min(1, e.gamma / 35)) * 0.45;
      ty = 0.5 + Math.max(-1, Math.min(1, (e.beta - 45) / 40)) * 0.45;
      kick();
    };
    const mv = (e) => { const r = el.getBoundingClientRect(); tx = (e.clientX - r.left) / r.width; ty = (e.clientY - r.top) / r.height; kick(); };
    window.addEventListener('deviceorientation', ori);
    el.addEventListener('pointermove', mv);
    kick();
    return () => { window.removeEventListener('deviceorientation', ori); el.removeEventListener('pointermove', mv); cancelAnimationFrame(raf); };
  }, [ref]);
}

// critically-damped-ish spring driving the glass drop
function useSpringLens(lensRef) {
  const st = useRef({ x: null, v: 0, target: 0, raf: 0, drag: false });
  const set = (target, immediate) => {
    const s = st.current;
    s.target = target;
    if (s.x == null || immediate) { s.x = target; s.v = 0; paint(); return; }
    if (!s.raf) { s.last = performance.now(); s.raf = requestAnimationFrame(step); }
  };
  const paint = () => {
    const s = st.current, el = lensRef.current;
    if (!el) return;
    const stretch = Math.min(0.42, Math.abs(s.v) / 2200);
    el.style.transform = `translateX(${s.x}px) scale(${1 + stretch}, ${1 - stretch * 0.55})`;
  };
  const step = (t) => {
    const s = st.current;
    const now = performance.now();
    const dt = Math.max(0.001, Math.min(0.032, (now - s.last) / 1000)); s.last = now;
    const k = s.drag ? 900 : 420, c = s.drag ? 52 : 30; // stiffer while the finger holds it
    const a = -k * (s.x - s.target) - c * s.v;
    s.v += a * dt; s.x += s.v * dt;
    paint();
    if (Math.abs(s.v) < 4 && Math.abs(s.x - s.target) < 0.3) { s.x = s.target; s.v = 0; paint(); s.raf = 0; return; }
    s.raf = requestAnimationFrame(step);
  };
  useEffect(() => () => cancelAnimationFrame(st.current.raf), []);
  return { set, st };
}

export function LiquidDock({ tab, go, onAdd, onAddCard, scan, onStatement, onImportTicket, sheetAdd, onSplit, onFuel, onVoice, hidden }) {
  const pill = useRef(null), lens = useRef(null), slots = useRef([]);
  const [mini, setMini] = useState(false);
  const [menu, setMenu] = useState(null); // 'money' | 'add'
  useEffect(() => {
    if (!menu) return;
    const onBack = (e) => { if (e.defaultPrevented) return; e.preventDefault(); setMenu(null); };
    window.addEventListener('celengan:back', onBack);
    return () => window.removeEventListener('celengan:back', onBack);
  }, [menu]);
  const [map, setMap] = useState(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const active = slotOf(tab);
  const { set, st } = useSpringLens(lens);
  useTilt(pill);

  // shrink while scrolling down, grow back when idle or scrolling up
  useEffect(() => {
    let last = window.scrollY, idle = 0, raf = 0;
    const on = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const y = window.scrollY;
        if (y < 40) setMini(false);
        else if (y > last + 6) { setMini(true); setMenu(null); }
        else if (y < last - 10) setMini(false);
        last = y;
        clearTimeout(idle);
        idle = setTimeout(() => setMini(false), 900); // icons grow again once scrolling stops
      });
    };
    window.addEventListener('scroll', on, { passive: true });
    return () => { window.removeEventListener('scroll', on); clearTimeout(idle); };
  }, [tab]);
  useEffect(() => setMenu(null), [tab]);
  useEffect(() => {
    if (!menu) return;
    const esc = (e) => e.key === 'Escape' && setMenu(null);
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [menu]);

  // keep the refraction map sized to the pill
  useLayoutEffect(() => {
    const el = pill.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const w = Math.round(el.offsetWidth), h = Math.round(el.offsetHeight);
      if (!w || !h) return;
      setSize((p) => (p.w === w && p.h === h ? p : { w, h }));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useEffect(() => {
    if (!size.w) return;
    const t = setTimeout(() => setMap(rimMap(size.w, size.h, Math.round(size.h * 0.28))), 60);
    return () => clearTimeout(t);
  }, [size.w, size.h]);

  const centerOf = (i) => {
    const b = slots.current[i], p = pill.current;
    if (!b || !p) return 0;
    return b.offsetLeft + b.offsetWidth / 2;
  };
  // the drop follows the active button (and the pill resizing)
  useLayoutEffect(() => { if (active >= 0) set(centerOf(active), st.current.x == null); }, [active, size.w, mini]);

  const tap = (i) => {
    navigator.vibrate?.(7);
    if (i === 0) return setMenu((m) => (m === 'money' ? null : 'money'));
    setMenu(null);
    if (i === 1) return tab === 'cards' ? window.scrollTo({ top: 0, behavior: 'smooth' }) : go('cards');
    if (i === 2) return setMenu('add');
    if (i === 3) return go('passes');
    if (i === 4) return tab === 'home' ? window.scrollTo({ top: 0, behavior: 'smooth' }) : go('home');
  };

  // drag the drop along the pill, release to jump there
  const drag = useRef(null);
  const justDragged = useRef(false);
  const down = (e) => {
    if (e.button > 0) return;
    drag.current = { x0: e.clientX, moved: false, id: e.pointerId };
  };
  const move = (e) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    if (!d.moved && Math.abs(e.clientX - d.x0) < 10) return;
    if (!d.moved) { d.moved = true; pill.current.setPointerCapture(e.pointerId); st.current.drag = true; setMenu(null); pill.current.classList.add('dragging'); }
    const r = pill.current.getBoundingClientRect();
    set(Math.max(28, Math.min(r.width - 28, e.clientX - r.left)));
  };
  const up = (e) => {
    const d = drag.current;
    drag.current = null;
    if (!d?.moved) return;
    st.current.drag = false;
    justDragged.current = true;
    setTimeout(() => (justDragged.current = false), 250);
    pill.current.classList.remove('dragging');
    const r = pill.current.getBoundingClientRect(), x = e.clientX - r.left;
    let best = 0, bd = 1e9;
    [0, 1, 3, 4].forEach((i) => { const dd = Math.abs(centerOf(i) - x); if (dd < bd) { bd = dd; best = i; } });
    set(centerOf(best));
    if (best !== active) tap(best === 0 ? 0 : best);
    e.preventDefault();
  };

  const pick = (fn) => () => { setMenu(null); navigator.vibrate?.(6); setTimeout(fn, 140); };
  const addItems = [
    ['Catat transaksi', ArrowUpDown, onAdd],
    ['Catat pakai suara', Mic, onVoice],
    ['Scan struk', ScanLine, () => scan.open(false)],
    ['Struk dari galeri', ImageIcon, () => scan.open(true)],
    ['Catatan bensin', Fuel, onFuel],
    ['Split bill', Users, onSplit],
    ['Scan mutasi rekening', ListChecks, onStatement],
    ['Tambah kartu', CreditCard, onAddCard],
    ['Tambah tagihan', CalendarClock, () => sheetAdd('bill')],
    ['Tambah aset', Briefcase, () => sheetAdd('asset')],
    ['Catat utang / piutang', HandCoins, () => sheetAdd('debt')],
    ['Impor e-tiket (gambar/PDF)', FileUp, onImportTicket],
    ['Tambah tiket', Ticket, () => sheetAdd('pass')],
  ];
  const BTN = [
    [Wallet, MONEY.find((m) => m[0] === tab)?.[1] || 'Uang: aset, tagihan, pengeluaran'],
    [CreditCard, 'Kartu'],
    [Plus, 'Tambah'],
    [Ticket, 'Tiket dan paspor'],
    [House, 'Beranda'],
  ];

  return (
    <>
      <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
        <filter id="lg-refract" x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
          {map && <feImage href={map} x="0" y="0" width={size.w} height={size.h} preserveAspectRatio="none" result="m" />}
          <feDisplacementMap in="SourceGraphic" in2="m" scale={mini ? 22 : 30} xChannelSelector="R" yChannelSelector="G" />
        </filter>
      </svg>
      <div className={'gdock-veil' + (menu ? ' show' : '')} onClick={() => setMenu(null)} />
      <nav className={'ldock' + (mini ? ' mini' : '') + (menu ? ' open' : '') + (hidden ? ' away' : '')} aria-label="Navigasi utama">
        <div className={'ldock-fan' + (menu === 'money' ? ' show' : '')}>
          {MONEY.map(([id, l, Icon], i) => (
            <button key={id} className={'gfan-row' + (tab === id ? ' on' : '')} style={{ '--i': MONEY.length - 1 - i }} onClick={pick(() => (id === 'debts' ? go('worth', 'debts') : id === tab ? window.scrollTo({ top: 0, behavior: 'smooth' }) : go(id)))}>
              <span className="glass gfan-ic"><Icon size={21} strokeWidth={2.1} aria-hidden="true" /></span>
              <span className="glass gfan-label">{l}</span>
            </button>
          ))}
        </div>
        <div className={'glass gmenu ldock-menu' + (menu === 'add' ? ' show' : '')} role="menu">
          {addItems.map(([l, Icon, fn], i) => (
            <button key={l} className="gmenu-row" style={{ '--i': i }} onClick={pick(fn)} role="menuitem">
              <Icon size={20} strokeWidth={2} aria-hidden="true" /><span>{l}</span>
            </button>
          ))}
        </div>
        <div className="ldock-pill" ref={pill} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onClickCapture={(e) => { if (justDragged.current) { e.stopPropagation(); e.preventDefault(); } }}>
          <span className="ldock-refract" aria-hidden="true" />
          <span className="ldock-spec" aria-hidden="true" />
          <span className={'ldock-lens' + (active < 0 ? ' off' : '')} ref={lens} aria-hidden="true" />
          {BTN.map(([Icon, label], i) => (
            <button
              key={i}
              ref={(el) => (slots.current[i] = el)}
              className={'ldock-btn' + (i === active ? ' on' : '') + (i === 2 ? ' plus' : '') + ((i === 0 && menu === 'money') || (i === 2 && menu === 'add') ? ' open' : '')}
              onClick={() => tap(i)}
              onContextMenu={i === 2 ? (e) => { e.preventDefault(); setMenu(null); onAdd(); } : undefined}
              aria-label={label}
              aria-expanded={i === 0 ? menu === 'money' : i === 2 ? menu === 'add' : undefined}
            >
              {(i === 0 && menu === 'money') || (i === 2 && menu === 'add') ? <X size={22} strokeWidth={2.3} aria-hidden="true" /> : <Icon size={i === 2 ? 24 : 22} strokeWidth={2.1} aria-hidden="true" />}
            </button>
          ))}
        </div>
        {scan.input}
      </nav>
    </>
  );
}
