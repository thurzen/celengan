import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, useCallback } from 'react';
import { X, ChevronLeft, Delete, Wifi, Eye, EyeOff, Check, Wallet as WalletIcon, Banknote } from 'lucide-react';
import { fmt, uid, clamp } from './lib.js';
import { useStore, ACCOUNT_TYPES, takeUndo } from './store.jsx';
import { FlatIcon } from './icons.jsx';
import { designById } from './designs.js';
import { flyHome } from './cardDrag.js';
import { drag, spring, SPRING, project, rubber } from './spring.js';

// ---------- navigation stack (pages & sheets), wired to the Android back gesture ----------
const NavCtx = createContext(null);
export const useNav = () => useContext(NavCtx);

export const DUR = 460; // iOS-like transition length (ms)

// Back with no page or sheet open: open menus close first ('celengan:back', cancelable), then the app
// returns to Beranda ('celengan:back-root'). On Beranda nothing happens: only home / swipe up leaves.
function backAtRoot() {
  const e = new Event('celengan:back', { cancelable: true });
  window.dispatchEvent(e);
  if (!e.defaultPrevented) window.dispatchEvent(new Event('celengan:back-root'));
}

export function NavProvider({ children }) {
  const [stack, setStack] = useState([]);
  const depth = useRef(0);

  useEffect(() => {
    // a guard entry under the app, so the browser's back at the top level stays in the app
    if (!history.state?.guard && !(history.state?.d > 0)) {
      history.replaceState({ d: 0 }, '');
      history.pushState({ d: 0, guard: 1 }, '');
    }
    const onPop = () => {
      if (depth.current <= 0) {
        if (history.state?.guard) return;
        backAtRoot();
        history.pushState({ d: 0, guard: 1 }, '');
        return;
      }
      // history.go(-n) fires a single popstate: close every layer above the new depth
      const target = Math.min(depth.current - 1, Math.max(0, history.state?.d ?? 0));
      const n = depth.current - target;
      depth.current = target;
      setStack((s) => {
        const open = s.filter((e) => !e.closing);
        const closing = new Set(open.slice(Math.max(0, open.length - n)).map((e) => e.key));
        setTimeout(() => setStack((x) => x.filter((e) => !closing.has(e.key))), DUR);
        return s.map((e) => (closing.has(e.key) ? { ...e, closing: true } : e));
      });
    };
    window.addEventListener('popstate', onPop);
    // Android back (APK): close the top layer, otherwise let the app step back; never exit
    window.__celenganBack = () => { if (depth.current > 0) history.back(); else backAtRoot(); };
    return () => { window.removeEventListener('popstate', onPop); delete window.__celenganBack; };
  }, []);

  // tell CSS what sits on top, so the layer underneath can sink back (iOS card modal)
  const open = stack.filter((e) => !e.closing);
  const top = open[open.length - 1];
  useEffect(() => {
    const h = document.documentElement;
    h.dataset.layer = top ? top.kind : '';
    h.dataset.fly = top?.fly ? '1' : '';
    h.style.setProperty('--sy', window.scrollY + 'px');
    h.style.setProperty('--drag', '0');
    // everything under the top layer is out of reach for taps, focus and screen readers
    document.querySelector('.app')?.toggleAttribute('inert', !!top);
  }, [top?.key]);

  const push = useCallback((kind, render, opts = {}) => {
    depth.current += 1;
    history.pushState({ d: depth.current }, '');
    setStack((s) => [...s, { key: uid(), kind, render, ...opts }]);
  }, []);
  const close = useCallback(() => {
    if (depth.current > 0) history.back();
  }, []);
  const back = useCallback((n) => {
    if (depth.current > 0) history.go(-Math.min(n, depth.current));
  }, []);
  const closeAll = useCallback(() => {
    if (depth.current > 0) history.go(-depth.current);
  }, []);
  const api = {
    page: (render, opts) => push('page', render, opts),
    sheet: (render, opts) => push('sheet', render, opts),
    close,
    closeAll,
    back,
  };

  return (
    <NavCtx.Provider value={api}>
      {children}
      {stack.map((e, i) => {
        const under = open.length && open[open.length - 1] !== e && !e.closing && open.indexOf(e) < open.length - 1;
        return e.kind === 'page' ? (
          <Page key={e.key} closing={e.closing} under={under} fly={e.fly} onClose={close} inert={under || e.closing}>
            {e.render()}
          </Page>
        ) : (
          <Sheet key={e.key} closing={e.closing} tall={e.tall} onClose={close} inert={under || e.closing}>
            {e.render()}
          </Sheet>
        );
      })}
    </NavCtx.Provider>
  );
}

// How far a drag has dismissed the top layer (0..1): the screen underneath rises back with it
const depthTo = (p, live) => {
  const h = document.documentElement;
  h.style.setProperty('--drag', String(clamp(p, 0, 1)));
  h.classList.toggle('dragging', !!live);
};

// Page with iOS edge-swipe to go back: 1:1 with the finger, flick or half-way to leave, catchable
function Page({ children, closing, under, fly, onClose, inert }) {
  const ref = useRef(null);
  const [back, setBack] = useState(false);
  const anim = useRef(null);
  // a card page closes by shrinking the card back into its place in the stack
  useLayoutEffect(() => {
    const el = ref.current;
    if (closing && el && (fly || el.dataset.pull === 'go') && !el.style.transform) setBack(flyHome(el));
  }, [closing]);
  useEffect(() => {
    const el = ref.current;
    let base = 0;
    const set = (x) => { el.style.transform = x ? `translateX(${x}px)` : ''; depthTo(x / innerWidth, true); };
    return drag(el, {
      axis: 'x',
      onDown: (g) => {
        g.edge = g.start - el.getBoundingClientRect().left < 24;
        if (anim.current && !anim.current.done && !el.dataset.gone) { base = anim.current.stop().value; g.edge = true; } else base = 0;
      },
      canStart: (d, g) => g.edge && d > 0 && !el.classList.contains('out'),
      move: (d) => { el.style.animation = 'none'; set(Math.max(0, base + d)); },
      end: ({ delta, velocity }) => {
        const x = Math.max(0, base + delta), w = innerWidth;
        const leave = x + project(velocity, 0.99) > w * 0.5 || velocity > 900;
        anim.current = spring({ from: x, to: leave ? w : 0, velocity, token: SPRING.release, onUpdate: set,
          onDone: () => { depthTo(leave ? 1 : 0, false); if (!leave) el.style.animation = ''; } });
        if (leave) { el.dataset.gone = '1'; onClose(); }
      },
    });
  }, []);
  return (
    <div
      ref={ref}
      className={'page' + (fly ? ' fly' : '') + (closing ? (back ? ' out fly-back' : ' out') : '') + (under ? ' under' : '')}
      inert={inert ? '' : undefined}
    >
      {children}
    </div>
  );
}

// Bottom sheet: drag down from the grip, or anywhere once its content is scrolled to the top.
// Follows the finger 1:1, rubber-bands upward, leaves on a flick or past half its height, catchable.
const NO_DRAG = 'input,textarea,select,.keypad,.chips,.cat-scroll,.acc-pick,.hscroll,.crop,.range,.pinpad,.quick-row,.design-strip,[data-nodrag]';
function Sheet({ children, closing, tall, onClose, inert }) {
  const ref = useRef(null);
  const anim = useRef(null);
  const last = useRef(null);
  // dialog: focus moves in, Tab stays inside, Escape closes, focus returns where it was
  useEffect(() => {
    const el = ref.current;
    last.current = document.activeElement;
    const first = el.querySelector('[autofocus]') || el;
    first.focus({ preventScroll: true });
    const key = (e) => {
      if (e.key === 'Escape') { e.stopPropagation(); onClose(); return; }
      if (e.key !== 'Tab') return;
      const f = [...el.querySelectorAll('button,[href],input,select,textarea,[tabindex]:not([tabindex="-1"])')].filter((x) => !x.disabled && x.offsetParent);
      if (!f.length) return;
      const [a, z] = [f[0], f[f.length - 1]];
      if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); }
      else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
    };
    el.addEventListener('keydown', key);
    return () => { el.removeEventListener('keydown', key); try { last.current?.focus?.({ preventScroll: true }); } catch {} };
  }, []);
  useEffect(() => {
    const el = ref.current, veil = el.previousElementSibling;
    let base = 0;
    const set = (y, live = true) => {
      const h = el.offsetHeight || 1;
      el.style.transform = y ? `translateY(${y}px)` : '';
      veil.style.opacity = String(clamp(1 - y / h, 0, 1));
      depthTo(y / h, live);
    };
    return drag(el, {
      onDown: (g) => {
        g.grip = g.start - el.getBoundingClientRect().top < 44;
        if (anim.current && !anim.current.done) { base = anim.current.stop().value; g.caught = true; } else base = 0;
      },
      canStart: (d, g) => {
        if (el.closest('.out')) return false;
        if (g.caught) return true;
        if (!g.grip && (el.scrollTop > 0 || g.target?.closest?.(NO_DRAG))) return false;
        return d > 0;
      },
      move: (d) => {
        el.style.animation = 'none'; veil.style.animation = 'none';
        const y = base + d;
        set(y < 0 ? rubber(y, el.offsetHeight) : y);
      },
      end: ({ delta, velocity }) => {
        const h = el.offsetHeight, y = Math.max(0, base + delta);
        const leave = y + project(velocity, 0.99) > h * 0.5 || velocity > 900;
        anim.current = spring({ from: base + delta, to: leave ? h : 0, velocity, token: leave ? SPRING.sheet : SPRING.release,
          onUpdate: (v) => set(Math.max(v, base + delta < 0 ? v : 0)), onDone: () => { depthTo(leave ? 1 : 0, false); if (!leave) { el.style.transform = ''; veil.style.opacity = ''; } } });
        if (leave) { el.closest('.sheet-wrap').dataset.gone = '1'; onClose(); }
      },
    });
  }, []);
  return (
    <div className={'sheet-wrap' + (closing ? ' out' : '')} inert={inert ? '' : undefined}>
      <div className="sheet-backdrop" onClick={onClose} aria-hidden="true" />
      <div ref={ref} className={'sheet' + (tall ? ' tall' : '')} role="dialog" aria-modal="true" tabIndex={-1}>
        <button className="sheet-grip" aria-label="Tutup" onClick={onClose} />
        {children}
      </div>
    </div>
  );
}

// Press feedback + collapse helpers
export function useScrollY() {
  const [y, setY] = useState(0);
  useEffect(() => {
    let raf = 0;
    const on = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => setY(window.scrollY));
    };
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  return y;
}

// Shared-element "fly" from a tapped element to its destination (FLIP)
let flyFrom = null;
export const setFlyFrom = (el) => { flyFrom = el ? el.getBoundingClientRect() : null; };
export function useFlyIn() {
  const ref = useRef(null);
  useEffect(() => {
    const from = flyFrom;
    flyFrom = null;
    const el = ref.current;
    if (!from || !el) return;
    const to = el.getBoundingClientRect();
    const sx = from.width / to.width;
    el.style.transformOrigin = 'top left';
    el.style.transform = `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${sx})`;
    el.style.transition = 'none';
    requestAnimationFrame(() => requestAnimationFrame(() => {
      el.style.transition = `transform ${DUR + 80}ms var(--ease-spring)`;
      el.style.transform = '';
    }));
  }, []);
  return ref;
}

// ---------- toast ----------
let toastSet = null;
// what the message says decides the little icon: a check draws itself, a bin shuts its lid, a problem shakes
const toneOf = (m) => (/gagal|dulu|tidak |belum|kurang|ditolak|berbeda/i.test(m) ? 'bad' : /dihapus/i.test(m) ? 'bin' : /✓|tersimpan|tercatat|ditambahkan|diperbarui|disalin|dipulihkan|lunas|berhasil|selesai/i.test(m) ? 'ok' : '');
export function Toaster() {
  const [t, setT] = useState(null);
  toastSet = setT;
  useEffect(() => {
    if (!t) return;
    const same = (next) => setT((x) => (x?.k === t.k ? next(x) : x));
    const h = t.out ? setTimeout(() => same(() => null), 260) : setTimeout(() => same((x) => ({ ...x, out: true })), t.undo ? 5000 : 2300);
    return () => clearTimeout(h);
  }, [t]);
  if (!t) return null;
  const msg = typeof t.msg === 'string' ? t.msg : null;
  const tone = t.icon ? 'pic' : msg ? toneOf(msg) : '';
  return (
    <div className={'toast ' + tone + (t.out ? ' out' : '')} key={t.k} role="status">
      {t.icon && <span className="toast-ic" aria-hidden="true">{t.icon}</span>}
      {tone === 'ok' && <svg className="toast-ic" viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="9.5" /><path d="M5.8 10.4l2.9 2.9 5.6-6" /></svg>}
      {tone === 'bin' && <svg className="toast-ic" viewBox="0 0 20 20" aria-hidden="true"><path className="lid" d="M3.5 5.5h13M8 5.2V3.4h4v1.8" /><path d="M5 8l.8 9h8.4L15 8" /></svg>}
      <span>{msg ? msg.replace(/\s*✓/, '') : t.msg}</span>
      {t.undo && !t.done && (
        <button className="toast-undo" onClick={() => { t.undo(); navigator.vibrate?.(8); setT({ msg: 'Dipulihkan', k: Math.random() }); }}>Urungkan</button>
      )}
    </div>
  );
}
// a "… dihapus" message right after a deletion gets an Urungkan button and stays a little longer
export const toast = (msg, icon) => {
  const undo = typeof msg === 'string' && /dihapus/i.test(msg) ? takeUndo() : null;
  toastSet?.({ msg, icon, undo, k: Math.random() });
};

// ---------- layout bits ----------
export function PageHeader({ title, sub, right, onBack }) {
  const nav = useNav();
  return (
    <div className="page-head">
      <button className="icon-btn" onClick={onBack || nav.close} aria-label="Kembali">
        <ChevronLeft size={22} />
      </button>
      <div className="page-head-title">
        <div>{title}</div>
        {sub && <small>{sub}</small>}
      </div>
      <div className="page-head-right">{right}</div>
    </div>
  );
}

export function SheetHeader({ title, right }) {
  const nav = useNav();
  return (
    <div className="sheet-head">
      <h3>{title}</h3>
      <div className="row gap8">
        {right}
        <button className="icon-btn sm" onClick={nav.close} aria-label="Tutup">
          <X size={18} />
        </button>
      </div>
    </div>
  );
}

// numbers glide to their new value instead of jumping
export function useCountUp(target, ms = 650) {
  const [v, setV] = useState(target);
  const from = useRef(target);
  useEffect(() => {
    const start = performance.now(), a = from.current, b = target;
    if (a === b) return;
    let raf;
    const tick = (now) => {
      const p = Math.min(1, (now - start) / ms);
      const e = 1 - Math.pow(1 - p, 4);
      const x = a + (b - a) * e;
      setV(p < 1 ? x : b);
      from.current = p < 1 ? x : b;
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target]);
  return v;
}

// Money never clips: when the figure is wider than its space it shrinks a little, then switches to
// the short form (Rp12,3 M). Tapping a shortened figure shows the full value.
const FIT = [1, 0.88, 0.76];
export function Money({ v: target, cur, compact, sign, className = '', style, color, animate }) {
  const { s } = useStore();
  const counted = useCountUp(target);
  const v = animate ? Math.round(counted) : target;
  const cls = color ? (v > 0 ? 'pos' : v < 0 ? 'neg' : '') : '';
  const ref = useRef(null);
  const [lvl, setLvl] = useState(0);
  const c = cur || s.currency;
  useEffect(() => setLvl(0), [target, c, s.hide, compact]);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || lvl >= FIT.length || animate && counted !== target) return;
    if (el.scrollWidth > el.clientWidth + 1) setLvl(lvl + 1);
  });
  const short = !compact && lvl >= FIT.length;
  const full = fmt(target, { cur: c, sign });
  return (
    <span ref={ref} className={`money ${cls} ${className}`} title={short ? full : undefined}
      style={lvl && !short ? { ...style, fontSize: FIT[lvl] + 'em' } : style}
      onClick={short ? (e) => { e.stopPropagation(); toast(full); } : undefined} role={short ? 'button' : undefined} aria-label={short ? full : undefined}>
      {fmt(v, { cur: c, compact: compact || short, sign, hide: s.hide })}
    </span>
  );
}

export function HideToggle() {
  const { s, setSettings } = useStore();
  const flip = () => {
    const c = document.documentElement.classList;
    c.remove('veil'); void document.documentElement.offsetWidth; c.add('veil');
    setTimeout(() => c.remove('veil'), 520);
    navigator.vibrate?.(6);
    setSettings({ hide: !s.hide });
  };
  return (
    <button className="icon-btn ghost sm" onClick={flip} aria-label={s.hide ? 'Tampilkan nominal' : 'Sembunyikan nominal'}>
      <span className="blink" key={String(!!s.hide)}>{s.hide ? <EyeOff size={17} /> : <Eye size={17} />}</span>
    </button>
  );
}

export function CatIcon({ cat, size = 40 }) {
  return (
    <span className="cat-ico" style={{ width: size, height: size, background: cat.color + '26', color: cat.color }}>
      <FlatIcon icon={cat.icon || cat.id} size={Math.round(size * 0.48)} />
    </span>
  );
}

export function Segmented({ value, onChange, options, small }) {
  const ref = useRef(null);
  // one thumb glides to the chosen button instead of each button lighting up
  const place = (still) => {
    const thumb = ref.current?.firstElementChild, b = ref.current?.querySelector('button.on');
    if (!thumb) return;
    if (still) thumb.style.transition = 'none';
    thumb.style.opacity = b ? 1 : 0;
    if (b) { thumb.style.width = b.offsetWidth + 'px'; thumb.style.transform = `translateX(${b.offsetLeft}px)`; }
    if (still) { void thumb.offsetWidth; thumb.style.transition = ''; }
  };
  const shown = useRef(false);
  useLayoutEffect(() => { place(!shown.current); shown.current = true; }, [value, options.length]);
  useEffect(() => {
    let w = ref.current.offsetWidth;
    const ro = new ResizeObserver(() => { const n = ref.current?.offsetWidth; if (n !== w) { w = n; place(true); } });
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return (
    <div className={'seg glide' + (small ? ' sm' : '')} ref={ref} role="radiogroup">
      <i className="seg-thumb" aria-hidden="true" />
      {options.map(([v, label]) => (
        <button key={v} className={v === value ? 'on' : ''} onClick={() => onChange(v)} role="radio" aria-checked={v === value}>
          {label}
        </button>
      ))}
    </div>
  );
}

export function Chips({ value, onChange, options }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current, b = el?.querySelector('.on');
    if (b && el.scrollWidth > el.clientWidth) el.scrollTo({ left: b.offsetLeft - el.offsetLeft - (el.clientWidth - b.offsetWidth) / 2, behavior: 'smooth' });
  }, [value]);
  return (
    <div className="chips" ref={ref} role="radiogroup">
      {options.map(([v, label]) => (
        <button key={v} className={'chip' + (v === value ? ' on' : '')} onClick={() => onChange(v)} role="radio" aria-checked={v === value}>
          {label}
        </button>
      ))}
    </div>
  );
}

export function Progress({ value, max, color, marker, h = 8 }) {
  const p = max > 0 ? clamp(value / max, 0, 1) : 0;
  return (
    <div className="bar" style={{ height: h }}>
      <div className="bar-fill" style={{ width: p * 100 + '%', background: color || 'var(--accent)' }} />
      {marker != null && <div className="bar-marker" style={{ left: clamp(marker, 0, 1) * 100 + '%' }} />}
    </div>
  );
}

export function Ring({ value, max, size = 44, stroke = 5, color = 'var(--accent)', children }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const p = max > 0 ? clamp(value / max, 0, 1) : 0;
  return (
    <div className="ring" style={{ width: size, height: size }}>
      <svg width={size} height={size}>
        <circle cx={size / 2} cy={size / 2} r={r} stroke="var(--line)" strokeWidth={stroke} fill="none" />
        {p > 0 && <circle
          cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth={stroke} fill="none" strokeLinecap="round"
          strokeDasharray={`${c * p} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`}
          style={{ transition: 'stroke-dasharray .6s ease' }}
        />}
      </svg>
      <div className="ring-in">{children}</div>
    </div>
  );
}

// Donut built from separate rounded arcs with small gaps between them
export function Donut({ data, size = 230, stroke = 26, children, active, onPick }) {
  const total = data.reduce((a, d) => a + d.value, 0);
  const r = (size - stroke) / 2 - 4;
  const cx = size / 2;
  const C = 2 * Math.PI * r;
  // round caps add stroke/2 on each end, so reserve that plus a small visible gap
  const multi = data.filter((d) => d.value > 0).length > 1;
  const gap = multi ? stroke + 7 : 0;
  let acc = 0;
  return (
    <div className="donut" style={{ width: size, height: size }}>
      <svg width={size} height={size}>
        <circle cx={cx} cy={cx} r={r} stroke="var(--line)" strokeWidth={stroke} fill="none" opacity=".5" />
        {total > 0 &&
          data.map((d) => {
            const len = (d.value / total) * C;
            const seg = Math.max(0.01, len - gap);
            const off = acc;
            acc += len;
            const dim = active && active !== d.id;
            return (
              <circle
                key={d.id}
                cx={cx} cy={cx} r={r} fill="none" stroke={d.color}
                strokeWidth={active === d.id ? stroke + 6 : stroke}
                strokeLinecap={multi ? 'round' : 'butt'}
                strokeDasharray={`${seg} ${C - seg}`}
                strokeDashoffset={-off - gap / 2}
                transform={`rotate(-90 ${cx} ${cx})`}
                opacity={dim ? 0.28 : 1}
                style={{ transition: 'opacity .25s, stroke-width .25s', cursor: 'pointer' }}
                onClick={() => onPick?.(d.id)}
              />
            );
          })}
      </svg>
      <div className="donut-in">{children}</div>
    </div>
  );
}

// smooth area chart (net worth etc.)
export function AreaChart({ points, height = 120, color = 'var(--accent)', labels }) {
  const ref = useRef(null);
  const [w, setW] = useState(320);
  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width));
    if (ref.current) ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  if (points.length < 2) return <div ref={ref} className="muted small center" style={{ padding: '6px 0 4px' }}>Grafik muncul setelah ada data 2 bulan</div>;
  const min = Math.min(...points), max = Math.max(...points);
  const pad = (max - min) * 0.15 || Math.abs(max) * 0.1 || 1;
  const lo = min - pad, hi = max + pad;
  const H = height - 18;
  const xy = points.map((v, i) => [(i / (points.length - 1)) * (w - 8) + 4, H - ((v - lo) / (hi - lo)) * (H - 8) - 4]);
  let d = `M${xy[0][0]},${xy[0][1]}`;
  for (let i = 1; i < xy.length; i++) {
    const [x0, y0] = xy[i - 1], [x1, y1] = xy[i];
    const mx = (x0 + x1) / 2;
    d += ` C${mx},${y0} ${mx},${y1} ${x1},${y1}`;
  }
  const gid = 'g' + uid();
  const last = xy[xy.length - 1];
  return (
    <div ref={ref} style={{ width: '100%' }}>
      <svg width={w} height={height}>
        <defs>
          <linearGradient id={gid} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor={color} stopOpacity=".35" />
            <stop offset="1" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={`${d} L${last[0]},${H} L${xy[0][0]},${H} Z`} fill={`url(#${gid})`} />
        <path d={d} fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round" />
        <circle cx={last[0]} cy={last[1]} r="4.5" fill={color} stroke="var(--surface)" strokeWidth="2" />
        {labels?.map((l, i) =>
          l ? (
            <text key={i} x={xy[i][0]} y={height - 3} textAnchor={i === 0 ? 'start' : i === labels.length - 1 ? 'end' : 'middle'} className="axis-label">
              {l}
            </text>
          ) : null,
        )}
      </svg>
    </div>
  );
}

export function Bars({ items, height = 130, color = 'var(--accent)', highlight }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <div className="bars" style={{ height }}>
      {items.map((it, i) => (
        <div key={i} className="bars-col">
          <div className="bars-track">
            <div
              className="bars-fill"
              style={{ height: (it.value / max) * 100 + '%', background: i === highlight ? color : 'var(--bar-dim)' }}
            />
          </div>
          <span className="axis-label">{it.label}</span>
        </div>
      ))}
    </div>
  );
}

// ---------- form bits ----------
export function Field({ label, children, hint }) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      {children}
      {hint && <span className="field-hint">{hint}</span>}
    </label>
  );
}

// Whole number that may be empty while typing; limits apply when you leave the box
export function NumInput({ value, onChange, min = 0, max = 9999, ...rest }) {
  const [txt, setTxt] = useState(value ? String(value) : '');
  useEffect(() => { if (Number(txt || 0) !== Number(value || 0)) setTxt(value ? String(value) : ''); }, [value]);
  return (
    <input {...rest} inputMode="numeric" value={txt} onFocus={(e) => e.target.select()}
      onChange={(e) => { const t = e.target.value.replace(/\D/g, '').slice(0, String(max).length); setTxt(t); onChange(t === '' ? '' : Math.min(max, Number(t))); if (Number(t) > max) setTxt(String(max)); }}
      onBlur={() => { const v = Math.max(min, Math.min(max, Number(txt) || min)); setTxt(String(v)); onChange(v); }} />
  );
}

export function MoneyInput({ value, onChange, placeholder = '0', cur }) {
  const { s } = useStore();
  const c = cur || s.currency;
  const [txt, setTxt] = useState(value ? Number(value).toLocaleString('id-ID') : '');
  const last = useRef(value);
  useEffect(() => {
    if (value !== last.current) {
      last.current = value;
      setTxt(value ? Number(value).toLocaleString('id-ID') : '');
    }
  }, [value]);
  return (
    <div className="money-input">
      <span>{c === 'IDR' ? 'Rp' : c}</span>
      <input
        inputMode="decimal"
        value={txt}
        placeholder={placeholder}
        onChange={(e) => {
          const raw = e.target.value.replace(/[^\d,]/g, '');
          const [i, d] = raw.split(',');
          const n = Number((i || '0') + (d != null ? '.' + d.slice(0, 2) : ''));
          setTxt(i ? Number(i).toLocaleString('id-ID') + (d != null ? ',' + d.slice(0, 2) : '') : '');
          last.current = n;
          onChange(n);
        }}
      />
    </div>
  );
}

// Big custom keypad for the quick-add sheet
// evaluate "45000+12500*2" left to right with × ÷ before + −
export function evalExpr(expr) {
  const toks = String(expr).match(/\d+|[+\-×÷]/g) || [];
  const nums = [], ops = [];
  for (const t of toks) (/\d/.test(t) ? nums : ops).push(/\d/.test(t) ? Number(t) : t);
  if (!nums.length) return 0;
  const n2 = [nums[0]], o2 = [];
  ops.forEach((op, i) => {
    const b = nums[i + 1];
    if (b === undefined) return;
    if (op === '×') n2[n2.length - 1] *= b;
    else if (op === '÷') n2[n2.length - 1] = b ? n2[n2.length - 1] / b : n2[n2.length - 1];
    else { n2.push(b); o2.push(op); }
  });
  return Math.round(o2.reduce((acc, op, i) => (op === '+' ? acc + n2[i + 1] : acc - n2[i + 1]), n2[0]));
}

export function Keypad({ onKey, calc, decimal }) {
  // currencies with cents get a comma where Rupiah has 000
  const z = decimal ? ',' : '000';
  const keys = calc
    ? ['7', '8', '9', '÷', '4', '5', '6', '×', '1', '2', '3', '−', z, '0', 'del', '+']
    : ['1', '2', '3', '4', '5', '6', '7', '8', '9', z, '0', 'del'];
  return (
    <div className={'keypad' + (calc ? ' calc' : '')}>
      {keys.map((k) => (
        <button
          key={k}
          className={'key' + (/[+−×÷]/.test(k) ? ' op' : '')}
          onClick={() => {
            navigator.vibrate?.(8);
            onKey(k);
          }}
          aria-label={k === 'del' ? 'Hapus angka' : k === ',' ? 'Koma' : k}
        >
          {k === 'del' ? <Delete size={22} /> : k}
        </button>
      ))}
    </div>
  );
}

export function Confirm({ title, body, yes = 'Hapus', onYes, danger = true }) {
  const nav = useNav();
  return (
    <div className="pad">
      <h3 style={{ marginBottom: 6 }}>{title}</h3>
      <p className="muted" style={{ marginBottom: 18 }}>{body}</p>
      <div className="row gap8">
        <button className="btn ghost grow" onClick={nav.close}>Batal</button>
        <button
          className={'btn grow ' + (danger ? 'danger' : 'primary')}
          onClick={() => {
            nav.close();
            setTimeout(onYes, 50);
          }}
        >
          {yes}
        </button>
      </div>
    </div>
  );
}

export function Empty({ icon, title, body, action }) {
  return (
    <div className="empty">
      <div className="empty-ico"><FlatIcon icon={icon} size={28} /></div>
      <b>{title}</b>
      {body && <p className="muted small">{body}</p>}
      {action}
    </div>
  );
}

export function ColorPicker({ value, onChange, colors }) {
  return (
    <div className="swatches">
      {colors.map((c) => (
        <button key={c} className={'swatch' + (c === value ? ' on' : '')} style={{ background: c }} onClick={() => onChange(c)} aria-label={c}>
          {c === value && <Check size={14} color="#fff" />}
        </button>
      ))}
    </div>
  );
}

// ---------- card visual ----------
export function CardVisual({ account, compact, balanceText, badge }) {
  const d = designById(account.design);
  const style = account.photo
    ? { backgroundImage: `url(${account.photo})`, backgroundSize: 'cover', backgroundPosition: 'center', color: '#fff' }
    : { background: d.bg, color: d.fg };
  const t = ACCOUNT_TYPES[account.type];
  if (account.photo || d.full) {
    // a real card photo already shows the bank, chip and logo: only add the balance
    return (
      <div className={'cardv photo' + (compact ? ' compact' : '')} style={style}>
        <div className="cardv-sheen" />
        {compact && <div className="cardv-top"><div className="cardv-inst">{account.institution || account.name}</div></div>}
        {!compact && (balanceText || badge) && <div className="cardv-photo-row">{badge}{balanceText && <div className="cardv-photo-bal">{balanceText}</div>}</div>}
      </div>
    );
  }
  return (
    <div className={'cardv' + (compact ? ' compact' : '')} style={style}>
      <div className="cardv-sheen" />
      <div className="cardv-top">
        <div>
          <div className="cardv-inst">{account.institution || account.name}</div>
          {account.institution && <div className="cardv-name">{account.name}</div>}
        </div>
        <div className="cardv-type">{t?.short}</div>
      </div>
      {!compact && (
        <>
          <div className="cardv-mid">
            {(account.type === 'bank' || account.type === 'credit') && <div className="chip-gfx" />}
            {account.type === 'ewallet' && <div className="ew-gfx"><WalletIcon size={19} /></div>}
            {account.type === 'cash' && <div className="ew-gfx"><Banknote size={20} /></div>}
            {account.type !== 'cash' && <Wifi size={20} style={{ transform: 'rotate(90deg)', opacity: 0.8 }} />}
          </div>
          <div className="cardv-bottom">
            <div className="cardv-num">{account.last4 ? '•••• ' + account.last4 : t?.label}</div>
            {balanceText && <div className="cardv-bal">{balanceText}</div>}
          </div>
        </>
      )}
    </div>
  );
}

// A tip shown once, in place, where it helps (replaces the first-run slideshow). Dismissed for good.
export function Hint({ id, children }) {
  const { s, setSettings } = useStore();
  if (s.hints?.[id]) return null;
  return (
    <div className="hint" role="note">
      <span className="grow">{children}</span>
      <button className="hint-x" aria-label="Mengerti" onClick={() => setSettings({ hints: { ...(s.hints || {}), [id]: 1 } })}>Mengerti</button>
    </div>
  );
}
