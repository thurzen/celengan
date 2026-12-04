import { useState } from 'react';
import { Check, Plus, Pencil, Trash2, FlaskConical } from 'lucide-react';
import { enterDemo, exitDemo } from './demo.jsx';
import { useStore, emptyState, computeBalances, computeWorth } from './store.jsx';
import { useNav, SheetHeader, Field, Confirm, toast } from './ui.jsx';
import { fmt } from './lib.js';
import { PROFILE_KINDS, listProfiles, activeProfileId, readProfileState, switchProfile, createProfile, saveProfiles, deleteProfile } from './profiles.js';

const worthOf = (st) => {
  if (!st?.accounts) return 0;
  try { return computeWorth(st, computeBalances(st)).net; } catch { return 0; }
};

export function ProfileBadge({ p, size = 44 }) {
  const k = PROFILE_KINDS[p.kind] || PROFILE_KINDS.other;
  return <span className="prof-ico" style={{ width: size, height: size, background: k.color, fontSize: size * 0.46 }}>{k.icon}</span>;
}

export function ProfileSheet() {
  const { state, worth } = useStore();
  const nav = useNav();
  const active = activeProfileId();
  const profiles = listProfiles();
  const cur = profiles.find((p) => p.id === active) || profiles[0];
  return (
    <div className="pad">
      <div className="prof-hero">
        <ProfileBadge p={cur} size={76} />
        <h3>{cur.name}</h3>
        <small className="muted">{(PROFILE_KINDS[cur.kind] || PROFILE_KINDS.other).label} · hanya di HP ini</small>
      </div>
      <div className="card list">
        {profiles.filter((p) => p.id !== 'demo' || p.id === active).map((p) => {
          const nw = p.id === active ? worth.net : worthOf(readProfileState(p.id));
          return (
            <div key={p.id} className="cat-row">
              <button className="row gap8 grow" style={{ gap: 12 }} onClick={() => p.id !== active && switchProfile(p.id)}>
                <ProfileBadge p={p} size={40} />
                <div className="grow">
                  <div className="strong">{p.name}</div>
                  <small className="muted">Kekayaan {fmt(nw, { hide: state.settings.hide, compact: Math.abs(nw) >= 1e9 })}</small>
                </div>
                {p.id === active && <Check size={20} className="accent-text" />}
              </button>
              <button className="icon-btn sm ghost" aria-label="Ubah profil" onClick={() => nav.sheet(() => <ProfileEditor profile={p} />)}>
                <Pencil size={15} />
              </button>
            </div>
          );
        })}
      </div>
      <button className="btn ghost wide" onClick={() => nav.sheet(() => <ProfileEditor />)}>
        <Plus size={17} /> Profil baru
      </button>
      {active === 'demo' ? (
        <button className="btn primary wide" onClick={exitDemo}><FlaskConical size={17} /> Keluar demo, kembali ke datamu</button>
      ) : (
        <button className="btn ghost wide" onClick={() => enterDemo(state)}><FlaskConical size={17} /> Lihat data contoh</button>
      )}
      <p className="muted small center">Setiap profil punya kartu, transaksi, tagihan, dan aset sendiri. PIN, Face ID, dan Google Drive ikut dipakai bersama.</p>
    </div>
  );
}

function ProfileEditor({ profile }) {
  const { state } = useStore();
  const nav = useNav();
  const [name, setName] = useState(profile?.name || '');
  const [kind, setKind] = useState(profile?.kind || 'business');
  const save = () => {
    if (profile) {
      saveProfiles(listProfiles().map((p) => (p.id === profile.id ? { ...p, name: name.trim() || p.name, kind } : p)));
      toast('Profil disimpan');
      if (profile.id === activeProfileId()) setTimeout(() => location.reload(), 300);
      else nav.closeAll();
      return;
    }
    const id = createProfile({ name, kind }, state, emptyState);
    toast('Profil dibuat');
    switchProfile(id);
  };
  return (
    <div className="pad">
      <SheetHeader title={profile ? 'Ubah profil' : 'Profil baru'} />
      <div className="kind-grid">
        {Object.entries(PROFILE_KINDS).map(([k, m]) => (
          <button key={k} className={'kind' + (kind === k ? ' on' : '')} style={{ '--c': m.color }} onClick={() => setKind(k)}>
            <span>{m.icon}</span>
            {m.label}
          </button>
        ))}
      </div>
      <Field label="Nama profil">
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder={PROFILE_KINDS[kind].label + ', mis. Toko Kopi'} />
      </Field>
      <button className="btn primary wide big mt8" onClick={save}>{profile ? 'Simpan' : 'Buat & pindah'}</button>
      {profile && profile.id !== 'main' && (
        <button
          className="btn ghost danger wide"
          onClick={() => nav.sheet(() => (
            <Confirm title={`Hapus profil ${profile.name}?`} body="Semua data di profil ini dihapus dari HP. Backup dulu kalau perlu." onYes={() => { deleteProfile(profile.id); toast('Profil dihapus'); nav.closeAll(); }} />
          ))}
        >
          <Trash2 size={16} /> Hapus profil
        </button>
      )}
    </div>
  );
}
