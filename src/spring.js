// One spring engine for the whole app: sheets, pages, cards, tabs, calendar and toasts.
// Tokens are (duration, bounce) like Motion; a spring with bounce 0 never overshoots.
// Every animation can be caught mid-flight: stop() hands back its position and velocity.
import { calm } from './motion.js';

const tok = (duration, bounce) => ({ duration, bounce });
export const SPRING = {
  press: tok(0.2, 0),
  tab: tok(0.35, 0.1),
  menu: tok(0.25, 0),
  sheet: tok(0.4, 0),       // opened by a tap
  page: tok(0.42, 0),
  layout: tok(0.4, 0.1),
  release: tok(0.5, 0.2),   // after a drag or flick: carries the finger's velocity
  card: tok(0.48, 0.15),
  land: tok(0.37, 0.1),     // a card page flying back into its slot
  calendar: tok(0.45, 0.08),
  toast: tok(0.35, 0.12),
};

// duration/bounce -> angular frequency and damping ratio
export const params = ({ duration, bounce }) => {
  const b = calm() ? 0 : bounce;
  return { omega: (2 * Math.PI) / Math.max(0.05, calm() ? Math.min(duration, 0.25) : duration), zeta: 1 - b };
};

// Animate one number. onUpdate(value) runs every frame; returns a handle you can stop() and read.
export function spring({ from, to, velocity = 0, token = SPRING.release, onUpdate, onDone }) {
  const { omega, zeta } = params(token);
  const k = omega * omega, c = 2 * zeta * omega;
  const h = { value: from, velocity, done: false, to };
  let last = performance.now(), raf = 0;
  const range = Math.max(1, Math.abs(to - from));
  const tick = (now) => {
    const dt = Math.min(0.032, (now - last) / 1000);
    last = now;
    for (let n = 0; n < 4; n++) { const a = -k * (h.value - h.to) - c * h.velocity; h.velocity += (a * dt) / 4; h.value += (h.velocity * dt) / 4; }
    if (Math.abs(h.value - h.to) < Math.max(0.3, range * 0.001) && Math.abs(h.velocity) < 6) {
      h.value = h.to; h.velocity = 0; h.done = true; onUpdate?.(h.value); onDone?.(); return;
    }
    onUpdate?.(h.value);
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);
  h.stop = () => { cancelAnimationFrame(raf); h.done = true; return h; };
  // jump to the end at once (hidden tab, reduced motion tests)
  h.finish = () => { cancelAnimationFrame(raf); if (!h.done) { h.value = h.to; h.done = true; onUpdate?.(h.value); onDone?.(); } };
  return h;
}

// Velocity of the last ~80 ms of movement, in px/s (not the average since touch-down)
export function tracker() {
  let pts = [];
  return {
    add(x, t = performance.now()) { pts.push([t, x]); while (pts.length > 2 && t - pts[0][0] > 80) pts.shift(); },
    velocity() {
      if (pts.length < 2) return 0;
      const [t0, x0] = pts[0], [t1, x1] = pts[pts.length - 1];
      if (performance.now() - t1 > 100) return 0; // finger rested before letting go
      return ((x1 - x0) / Math.max(1, t1 - t0)) * 1000;
    },
    reset() { pts = []; },
  };
}

// where a flick would come to rest
export const project = (v, d = 0.998) => ((v / 1000) * d) / (1 - d);
// past an edge the element gives, but less and less
export const rubber = (x, size) => (x * size * 0.55) / (size + 0.55 * Math.abs(x));

// Drag on one axis with mouse, pen or touch. Touch uses touch events, because the browser cancels
// pointer events as soon as it decides to scroll; here we only stop the scroll when we take over.
//   canStart(e, start) -> bool   decide on the first clear movement along the axis
//   move(delta, e), end({ delta, velocity })
export function drag(el, { axis = 'y', canStart, onDown, move, end, slop = 6 }) {
  let g = null;
  const pos = (p) => (axis === 'y' ? p.clientY : p.clientX);
  const other = (p) => (axis === 'y' ? p.clientX : p.clientY);
  const begin = (p, target) => {
    g = { start: pos(p), side: other(p), active: false, dead: false, target, v: tracker() };
    onDown?.(g);
  };
  const step = (p, ev) => {
    if (!g || g.dead) return;
    const d = pos(p) - g.start, o = other(p) - g.side;
    if (!g.active) {
      if (Math.abs(o) > slop && Math.abs(o) > Math.abs(d)) { g.dead = true; return; } // the other axis won
      if (Math.abs(d) < slop) return;
      if (canStart && !canStart(d, g)) { g.dead = true; return; }
      g.active = true; g.start = pos(p); // keep the grab offset: no jump of the slop distance
      // capture only once it is a drag, so plain taps still reach their button
      if (g.pid != null) try { el.setPointerCapture(g.pid); } catch {}
    }
    if (ev.cancelable) ev.preventDefault();
    g.v.add(pos(p));
    move(pos(p) - g.start, ev, g);
  };
  const finish = (cancelled) => {
    const x = g; g = null;
    if (x?.active) end({ delta: x.last ?? 0, velocity: cancelled ? 0 : x.v.velocity(), g: x });
  };
  const wrapMove = (p, ev) => { if (g) { step(p, ev); if (g?.active) g.last = pos(p) - g.start; } };

  const ts = (e) => { if (e.touches.length > 1) { if (g?.active) finish(true); g = null; return; } begin(e.touches[0], e.target); };
  const tm = (e) => { if (e.touches.length === 1) wrapMove(e.touches[0], e); };
  const te = (e) => { if (g) finish(e.type === 'touchcancel'); };
  const pd = (e) => { if (e.pointerType === 'touch' || e.button) return; begin(e, e.target); g.pid = e.pointerId; };
  const pm = (e) => { if (e.pointerType !== 'touch') wrapMove(e, e); };
  const pu = (e) => { if (e.pointerType !== 'touch' && g) finish(e.type === 'pointercancel'); };
  el.addEventListener('touchstart', ts, { passive: true });
  el.addEventListener('touchmove', tm, { passive: false });
  el.addEventListener('touchend', te);
  el.addEventListener('touchcancel', te);
  el.addEventListener('pointerdown', pd);
  el.addEventListener('pointermove', pm);
  el.addEventListener('pointerup', pu);
  el.addEventListener('pointercancel', pu);
  return () => {
    el.removeEventListener('touchstart', ts); el.removeEventListener('touchmove', tm);
    el.removeEventListener('touchend', te); el.removeEventListener('touchcancel', te);
    el.removeEventListener('pointerdown', pd); el.removeEventListener('pointermove', pm);
    el.removeEventListener('pointerup', pu); el.removeEventListener('pointercancel', pu);
  };
}

// The same springs for CSS animations (sheet/page/toast/menu enter and exit): each token is sampled into a
// linear() easing plus the time it takes to settle, exposed as --sp-<name> and --sp-<name>-d on :root.
export function cssEasing(token, steps = 40) {
  const { omega, zeta } = params(token);
  let x = 0, v = 0, t = 0;
  const dt = 1 / 600, pts = [];
  // simulate 0 -> 1 until it rests
  while (t < 3) {
    for (let i = 0; i < 10; i++) { const a = -omega * omega * (x - 1) - 2 * zeta * omega * v; v += a * dt; x += v * dt; t += dt; }
    pts.push([t, x]);
    if (Math.abs(1 - x) < 0.001 && Math.abs(v) < 0.01) break;
  }
  const T = t, out = [];
  for (let i = 0; i <= steps; i++) { const p = pts[Math.min(pts.length - 1, Math.round((i / steps) * (pts.length - 1)))]; out.push(+p[1].toFixed(4)); }
  out[out.length - 1] = 1;
  return { easing: `linear(${out.join(', ')})`, ms: Math.round(T * 1000) };
}
export function applySpringVars(root = document.documentElement) {
  if (!CSS.supports?.('animation-timing-function', 'linear(0, 1)')) return; // older Safari keeps the cubic curves
  for (const name of ['sheet', 'page', 'toast', 'menu', 'press', 'tab', 'layout']) {
    const { easing, ms } = cssEasing(SPRING[name]);
    root.style.setProperty('--sp-' + name, easing);
    root.style.setProperty('--sp-' + name + '-d', ms + 'ms');
  }
}
