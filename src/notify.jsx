import { useEffect } from 'react';
import { Bell, BellRing } from 'lucide-react';
import { useStore } from './store.jsx';
import { PageHeader, toast } from './ui.jsx';
import { billsForMonth } from './screens/Bills.jsx';
import { creditInfo } from './screens/Cards.jsx';
import { fmt, todayStr } from './lib.js';
import { isNative, Native } from './native.jsx';
import { debtsDueSoon } from './screens/Debts.jsx';

const supported = () => isNative || 'Notification' in window;

async function show(title, body) {
  if (isNative) { try { await Native.notifyNow({ title, body }); } catch {} return; }
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg) return reg.showNotification(title, { body, icon: './icon-192.png', badge: './icon-192.png', tag: 'celengan-' + title });
  } catch {}
  try { new Notification(title, { body, icon: './icon-192.png' }); } catch {}
}

// what is due within the reminder window
export function dueSoon(state) {
  const s = state.settings;
  const days = s.remindDays || 3;
  const now = new Date();
  const items = [...billsForMonth(state, now), ...billsForMonth(state, new Date(now.getFullYear(), now.getMonth() + 1, 1))]
    .filter((x) => !x.paid && x.days <= days && x.days >= -7)
    .map((x) => ({ name: x.b.name, amount: x.b.amount, days: x.days }));
  // installments of Utang (and money due back from Piutang)
  for (const { x, s } of debtsDueSoon(state, days)) items.push({ name: (x.dir === 'lend' ? 'Piutang dari ' : 'Cicilan ke ') + x.person, amount: s.next.amount, days: s.days });
  return items;
}

// Once a day when the app is opened: a notification for bills due soon
export function useBillReminders(bal) {
  const { state, setSettings } = useStore();
  const s = state.settings;
  useEffect(() => {
    if (!s.notify || !supported() || (!isNative && Notification.permission !== 'granted') || s.notifiedAt === todayStr() || !state.onboarded) return;
    const items = dueSoon(state);
    const cards = state.accounts
      .filter((a) => a.type === 'credit' && !a.archived)
      .map((a) => ({ a, ...creditInfo(a, bal) }))
      .filter((c) => c.used > 0 && c.daysLeft != null && c.daysLeft <= (s.remindDays || 3));
    const lines = [
      ...items.map((x) => `${x.name} ${fmt(x.amount)} · ${x.days < 0 ? 'telat ' + -x.days + ' hari' : x.days === 0 ? 'hari ini' : x.days + ' hari lagi'}`),
      ...cards.map((c) => `Kartu ${c.a.name} ${fmt(c.used)} · ${c.daysLeft === 0 ? 'hari ini' : c.daysLeft + ' hari lagi'}`),
    ];
    setSettings({ notifiedAt: todayStr() });
    if (lines.length) show(`${lines.length} tagihan segera jatuh tempo`, lines.slice(0, 4).join('\n'));
  }, [state.onboarded]);
}

export function NotificationsPage() {
  const { s, setSettings } = useStore();
  const perm = isNative ? 'granted' : supported() ? Notification.permission : 'unsupported';
  const enable = async (on) => {
    if (!on) return setSettings({ notify: false });
    if (!supported()) return toast('HP/browser ini belum mendukung notifikasi web');
    if (isNative) {
      const { granted } = await Native.requestNotify();
      if (!granted) return toast('Izin notifikasi ditolak. Aktifkan di pengaturan HP.');
      const { exact } = await Native.notifyPermission();
      if (!exact) { toast('Izinkan "Alarm & pengingat" supaya pengingat tiket tepat waktu'); Native.openExactAlarmSettings(); }
    } else {
      const p = await Notification.requestPermission();
      if (p !== 'granted') return toast('Izin notifikasi ditolak. Aktifkan di pengaturan HP.');
    }
    setSettings({ notify: true, notifiedAt: null });
    toast('Pengingat aktif 🔔');
  };
  return (
    <div className="screen">
      <PageHeader title="Notifikasi" />
      <div className="card pad">
        <label className="toggle-row">
          <span className="row gap8"><BellRing size={18} /> Pengingat tagihan</span>
          <input type="checkbox" checked={!!s.notify && perm === 'granted'} onChange={(e) => enable(e.target.checked)} />
        </label>
        <label className="toggle-row">
          <span className="row gap8"><BellRing size={18} /> Hitung mundur tiket<br /><small className="muted">Check-in online, waktunya ke bandara/stasiun, boarding, check-in hotel</small></span>
          <input type="checkbox" checked={!!s.notify && perm === 'granted' && s.notifyTix !== false} onChange={async (e) => { if (e.target.checked && !(s.notify && perm === 'granted')) await enable(true); setSettings({ notifyTix: e.target.checked }); }} />
        </label>
        <label className="field">
          <span className="field-label">Ingatkan tagihan sebelum jatuh tempo</span>
          <select value={s.remindDays || 3} onChange={(e) => setSettings({ remindDays: Number(e.target.value), notifiedAt: null })}>
            {[1, 2, 3, 5, 7].map((d) => <option key={d} value={d}>{d} hari sebelumnya</option>)}
          </select>
        </label>
        {s.notify && perm === 'granted' && (
          <button className="btn ghost wide" onClick={() => show('Celengan', 'Notifikasi berfungsi ✓')}><Bell size={16} /> Kirim notifikasi uji</button>
        )}
      </div>
      <p className="muted small center">
        {perm === 'unsupported'
          ? 'Browser ini belum mendukung notifikasi. Pasang Celengan ke layar utama dulu.'
          : 'Pengingat tagihan dikirim sekali sehari saat Celengan dibuka. Hitung mundur tiket muncul tepat waktu selama Celengan terbuka, dan dicek ulang di latar saat HP mengizinkan. Supaya pasti tepat waktu walau tertutup, tambahkan tiket ke Kalender dari halaman tiketnya.'}
      </p>
    </div>
  );
}
