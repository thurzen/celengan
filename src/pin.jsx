import { useEffect, useRef, useState } from 'react';
import { Delete, Lock, ShieldCheck } from 'lucide-react';
import { useStore } from './store.jsx';
import { useNav, PageHeader, Confirm, toast } from './ui.jsx';
import { checkPin, createLock, decryptText, encryptText, setSessionKey } from './secure.js';

const LEN = 6;

// Numeric PIN pad. onSubmit(pin) returns true when accepted, false to shake & retry.
export function PinPad({ title, sub, onSubmit, icon = <Lock size={22} /> }) {
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [shake, setShake] = useState(false);
  const press = async (k) => {
    if (busy) return;
    navigator.vibrate?.(6);
    if (k === 'del') return setPin((p) => p.slice(0, -1));
    const next = (pin + k).slice(0, LEN);
    setPin(next);
    if (next.length === LEN) {
      setBusy(true);
      const ok = await onSubmit(next);
      setBusy(false);
      if (!ok) {
        setShake(true);
        navigator.vibrate?.([30, 40, 30]);
        setTimeout(() => { setShake(false); setPin(''); }, 450);
      }
    }
  };
  // hardware keyboard support
  useEffect(() => {
    const on = (e) => {
      if (/^\d$/.test(e.key)) press(e.key);
      else if (e.key === 'Backspace') press('del');
    };
    window.addEventListener('keydown', on);
    return () => window.removeEventListener('keydown', on);
  });
  return (
    <div className="pinpad">
      <div className="pin-ico">{icon}</div>
      <h3>{title}</h3>
      {sub && <p className="muted small center">{sub}</p>}
      <div className={'pin-dots' + (shake ? ' shake' : '') + (busy ? ' busy' : '')}>
        {Array.from({ length: LEN }, (_, i) => <i key={i} className={i < pin.length ? 'on' : ''} />)}
      </div>
      <div className="pin-keys">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'].map((k, i) =>
          k === '' ? <span key={i} /> : (
            <button key={i} className="pin-key" onClick={() => press(k)} aria-label={k === 'del' ? 'Hapus' : k}>
              {k === 'del' ? <Delete size={22} /> : k}
            </button>
          ),
        )}
      </div>
    </div>
  );
}

// Ask for the PIN in a sheet; resolves with the AES key, or null if dismissed.
export function askPin(nav, lock, title = 'Masukkan PIN', sub) {
  return new Promise((resolve) => {
    let done = false;
    nav.sheet(() => (
      <PinSheet
        title={title}
        sub={sub}
        onUnmount={() => !done && resolve(null)}
        onSubmit={async (pin) => {
          const key = await checkPin(lock, pin);
          if (!key) return false;
          setSessionKey(key);
          done = true;
          resolve(key);
          nav.close();
          return true;
        }}
      />
    ));
  });
}
function PinSheet({ onUnmount, ...p }) {
  useEffect(() => onUnmount, []);
  return <div className="pad"><PinPad {...p} /></div>;
}

// Full-screen lock shown on open / after the app was in the background
export function LockScreen({ onUnlock }) {
  const { state } = useStore();
  const [fails, setFails] = useState(0);
  return (
    <div className="lockscreen">
      <PinPad
        title="Celengan terkunci"
        sub={fails >= 3 ? `PIN salah ${fails}×. Lupa PIN? Pulihkan dari cadangan setelah hapus data aplikasi.` : 'Masukkan PIN untuk membuka'}
        icon={<img src="./icon.svg" alt="" width={56} height={56} style={{ borderRadius: 16 }} />}
        onSubmit={async (pin) => {
          const key = await checkPin(state.security.lock, pin);
          if (key) { setSessionKey(key); onUnlock(key); return true; }
          setFails((f) => f + 1);
          return false;
        }}
      />
    </div>
  );
}

// Locks the app on open and after `after` ms in the background
export function useAppLock() {
  const { state } = useStore();
  const enabled = !!(state.security?.lock && state.security?.lockOnOpen);
  const [locked, setLocked] = useState(enabled);
  const hiddenAt = useRef(0);
  useEffect(() => {
    if (!enabled) { setLocked(false); return; }
    const on = () => {
      if (document.hidden) hiddenAt.current = Date.now();
      else if (hiddenAt.current && Date.now() - hiddenAt.current > (state.security.lockAfter ?? 30) * 1000) setLocked(true);
    };
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, [enabled, state.security?.lockAfter]);
  return [enabled && locked, () => setLocked(false)];
}

// ---------- settings page ----------
export function SecuritySettings() {
  const { state, dispatch } = useStore();
  const nav = useNav();
  const sec = state.security || {};
  const has = !!sec.lock;
  const setSec = (patch) => dispatch({ type: 'set', patch: { security: { ...sec, ...patch } } });

  // asks for a new PIN twice; resolves with { lock, key } or null
  const newPin = () =>
    new Promise((resolve) => {
      let first = null;
      nav.sheet(() => (
        <div className="pad">
          <NewPin
            onDone={async (pin) => {
              const r = await createLock(pin);
              resolve(r);
              nav.close();
            }}
            onCancel={() => resolve(null)}
            firstRef={(v) => (first = v)}
          />
        </div>
      ));
    });

  const reencrypt = async (oldKey, newKey) =>
    Promise.all(
      state.accounts.map(async (a) => {
        if (!a.secret) return a;
        if (!oldKey) return { ...a, secret: undefined };
        const plain = await decryptText(oldKey, a.secret);
        return { ...a, secret: await encryptText(newKey, plain) };
      }),
    );

  return (
    <div className="screen">
      <PageHeader title="Keamanan" />
      <div className="card pad sec-hero">
        <ShieldCheck size={30} />
        <div>
          <b>{has ? 'PIN aktif' : 'Belum ada PIN'}</b>
          <p className="muted small">Semua data hanya ada di HP ini. Nomor kartu dienkripsi dengan PIN, jadi tidak bisa dibaca tanpa PIN, bahkan dari file cadangan.</p>
        </div>
      </div>

      {!has ? (
        <button
          className="btn primary wide big"
          onClick={async () => {
            const r = await newPin();
            if (!r) return;
            setSessionKey(r.key);
            setSec({ lock: r.lock, lockOnOpen: true, lockAfter: 30 });
            toast('PIN dibuat 🔒');
          }}
        >
          Buat PIN 6 digit
        </button>
      ) : (
        <>
          <div className="card pad">
            <label className="toggle-row">
              <span>Kunci saat aplikasi dibuka</span>
              <input type="checkbox" checked={!!sec.lockOnOpen} onChange={(e) => setSec({ lockOnOpen: e.target.checked })} />
            </label>
            {sec.lockOnOpen && (
              <label className="field">
                <span className="field-label">Kunci lagi setelah di latar belakang</span>
                <select value={sec.lockAfter ?? 30} onChange={(e) => setSec({ lockAfter: Number(e.target.value) })}>
                  <option value={0}>Langsung</option>
                  <option value={30}>30 detik</option>
                  <option value={60}>1 menit</option>
                  <option value={300}>5 menit</option>
                </select>
              </label>
            )}
          </div>
          <div className="card list">
            <button
              className="cat-row"
              onClick={async () => {
                const oldKey = await askPin(nav, sec.lock, 'PIN lama');
                if (!oldKey) return;
                await new Promise((r) => setTimeout(r, 420));
                const r = await newPin();
                if (!r) return;
                const accounts = await reencrypt(oldKey, r.key);
                setSessionKey(r.key);
                dispatch({ type: 'set', patch: { accounts, security: { ...sec, lock: r.lock } } });
                toast('PIN diganti');
              }}
            >
              <div className="grow strong">Ganti PIN</div>
            </button>
            <button
              className="cat-row danger"
              onClick={async () => {
                const key = await askPin(nav, sec.lock, 'Masukkan PIN untuk menghapus');
                if (!key) return;
                await new Promise((r) => setTimeout(r, 420));
                const n = state.accounts.filter((a) => a.secret).length;
                nav.sheet(() => (
                  <Confirm
                    title="Hapus PIN?"
                    body={n ? `${n} nomor kartu yang tersimpan juga akan dihapus karena hanya bisa dibuka dengan PIN.` : 'Aplikasi tidak akan dikunci lagi.'}
                    yes="Hapus PIN"
                    onYes={() => {
                      dispatch({ type: 'set', patch: { accounts: state.accounts.map((a) => ({ ...a, secret: undefined })), security: {} } });
                      toast('PIN dihapus');
                    }}
                  />
                ));
              }}
            >
              <div className="grow strong">Hapus PIN</div>
            </button>
          </div>
        </>
      )}
      <p className="muted small center">Lupa PIN tidak bisa dipulihkan. Simpan cadangan data secara berkala.</p>
    </div>
  );
}

function NewPin({ onDone }) {
  const [first, setFirst] = useState(null);
  return first == null ? (
    <PinPad key="a" title="Buat PIN baru" sub="6 digit angka" onSubmit={async (p) => { setFirst(p); return true; }} />
  ) : (
    <PinPad
      key="b"
      title="Ulangi PIN"
      sub="Ketik sekali lagi untuk konfirmasi"
      onSubmit={async (p) => {
        if (p !== first) { toast('PIN tidak sama, coba lagi'); setFirst(null); return false; }
        await onDone(p);
        return true;
      }}
    />
  );
}
