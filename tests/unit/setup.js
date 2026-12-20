// Node 26 ships its own (empty) localStorage global; give every test a clean in-memory one
const m = new Map();
const store = {
  get length() { return m.size; }, key: (i) => [...m.keys()][i] ?? null,
  getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)),
  removeItem: (k) => m.delete(k), clear: () => m.clear(),
};
Object.defineProperty(globalThis, 'localStorage', { value: store, configurable: true, writable: true });
