import { FlaskConical } from 'lucide-react';
import { useStore, isDemo, leaveDemoState, demoState } from './store.jsx';
import { useNav, Confirm, toast } from './ui.jsx';
import { activeProfileId, listProfiles, saveProfiles, keyFor, switchProfile } from './profiles.js';
import { safeSet } from './persist.js';

// Sample data lives in its own hidden profile ("demo"), so the real data is never touched.
// Leaving it goes back to the profile you came from, exactly as you left it.
const FROM = 'celengan.demoFrom';
export const inDemoProfile = () => activeProfileId() === 'demo';

export function enterDemo(state) {
  const s = state.settings;
  const d = demoState();
  d.security = state.security;
  d.settings = { ...d.settings, theme: s.theme, accent: s.accent, lang: s.lang, tourDone: true };
  safeSet(keyFor('demo'), JSON.stringify(d));
  if (!listProfiles().some((p) => p.id === 'demo')) saveProfiles([...listProfiles(), { id: 'demo', name: 'Contoh', kind: 'other' }]);
  safeSet(FROM, activeProfileId());
  switchProfile('demo');
}

export function exitDemo() {
  const back = localStorage.getItem(FROM);
  const target = back && back !== 'demo' && listProfiles().some((p) => p.id === back) ? back : 'main';
  localStorage.removeItem(keyFor('demo'));
  saveProfiles(listProfiles().filter((p) => p.id !== 'demo'));
  localStorage.removeItem(FROM);
  switchProfile(target);
}

// Banner shown while the sample data is in use, with a way out
export function DemoBanner() {
  const { state, dispatch } = useStore();
  const nav = useNav();
  const demoProfile = inDemoProfile();
  if (!demoProfile && !isDemo(state)) return null;
  const leave = () => {
    if (demoProfile) return exitDemo();
    // older installs had the sample data in the main profile: clear it there
    nav.sheet(() => (
      <Confirm
        title="Keluar dari demo?"
        body="Isi demo ada di profil utamamu (dari versi lama), jadi akan dihapus. Salinannya tetap disimpan di Kesehatan data. PIN, Google Drive, dan tema tetap disimpan."
        yes="Hapus isi demo"
        danger={false}
        onYes={() => {
          setTimeout(() => nav.closeAll(), 300);
          setTimeout(() => {
            window.scrollTo(0, 0);
            dispatch({ type: 'replace', state: leaveDemoState(state) });
            toast("Demo selesai");
          }, 450);
        }}
      />
    ));
  };
  return (
    <div className="demo-banner">
      <FlaskConical size={17} />
      <span className="grow"><b>Mode demo</b> · datamu aman di profilnya sendiri</span>
      <button className="btn primary sm" onClick={leave}>Keluar demo</button>
    </div>
  );
}
