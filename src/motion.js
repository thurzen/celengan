// Motion tokens and the one layout trick the lists share.
//   press    scale .97, stiff and well damped            (--press, .pressable in styles.css)
//   panel    slide + fade on --spring-soft, 420 to 520 ms
//   stagger  35 ms between neighbours, at most 12 steps  (--i)
//   flip     perspective 1200, rotateY 0 → 180, both faces backface-visibility: hidden
// Only transform and opacity move, so everything runs on the compositor.
import { useLayoutEffect, useRef } from 'react';

export const STAGGER = 35;
export const calm = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const softSpring = () => getComputedStyle(document.documentElement).getPropertyValue('--spring-soft').trim() || 'ease-out';

// bring a card that just opened clear of the dock
export function reveal(el) {
  if (!el) return;
  const r = el.getBoundingClientRect(), over = Math.min(r.bottom - (innerHeight - 130), r.top - 70);
  if (over > 0) window.scrollBy({ top: over, behavior: calm() ? 'auto' : 'smooth' });
}

// FLIP: children with data-flip glide from where they were to where the new layout puts them.
// The layout itself changes at once; nothing is re-measured while it moves.
export function useFlip(ref, deps) {
  const last = useRef(new Map());
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const now = new Map();
    const moves = [];
    for (const k of el.children) {
      const id = k.dataset.flip;
      if (!id) continue;
      const top = k.offsetTop;
      now.set(id, top);
      const old = last.current.get(id);
      if (old != null && Math.abs(old - top) > 1) moves.push([k, old - top]);
    }
    last.current = now;
    if (calm()) return;
    const easing = softSpring();
    for (const [k, dy] of moves) {
      try { k.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: 520, easing }); } catch { k.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.22,1,.36,1)' }); }
    }
  }, deps);
}
