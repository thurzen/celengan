import { describe, it, expect, beforeEach, vi } from 'vitest';
import { safeSet, onStorageFull } from '../../src/persist.js';

// a localStorage with a tiny quota
function fakeStorage(limit) {
  const m = new Map();
  const used = () => [...m].reduce((n, [k, v]) => n + k.length + v.length, 0);
  return {
    get length() { return m.size; },
    key: (i) => [...m.keys()][i],
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    removeItem: (k) => m.delete(k),
    setItem: (k, v) => {
      const old = m.get(k); m.set(k, String(v));
      if (used() > limit) { old == null ? m.delete(k) : m.set(k, old); const e = new Error('full'); e.name = 'QuotaExceededError'; throw e; }
    },
    clear: () => m.clear(),
  };
}

describe('P0-2 full storage', () => {
  beforeEach(() => { globalThis.localStorage = fakeStorage(2000); });
  it('returns true when stored', () => {
    expect(safeSet('a', 'x')).toBe(true);
    expect(localStorage.getItem('a')).toBe('x');
  });
  it('evicts old snapshots before giving up on user data', () => {
    localStorage.setItem('celengan.snaps', JSON.stringify(['s'.repeat(400), 's'.repeat(400), 's'.repeat(400)]));
    expect(safeSet('celengan.v1', 'd'.repeat(1200))).toBe(true);
    expect(JSON.parse(localStorage.getItem('celengan.snaps') || '[]').length).toBeLessThan(3);
  });
  it('reports failure (never success) and notifies when nothing can be freed', () => {
    const spy = vi.fn(); onStorageFull(spy);
    localStorage.setItem('celengan.v1', 'd'.repeat(1500));
    expect(safeSet('celengan.lastAcc', 'z'.repeat(800))).toBe(false);
    expect(safeSet('celengan.v1', 'e'.repeat(2500), { critical: true })).toBe(false);
    expect(spy).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem('celengan.v1')).toBe('d'.repeat(1500));
  });
  it('a throwing write never throws to the caller', () => {
    globalThis.localStorage.setItem = () => { throw new Error('SecurityError'); };
    expect(() => safeSet('celengan.lastAcc', '1')).not.toThrow();
  });
});
