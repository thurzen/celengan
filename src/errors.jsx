// When a screen crashes: say so calmly, keep the data (it is already on the phone), offer a way back.
import { Component } from 'react';

export class ErrorBoundary extends Component {
  state = { err: null };
  static getDerivedStateFromError(err) { return { err }; }
  componentDidCatch(err) { console.error(err); }
  render() {
    if (!this.state.err) return this.props.children;
    return (
      <div className="crash" role="alert">
        <div className="crash-ic" aria-hidden="true">🐷</div>
        <h2>Ada yang tidak beres di layar ini</h2>
        <p className="muted">Datamu aman, semuanya sudah tersimpan di HP. Muat ulang untuk melanjutkan.</p>
        <button className="btn primary wide" onClick={() => location.reload()}>Muat ulang</button>
        <button className="btn ghost wide" onClick={() => { sessionStorage.removeItem('celengan.tab'); location.reload(); }}>Kembali ke Beranda</button>
        <details className="muted small"><summary>Detail untuk laporan</summary><code className="selectable">{String(this.state.err?.message || this.state.err)}</code></details>
      </div>
    );
  }
}
