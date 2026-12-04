import { Check, Moon, Palette, Layers, Hash, DollarSign, Calculator, Flag, CircleDot } from 'lucide-react';
import { useStore } from './store.jsx';
import { PageHeader, Segmented, toast } from './ui.jsx';
import { fmt } from './lib.js';

// [fill, ink on fill, accent text] for dark and light themes
export const ACCENTS = {
  lime: { name: 'Limau', d: ['#c8f169', '#141c06', '#c8f169'], l: ['#a4dc3c', '#13190a', '#4b7a00'] },
  pink: { name: 'Merah muda', d: ['#ff7ab4', '#2a0716', '#ff8fc0'], l: ['#ec4f95', '#ffffff', '#be185d'] },
  orange: { name: 'Jingga', d: ['#ffa15c', '#2a1200', '#ffab66'], l: ['#f5821f', '#ffffff', '#c2410c'] },
  green: { name: 'Hijau', d: ['#5ee0a0', '#03200f', '#6fe8ad'], l: ['#22a861', '#ffffff', '#15803d'] },
  teal: { name: 'Toska', d: ['#3fd6c9', '#02201d', '#5fe0d4'], l: ['#14a89a', '#ffffff', '#0f766e'] },
  blue: { name: 'Biru', d: ['#74adff', '#04122b', '#8fbdff'], l: ['#3b82f6', '#ffffff', '#1d4ed8'] },
  purple: { name: 'Ungu', d: ['#b29bff', '#160a33', '#bfaaff'], l: ['#8b5cf6', '#ffffff', '#6d28d9'] },
  graphite: { name: 'Grafit', d: ['#e6e7ea', '#111214', '#e6e7ea'], l: ['#24262b', '#ffffff', '#24262b'] },
};

export function applyAccent(id, dark) {
  const a = ACCENTS[id] || ACCENTS.lime;
  const [fill, ink, text] = dark ? a.d : a.l;
  const st = document.documentElement.style;
  st.setProperty('--accent', fill);
  st.setProperty('--accent-ink', ink);
  st.setProperty('--accent-text', text);
}

const Row = ({ icon, color, title, children }) => (
  <div className="set-row">
    <span className="set-ico" style={{ '--c': color }}>{icon}</span>
    <span className="grow strong">{title}</span>
    {children}
  </div>
);
const Toggle = ({ on, set }) => <label className="toggle-row"><input type="checkbox" checked={on} onChange={(e) => set(e.target.checked)} /></label>;

export function AppearancePage() {
  const { s, setSettings } = useStore();
  const acc = s.accent || 'lime';
  return (
    <div className="screen">
      <PageHeader title="Tampilan" />
      <div className="section-title">Tema</div>
      <div className="card list">
        <Row icon={<Moon size={17} />} color="#e5484d" title="Tema">
          <Segmented small value={s.theme} onChange={(v) => setSettings({ theme: v })} options={[['dark', 'Gelap'], ['light', 'Terang'], ['auto', 'Sistem']]} />
        </Row>
        <Row icon={<Palette size={17} />} color="#f5a623" title="Warna aksen"><small className="muted">{ACCENTS[acc].name}</small></Row>
        <div className="accent-row">
          {Object.entries(ACCENTS).map(([k, a]) => (
            <button key={k} className={'accent-dot' + (k === acc ? ' on' : '')} style={{ background: a.d[0] }} onClick={() => setSettings({ accent: k })} aria-label={a.name}>
              {k === acc && <Check size={16} color={a.d[1]} />}
            </button>
          ))}
        </div>
      </div>

      <div className="section-title">Dompet</div>
      <div className="card list">
        <Row icon={<Layers size={17} />} color="#e5484d" title="Gaya tumpukan kartu">
          <Segmented small value={s.stack || 'compact'} onChange={(v) => setSettings({ stack: v })} options={[['compact', 'Ringkas'], ['spacious', 'Lega']]} />
        </Row>
      </div>

      <div className="section-title">Transaksi</div>
      <div className="card list">
        <Row icon={<Hash size={17} />} color="#3e63dd" title="Tampilkan desimal"><Toggle on={!!s.decimals} set={(v) => setSettings({ decimals: v })} /></Row>
        <Row icon={<DollarSign size={17} />} color="#2f9e6b" title="Tampilkan simbol mata uang"><Toggle on={s.symbol !== false} set={(v) => setSettings({ symbol: v })} /></Row>
        <Row icon={<CircleDot size={17} />} color="#22a861" title="Warnai nominal"><Toggle on={s.colorAmounts !== false} set={(v) => setSettings({ colorAmounts: v })} /></Row>
        <div className="set-preview">
          <small className="muted">Contoh</small>
          <span className="txn-amt exp">{fmt(-206516)}</span>
          <span className="txn-amt pos">{fmt(150000, { sign: true })}</span>
        </div>
        <Row icon={<Calculator size={17} />} color="#f5a623" title="Keypad kalkulator"><Toggle on={!!s.calc} set={(v) => setSettings({ calc: v })} /></Row>
        <small className="muted set-note">Hitung langsung di nominal, mis. 45.000 + 12.500</small>
      </div>
    </div>
  );
}

const STARTS = [
  ['home', 'Beranda', '🏠'],
  ['cards', 'Kartu', '💳'],
  ['stats', 'Statistik', '📊'],
  ['bills', 'Tagihan', '🗓️'],
  ['worth', 'Kekayaan', '🏦'],
];
export function StartPagePage() {
  const { s, setSettings } = useStore();
  const cur = s.startTab || 'home';
  return (
    <div className="screen">
      <PageHeader title="Halaman awal" sub="Tab yang terbuka saat aplikasi dibuka" />
      <div className="card list">
        {STARTS.map(([id, label, icon]) => (
          <button key={id} className="cat-row" onClick={() => { setSettings({ startTab: id }); toast('Halaman awal: ' + label); }}>
            <span style={{ fontSize: 20 }}>{icon}</span>
            <div className="grow strong">{label}</div>
            {cur === id && <Check size={19} className="accent-text" />}
          </button>
        ))}
      </div>
    </div>
  );
}
export const startLabel = (id) => (STARTS.find((x) => x[0] === (id || 'home')) || STARTS[0])[1];
export const StartIcon = Flag;
