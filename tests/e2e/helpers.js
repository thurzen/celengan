// Seed a profile straight into localStorage and open the app on it.
export const acc = (id, name, extra = {}) => ({ id, name, institution: 'BCA', type: 'bank', design: 'kertas', opening: 0, currency: 'IDR', createdAt: 1, ...extra });
export function baseState(extra = {}) {
  return {
    version: 1, onboarded: true,
    accounts: [acc('a1', 'BCA'), acc('a2', 'Wise USD', { currency: 'USD', institution: 'Wise' })],
    txns: [], bills: [], assets: [], goals: [], passes: [], emoney: [], debts: [], splits: [], vehicles: [], fuel: [], snapshots: {},
    ...extra,
    settings: { currency: 'IDR', payday: 1, theme: 'dark', name: 'Tes', tourDone: true, hideOnOpen: false, ...(extra.settings || {}) },
  };
}
export async function open(page, state = baseState(), { theme } = {}) {
  const st = { ...state, settings: { ...baseState().settings, ...(state.settings || {}), ...(theme ? { theme } : {}) } };
  await page.addInitScript(([s]) => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    localStorage.clear();
    localStorage.setItem('celengan.v1', JSON.stringify(s));
  }, [st]);
  await page.goto('/');
  await page.waitForSelector('.ldock-pill');
}
export const stored = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('celengan.v1')));

// Real touch events (Chromium only, via CDP), finger moves in small steps like a person
export async function touchDrag(page, from, to, { steps = 12, hold = 0, ms = 16 } = {}) {
  const c = await page.context().newCDPSession(page);
  const pt = (x, y) => [{ x, y, id: 1, radiusX: 5, radiusY: 5, force: 1 }];
  await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(...from) });
  for (let i = 1; i <= steps; i++) {
    const x = from[0] + ((to[0] - from[0]) * i) / steps, y = from[1] + ((to[1] - from[1]) * i) / steps;
    await c.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt(x, y) });
    await page.waitForTimeout(ms);
  }
  if (hold) await page.waitForTimeout(hold);
  await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await c.detach();
}
