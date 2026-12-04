// Safety net: before anything replaces or wipes data, a copy is kept on the phone,
// plus one automatic copy a day. Lost data can be brought back from here or from other profiles.
import { History, UserRound, RotateCcw } from 'lucide-react';
import { listProfiles, keyFor, activeProfileId, switchProfile, storageKey } from './profiles.js';
import { toast } from './ui.jsx';

const SNAPS = 'celengan.snaps';
const KEEP = 6;
const MAX_SIZE = 1_500_000;

export const hasData = (st) => !!st && st.onboarded && ((st.txns?.length || 0) > 0 || (st.accounts?.length || 0) > 1 || (st.bills?.length || 0) > 0 || (st.assets?.length || 0) > 0);
const summary = (st) => `${st.txns?.length || 0} transaksi · ${st.accounts?.length || 0} akun`;

export function listSnapshots() {
  try { return JSON.parse(localStorage.getItem(SNAPS)) || []; } catch { return []; }
}

export function snapshot(key, state, reason = 'otomatis') {
  try {
    if (!hasData(state) || state.demo) return;
    const raw = JSON.stringify(state);
    if (raw.length > MAX_SIZE) return;
    const list = listSnapshots().filter((s) => !(s.key === key && s.size === raw.length && s.txns === (state.txns?.length || 0)));
    list.unshift({ key, at: Date.now(), reason, size: raw.length, txns: state.txns?.length || 0, summary: summary(state), profile: state.settings?.name || '', raw });
    // keep the newest copies; fall back to fewer if storage is full
    for (let n = KEEP; n >= 1; n--) {
      try { localStorage.setItem(SNAPS, JSON.stringify(list.slice(0, n))); return; } catch {}
    }
  } catch {}
}

// one automatic copy per day
export function dailySnapshot(key, state) {
  const today = new Date().toDateString();
  const last = listSnapshots().find((s) => s.key === key && s.reason === 'harian');
  if (last && new Date(last.at).toDateString() === today) return;
  snapshot(key, state, 'harian');
}

// other profiles on this phone that still hold data
export function otherProfilesWithData() {
  const cur = activeProfileId();
  return listProfiles()
    .filter((p) => p.id !== cur && p.id !== 'demo')
    .map((p) => {
      let st = null;
      try { st = JSON.parse(localStorage.getItem(keyFor(p.id))); } catch {}
      return { ...p, st };
    })
    .filter((p) => hasData(p.st));
}

export function RecoverCard({ onRestore }) {
  const profiles = otherProfilesWithData();
  const snaps = listSnapshots().filter((s) => s.key === storageKey() || !listProfiles().some((p) => keyFor(p.id) === s.key));
  if (!profiles.length && !snaps.length) return null;
  return (
    <div className="card recover">
      <div className="row gap8"><History size={18} className="accent-text" /><b>Data sebelumnya ditemukan</b></div>
      <small className="muted">Pilih untuk mengembalikannya. Tidak ada yang dihapus.</small>
      <div className="card list mt8">
        {profiles.map((p) => (
          <button key={p.id} className="cat-row" onClick={() => switchProfile(p.id)}>
            <UserRound size={18} />
            <div className="grow"><div className="strong">Buka profil {p.name}</div><small className="muted">{summary(p.st)}</small></div>
          </button>
        ))}
        {snaps.slice(0, 4).map((s) => (
          <button key={s.at} className="cat-row" onClick={() => {
            try { onRestore(JSON.parse(s.raw)); toast('Data dikembalikan ✓'); } catch { toast('Salinan rusak'); }
          }}>
            <RotateCcw size={18} />
            <div className="grow"><div className="strong">Kembalikan salinan {new Date(s.at).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</div><small className="muted">{s.summary} · {s.reason}</small></div>
          </button>
        ))}
      </div>
    </div>
  );
}
