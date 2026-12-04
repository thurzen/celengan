import { useState, useRef } from 'react';
import { useNav } from './ui.jsx';

const SLIDES = [
  { icon: '💳', title: 'Semua kartu, satu dompet', body: 'Tambahkan rekening, kartu kredit, e-wallet, dan tunai. Pilih desain bank atau foto kartu aslimu.' },
  { icon: '⚡', title: 'Catat dalam hitungan detik', body: 'Tekan +, ketik nominal, pilih kategori. Atau tempel SMS/notifikasi bank, Celengan mengisinya sendiri.' },
  { icon: '🎯', title: 'Anggaran ikut tanggal gajian', body: 'Atur batas tiap kategori dan lihat berapa yang aman dibelanjakan per hari sampai gajian berikutnya.' },
  { icon: '🗓️', title: 'Tagihan tidak terlewat', body: 'Langganan, listrik, cicilan, dan jatuh tempo kartu kredit, lengkap dengan pengingat.' },
  { icon: '📈', title: 'Lihat kekayaanmu tumbuh', body: 'Investasi, emas, kripto, dan utang dalam satu angka kekayaan bersih, diperbarui harga hariannya.' },
  { icon: '🔒', title: 'Datamu milikmu', body: 'Semua tersimpan di HP ini, dikunci PIN atau Face ID, dengan backup terenkripsi ke Google Drive.' },
];

export function Tour({ onDone }) {
  const nav = useNav();
  const [i, setI] = useState(0);
  const x0 = useRef(null);
  const last = i === SLIDES.length - 1;
  const done = () => { onDone?.(); nav.close(); };
  return (
    <div className="pad tour"
      onPointerDown={(e) => (x0.current = e.clientX)}
      onPointerUp={(e) => {
        if (x0.current == null) return;
        const dx = e.clientX - x0.current;
        x0.current = null;
        if (dx < -40 && !last) setI(i + 1);
        if (dx > 40 && i > 0) setI(i - 1);
      }}
    >
      <div className="tour-track" style={{ transform: `translateX(${-i * 100}%)` }}>
        {SLIDES.map((s, k) => (
          <div key={k} className={'tour-slide' + (k === i ? ' on' : '')}>
            <div className="tour-ico">{s.icon}</div>
            <h2>{s.title}</h2>
            <p className="muted">{s.body}</p>
          </div>
        ))}
      </div>
      <div className="tour-dots">{SLIDES.map((_, k) => <i key={k} className={k === i ? 'on' : ''} onClick={() => setI(k)} />)}</div>
      <div className="row gap8">
        {!last && <button className="btn ghost grow" onClick={done}>Lewati</button>}
        <button className="btn primary grow" onClick={() => (last ? done() : setI(i + 1))}>{last ? 'Mulai' : 'Lanjut'}</button>
      </div>
    </div>
  );
}
