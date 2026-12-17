// A card page is a card lifted out of a stack. Pull it down and it follows the finger while the stack opens up
// underneath; let go and it slips back into its slot, then the cards below close over it.
// Markup: the stack holds [data-tile=id], the page holds [data-card=id].
import { useEffect, useRef } from 'react';
import { calm } from './motion.js';

export const LAND = 460; // how long the flight home takes; the page is gone right after
const FAR = 96; // px of pull that count as "put it back"

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const face = (el) => el.querySelector('.cardv, .pass') || el;

// the empty slot in the stack, and the cards lying on top of it
function slotFor(card) {
  const tile = [...document.querySelectorAll('[data-tile]')].find((t) => t.dataset.tile === card.dataset.card);
  if (!tile) return null;
  const at = tile.getBoundingClientRect();
  if (at.top < 60 || at.top > innerHeight - 170) tile.scrollIntoView({ block: 'center', behavior: 'instant' });
  const after = [];
  for (let n = tile.nextElementSibling; n; n = n.nextElementSibling) after.push(n);
  const r = face(tile).getBoundingClientRect(), next = after[0]?.getBoundingClientRect(), c = face(card);
  const tall = c.offsetHeight * (r.width / c.offsetWidth);
  const gap = next ? clamp(tall - (next.top - r.top) + 10, 0, 260) : 0;
  tile.style.visibility = 'hidden';
  return {
    tile,
    open(p, ms = 0) {
      after.forEach((a, i) => {
        a.style.transition = ms ? `transform ${ms}ms var(--ease-out)` : 'none';
        a.style.transform = `translateY(${(gap + i * 5) * p}px)`;
      });
    },
    shut(landed) {
      tile.style.visibility = '';
      after.forEach((a, i) => {
        a.style.transition = `transform 620ms var(--spring) ${i * 26}ms`;
        a.style.transform = '';
      });
      if (landed && !calm()) face(tile).animate([{ transform: 'scale(1.015, .97)' }, { transform: 'scale(.995, 1.012)', offset: 0.45 }, { transform: 'none' }], { duration: 420, easing: 'ease-out' });
      setTimeout(() => after.forEach((a) => (a.style.transition = '')), 700 + after.length * 26);
    },
  };
}

// The list underneath sits shifted while an ordinary page covers it: put it straight, unseen, before we show it
function steady() {
  const h = document.documentElement, app = document.querySelector('.app');
  if (h.dataset.fly === '1' || !app) return;
  app.style.transition = 'none';
  h.dataset.fly = '1';
  app.getBoundingClientRect();
  requestAnimationFrame(() => (app.style.transition = ''));
}

// Closing a card page, by back or by letting go: fly home. False when there is no slot to fly to.
export function flyHome(page) {
  const card = page.querySelector('[data-card]');
  if (!card) return false;
  const slot = card.__slot || slotFor(card);
  card.__slot = null;
  if (!slot) {
    if (page.dataset.pull !== 'go') return false;
    card.style.transition = `transform ${LAND}ms cubic-bezier(.5, 0, .9, .6)`;
    card.style.transform = `translateY(${innerHeight}px) rotate(6deg)`;
    return true;
  }
  // measure the card at rest, put it back where the finger left it, then send it to the slot
  const now = card.style.transform;
  card.style.transition = 'none';
  card.style.transform = 'none';
  const box = card.getBoundingClientRect(), f = face(card).getBoundingClientRect();
  card.style.transformOrigin = '50% 50%';
  card.style.transform = now || 'none';
  card.getBoundingClientRect();
  const to = face(slot.tile).getBoundingClientRect(), s = to.width / f.width;
  const bx = box.left + box.width / 2, by = box.top + box.height / 2;
  const fx = f.left + f.width / 2, tx = to.left + to.width / 2;
  slot.open(1, 220);
  card.style.transition = `transform ${LAND}ms var(--ease-spring)`;
  card.style.transform = `translate(${tx - bx - s * (fx - bx)}px, ${to.top - by - s * (f.top - by)}px) scale(${s})`;
  setTimeout(() => { slot.shut(true); navigator.vibrate?.(9); }, LAND - 15);
  return true;
}

// onStep(step, dir) moves to a neighbouring card; canStep(step) says whether there is one
export function useCardDrag(ref, { close, onStep, canStep }) {
  const cb = useRef();
  cb.current = { close, onStep, canStep };
  useEffect(() => {
    const card = ref.current, page = card?.closest('.page');
    if (!page) return;
    let g = null, eat = false;
    const spring = (ms = 560) => `transform ${ms}ms var(--spring)`;

    const start = (x, y, target) => {
      if (page.classList.contains('out') || page.classList.contains('under') || page.dataset.pull === 'go' || x <= 28) return;
      const on = card.contains(target);
      if (!on && (page.scrollTop > 0 || target.closest('input, textarea, select, .chips'))) return;
      g = { x, y, on, axis: null, lx: x, ly: y, lt: performance.now(), vx: 0, vy: 0, dy: 0, armed: false };
    };

    const move = (x, y, e) => {
      if (!g) return;
      const dx = x - g.x, dy = y - g.y;
      if (!g.axis) {
        if (Math.hypot(dx, dy) < 7) return;
        if (Math.abs(dx) > Math.abs(dy) && g.on && cb.current.onStep) g.axis = 'x';
        else if (dy > Math.abs(dx) && page.scrollTop <= 0) { g.axis = 'y'; lift(); }
        else { g = null; return; }
        g.x = x; g.y = y; // count from here, so the card doesn't jump
        card.style.transition = 'none';
        card.style.transformOrigin = '50% 50%';
      }
      if (e.cancelable) e.preventDefault();
      const t = performance.now(), dt = Math.max(1, t - g.lt);
      g.vx = g.vx * 0.6 + ((x - g.lx) / dt) * 0.4;
      g.vy = g.vy * 0.6 + ((y - g.ly) / dt) * 0.4;
      g.lx = x; g.ly = y; g.lt = t;
      if (g.axis === 'x') slide(x - g.x); else pull(x - g.x, y - g.y);
    };

    const slide = (dx) => {
      const d = cb.current.canStep(dx < 0 ? -1 : 1) ? dx : Math.sign(dx) * 46 * (1 - Math.exp(-Math.abs(dx) / 110));
      card.style.transform = `translateX(${d}px) rotate(${d * 0.028}deg)`;
    };

    const lift = () => {
      steady();
      card.__slot = slotFor(card);
      page.dataset.pull = 'on';
      g.kids = [...card.parentElement.children].filter((k) => k !== card);
      g.kids.forEach((k) => (k.style.transition = 'none'));
    };
    const pull = (dx, dy) => {
      const down = dy > 0 ? dy : dy * 0.15, p = clamp(down / (innerHeight * 0.34), 0, 1);
      g.dy = down;
      card.style.transform = `translate(${dx * 0.6}px, ${down * 0.86}px) rotate(${clamp(dx * 0.035 + g.vx * 3, -9, 9)}deg) scale(${1 - p * 0.07})`;
      page.style.background = `color-mix(in srgb, var(--bg) ${Math.round((1 - Math.min(1, p * 1.25)) * 100)}%, transparent)`;
      for (const k of g.kids) { k.style.opacity = clamp(1 - p * 2.4, 0, 1); k.style.transform = `translateY(${down * 0.3}px)`; }
      card.__slot?.open(p);
      const armed = down > FAR;
      if (armed !== g.armed) { g.armed = armed; if (armed) navigator.vibrate?.(6); }
    };

    const end = () => {
      const d = g;
      g = null;
      if (!d?.axis) return;
      eat = true;
      setTimeout(() => (eat = false), 320);
      const stale = performance.now() - d.lt > 90; // the finger rested before letting go: no fling
      if (d.axis === 'x') {
        const dx = d.lx - d.x, step = dx < 0 ? -1 : 1, can = cb.current.canStep(step);
        if (can && (Math.abs(dx) > 70 || (!stale && d.vx * step > 0.45 && Math.abs(dx) > 18))) {
          card.style.transition = 'transform 150ms ease-in';
          card.style.transform = `translateX(${step * innerWidth * 1.05}px) rotate(${step * 9}deg)`;
          setTimeout(() => { card.style.transition = 'none'; card.style.transform = ''; cb.current.onStep(step, step < 0 ? 'from-r' : 'from-l'); }, 150);
          return;
        }
        if (!can) navigator.vibrate?.([6, 40, 6]);
        card.style.transition = spring();
        card.style.transform = '';
        return;
      }
      if (d.dy > FAR || (!stale && d.vy > 0.55 && d.dy > 24)) {
        page.dataset.pull = 'go';
        cb.current.close();
        return;
      }
      // not far enough: everything springs back where it was
      page.dataset.pull = 'rest';
      card.style.transition = spring();
      card.style.transform = '';
      page.style.transition = 'background .3s';
      page.style.background = '';
      setTimeout(() => { if (page.dataset.pull === 'rest') page.style.transition = ''; }, 320);
      d.kids.forEach((k) => { k.style.transition = `opacity .3s, ${spring(480)}`; k.style.opacity = ''; k.style.transform = ''; });
      setTimeout(() => { if (page.dataset.pull === 'rest') d.kids.forEach((k) => (k.style.transition = '')); }, 500);
      card.__slot?.shut(false);
      card.__slot = null;
    };

    const ts = (e) => { if (e.touches.length > 1) return end(); const p = e.touches[0]; start(p.clientX, p.clientY, e.target); };
    const tm = (e) => move(e.touches[0].clientX, e.touches[0].clientY, e);
    const md = (e) => { if (e.pointerType === 'mouse' && e.button === 0) start(e.clientX, e.clientY, e.target); };
    const mm = (e) => { if (e.pointerType === 'mouse') move(e.clientX, e.clientY, e); };
    const mu = (e) => { if (e.pointerType === 'mouse') end(); };
    const click = (e) => { if (eat) { e.stopPropagation(); e.preventDefault(); } };
    page.addEventListener('touchstart', ts, { passive: true });
    page.addEventListener('touchmove', tm, { passive: false });
    page.addEventListener('touchend', end);
    page.addEventListener('touchcancel', end);
    page.addEventListener('pointerdown', md);
    window.addEventListener('pointermove', mm);
    window.addEventListener('pointerup', mu);
    page.addEventListener('click', click, true);
    return () => {
      page.removeEventListener('touchstart', ts); page.removeEventListener('touchmove', tm);
      page.removeEventListener('touchend', end); page.removeEventListener('touchcancel', end);
      page.removeEventListener('pointerdown', md); page.removeEventListener('click', click, true);
      window.removeEventListener('pointermove', mm); window.removeEventListener('pointerup', mu);
      if (card.__slot) { card.__slot.shut(false); card.__slot = null; }
    };
  }, []);
}
