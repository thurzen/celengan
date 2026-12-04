import { FlaskConical } from 'lucide-react';
import { useStore, isDemo, leaveDemoState } from './store.jsx';
import { useNav, Confirm, toast } from './ui.jsx';

// Banner shown while the sample data is in use, with a way out
export function DemoBanner() {
  const { state, dispatch } = useStore();
  const nav = useNav();
  if (!isDemo(state)) return null;
  const leave = () =>
    nav.sheet(() => (
      <Confirm
        title="Keluar dari data contoh?"
        body="Semua data contoh dihapus dan kamu mulai dari awal dengan data sendiri. PIN, koneksi Google Drive, dan tema tetap disimpan."
        yes="Mulai pakai data asli"
        danger={false}
        onYes={() => {
          setTimeout(() => nav.closeAll(), 300);
          setTimeout(() => {
            window.scrollTo(0, 0);
            dispatch({ type: 'replace', state: leaveDemoState(state) });
            toast('Data contoh dihapus');
          }, 450);
        }}
      />
    ));
  return (
    <div className="demo-banner">
      <FlaskConical size={17} />
      <span className="grow">Kamu sedang melihat <b>data contoh</b></span>
      <button className="btn primary sm" onClick={leave}>Keluar demo</button>
    </div>
  );
}
