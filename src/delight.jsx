// Small rewards for things that went well. Everything here is decoration: it never blocks a tap and it
// stays away with reduced motion.
import { useEffect, useRef, useState } from 'react';
import { calm } from './motion.js';

const layer = () => {
  let el = document.querySelector('.fx');
  if (!el) { el = document.createElement('div'); el.className = 'fx'; el.setAttribute('aria-hidden', 'true'); document.body.append(el); }
  return el;
};
const centre = (el) => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };

// coins jump out of a button, tumble, and fall
export function coins(from, n = 11) {
  if (calm() || !from) return;
  const [x, y] = centre(from), box = layer();
  for (let i = 0; i < n; i++) {
    const c = document.createElement('i');
    c.className = 'fx-coin';
    c.style.left = x + 'px'; c.style.top = y + 'px';
    box.append(c);
    const a = -Math.PI / 2 + ((i + 0.5) / n - 0.5) * 2.1 + (Math.random() - 0.5) * 0.25;
    const v = 90 + Math.random() * 110, dx = Math.cos(a) * v, up = Math.sin(a) * v, s = 0.7 + Math.random() * 0.6;
    const at = (px, py, turn) => `translate(calc(-50% + ${px}px), calc(-50% + ${py}px)) rotateY(${turn}deg) scale(${s})`;
    c.animate([
      { transform: 'translate(-50%, -50%) rotateY(0deg) scale(.2)', easing: 'cubic-bezier(.15,.7,.4,1)' },
      { transform: at(dx, up, 420), offset: 0.42, easing: 'cubic-bezier(.5,0,.9,.5)' },
      { transform: at(dx * 1.5, up + 260, 1080), opacity: 1, offset: 0.9 },
      { transform: at(dx * 1.55, up + 320, 1180), opacity: 0 },
    ], { duration: 950 + Math.random() * 250, fill: 'both' }).finished.catch(() => {}).then(() => c.remove());
  }
}

// the category you picked hops out of the sheet and lands in the note at the top ('.toast-ic')
export function hopToToast(emoji, from) {
  if (calm() || !from || !emoji) return;
  const [x, y] = centre(from), el = document.createElement('span');
  el.className = 'fx-hop';
  el.textContent = emoji;
  el.style.left = x + 'px'; el.style.top = y + 'px';
  layer().append(el);
  // the note appears with the next render: measure it once it is there
  requestAnimationFrame(() => requestAnimationFrame(() => {
    const ic = document.querySelector('.toast-ic'), note = ic?.closest('.toast');
    if (!ic) return el.remove();
    const tx = innerWidth / 2 - note.offsetWidth / 2 + ic.offsetLeft + ic.offsetWidth / 2, ty = note.offsetTop + ic.offsetTop + ic.offsetHeight / 2;
    ic.style.visibility = 'hidden';
    el.animate([
      { transform: 'translate(-50%, -50%) scale(1) rotate(0deg)', easing: 'cubic-bezier(.2,.8,.4,1)' },
      { transform: 'translate(-50%, calc(-50% - 34px)) scale(2) rotate(-12deg)', offset: 0.3, easing: 'cubic-bezier(.6,0,.4,1)' },
      { transform: `translate(calc(-50% + ${tx - x}px), calc(-50% + ${ty - y}px)) scale(1) rotate(0deg)` },
    ], { duration: 620 }).finished.catch(() => {}).then(() => {
      el.remove();
      ic.style.visibility = '';
      ic.animate([{ transform: 'scale(1.5, .6)' }, { transform: 'scale(.85, 1.2)', offset: 0.4 }, { transform: 'none' }], { duration: 420, easing: 'ease-out' });
      note.animate([{ scale: '1' }, { scale: '1.04 .92', offset: 0.3 }, { scale: '1' }], { duration: 380, easing: 'ease-out' });
    });
  }));
}

// typed amount: each new digit drops in, the ones already there stay put
export function Digits({ text }) {
  const total = text.replace(/\D/g, '').length;
  let d = 0;
  return <span className="digits">{[...text].map((ch) => (/\d/.test(ch) ? <i key={'d' + d++}>{ch}</i> : <i key={'s' + (total - d)} className="sep">{ch}</i>))}</span>;
}

// Pull any main screen past its top: the wallet from the app icon peeks in, its coin looks around,
// and drops back inside when you let go.
export function Peek() {
  const ref = useRef(null);
  const [look, setLook] = useState(false);
  useEffect(() => {
    let g = null;
    const el = ref.current;
    const move = (e) => {
      if (!g) return;
      const t = e.touches[0], dx = t.clientX - g.x, dy = t.clientY - g.y;
      if (!g.on) {
        if (Math.hypot(dx, dy) < 7) return;
        if (dy <= Math.abs(dx) * 1.3 || window.scrollY > 0) return stop();
        g.on = true; g.y = t.clientY;
        g.screen = document.querySelector('.app > .screen');
        if (g.screen) { g.screen.style.transition = 'none'; g.screen.style.animation = 'none'; }
        el.style.transition = 'none';
      }
      if (e.cancelable) e.preventDefault();
      const d = 120 * (1 - Math.exp(-Math.max(0, t.clientY - g.y) / 190));
      if (g.screen) g.screen.style.transform = `translateY(${d}px)`;
      el.style.transform = `translate(-50%, ${d - 78}px)`;
      el.style.setProperty('--up', Math.min(1, d / 84));
      const full = d > 70;
      if (full !== g.full) { g.full = full; setLook(full); if (full) navigator.vibrate?.(6); }
    };
    const stop = () => {
      window.removeEventListener('touchmove', move);
      window.removeEventListener('touchend', stop);
      window.removeEventListener('touchcancel', stop);
      const d = g;
      g = null;
      if (!d?.on) return;
      if (d.screen) { d.screen.style.transition = 'transform 620ms var(--spring)'; d.screen.style.transform = ''; setTimeout(() => (d.screen.style.transition = ''), 640); }
      // the wallet waits for the coin before it leaves
      el.style.transition = 'transform 420ms cubic-bezier(.5, -.3, .7, .6) 130ms';
      el.style.transform = '';
      el.style.setProperty('--up', 0);
      if (d.full) { el.classList.add('gulp'); navigator.vibrate?.([8, 60, 12]); setTimeout(() => el.classList.remove('gulp'), 600); }
      setTimeout(() => setLook(false), 300);
    };
    const start = (e) => {
      if (g || calm() || e.touches.length > 1 || window.scrollY > 0 || document.documentElement.dataset.layer) return;
      if (!e.target.closest?.('.app') || e.target.closest('input, textarea, select, .range, .chips')) return;
      g = { x: e.touches[0].clientX, y: e.touches[0].clientY, full: false };
      window.addEventListener('touchmove', move, { passive: false });
      window.addEventListener('touchend', stop);
      window.addEventListener('touchcancel', stop);
    };
    window.addEventListener('touchstart', start, { passive: true });
    return () => { window.removeEventListener('touchstart', start); if (g) stop(); };
  }, []);
  return (
    <div className={'peek' + (look ? ' look' : '')} ref={ref} aria-hidden="true">
      <svg viewBox="0 0 72 62" width="72" height="62">
        <g className="pk-coin">
          <circle cx="36" cy="26" r="18" fill="#c8f169" /><circle cx="36" cy="26" r="14.4" fill="none" stroke="#9fd23f" strokeWidth="2" />
          <g className="pk-eyes" fill="#1b2208"><circle cx="30.5" cy="20" r="2.3" /><circle cx="41.5" cy="20" r="2.3" /></g>
          <path d="M32.6 24.6q3.4 3 6.8 0" fill="none" stroke="#1b2208" strokeWidth="1.8" strokeLinecap="round" />
        </g>
        <g className="pk-bag">
          <rect x="5" y="31" width="62" height="30" rx="10.5" fill="#262a33" stroke="rgba(255,255,255,.14)" /><rect x="16" y="30" width="40" height="3.6" rx="1.8" fill="#0b0c0f" />
          <rect x="13" y="46" width="24" height="3.8" rx="1.9" fill="#c8f169" /><rect x="13" y="52.6" width="14" height="2.8" rx="1.4" fill="#747b8c" />
        </g>
      </svg>
    </div>
  );
}
