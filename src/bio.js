// Face ID / fingerprint via WebAuthn (passkey on this device only).
// With the PRF extension the authenticator returns a secret that only exists after a successful
// biometric check; we use it to wrap the PIN, so biometrics can stand in for typing the PIN
// (unlock, backups, card numbers). Without PRF, biometrics only open the lock screen.
import { encryptText, decryptText, checkPin } from './secure.js';
import { isNative, Native } from './native.jsx';

// in chunks: spreading a large backup into one call overflows the stack ("Maximum call stack size exceeded")
const b64 = (buf) => {
  const bytes = new Uint8Array(buf);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(bin);
};
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const rnd = (n) => crypto.getRandomValues(new Uint8Array(n));

export async function bioAvailable() {
  if (isNative) { try { return (await Native.bioStatus()).available; } catch { return false; } }
  try {
    return !!(window.PublicKeyCredential && (await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()));
  } catch {
    return false;
  }
}

export const bioLabel = () => (/iPhone|iPad|Macintosh/.test(navigator.userAgent) ? 'Face ID / Touch ID' : 'Sidik jari / wajah');

async function prfKey(secret) {
  return crypto.subtle.importKey('raw', secret, 'AES-GCM', false, ['encrypt', 'decrypt']);
}

async function assert(bio) {
  const cred = await navigator.credentials.get({
    publicKey: {
      challenge: rnd(32),
      rpId: location.hostname,
      allowCredentials: [{ type: 'public-key', id: unb64(bio.credId) }],
      userVerification: 'required',
      timeout: 60000,
      extensions: { prf: { eval: { first: unb64(bio.prfSalt) } } },
    },
  });
  return cred.getClientExtensionResults()?.prf?.results?.first || null;
}

// Register this device. Needs the PIN once so it can be wrapped for later use.
export async function enrollBio(pin) {
  if (isNative) { await Native.bioEnroll({ pin }); return { native: true, wrappedPin: true }; }
  const prfSalt = rnd(32);
  const cred = await navigator.credentials.create({
    publicKey: {
      rp: { name: 'Celengan', id: location.hostname },
      user: { id: rnd(16), name: 'celengan', displayName: 'Celengan' },
      challenge: rnd(32),
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
      authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'preferred' },
      timeout: 60000,
      extensions: { prf: { eval: { first: prfSalt } } },
    },
  });
  const bio = { credId: b64(cred.rawId), prfSalt: b64(prfSalt), wrappedPin: null };
  let secret = cred.getClientExtensionResults()?.prf?.results?.first || null;
  const prfOn = cred.getClientExtensionResults()?.prf?.enabled !== false;
  // some platforms (iOS) only hand out the PRF secret on a sign-in, not on creation
  if (!secret && prfOn) {
    try { secret = await assert(bio); } catch {}
  }
  if (secret) bio.wrappedPin = await encryptText(await prfKey(secret), pin);
  return bio;
}

// Biometric check. Returns { key } (AES key, same as the PIN gives) when PRF works,
// { ok: true } when only the identity check is available, or throws when cancelled.
export async function unlockWithBio(bio, lock) {
  if (isNative || bio.native) {
    const { pin } = await Native.bioUnlock();
    const key = await checkPin(lock, pin);
    if (!key) throw Object.assign(new Error('PIN berubah, aktifkan ulang sidik jari'), { name: 'StaleError' });
    return { key };
  }
  const secret = await assert(bio);
  if (secret && bio.wrappedPin) {
    const pin = await decryptText(await prfKey(secret), bio.wrappedPin);
    const key = await checkPin(lock, pin);
    if (key) return { key };
  }
  return { ok: true };
}

// human-readable reason for a WebAuthn failure
export function bioError(e) {
  if (isNative) return e?.message || 'Gagal';
  const n = e?.name || '';
  if (n === 'NotAllowedError') return 'Dibatalkan, waktu habis, atau sidik jari belum didaftarkan di HP. Pastikan kunci layar + sidik jari aktif di pengaturan HP.';
  if (n === 'InvalidStateError') return 'Sudah terdaftar di HP ini. Matikan lalu aktifkan lagi.';
  if (n === 'NotSupportedError') return 'Browser ini belum mendukung kunci biometrik. Pakai Google Chrome.';
  if (n === 'SecurityError') return 'Ditolak karena alamat situs. Buka Celengan dari thurzen.github.io.';
  if (n === 'AbortError') return 'Dibatalkan.';
  return (n ? n + ': ' : '') + (e?.message || 'Gagal');
}
