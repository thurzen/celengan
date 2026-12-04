// Daily market data: exchange rates and the gold price, fetched once a day when online.
// No personal data is sent; these are plain public price lookups.
import { useEffect } from 'react';
import { useStore } from './store.jsx';
import { CURRENCIES, todayStr } from './lib.js';

const OZ = 31.1034768; // grams in a troy ounce

async function fetchRates(base) {
  const j = await (await fetch(`https://open.er-api.com/v6/latest/${base}`)).json();
  if (j.result !== 'success') throw new Error('rates');
  const rates = {};
  for (const c of Object.keys(CURRENCIES)) if (c !== base && j.rates[c]) rates[c] = Math.round((1 / j.rates[c]) * 100) / 100;
  return rates;
}

// spot gold in the main currency per gram
async function fetchGold(base, rates) {
  try {
    const j = await (await fetch('https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/xau.json')).json();
    const perOz = j.xau?.[base.toLowerCase()];
    if (perOz) return perOz / OZ;
  } catch {}
  const j = await (await fetch('https://api.gold-api.com/price/XAU')).json();
  const usd = base === 'USD' ? 1 : rates.USD;
  if (!j.price || !usd) throw new Error('gold');
  return (j.price * usd) / OZ;
}

export async function refreshMarket(s, setSettings) {
  const rates = { ...s.rates, ...(await fetchRates(s.currency)) };
  const patch = { rates, ratesAt: todayStr(), marketAt: todayStr() };
  try {
    const spot = await fetchGold(s.currency, rates);
    patch.goldSpot = Math.round(spot);
    patch.goldAt = todayStr();
    if (s.goldAuto !== false) patch.goldPrice = Math.round(spot * (1 + (Number(s.goldMarkup) || 0) / 100));
  } catch {}
  setSettings(patch);
  return patch;
}

// Run once a day: on open, and when the app comes back to the foreground.
export function useDailyMarket() {
  const { s, setSettings, state } = useStore();
  useEffect(() => {
    const run = () => {
      if (!state.onboarded || !navigator.onLine || s.marketAt === todayStr()) return;
      refreshMarket(s, setSettings).catch(() => {});
    };
    run();
    const on = () => !document.hidden && run();
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, [s.marketAt, s.currency, state.onboarded]);
}
