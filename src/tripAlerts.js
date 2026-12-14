// Countdown milestones for tickets, and the notifications that announce them.
// While the app is open they fire on the minute; the service worker checks again in the background
// (periodic sync, when the phone allows it); calendar reminders (.ics) are the always-on-time fallback.
import { useEffect } from 'react';
import { useStore } from './store.jsx';
import { isNative, Native } from './native.jsx';

const H = 36e5, M = 6e4;
export const startOf = (p) => {
  if (!p.date) return null;
  const [y, m, d] = p.date.split('-').map(Number);
  const [hh, mm] = (p.boarding || (p.kind === 'hotel' ? '14:00' : '09:00')).split(':').map(Number);
  return new Date(y, m - 1, d, hh || 0, mm || 0);
};
const dayBefore = (t, hh = 19) => { const d = new Date(t); d.setDate(d.getDate() - 1); d.setHours(hh, 0, 0, 0); return d; };
const label = (p) => (p.kind === 'flight' ? `${p.carrier || 'Penerbangan'} ${p.number || ''}`.trim() : p.kind === 'train' ? `${p.number || 'Kereta'}` : p.venue || p.title || 'Tiket');
const route = (p) => (p.from && p.to ? ` ${p.from} → ${p.to}` : '');

// each milestone: when it happens, what the notification says, and a short chip label for the countdown card
export function milestonesFor(p) {
  const t = startOf(p);
  if (!t || p.kind === 'passport' || p.kind === 'member') return [];
  const L = label(p), R = route(p);
  const list = [];
  const add = (key, at, chip, title, body) => list.push({ key: `${p.id}:${key}`, pass: p.id, at: at.getTime(), chip, title, body });
  if (p.kind === 'flight') {
    add('checkin', new Date(t - 24 * H), 'Check-in online', `Check-in online dibuka · ${L}`, `Penerbangan${R} besok jam ${p.boarding || ''}. Check-in sekarang di aplikasi maskapai supaya dapat kursi.`);
    add('leave', new Date(t - 3 * H), 'Ke bandara', `Saatnya berangkat ke bandara`, `${L}${R} berangkat jam ${p.boarding || ''}. Siapkan KTP/paspor${p.ref ? ', kode booking ' + p.ref : ''}.`);
    add('gate', new Date(t - 1 * H), 'Masuk gate', `1 jam lagi boarding`, `${L}${p.gate ? ' · gate ' + p.gate : ''}${p.seat ? ' · kursi ' + p.seat : ''}. Buka tiket di Celengan untuk kodenya.`);
    add('board', t, 'Boarding', `Boarding sekarang · ${L}`, `Tunjukkan kode di Celengan → Tiket.`);
  } else if (p.kind === 'train') {
    add('eve', dayBefore(t), 'Besok', `Besok naik kereta · ${L}`, `${R.trim()} jam ${p.boarding || ''}${p.seat ? ', kursi ' + p.seat : ''}. Siapkan KTP sesuai nama di tiket.`);
    add('leave', new Date(t - 2 * H), 'Berangkat', `2 jam lagi kereta berangkat`, `${L}${R}. Berangkat ke stasiun sekarang.`);
    add('station', new Date(t - 30 * M), 'Di stasiun', `30 menit lagi · ${L}`, `Boarding ditutup sekitar 5 menit sebelum berangkat${p.coach ? '. Gerbong ' + p.coach : ''}.`);
    add('depart', t, 'Berangkat', `Kereta berangkat · ${L}`, `Selamat jalan!`);
  } else if (p.kind === 'hotel') {
    add('eve', dayBefore(t), 'Besok', `Besok check-in · ${L}`, `Mulai jam ${p.boarding || '14:00'}${p.nights ? ', ' + p.nights + ' malam' : ''}. Siapkan KTP dan nomor booking${p.ref ? ' ' + p.ref : ''}.`);
    add('checkin', t, 'Check-in', `Sudah bisa check-in · ${L}`, `${p.address || ''}`.trim() || 'Tunjukkan voucher di Celengan → Tiket.');
    if (p.until) { const [y, m, d] = p.until.split('-').map(Number); add('checkout', new Date(y, m - 1, d, 9, 30), 'Check-out', `Check-out hari ini · ${L}`, `Biasanya paling lambat jam 12:00. Jangan lupa barang dan deposit.`); }
  } else {
    add('eve', dayBefore(t), 'Besok', `Besok · ${p.title || L}`, `${p.venue || ''} jam ${p.boarding || ''}${p.seat ? ', kursi ' + p.seat : ''}.`.trim());
    add('soon', new Date(t - 2 * H), '2 jam lagi', `2 jam lagi · ${p.title || L}`, `${p.venue ? 'Di ' + p.venue + '. ' : ''}Siapkan tiket di Celengan.`);
    add('start', t, 'Mulai', `Dimulai sekarang · ${p.title || L}`, `Tunjukkan kode di Celengan → Tiket.`);
  }
  return list;
}

// the next trip that has not started yet (or is under way, for hotels)
export function nextTrip(passes, now = Date.now()) {
  return (passes || [])
    .filter((p) => p.kind !== 'passport' && p.kind !== 'member' && startOf(p))
    .map((p) => {
      const start = startOf(p).getTime();
      const end = p.kind === 'hotel' && p.until ? new Date(p.until + 'T12:00').getTime() : start + 30 * M;
      return { p, start, end };
    })
    .filter((x) => x.end > now)
    .sort((a, b) => a.start - b.start)[0] || null;
}

const SHOWN = 'celengan.tixShown';
const shown = () => { try { return new Set(JSON.parse(localStorage.getItem(SHOWN)) || []); } catch { return new Set(); } };

async function notify(m) {
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    const opts = { body: m.body, icon: './icon-192.png', badge: './icon-192.png', tag: 'tix-' + m.key, data: { pass: m.pass }, vibrate: [80, 60, 80] };
    if (reg) return reg.showNotification(m.title, opts);
    new Notification(m.title, opts);
  } catch {}
}

// mounted once in the app shell
export function useTicketAlerts() {
  const { state } = useStore();
  const s = state.settings;
  const on = !!s.notify && s.notifyTix !== false && state.onboarded && (isNative || ('Notification' in window && Notification.permission === 'granted'));
  useEffect(() => {
    const all = (state.passes || []).flatMap(milestonesFor);
    // hand the upcoming list to the service worker for background checks
    const upcoming = all.filter((m) => m.at > Date.now() - 6 * H).slice(0, 80);
    // in the Android app the system alarm clock fires them on the minute, even when Celengan is closed
    if (isNative) { Native.scheduleAlerts({ list: on ? all.filter((m) => m.at > Date.now()) : [] }).catch(() => {}); return; }
    caches.open('celengan-alerts').then((c) => c.put('./__alerts.json', new Response(JSON.stringify({ on, list: upcoming }), { headers: { 'content-type': 'application/json' } }))).catch(() => {});
    if (on) navigator.serviceWorker?.ready.then((reg) => reg.periodicSync?.register('celengan-tix', { minInterval: 60 * M })).catch(() => {});
    if (!on) return;
    const tick = () => {
      const now = Date.now(), seen = shown();
      // fire milestones that have arrived within the last 3 hours and were not announced yet
      const due = all.filter((m) => m.at <= now && m.at > now - 3 * H && !seen.has(m.key));
      due.forEach((m) => { notify(m); seen.add(m.key); });
      if (due.length) localStorage.setItem(SHOWN, JSON.stringify([...seen].slice(-300)));
    };
    tick();
    const t = setInterval(tick, 30e3);
    return () => clearInterval(t);
  }, [state.passes, on]);
}
