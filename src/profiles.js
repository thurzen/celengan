import { safeSet } from './persist.js';
// Profiles (Pribadi / Bisnis / …): each one is a separate set of data on this phone.
const LIST = 'celengan.profiles';
const ACTIVE = 'celengan.active';

export const PROFILE_KINDS = {
  personal: { label: 'Pribadi', icon: '🏠', color: '#3e63dd' },
  business: { label: 'Bisnis', icon: '🏪', color: '#e5671f' },
  family: { label: 'Keluarga', icon: '👨‍👩‍👧', color: '#2f9e6b' },
  other: { label: 'Lainnya', icon: '📁', color: '#7a5af8' },
};

export function listProfiles() {
  try {
    const l = JSON.parse(localStorage.getItem(LIST));
    if (Array.isArray(l) && l.length) return l;
  } catch {}
  return [{ id: 'main', name: 'Pribadi', kind: 'personal' }];
}
export const saveProfiles = (l) => safeSet(LIST, JSON.stringify(l));
export const activeProfileId = () => localStorage.getItem(ACTIVE) || 'main';
export const keyFor = (id) => (id === 'main' ? 'celengan.v1' : `celengan.p.${id}`);
export const storageKey = () => keyFor(activeProfileId());
export const activeProfile = () => listProfiles().find((p) => p.id === activeProfileId()) || listProfiles()[0];

export function readProfileState(id) {
  try { return JSON.parse(localStorage.getItem(keyFor(id))); } catch { return null; }
}

export function switchProfile(id) {
  safeSet(ACTIVE, id);
  sessionStorage.removeItem('celengan.tab');
  document.documentElement.classList.add('switching');
  setTimeout(() => location.reload(), 280);
}

// new profile shares the PIN, Face ID, Google Drive link and look with the current one
export function createProfile({ name, kind }, current, emptyState) {
  const id = Math.random().toString(36).slice(2, 9);
  const e = emptyState();
  const keep = ['theme', 'accent', 'currency', 'rates', 'ratesAt', 'marketAt', 'goldPrice', 'goldSpot', 'goldAt', 'goldAuto', 'goldMarkup', 'drive', 'decimals', 'symbol', 'colorAmounts', 'calc', 'stack', 'lang', 'tourDone', 'startTab', 'notify', 'remindDays'];
  const settings = { ...e.settings, name: current.settings.name, payday: current.settings.payday };
  for (const k of keep) if (current.settings[k] !== undefined) settings[k] = current.settings[k];
  const cash = { id: Math.random().toString(36).slice(2, 9), name: kind === 'business' ? 'Kas Usaha' : 'Dompet', institution: 'Tunai', type: 'cash', design: 'kertas', opening: 0, currency: settings.currency, createdAt: Date.now() };
  const state = { ...e, onboarded: true, security: current.security, settings, accounts: [cash] };
  safeSet(keyFor(id), JSON.stringify(state));
  saveProfiles([...listProfiles(), { id, name: name.trim() || PROFILE_KINDS[kind].label, kind }]);
  return id;
}

export function deleteProfile(id) {
  if (id === 'main') return;
  localStorage.removeItem(keyFor(id));
  saveProfiles(listProfiles().filter((p) => p.id !== id));
  if (activeProfileId() === id) switchProfile('main');
}
