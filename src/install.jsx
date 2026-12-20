// Install the web app: Android Chrome offers a real install button (beforeinstallprompt); iOS Safari has
// none, so we show the two taps (Bagikan > Tambah ke Layar Utama). Hidden once installed or dismissed.
import { useEffect, useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { useStore } from './store.jsx';
import { isNative } from './native.jsx';

let deferred = null;
const subs = new Set();
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; subs.forEach((f) => f()); });
  window.addEventListener('appinstalled', () => { deferred = null; subs.forEach((f) => f()); });
}

export const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const ios = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

export function useInstall() {
  const [, tick] = useState(0);
  useEffect(() => { const f = () => tick((n) => n + 1); subs.add(f); return () => subs.delete(f); }, []);
  if (isNative || standalone()) return { kind: null };
  if (deferred) return { kind: 'android', go: async () => { deferred.prompt(); await deferred.userChoice.catch(() => {}); deferred = null; tick((n) => n + 1); } };
  if (ios()) return { kind: 'ios' };
  return { kind: null };
}

export function InstallCard() {
  const { s, setSettings, state } = useStore();
  const inst = useInstall();
  if (!inst.kind || s.installHide || state.txns.length < 1) return null;
  const hide = () => setSettings({ installHide: true });
  return (
    <div className="card slim-banner" role="note">
      {inst.kind === 'android' ? <Download size={18} aria-hidden="true" /> : <Share size={18} aria-hidden="true" />}
      <div className="grow">
        <b className="block">Pasang Celengan di layar utama</b>
        <small className="muted block">{inst.kind === 'android' ? 'Buka seperti aplikasi biasa, tetap jalan tanpa internet.' : 'Ketuk Bagikan di Safari, lalu “Tambah ke Layar Utama”.'}</small>
      </div>
      {inst.kind === 'android' && <button className="btn primary sm" onClick={inst.go}>Pasang</button>}
      <button className="icon-btn sm ghost" aria-label="Tutup" onClick={hide}><X size={16} aria-hidden="true" /></button>
    </div>
  );
}
