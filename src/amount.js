// Keypad text <-> number. The keypad string uses ',' as the decimal mark (Indonesian style)
// and + − × ÷ in calculator mode. Rupiah and Yen have no decimals; others keep up to 2.
import { CURRENCIES } from './lib.js';

export const decimalsOf = (cur) => CURRENCIES[cur]?.decimals ?? 0;
const round = (n, d) => { const f = 10 ** d; return Math.round((n + Number.EPSILON) * f) / f; };

// number -> keypad text, keeping cents: 12.5 USD -> "12,50"
export function toKeys(n, cur) {
  const d = decimalsOf(cur), v = round(Math.abs(Number(n) || 0), d);
  if (!v) return '';
  return Number.isInteger(v) ? String(v) : v.toFixed(d).replace('.', ',');
}

// keypad text -> number, evaluated left to right with × ÷ before + −
export function fromKeys(text, cur) {
  const d = decimalsOf(cur);
  const toks = String(text).replace(/−/g, '-').match(/\d+(?:,\d*)?|[+\-×÷]/g) || [];
  const nums = [], ops = [];
  for (const t of toks) /\d/.test(t) ? nums.push(Number(t.replace(',', '.'))) : ops.push(t);
  if (!nums.length) return 0;
  const n2 = [nums[0]], o2 = [];
  ops.forEach((op, i) => {
    const b = nums[i + 1];
    if (b === undefined) return;
    if (op === '×') n2[n2.length - 1] *= b;
    else if (op === '÷') n2[n2.length - 1] = b ? n2[n2.length - 1] / b : n2[n2.length - 1];
    else { n2.push(b); o2.push(op); }
  });
  return round(o2.reduce((acc, op, i) => (op === '+' ? acc + n2[i + 1] : acc - n2[i + 1]), n2[0]), d);
}

// one key press; returns the new keypad text
export function press(text, k, cur) {
  const d = decimalsOf(cur);
  if (k === 'del') return text.slice(0, -1);
  if (/^[+−×÷]$/.test(k)) {
    const op = k === '−' ? '-' : k;
    if (!text) return text;
    return /[+\-×÷,]$/.test(text) ? text.replace(/[+\-×÷,]$/, '') + op : text + op;
  }
  const parts = text.split(/([+\-×÷])/);
  let last = parts[parts.length - 1];
  if (k === ',') {
    if (!d || last.includes(',')) return text;
    last = (last || '0') + ',';
  } else {
    const [int, frac] = last.split(',');
    if (frac !== undefined) {
      if (frac.length >= d) return text;
      last = int + ',' + (frac + k).slice(0, d);
    } else last = (int + k).replace(/^0+(?=\d)/, '').replace(/^0+$/, '').slice(0, 13);
  }
  parts[parts.length - 1] = last;
  return parts.join('').slice(0, 60);
}

// what the big number shows while typing: thousands dots, the typed comma kept ("1.250,5")
export function showKeys(text) {
  const parts = String(text).split(/([+\-×÷])/);
  const last = parts[parts.length - 1] || '0';
  const [int, frac] = last.split(',');
  const i = Number(int || 0).toLocaleString('id-ID');
  return frac !== undefined ? i + ',' + frac : i;
}
