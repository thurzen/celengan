// Card photo → bank / e-wallet, card name and the last four digits. Pure text rules on the OCR output.
import { GALLERY } from './designs.js';

const ALIASES = { 'BANK CENTRAL ASIA': 'BCA', 'AMERICAN EXPRESS': 'American Express', AMEX: 'American Express', 'CIMB': 'CIMB Niaga', SHOPEE: 'ShopeePay', 'BANK JAGO': 'Jago' };

export function parseCardText(text, type) {
  const T = String(text || '').toUpperCase().replace(/[|]/g, '1');
  // card number: 16 (or 15 for Amex) digits, often split in groups and with O read for 0
  let number = '';
  for (const m of T.replace(/O/g, '0').matchAll(/(?:\d[\s-]?){13,19}/g)) {
    const d = m[0].replace(/\D/g, '');
    if (d.length >= 13 && d.length <= 19) { number = d; break; }
  }
  const masked = T.match(/(?:[X*•]{2,}[\s-]*){2,}(\d{4})/);
  const last4 = number ? number.slice(-4) : masked ? masked[1] : '';

  const banks = [...new Set(GALLERY.map((d) => d.bank))].sort((a, b) => b.length - a.length);
  let institution = '';
  for (const [k, v] of Object.entries(ALIASES)) if (T.includes(k)) { institution = v; break; }
  if (!institution) institution = banks.find((b) => new RegExp('\\b' + b.toUpperCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b').test(T)) || '';

  // the best matching design of that bank and kind, by its tier word (Platinum, Gold, Prioritas…)
  const options = GALLERY.filter((d) => d.bank === institution && (!type || d.type === type));
  const hit = options.find((d) => d.name.toUpperCase().split(/\s+/).some((w) => w.length > 3 && T.includes(w)));
  const design = (hit || (options.length === 1 ? options[0] : null))?.id;
  const name = institution ? (type === 'ewallet' ? institution : [institution, hit ? hit.name : type === 'credit' ? 'Kredit' : 'Debit'].join(' ')) : '';
  return { number, last4, institution, design, name };
}
