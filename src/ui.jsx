import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, useCallback } from 'react';
import { X, ChevronLeft, Delete, Wifi, Eye, EyeOff, Check, Wallet as WalletIcon, Banknote } from 'lucide-react';
import { fmt, uid, clamp } from './lib.js';
import { useStore, ACCOUNT_TYPES } from './store.jsx';
import { designById } from './designs.js';
import { flyHome } from './cardDrag.js';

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
          <Page key={e.key} closing={e.closing} under={under} fly={e.fly} onClose={close}>
            {e.render()}
          </Page>
        ) : (
          <Sheet key={e.key} closing={e.closing} tall={e.tall} onClose={close}>
            {e.render()}
          </Sheet>
        );
      })}
    </NavCtx.Provider>
  );
}

// Page with iOS edge-swipe to go back
function Page({ children, closing, under, fly, onClose }) {
  const ref = useRef(null);
  const drag = useRef(null);
  const [back, setBack] = useState(false);
  // a card page closes by shrinking the card back into its place in the stack
  useLayoutEffect(() => {
    const el = ref.current;
    if (closing && el && (fly || el.dataset.pull === 'go') && !el.style.transform) setBack(flyHome(el));
  }, [closing]);
  const onDown = (ev) => {
    if (ev.clientX > 28 || closing) return;
    drag.current = { x: ev.clientX, dx: 0 };
    ref.current.style.transition = 'none';
  };
  const onMove = (ev) => {
    if (!drag.current) return;
    const dx = Math.max(0, ev.clientX - drag.current.x);
    drag.current.dx = dx;
    ref.current.style.transform = `translateX(${dx}px)`;
  };
  const onUp = () => {
    if (!drag.current) return;
    const { dx } = drag.current;
    drag.current = null;
    const el = ref.current;
    el.style.transition = '';
    if (dx > window.innerWidth * 0.3) {
      el.style.transform = 'translateX(100%)';
      onClose();
    } else el.style.transform = '';
  };
  return (
    <div
      ref={ref}
      className={'page' + (fly ? ' fly' : '') + (closing ? (back ? ' out fly-back' : ' out') : '') + (under ? ' under' : '')}
      onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
    >
      {children}
    </div>
  );
}

// Bottom sheet with drag-to-dismiss from the grip / when scrolled to top
function Sheet({ children, closing, tall, onClose }) {
  const ref = useRef(null);
  const drag = useRef(null);
  const onDown = (ev) => {
    const el = ref.current;
    const fromGrip = ev.clientY - el.getBoundingClientRect().top < 44;
    if (closing || (!fromGrip && el.scrollTop > 0)) return;
    if (ev.target.closest('input,textarea,select,.keypad,.chips,.cat-scroll,.acc-pick,.hscroll,.crop,.range,.pinpad')) return;
    drag.current = { y: ev.clientY, dy: 0, t: Date.now(), grip: fromGrip };
  };
  const onMove = (ev) => {
    const d = drag.current;
    if (!d) return;
    const dy = ev.clientY - d.y;
    if (dy < 0 && !d.moving) return;
    if (!d.moving && dy > 6) { d.moving = true; ref.current.style.transition = 'none'; }
    if (!d.moving) return;
    d.dy = Math.max(0, dy);
    ref.current.style.transform = `translateY(${d.dy}px)`;
    const veil = ref.current.previousElementSibling;
    veil.style.transition = 'none';
    veil.style.opacity = Math.max(0.1, 1 - d.dy / ref.current.offsetHeight);
  };
  const onUp = () => {
    const d = drag.current;
    drag.current = null;
    if (!d?.moving) return;
    const el = ref.current;
    el.style.transition = '';
    const veil = el.previousElementSibling;
    veil.style.transition = 'opacity .3s';
    const v = d.dy / Math.max(1, Date.now() - d.t);
    if (d.dy > el.offsetHeight * 0.28 || v > 0.6) {
      el.style.transform = 'translateY(100%)';
      onClose();
    } else { el.style.transform = ''; veil.style.opacity = ''; }
  };
  return (
    <div className={'sheet-wrap' + (closing ? ' out' : '')}>
      <div className="sheet-backdrop" onClick={onClose} />
      <div
        ref={ref}
        className={'sheet' + (tall ? ' tall' : '')}
        onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
      >
        <div className="sheet-grip" />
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
    const h = t.out ? setTimeout(() => same(() => null), 260) : setTimeout(() => same((x) => ({ ...x, out: true })), 2300);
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
    </div>
  );
}
export const toast = (msg, icon) => toastSet?.({ msg, icon, k: Math.random() });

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

export function Money({ v: target, cur, compact, sign, className = '', style, color, animate }) {
  const { s } = useStore();
  const counted = useCountUp(target);
  const v = animate ? Math.round(counted) : target;
  const cls = color ? (v > 0 ? 'pos' : v < 0 ? 'neg' : '') : '';
  return (
    <span className={`money ${cls} ${className}`} style={style}>
      {fmt(v, { cur: cur || s.currency, compact, sign, hide: s.hide })}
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
    <span className="cat-ico" style={{ width: size, height: size, background: cat.color + '26', fontSize: size * 0.48 }}>
      {cat.icon}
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
    <div className={'seg glide' + (small ? ' sm' : '')} ref={ref}>
      <i className="seg-thumb" aria-hidden="true" />
      {options.map(([v, label]) => (
        <button key={v} className={v === value ? 'on' : ''} onClick={() => onChange(v)}>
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
    <div className="chips" ref={ref}>
      {options.map(([v, label]) => (
        <button key={v} className={'chip' + (v === value ? ' on' : '')} onClick={() => onChange(v)}>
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

export function Keypad({ onKey, calc }) {
  const keys = calc
    ? ['7', '8', '9', '÷', '4', '5', '6', '×', '1', '2', '3', '−', '000', '0', 'del', '+']
    : ['1', '2', '3', '4', '5', '6', '7', '8', '9', '000', '0', 'del'];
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
          aria-label={k === 'del' ? 'Hapus' : k}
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
      <div className="empty-ico">{icon}</div>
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
