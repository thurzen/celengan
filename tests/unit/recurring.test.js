import { describe, it, expect } from 'vitest';
import { recurringCandidates } from '../../src/insights.jsx';

const d = (m, day) => { const x = new Date(); x.setMonth(x.getMonth() - m); x.setDate(day); return x.toISOString().slice(0, 10); };
const tx = (note, cat, amt, m, day) => ({ id: note + m, type: 'expense', note, categoryId: cat, amount: amt, date: d(m, day), accountId: 'a' });
const st = (txns) => ({ txns, bills: [], notBills: [] });

describe('P3-19 recurring bill suggestions', () => {
  it('suggests a steady monthly payment', () => {
    const r = recurringCandidates(st([0, 1, 2, 3].map((m) => tx('Netflix', 'hiburan', 54000, m, 5))));
    expect(r.map((x) => x.name)).toEqual(['Netflix']);
  });
  it('ignores food and retail even when regular', () => {
    expect(recurringCandidates(st([0, 1, 2, 3].map((m) => tx('Indomaret', 'tagihan', 50000, m, 5))))).toEqual([]);
    expect(recurringCandidates(st([0, 1, 2, 3].map((m) => tx('Warteg langganan', 'makan', 50000, m, 5))))).toEqual([]);
  });
  it('needs a stable amount and date', () => {
    expect(recurringCandidates(st([0, 1, 2, 3].map((m) => tx('Listrik', 'tagihan', 300000 + m * 40000, m, 5))))).toEqual([]);
    expect(recurringCandidates(st([0, 1, 2, 3].map((m) => tx('Iuran', 'tagihan', 100000, m, [2, 12, 22, 27][m]))))).toEqual([]);
  });
});
