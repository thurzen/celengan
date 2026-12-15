// Siang / malam: a small sky you tap. The sun rolls over, its rays fold in, a shadow slides across and leaves a
// crescent, clouds sink and stars come out one by one, while the new theme pours over the screen like liquid.
import { flushSync } from 'react-dom';
import { useStore } from './store.jsx';

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// closed smooth curve around (x, y); every point sways on its own rhythm and settles as the pool fills the screen
function blob(x, y, r, t, sway) {
  const N = 16, pts = [];
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2;
    const w = 1 + sway * (0.55 * Math.sin(a * 3 + t * 5) + 0.3 * Math.sin(a * 5 - t * 7 + 1.3) + 0.25 * Math.cos(a * 2 + t * 3));
    pts.push([x + Math.cos(a) * r * w, y + Math.sin(a) * r * w]);
  }
  let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < N; i++) {
    const [p0, p1, p2, p3] = [pts[(i + N - 1) % N], pts[i], pts[(i + 1) % N], pts[(i + 2) % N]];
    d += ` C${(p1[0] + (p2[0] - p0[0]) / 6).toFixed(1)},${(p1[1] + (p2[1] - p0[1]) / 6).toFixed(1)} ${(p2[0] - (p3[0] - p1[0]) / 6).toFixed(1)},${(p2[1] - (p3[1] - p1[1]) / 6).toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
  }
  return `path("${d} Z")`;
}

// stars (night) or drifting light (day) over the page for a moment
function skyFx(night) {
  const el = document.createElement('div');
  el.className = 'sky-fx ' + (night ? 'night' : 'day');
  el.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < (night ? 22 : 3); i++) {
    const p = document.createElement('i');
    p.style.cssText = night
      ? `left:${(i * 37 + 11) % 97}%;top:${(i * 53 + 7) % 78}%;--s:${(1.4 + (i % 4) * 0.9).toFixed(1)}px;--d:${180 + ((i * 71) % 520)}ms`
      : `top:${12 + i * 24}%;--w:${170 - i * 28}px;--d:${120 + i * 170}ms`;
    el.append(p);
  }
  if (night) el.append(document.createElement('b')); // one shooting star
  document.body.append(el);
  setTimeout(() => el.remove(), 1900);
}

function pour(x, y, apply, night) {
  if (!document.startViewTransition || calm()) { apply(); if (!calm()) skyFx(night); return; }
  const root = document.documentElement;
  root.classList.add('sky-run');
  const vt = document.startViewTransition(apply);
  vt.ready.then(() => {
    skyFx(night);
    const R = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)) * 1.35;
    const F = 30, frames = [];
    for (let i = 0; i <= F; i++) {
      const t = i / F, p = t < 0.5 ? 3.2 * t ** 2.6 : 1 - (-2 * t + 2) ** 2.4 / 2; // slow drop, quick flow, soft landing
      frames.push(blob(x, y, Math.max(0.5, R * Math.min(1, p)), t, 0.17 * Math.sin(Math.PI * Math.min(1, t * 1.15)) + 0.02));
    }
    root.animate({ clipPath: frames }, { duration: 980, easing: 'linear', pseudoElement: '::view-transition-new(root)' });
  }).catch(() => {});
  vt.finished.finally(() => root.classList.remove('sky-run'));
}

export function SkyToggle() {
  const { s, setSettings } = useStore();
  const dark = s.theme === 'dark' || (s.theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  const press = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    const next = !dark;
    navigator.vibrate?.(next ? [6, 60, 12] : [12, 60, 6]);
    pour(r.left + (next ? r.width - 17 : 17), r.top + r.height / 2, () => {
      document.documentElement.dataset.theme = next ? 'dark' : 'light';
      flushSync(() => { setSettings({ theme: next ? 'dark' : 'light' }); });
    }, next);
  };
  return (
    <button className={'sky' + (dark ? ' night' : '')} onClick={press} role="switch" aria-checked={dark} aria-label="Mode malam">
      <span className="sky-track" aria-hidden="true">
        <span className="sky-stars">{[[9, 9], [17, 20], [24, 8], [12, 25], [29, 17]].map(([x, y], i) => <i key={i} style={{ left: x, top: y, '--i': i }} />)}</span>
        <span className="sky-cloud a" /><span className="sky-cloud b" />
        <span className="sky-orb" key={dark ? 'n' : 'd'}>
          <svg viewBox="-20 -20 40 40" width="40" height="40">
            <g className="sky-rays">{Array.from({ length: 8 }, (_, i) => <path key={i} d="M0 -15.4 V-12.6" transform={`rotate(${i * 45})`} />)}</g>
            <mask id="sky-cut"><rect x="-20" y="-20" width="40" height="40" fill="#fff" /><circle className="sky-shade" r="8.6" fill="#000" /></mask>
            <circle className="sky-body" r="10" mask="url(#sky-cut)" />
            <g className="sky-crater" mask="url(#sky-cut)"><circle cx="-4.6" cy="2.6" r="1.7" /><circle cx="-1.6" cy="6.6" r="1.1" /><circle cx="-6.6" cy="-2.2" r="1" /></g>
          </svg>
        </span>
      </span>
    </button>
  );
}
