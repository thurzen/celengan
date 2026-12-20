// Liquid glass dock: a slim glass bar running through one big round + button.
// The glass bends what is behind its rim (SVG displacement as a backdrop filter), its highlight follows the
// phone's tilt, and a glass drop slides between buttons on a spring: it stretches with speed and can be dragged.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { params, SPRING } from './spring.js';
import { Wallet, CreditCard, Plus, Ticket, House, Briefcase, CalendarClock, ShoppingCart, ArrowUpDown, ScanLine, Image as ImageIcon, X, ListChecks, FileUp, HandCoins, Users, Mic, Fuel, MoreHorizontal } from 'lucide-react';

const MONEY = [
  ['worth', 'Aset', Briefcase],
  ['bills', 'Tagihan', CalendarClock],
  ['stats', 'Pengeluaran', ShoppingCart],
  ['debts', 'Utang', HandCoins],
];
const HOME = 0, CARDS = 1, PLUS = 2, CASH = 3, TICKETS = 4;
const slotOf = (tab) => (tab === 'home' ? HOME : tab === 'cards' ? CARDS : tab === 'passes' ? TICKETS : MONEY.some((m) => m[0] === tab) ? CASH : -1);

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
    const { omega, zeta } = params(SPRING.tab);
    const k = s.drag ? 900 : omega * omega, c = s.drag ? 60 : 2 * zeta * omega; // stiffer while the finger holds it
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

  // long-press on + opens the full add menu (the add sheet has a visible "Lainnya" button for the same)
  const longT = useRef(0), longFired = useRef(false);
  const pressPlus = (e) => { if (e.button > 0) return; longFired.current = false; clearTimeout(longT.current); longT.current = setTimeout(() => { longFired.current = true; navigator.vibrate?.(10); setMenu('add'); }, 450); };
  const releasePlus = () => clearTimeout(longT.current);
  useEffect(() => {
    const open = () => setMenu('add');
    window.addEventListener('celengan:add-menu', open);
    return () => window.removeEventListener('celengan:add-menu', open);
  }, []);
  const [more, setMore] = useState(false);
  useEffect(() => { if (menu !== 'add') setMore(false); }, [menu]);

  const tap = (i) => {
    if (longFired.current) { longFired.current = false; return; }
    if (i === CASH) return setMenu((m) => (m === 'money' ? null : 'money'));
    if (i === PLUS) { if (menu === 'add') return setMenu(null); setMenu(null); return onAdd(); }
    setMenu(null);
    if (i === CARDS) return tab === 'cards' ? window.scrollTo({ top: 0, behavior: 'smooth' }) : go('cards');
    if (i === TICKETS) return go('passes');
    if (i === HOME) return tab === 'home' ? window.scrollTo({ top: 0, behavior: 'smooth' }) : go('home');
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
    [HOME, CARDS, CASH, TICKETS].forEach((i) => { const dd = Math.abs(centerOf(i) - x); if (dd < bd) { bd = dd; best = i; } });
    set(centerOf(best));
    if (best !== active) tap(best);
    e.preventDefault();
  };

  const pick = (fn) => () => { setMenu(null); navigator.vibrate?.(6); setTimeout(fn, 140); };
  // six common actions in two groups; everything else waits under "Lainnya"
  const addGroups = [
    ['Catat', [['Scan struk', ScanLine, () => scan.open(false)], ['Struk dari galeri', ImageIcon, () => scan.open(true)], ['Catat pakai suara', Mic, onVoice]]],
    ['Tambah', [['Kartu', CreditCard, onAddCard], ['Tagihan', CalendarClock, () => sheetAdd('bill')], ['Split bill', Users, onSplit]]],
  ];
  const moreItems = [
    ['Catatan bensin', Fuel, onFuel],
    ['Scan mutasi rekening', ListChecks, onStatement],
    ['Tambah aset', Briefcase, () => sheetAdd('asset')],
    ['Catat utang / piutang', HandCoins, () => sheetAdd('debt')],
    ['Impor e-tiket (gambar/PDF)', FileUp, onImportTicket],
    ['Tambah tiket', Ticket, () => sheetAdd('pass')],
  ];
  const BTN = [
    [House, 'Beranda'],
    [CreditCard, 'Kartu'],
    [Plus, 'Catat transaksi (tahan untuk menu)'],
    [Wallet, 'Uang: aset, tagihan, pengeluaran, utang'],
    [Ticket, 'Tiket'],
  ];

  const p0 = pill.current;
  const fanRight = p0 && size.w ? Math.max(14, p0.parentElement.clientWidth - p0.offsetLeft - centerOf(CASH) - 29) : 60;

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
        <div className={'ldock-fan' + (menu === 'money' ? ' show' : '')} style={{ right: fanRight }}>
          {MONEY.map(([id, l, Icon], i) => (
            <button key={id} className={'gfan-row' + (tab === id ? ' on' : '')} style={{ '--i': MONEY.length - 1 - i }} onClick={pick(() => (id === 'debts' ? go('worth', 'debts') : id === tab ? window.scrollTo({ top: 0, behavior: 'smooth' }) : go(id)))}>
              <span className="glass gfan-ic"><Icon size={21} strokeWidth={2.1} aria-hidden="true" /></span>
              <span className="glass gfan-label">{l}</span>
            </button>
          ))}
        </div>
        <div className={'glass gmenu ldock-menu' + (menu === 'add' ? ' show' : '')} role="menu" aria-label="Tambah">
          {menu === 'add' && <>
            <button className="gmenu-row lead" onClick={pick(onAdd)} role="menuitem"><ArrowUpDown size={20} strokeWidth={2} aria-hidden="true" /><span>Catat transaksi</span></button>
            {addGroups.map(([g, items]) => (
              <div key={g} className="gmenu-group" role="group" aria-label={g}>
                <div className="gmenu-h">{g}</div>
                {items.map(([l, Icon, fn]) => (
                  <button key={l} className="gmenu-row" onClick={pick(fn)} role="menuitem"><Icon size={20} strokeWidth={2} aria-hidden="true" /><span>{l}</span></button>
                ))}
              </div>
            ))}
            {more ? (
              <div className="gmenu-group" role="group" aria-label="Lainnya">
                <div className="gmenu-h">Lainnya</div>
                {moreItems.map(([l, Icon, fn]) => (
                  <button key={l} className="gmenu-row" onClick={pick(fn)} role="menuitem"><Icon size={20} strokeWidth={2} aria-hidden="true" /><span>{l}</span></button>
                ))}
              </div>
            ) : (
              <button className="gmenu-row more" onClick={() => setMore(true)} aria-expanded="false"><MoreHorizontal size={20} aria-hidden="true" /><span>Lainnya</span></button>
            )}
          </>}
        </div>
        <div className="ldock-pill" ref={pill} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onClickCapture={(e) => { if (justDragged.current) { e.stopPropagation(); e.preventDefault(); } }}>
          <span className="ldock-bar" aria-hidden="true"><span className="ldock-refract" /><span className="ldock-spec" /></span>
          <span className={'ldock-lens' + (active < 0 ? ' off' : '')} ref={lens} aria-hidden="true" />
          {BTN.map(([Icon, label], i) => (
            <button
              key={i}
              ref={(el) => (slots.current[i] = el)}
              className={'ldock-btn' + (i === active ? ' on' : '') + (i === PLUS ? ' plus' : '') + ((i === CASH && menu === 'money') || (i === PLUS && menu === 'add') ? ' open' : '')}
              aria-current={i === active && i !== PLUS ? 'page' : undefined}
              onClick={() => tap(i)}
              onPointerDown={i === PLUS ? pressPlus : undefined} onPointerUp={i === PLUS ? releasePlus : undefined} onPointerLeave={i === PLUS ? releasePlus : undefined} onPointerCancel={i === PLUS ? releasePlus : undefined}
              onContextMenu={i === PLUS ? (e) => { e.preventDefault(); clearTimeout(longT.current); longFired.current = true; setMenu('add'); } : undefined}
              aria-label={label}
              aria-expanded={i === CASH ? menu === 'money' : i === PLUS ? menu === 'add' : undefined}
            >
              {i === CASH && menu === 'money' ? <X size={21} strokeWidth={2.3} aria-hidden="true" /> : <Icon size={i === PLUS ? 30 : 21} strokeWidth={i === PLUS ? 2.3 : 2.1} aria-hidden="true" />}
              {i !== PLUS && <span className="ldock-label" aria-hidden="true">{['Beranda', 'Kartu', '', 'Uang', 'Tiket'][i]}</span>}
            </button>
          ))}
        </div>
        {scan.input}
      </nav>
    </>
  );
}
