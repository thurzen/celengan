// PIN-based protection. Everything stays on the device.
// The PIN is never stored: a key is derived from it (PBKDF2, 200k rounds) and a known
// phrase encrypted with that key acts as the verifier. Card numbers are AES-GCM encrypted
// with the same key, so without the PIN they cannot be read even from a backup file.

const enc = new TextEncoder();
const dec = new TextDecoder();
const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const VERIFY = 'celengan-ok';

export async function deriveKey(pin, saltB64) {
  const base = await crypto.subtle.importKey('raw', enc.encode(pin), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: unb64(saltB64), iterations: 200000, hash: 'SHA-256' },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export async function encryptText(key, text) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(text));
  return { iv: b64(iv), data: b64(data) };
}

export async function decryptText(key, box) {
  const out = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(box.iv) }, key, unb64(box.data));
  return dec.decode(out);
}

// create a fresh lock record for a new PIN
export async function createLock(pin) {
  const salt = b64(crypto.getRandomValues(new Uint8Array(16)));
  const key = await deriveKey(pin, salt);
  return { lock: { salt, verifier: await encryptText(key, VERIFY) }, key };
}

// returns the key if the PIN is right, otherwise null
export async function checkPin(lock, pin) {
  try {
    const key = await deriveKey(pin, lock.salt);
    return (await decryptText(key, lock.verifier)) === VERIFY ? key : null;
  } catch {
    return null;
  }
}

export const formatCardNumber = (n) => String(n).replace(/\D/g, '').replace(/(.{4})/g, '$1 ').trim();
