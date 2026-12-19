import { ART_DESIGNS, BANK_ART } from './cardart.js';
// Original card designs. Patterns are drawn with CSS + inline SVG, no brand artwork.
const svg = (s) => `url("data:image/svg+xml,${encodeURIComponent(s)}")`;

const kawung = svg(
  `<svg xmlns='http://www.w3.org/2000/svg' width='44' height='44'><g fill='none' stroke='#f3d28b' stroke-opacity='.32' stroke-width='1.1'><ellipse cx='22' cy='10' rx='6.5' ry='10'/><ellipse cx='22' cy='34' rx='6.5' ry='10'/><ellipse cx='10' cy='22' rx='10' ry='6.5'/><ellipse cx='34' cy='22' rx='10' ry='6.5'/></g><circle cx='22' cy='22' r='1.8' fill='#f3d28b' fill-opacity='.45'/></svg>`,
);
const waves = (c, o = 0.18) =>
  svg(
    `<svg xmlns='http://www.w3.org/2000/svg' width='120' height='24'><path d='M0 12 Q15 0 30 12 T60 12 T90 12 T120 12' fill='none' stroke='${c}' stroke-opacity='${o}' stroke-width='1.2'/></svg>`,
  );
const guilloche = (c, o = 0.14) =>
  svg(
    `<svg xmlns='http://www.w3.org/2000/svg' width='60' height='60'><g fill='none' stroke='${c}' stroke-opacity='${o}' stroke-width='.8'><circle cx='0' cy='0' r='30'/><circle cx='60' cy='0' r='30'/><circle cx='0' cy='60' r='30'/><circle cx='60' cy='60' r='30'/><circle cx='30' cy='30' r='30'/></g></svg>`,
  );
const grid = (c, o = 0.1) =>
  svg(`<svg xmlns='http://www.w3.org/2000/svg' width='16' height='16'><path d='M16 0H0V16' fill='none' stroke='${c}' stroke-opacity='${o}'/></svg>`);
const mendung = svg(
  `<svg xmlns='http://www.w3.org/2000/svg' width='160' height='80'><g fill='none' stroke='#cfe3ff' stroke-opacity='.22' stroke-width='1.2'><path d='M10 60c0-14 12-22 24-18 2-12 18-18 28-8 8-10 26-6 28 8 14-2 22 12 14 22'/><path d='M18 60c0-9 8-14 16-12 2-8 12-12 19-5 6-7 18-4 19 5 9-1 15 8 9 15'/><path d='M26 60c0-5 4-8 9-7 1-5 7-7 11-3 4-4 10-2 11 3 5-1 8 5 5 9'/><path d='M90 30c0-12 10-18 20-15 2-10 15-15 23-7 7-8 21-5 23 7'/></g></svg>`,
);

export const DESIGNS = [
  { id: 'laut', name: 'Laut', fg: '#eef5ff', bg: `${waves('#bfe0ff', 0.2)}, radial-gradient(120% 90% at 100% 0%, #3a7bd5 0%, transparent 60%), linear-gradient(135deg, #0b2a5b, #0f4c81 60%, #1d6fa3)` },
  { id: 'senja', name: 'Senja', fg: '#fff7f0', bg: `radial-gradient(90% 120% at 0% 100%, #ff9f43 0%, transparent 60%), linear-gradient(120deg, #ff5e62, #b33f9a 55%, #4b2a8a)` },
  { id: 'hutan', name: 'Hutan', fg: '#ecfff4', bg: `${grid('#c9ffe0', 0.08)}, radial-gradient(100% 100% at 100% 100%, #2fbf71 0%, transparent 55%), linear-gradient(160deg, #06281a, #0b4d33 70%)` },
  { id: 'obsidian', name: 'Obsidian', fg: '#f1f1f3', bg: `${guilloche('#ffffff', 0.08)}, linear-gradient(115deg, transparent 40%, rgba(255,255,255,.08) 50%, transparent 60%), linear-gradient(145deg, #1b1c20, #0a0a0c)` },
  { id: 'kawung', name: 'Kawung', fg: '#fbecc8', bg: `${kawung}, radial-gradient(120% 120% at 0% 0%, #6b3f1d 0%, transparent 60%), linear-gradient(140deg, #2a1608, #4a2a12)` },
  { id: 'mendung', name: 'Mega Mendung', fg: '#eaf3ff', bg: `${mendung}, linear-gradient(150deg, #0d2b6b, #1f4fa8 55%, #3b78d8)` },
  { id: 'aurora', name: 'Aurora', fg: '#f3fffe', bg: `radial-gradient(80% 120% at 10% 10%, #23d5ab 0%, transparent 55%), radial-gradient(80% 120% at 90% 90%, #7b5cff 0%, transparent 60%), linear-gradient(135deg, #0b1630, #151a3d)` },
  { id: 'emas', name: 'Emas', fg: '#3b2a06', bg: `${guilloche('#5a4108', 0.12)}, linear-gradient(115deg, transparent 35%, rgba(255,255,255,.45) 48%, transparent 60%), linear-gradient(135deg, #b8862b, #f3d27a 45%, #c99a3b)` },
  { id: 'sakura', name: 'Sakura', fg: '#4a1630', bg: `radial-gradient(60% 80% at 85% 15%, #fff 0%, transparent 60%), linear-gradient(135deg, #ffc6dc, #ff9ec4 60%, #f784b3)` },
  { id: 'kertas', name: 'Kertas', fg: '#2a2620', bg: `${grid('#5a4f3a', 0.07)}, linear-gradient(160deg, #f6f0e2, #e9dfc8)` },
  { id: 'jeruk', name: 'Jeruk', fg: '#2a1400', bg: `${waves('#7a3d00', 0.14)}, linear-gradient(135deg, #ffb347, #ff8a00 60%, #ff6a00)` },
  { id: 'limau', name: 'Limau', fg: '#16210a', bg: `${guilloche('#2b4a00', 0.12)}, linear-gradient(135deg, #e6ff8f, #c8f169 50%, #9ed43c)` },
  { id: 'grafit', name: 'Grafit', fg: '#f2f4f7', bg: `${grid('#ffffff', 0.06)}, linear-gradient(150deg, #3a3f4a, #23262d)` },
  { id: 'anggur', name: 'Anggur', fg: '#fbefff', bg: `${guilloche('#f3d6ff', 0.1)}, linear-gradient(140deg, #3b0a45, #6d1a7e 60%, #9b2fae)` },
];

// Cash wallets: soft mesh gradients, no bank marks
const mesh = (a, b, c, d) => `radial-gradient(70% 90% at 0% 0%, ${a} 0%, transparent 60%), radial-gradient(80% 100% at 100% 100%, ${c} 0%, transparent 62%), radial-gradient(60% 70% at 100% 0%, ${b} 0%, transparent 55%), linear-gradient(135deg, ${d}, ${d})`;
export const CASH_DESIGNS = [
  { id: 'cash-mint', name: 'Mint', fg: '#06281c', bg: mesh('#b8ffd9', '#7af0c4', '#2fd39a', '#dffbea') },
  { id: 'cash-coral', name: 'Koral', fg: '#3a0d08', bg: mesh('#ffd2b8', '#ff9a8a', '#ff5f6d', '#ffe6da') },
  { id: 'cash-lilac', name: 'Lilac', fg: '#24103f', bg: mesh('#efe0ff', '#c7a6ff', '#8b6cff', '#f3ecff') },
  { id: 'cash-ocean', name: 'Samudra', fg: '#eaf6ff', bg: mesh('#5fd4ff', '#3f7bff', '#1b2fa8', '#122a6b') },
  { id: 'cash-sun', name: 'Mentari', fg: '#3a2200', bg: mesh('#fff3a8', '#ffd24a', '#ff9f1c', '#fff5cf') },
  { id: 'cash-night', name: 'Malam', fg: '#f1edff', bg: mesh('#7a5af8', '#ff5fa2', '#1f1147', '#0e0b1f') },
  { id: 'cash-sage', name: 'Sage', fg: '#16261b', bg: mesh('#e3efd9', '#b9d4a3', '#7fa77a', '#eef4e8') },
  { id: 'cash-mono', name: 'Mono', fg: '#f5f5f7', bg: `${grid('#ffffff', 0.05)}, ${mesh('#4a4d55', '#2a2c31', '#111214', '#1b1c20')}` },
];

export const designById = (id) => [...ART_DESIGNS, ...BANK_ART, ...DESIGNS, ...CASH_DESIGNS].find((d) => d.id === id) || DESIGNS[0];
export { ART_DESIGNS };

// tile colour for list rows / bills
export const PALETTE = ['#e5484d', '#f76b15', '#f5a623', '#3fbf6f', '#12a594', '#0090ff', '#3e63dd', '#7a5af8', '#ab4aba', '#d6409f', '#8d93a3', '#1f2937'];

// ---------- bank card presets ----------
// Styled after each bank's colour family and tier; no bank logos or card artwork are copied.
const metal = (a, b, c) => `${guilloche('#ffffff', 0.07)}, linear-gradient(115deg, transparent 38%, rgba(255,255,255,.18) 49%, transparent 60%), linear-gradient(140deg, ${a}, ${b} 55%, ${c})`;
const goldLine = (base1, base2) => `${guilloche('#e9c77b', 0.16)}, radial-gradient(120% 90% at 100% 0%, rgba(233,199,123,.22), transparent 55%), linear-gradient(145deg, ${base1}, ${base2})`;

export const BANK_DESIGNS = [
  // BCA
  { id: 'bca-prioritas', name: 'Prioritas', bank: 'BCA', type: 'bank', fg: '#f3e1b0', bg: goldLine('#0b1020', '#1b2240') },
  { id: 'bca-platinum', name: 'Platinum', bank: 'BCA', type: 'credit', fg: '#1d2430', bg: metal('#cfd5dd', '#eef1f5', '#aab3bf') },
  { id: 'bca-blue', name: 'Paspor Biru', bank: 'BCA', type: 'bank', fg: '#ffffff', bg: `${waves('#ffffff', 0.12)}, linear-gradient(135deg, #0a4fa8, #1767c9 60%, #2a7fe0)` },
  { id: 'bca-black', name: 'Black', bank: 'BCA', type: 'credit', fg: '#e8e8ea', bg: metal('#202226', '#0c0d0f', '#2b2e33') },
  // Mandiri
  { id: 'mandiri-prioritas', name: 'Prioritas', bank: 'Mandiri', type: 'bank', fg: '#f4dfa6', bg: goldLine('#071a3a', '#0d2c5c') },
  { id: 'mandiri-platinum', name: 'Debit Platinum', bank: 'Mandiri', type: 'bank', fg: '#22303f', bg: metal('#d9dee5', '#f4f6f8', '#b9c1cb') },
  { id: 'mandiri-signature', name: 'Signature', bank: 'Mandiri', type: 'credit', fg: '#f0c64a', bg: metal('#121a2e', '#070b14', '#1d2742') },
  { id: 'mandiri-gold', name: 'Gold', bank: 'Mandiri', type: 'credit', fg: '#3a2a05', bg: metal('#c9973a', '#f2d17f', '#b98428') },
  // BNI
  { id: 'bni-emerald', name: 'Emerald', bank: 'BNI', type: 'bank', fg: '#e8f7ee', bg: goldLine('#03261c', '#0a4a36') },
  { id: 'bni-orange', name: 'Taplus', bank: 'BNI', type: 'bank', fg: '#ffffff', bg: `${waves('#ffffff', 0.14)}, linear-gradient(130deg, #f15a22, #f7863d 55%, #0d6e75 140%)` },
  { id: 'bni-titanium', name: 'Titanium', bank: 'BNI', type: 'credit', fg: '#eef1f4', bg: metal('#4a5260', '#2b313b', '#5d6675') },
  // BRI
  { id: 'bri-prioritas', name: 'Prioritas', bank: 'BRI', type: 'bank', fg: '#f2d9a0', bg: goldLine('#2a1a0c', '#4a2f15') },
  { id: 'bri-britama', name: 'BritAma', bank: 'BRI', type: 'bank', fg: '#ffffff', bg: `${grid('#ffffff', 0.08)}, linear-gradient(135deg, #00529c, #0a6fc2 60%, #1a8ae0)` },
  { id: 'bri-touch', name: 'Touch', bank: 'BRI', type: 'credit', fg: '#f2f4f8', bg: metal('#2a3550', '#121a2c', '#3a4870') },
  // Others (ID)
  { id: 'cimb-preferred', name: 'Preferred', bank: 'CIMB Niaga', type: 'bank', fg: '#f6dcdc', bg: goldLine('#3a0710', '#6d0f1d') },
  { id: 'cimb-red', name: 'Debit', bank: 'CIMB Niaga', type: 'bank', fg: '#ffffff', bg: `${waves('#ffffff', 0.12)}, linear-gradient(135deg, #a3001b, #d0202f)` },
  { id: 'permata', name: 'Prioritas', bank: 'Permata', type: 'bank', fg: '#e9f6e4', bg: goldLine('#0a2b14', '#1a5a2a') },
  { id: 'danamon', name: 'Platinum', bank: 'Danamon', type: 'credit', fg: '#ffffff', bg: `${guilloche('#ffffff', 0.1)}, linear-gradient(135deg, #e86a10, #f5a020 60%, #d14a00)` },
  { id: 'ocbc', name: 'Premier', bank: 'OCBC', type: 'bank', fg: '#f1e3c8', bg: metal('#3a3226', '#1d1912', '#5a4c38') },
  { id: 'uob', name: 'Privilege', bank: 'UOB', type: 'credit', fg: '#e6ecf7', bg: `${waves('#cfe0ff', 0.16)}, linear-gradient(150deg, #0b1b4a, #13306f)` },
  { id: 'jago', name: 'Debit', bank: 'Jago', type: 'bank', fg: '#2a1600', bg: `${grid('#5a2c00', 0.08)}, linear-gradient(135deg, #ffb53d, #ff8c1a)` },
  { id: 'seabank', name: 'Debit', bank: 'SeaBank', type: 'bank', fg: '#ffffff', bg: `linear-gradient(135deg, #ff6a2b, #ff8f3d 60%, #ffb15a)` },
  { id: 'blu', name: 'Debit', bank: 'blu', type: 'bank', fg: '#ffffff', bg: `radial-gradient(80% 120% at 0% 100%, #3fd0ff, transparent 60%), linear-gradient(135deg, #1a37e8, #2b5bff)` },
  { id: 'jenius', name: 'Debit', bank: 'Jenius', type: 'bank', fg: '#04222e', bg: `${waves('#04222e', 0.12)}, linear-gradient(135deg, #00c8f0, #4fe0ff)` },
  // E-wallets
  { id: 'gopay', name: 'GoPay', bank: 'GoPay', type: 'ewallet', fg: '#ffffff', bg: `${grid('#ffffff', 0.07)}, linear-gradient(135deg, #00aed6, #00c0e8)` },
  { id: 'ovo', name: 'OVO', bank: 'OVO', type: 'ewallet', fg: '#ffffff', bg: `${guilloche('#ffffff', 0.08)}, linear-gradient(135deg, #4c2a86, #6b3fb5)` },
  { id: 'dana', name: 'DANA', bank: 'DANA', type: 'ewallet', fg: '#ffffff', bg: `${waves('#ffffff', 0.14)}, linear-gradient(135deg, #108ee9, #3aa8ff)` },
  { id: 'shopeepay', name: 'ShopeePay', bank: 'ShopeePay', type: 'ewallet', fg: '#ffffff', bg: `linear-gradient(135deg, #ee4d2d, #ff7337)` },
  // International
  { id: 'amex-platinum', name: 'Platinum', bank: 'American Express', type: 'credit', fg: '#2a2f36', bg: metal('#c9ccd1', '#f1f2f4', '#a4a9b0') },
  { id: 'amex-gold', name: 'Gold', bank: 'American Express', type: 'credit', fg: '#3b2a08', bg: metal('#b98a3a', '#ecc97a', '#a8792c') },
  { id: 'amex-black', name: 'Black', bank: 'American Express', type: 'credit', fg: '#d9d9db', bg: metal('#1a1a1c', '#050505', '#262628') },
  { id: 'dbs-treasures', name: 'Treasures', bank: 'DBS', type: 'bank', fg: '#f5dede', bg: goldLine('#1c0507', '#3c0b10') },
  { id: 'citi-prestige', name: 'Prestige', bank: 'Citi', type: 'credit', fg: '#e8ecf2', bg: metal('#2c3138', '#121418', '#3c434c') },
  { id: 'hsbc-premier', name: 'Premier', bank: 'HSBC', type: 'credit', fg: '#f2f2f2', bg: metal('#3a3d42', '#1c1e21', '#55595f') },
];

export const ALL_DESIGNS = [...ART_DESIGNS, ...BANK_ART.filter((d) => !d.aliasOf), ...DESIGNS];
// bank gallery: every card drawn as close-to-real art, grouped by bank in the editor
export const GALLERY = [...ART_DESIGNS, ...BANK_ART.filter((d) => !d.aliasOf)];
