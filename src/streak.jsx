import { useMemo } from 'react';
import { Flame } from 'lucide-react';
import { useStore } from './store.jsx';
import { useNav, SheetHeader, Progress } from './ui.jsx';
import { addDays, ymd, MONTHS_LONG } from './lib.js';

const MILESTONES = [7, 30, 100, 365];

// days in a row with at least one transaction logged (today, or ending yesterday)
export function useStreak() {
  const { state } = useStore();
  return useMemo(() => {
    const days = new Set(state.txns.map((t) => t.date));
    const today = new Date();
    let d = days.has(ymd(today)) ? today : addDays(today, -1);
    let current = 0;
    while (days.has(ymd(d))) { current++; d = addDays(d, -1); }
    const sorted = [...days].sort();
    let best = 0, run = 0, prev = null;
    for (const k of sorted) {
      run = prev && ymd(addDays(new Date(prev), 1)) === k ? run + 1 : 1;
      best = Math.max(best, run);
      prev = k;
    }
    return { current, best: Math.max(best, current), days, loggedToday: days.has(ymd(today)) };
  }, [state.txns]);
}

export function StreakChip() {
  const nav = useNav();
  const { current, loggedToday } = useStreak();
  return (
    <button className={'streak-chip' + (loggedToday ? ' lit' : '')} onClick={() => nav.sheet(() => <StreakSheet />, { tall: true })} aria-label={`Streak ${current} hari`}>
      <Flame size={16} /> {current}
    </button>
  );
}

function StreakSheet() {
  const { current, best, days } = useStreak();
  const today = new Date();
  const dow = (today.getDay() + 6) % 7;
  const week = Array.from({ length: 7 }, (_, i) => addDays(today, i - dow));
  const first = new Date(today.getFullYear(), today.getMonth(), 1);
  const lead = (first.getDay() + 6) % 7;
  const dim = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate();
  const cells = [...Array(lead).fill(null), ...Array.from({ length: dim }, (_, i) => new Date(today.getFullYear(), today.getMonth(), i + 1))];
  const logged = cells.filter((c) => c && days.has(ymd(c))).length;
  const next = MILESTONES.find((m) => m > current) || 365;
  const Day = ({ d }) => {
    const k = ymd(d);
    const isToday = k === ymd(today);
    const cls = days.has(k) ? 'on' : d > today ? 'future' : '';
    return <span className={'sd ' + cls + (isToday ? ' today' : '')}>{d.getDate()}</span>;
  };
  return (
    <div className="pad">
      <SheetHeader title="Streak" />
      <div className="streak-hero">
        <Flame size={34} className="flame" />
        <b>{current}</b>
        <span>hari berturut-turut</span>
        <small className="muted">Terbaik: {best} hari</small>
      </div>
      <div className="card">
        <b className="small">Minggu ini</b>
        <div className="sgrid mt8">
          {['S', 'S', 'R', 'K', 'J', 'S', 'M'].map((x, i) => <span key={i} className="sh">{x}</span>)}
          {week.map((d) => <Day key={ymd(d)} d={d} />)}
        </div>
      </div>
      <div className="card">
        <div className="row between"><b className="small">{MONTHS_LONG[today.getMonth()]} {today.getFullYear()}</b><small className="muted">{logged} dari {today.getDate()} hari</small></div>
        <div className="sgrid mt8">
          {['S', 'S', 'R', 'K', 'J', 'S', 'M'].map((x, i) => <span key={i} className="sh">{x}</span>)}
          {cells.map((d, i) => (d ? <Day key={i} d={d} /> : <span key={i} />))}
        </div>
      </div>
      <div className="card">
        <div className="row between"><b className="small">Pencapaian</b><small className="muted">{next - current} hari lagi ke {next}</small></div>
        <div className="miles mt8">
          {MILESTONES.map((m) => (
            <div key={m} className={'mile' + (best >= m ? ' got' : '')}><b>{m}</b><small>hari</small></div>
          ))}
        </div>
        <Progress value={current} max={next} color="#ff7a3d" h={6} />
      </div>
      <p className="muted small center">Catat minimal satu transaksi tiap hari untuk menjaga apinya tetap menyala 🔥</p>
    </div>
  );
}
