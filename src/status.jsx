// Two quiet strips at the top: "new version ready" (web) and "offline, saved on this phone".
import { useEffect, useState } from 'react';
import { RefreshCw, WifiOff, HardDrive } from 'lucide-react';
import { onStorageFull, usage } from './persist.js';
import { keyFor, activeProfileId } from './profiles.js';
import { isNative } from './native.jsx';
import { onUpdateReady, applyUpdate, safeToReload } from './swclient.js';

export function AppStatus({ version }) {
  const [ready, setReady] = useState('');
  const [offline, setOffline] = useState(!navigator.onLine);
  const [busy, setBusy] = useState(false);
  const [full, setFull] = useState(false);
  useEffect(() => { onStorageFull(() => setFull(true)); return () => onStorageFull(null); }, []);

  useEffect(() => {
    const on = () => setOffline(false), off = () => setOffline(true);
    addEventListener('online', on); addEventListener('offline', off);
    return () => { removeEventListener('online', on); removeEventListener('offline', off); };
  }, []);

  // web: the service worker says a new build is installed and waiting
  useEffect(() => {
    if (isNative || !import.meta.env.PROD) return;
    return onUpdateReady(() => setReady('baru'));
  }, []);
  // never offer a reload over an open sheet or while typing
  const [layer, setLayer] = useState('');
  useEffect(() => {
    const h = document.documentElement;
    const mo = new MutationObserver(() => setLayer(h.dataset.layer || ''));
    mo.observe(h, { attributes: true, attributeFilter: ['data-layer'] });
    return () => mo.disconnect();
  }, []);

  if (full) return <StorageFull onDone={() => setFull(false)} />;
  if (ready && !layer) return (
    <button className="app-strip update" onClick={() => { if (!safeToReload()) return; setBusy(true); applyUpdate(); }}>
      <RefreshCw size={15} className={busy ? 'spin' : ''} />
      <span>Versi baru siap</span>
      <b>{busy ? 'Memuat…' : 'Muat ulang'}</b>
    </button>
  );
  if (offline) return (
    <div className="app-strip offline" role="status">
      <WifiOff size={15} /><span>Offline · semua tetap tersimpan di HP</span>
    </div>
  );
  return null;
}

// The phone refused the last save. Say so plainly and offer room that can be given back safely.
const kb = (n) => (n > 1e6 ? (n / 1e6).toFixed(1) + ' MB' : Math.round(n / 1e3) + ' KB');
function StorageFull({ onDone }) {
  const [, tick] = useState(0);
  const { total, parts } = usage();
  const size = (k) => parts.find((p) => p[0] === k)?.[1] || 0;
  const spare = [
    ['celengan.snaps', 'Salinan pengaman lama'],
    [keyFor('demo'), 'Data contoh'],
  ].filter(([k]) => size(k) > 0 && k !== keyFor(activeProfileId()));
  const drop = (k) => { try { localStorage.removeItem(k); } catch {} tick((n) => n + 1); };
  return (
    <div className="app-strip full" role="alert">
      <HardDrive size={16} />
      <div className="grow">
        <b className="block">Penyimpanan HP penuh, perubahan terakhir belum tersimpan</b>
        <small className="block">Dipakai {kb(total)}. Kosongkan ruang lalu simpan lagi.</small>
        <div className="row gap8 wrap mt8">
          {spare.map(([k, label]) => <button key={k} className="btn sm" onClick={() => drop(k)}>Hapus {label} ({kb(size(k))})</button>)}
          <button className="btn sm ghost" onClick={onDone}>Tutup</button>
        </div>
      </div>
    </div>
  );
}
