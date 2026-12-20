import { describe, it, expect } from 'vitest';
import { restoreRemoved } from '../../src/store.jsx';

describe('P0-4 undo puts back only what was removed', () => {
  const prev = { txns: [{ id: 1 }, { id: 2 }, { id: 3 }], bills: [{ id: 'b' }], debts: [{ id: 'd', payments: [1, 2] }] };
  it('re-inserts a deleted item in its old place', () => {
    const cur = { ...prev, txns: [{ id: 1 }, { id: 3 }] };
    expect(restoreRemoved(prev, cur).txns.map((t) => t.id)).toEqual([1, 2, 3]);
  });
  it('keeps things added after the deletion', () => {
    const cur = { ...prev, txns: [{ id: 1 }, { id: 3 }, { id: 9 }] };
    expect(restoreRemoved(prev, cur).txns.map((t) => t.id)).toContain(9);
  });
  it('rolls back an item edited as part of the same delete', () => {
    const cur = { ...prev, txns: [{ id: 1 }, { id: 3 }], debts: [{ id: 'd', payments: [1] }] };
    const out = restoreRemoved(prev, cur, new Set(['debts:d']));
    expect(out.debts[0].payments).toEqual([1, 2]);
    expect(out.txns).toHaveLength(3);
  });
});
