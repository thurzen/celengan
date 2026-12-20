import { createRoot } from 'react-dom/client';
import './styles.css';
import { StoreProvider } from './store.jsx';
import { NavProvider } from './ui.jsx';
import App from './App.jsx';
import { ErrorBoundary } from './errors.jsx';
import { registerSW } from './swclient.js';
import { applySpringVars } from './spring.js';

applySpringVars();
// iOS only shows :active press states when the page listens for touches
document.addEventListener('touchstart', () => {}, { passive: true });
matchMedia('(prefers-reduced-motion: reduce)').addEventListener?.('change', applySpringVars);

createRoot(document.getElementById('root')).render(
  <ErrorBoundary>
    <StoreProvider>
      <NavProvider>
        <App />
      </NavProvider>
    </StoreProvider>
  </ErrorBoundary>,
);

if (import.meta.env.PROD) window.addEventListener('load', registerSW);

// The on-screen keyboard: iOS shrinks only the visual viewport, so fixed sheets would sit under it.
// --kb is the keyboard height and --vvh the visible height; sheets use both (styles.css).
const vv = window.visualViewport;
if (vv) {
  const fit = () => {
    const kb = Math.max(0, innerHeight - vv.height - vv.offsetTop);
    const h = document.documentElement.style;
    h.setProperty('--kb', kb + 'px');
    h.setProperty('--vvh', vv.height + 'px');
    document.documentElement.classList.toggle('kb-open', kb > 80);
  };
  vv.addEventListener('resize', fit);
  vv.addEventListener('scroll', fit);
  fit();
}
// a focused field slides into view above the keyboard
document.addEventListener('focusin', (e) => {
  const t = e.target;
  if (!t.matches?.('input,textarea,select')) return;
  setTimeout(() => t.scrollIntoView?.({ block: 'center', behavior: 'smooth' }), 320);
});
