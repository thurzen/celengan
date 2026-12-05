// Flat vector card art, drawn to look close to the real cards (colours, layout, patterns).
// Everything is plain SVG made here: sharp at any size, no photos, no one else's name or number.
const W = 856, H = 540;
const F = "Arial, Helvetica, 'Segoe UI', Roboto, sans-serif";

const svg = (body, defs = '') =>
  `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${W} ${H}' preserveAspectRatio='xMidYMid slice'><defs>${defs}</defs>${body}</svg>`;
const url = (s) => `url("data:image/svg+xml,${encodeURIComponent(s)}") center / cover no-repeat`;
const txt = (x, y, size, fill, text, extra = '') =>
  `<text x='${x}' y='${y}' ${/font-family/.test(extra) ? '' : `font-family="${F}"`} font-size='${size}' fill='${fill}' ${extra}>${text}</text>`;

// ---------- shared parts ----------
const chip = (x, y, tone = 'silver', w = 104, h = 80) => {
  const [a, b, c] = tone === 'gold' ? ['#f3d78a', '#c9a04a', '#8a6a24'] : ['#f2f3f5', '#b9bdc3', '#6f747b'];
  const id = 'chip' + tone;
  return `<defs><linearGradient id='${id}' x1='0' y1='0' x2='1' y2='1'><stop offset='0' stop-color='${a}'/><stop offset='.55' stop-color='${b}'/><stop offset='1' stop-color='${a}'/></linearGradient></defs>
  <rect x='${x}' y='${y}' width='${w}' height='${h}' rx='14' fill='url(#${id})' stroke='${c}' stroke-opacity='.5' stroke-width='2'/>
  <g fill='none' stroke='${c}' stroke-opacity='.75' stroke-width='3'>
    <path d='M${x} ${y + h * 0.33}h${w * 0.3}M${x} ${y + h * 0.67}h${w * 0.3}M${x + w} ${y + h * 0.33}h-${w * 0.3}M${x + w} ${y + h * 0.67}h-${w * 0.3}'/>
    <rect x='${x + w * 0.3}' y='${y + h * 0.2}' width='${w * 0.4}' height='${h * 0.6}' rx='10'/>
    <path d='M${x + w / 2} ${y}v${h * 0.2}M${x + w / 2} ${y + h}v-${h * 0.2}'/>
  </g>`;
};
const wave = (x, y, color = '#fff', s = 1) =>
  `<g transform='translate(${x} ${y}) scale(${s})' fill='none' stroke='${color}' stroke-linecap='round'>
    <path d='M4 26c14-14 26-14 38 0s24 14 38 0' stroke-width='9'/><path d='M4 46c14-14 26-14 38 0s24 14 38 0' stroke-width='9'/><path d='M4 66c14-14 26-14 38 0s24 14 38 0' stroke-width='9'/>
  </g>`;
const contactless = (x, y, color = '#fff', s = 1) =>
  `<g transform='translate(${x} ${y}) scale(${s})' fill='none' stroke='${color}' stroke-width='6' stroke-linecap='round'>
    <path d='M4 20q10 20 0 40'/><path d='M18 10q18 30 0 60'/><path d='M32 0q26 40 0 80'/><path d='M46 -10q34 50 0 100'/>
  </g>`;
const visa = (x, y, size, color, sub = '', subColor = color) =>
  `${txt(x, y, size, color, 'VISA', `font-weight='900' font-style='italic' text-anchor='end' letter-spacing='-2'`)}` +
  (sub ? txt(x - 4, y + size * 0.48, size * 0.34, subColor, sub, `font-weight='500' text-anchor='end'`) : '');
const mastercard = (cx, cy, r = 50, label = '') =>
  `<circle cx='${cx - r * 0.62}' cy='${cy}' r='${r}' fill='#eb001b'/><circle cx='${cx + r * 0.62}' cy='${cy}' r='${r}' fill='#f79e1b'/>
  <path d='M${cx} ${cy - r * 0.79}a${r} ${r} 0 0 1 0 ${r * 1.58}a${r} ${r} 0 0 1 0 -${r * 1.58}z' fill='#ff5f00'/>` +
  (label ? txt(cx, cy + r + 34, 30, '#fff', label, `font-weight='700' text-anchor='middle'`) : '');

// ---------- BCA ----------
const bcaLogo = (x, y, s = 1, ring = '#fff', petals = '#1b1b1b', word = '#fff') =>
  `<g transform='translate(${x} ${y}) scale(${s})'>
    <circle cx='44' cy='44' r='42' fill='${ring}'/><circle cx='44' cy='44' r='35' fill='none' stroke='${petals}' stroke-width='3'/>
    <g fill='${petals}'><ellipse cx='44' cy='34' rx='9' ry='16'/><ellipse cx='30' cy='44' rx='8' ry='13' transform='rotate(-35 30 44)'/><ellipse cx='58' cy='44' rx='8' ry='13' transform='rotate(35 58 44)'/><rect x='41' y='48' width='6' height='18' rx='2'/></g>
    ${txt(100, 70, 74, word, 'BCA', `font-weight='900' font-style='italic' letter-spacing='-3'`)}
  </g>`;

const bcaBlack = svg(
  `<rect width='${W}' height='${H}' fill='url(#bk)'/>
  <path d='M0 0h330c-40 70-30 160 30 240c70 95 70 200 10 300H0z' fill='url(#sil)'/>
  <path d='M300 150c80-40 190-20 250 60c40 55 30 150-40 220c-50 50-60 80-50 110h-80c-10-60 20-110 60-150c50-50 50-110 10-160c-40-50-110-60-150-40z' fill='url(#sil2)'/>
  <path d='M330 0c-40 70-30 160 30 240c70 95 70 200 10 300' fill='none' stroke='#2a2c30' stroke-width='14'/>
  <path d='M330 0c-40 70-30 160 30 240c70 95 70 200 10 300' fill='none' stroke='#e6e8ea' stroke-width='3' stroke-opacity='.8'/>
  ${bcaLogo(44, 40, 1, '#fff', '#1d1d1f', '#fff')}
  ${txt(812, 92, 34, '#f1f1f3', 'BLACK', `font-weight='800' text-anchor='end' letter-spacing='6'`)}
  ${chip(76, 210, 'silver')}
  ${contactless(740, 200, '#f1f1f3', 0.9)}
  ${visa(812, 440, 104, '#fff', 'Signature')}`,
  `<linearGradient id='bk' x1='0' y1='0' x2='1' y2='1'><stop offset='0' stop-color='#2a2b2e'/><stop offset='.5' stop-color='#111214'/><stop offset='1' stop-color='#1d1e21'/></linearGradient>
  <linearGradient id='sil' x1='0' y1='0' x2='1' y2='.4'><stop offset='0' stop-color='#6d7076'/><stop offset='.45' stop-color='#c9ccd0'/><stop offset='.7' stop-color='#8d9096'/><stop offset='1' stop-color='#5b5e63'/></linearGradient>
  <linearGradient id='sil2' x1='0' y1='0' x2='1' y2='1'><stop offset='0' stop-color='#9a9da2'/><stop offset='.5' stop-color='#d7d9dc'/><stop offset='1' stop-color='#74777c'/></linearGradient>`,
);

const bcaPrioritas = svg(
  `<rect width='${W}' height='${H}' fill='url(#bp)'/>
  <text x='60' y='560' font-family="'Brush Script MT', 'Segoe Script', cursive" font-style='italic' font-size='720' fill='#57585c' fill-opacity='.85'>P</text>
  ${txt(56, 76, 40, '#e9e9ea', 'platinum', `font-weight='800'`)}${txt(250, 76, 40, '#9fa0a3', 'debit', `font-weight='500'`)}
  <path d='M56 150l26-18v36z' fill='#bfc0c3'/>
  <ellipse cx='670' cy='92' rx='150' ry='62' fill='#f6d33c'/>
  ${txt(670, 92, 56, '#173f8a', 'BCA', `font-weight='900' font-style='italic' text-anchor='middle' letter-spacing='-2'`)}
  <circle cx='588' cy='74' r='15' fill='#173f8a'/><circle cx='588' cy='74' r='9' fill='#f6d33c'/>
  <path d='M548 104h244' stroke='#173f8a' stroke-width='2.5'/>
  ${txt(670, 136, 25, '#173f8a', 'PRIORITAS', `font-weight='600' text-anchor='middle' letter-spacing='5' font-family='Georgia, serif'`)}
  ${chip(150, 210, 'silver')}
  ${mastercard(718, 384, 62, 'mastercard')}`,
  `<linearGradient id='bp' x1='0' y1='0' x2='1' y2='1'><stop offset='0' stop-color='#1d1d1f'/><stop offset='1' stop-color='#0a0a0b'/></linearGradient>`,
);

// ---------- OCBC ----------
const ocbcSun = (x, y, s, color) =>
  `<g transform='translate(${x} ${y}) scale(${s})'>
    <path d='M50 4a46 46 0 1 0 46 46h-14a32 32 0 1 1 -32 -32z' fill='${color}'/>
    <g fill='${color}'><rect x='14' y='38' width='36' height='7' rx='3'/><rect x='18' y='50' width='32' height='7' rx='3'/><rect x='24' y='62' width='26' height='7' rx='3'/><path d='M50 26l14 -16 5 5 -14 16z'/><path d='M50 36l22 -10 3 6 -22 10z'/></g>
  </g>`;
const ocbcPremier = svg(
  `<rect width='${W}' height='${H}' fill='#121213'/>
  <rect width='${W}' height='${H}' fill='url(#leaf)'/>
  ${ocbcSun(430, 40, 4.6, '#5b6168')}
  <rect x='0' y='0' width='26' height='${H}' fill='url(#gold)'/>
  ${ocbcSun(52, 52, 0.9, '#f2c230')}
  ${txt(150, 120, 74, '#f2c230', 'OCBC', `font-weight='900' letter-spacing='-1'`)}
  ${txt(812, 84, 26, '#f1f1f1', 'PREMIER', `font-weight='700' text-anchor='end' letter-spacing='6'`)}
  ${txt(812, 122, 26, '#f1f1f1', 'BANKING', `font-weight='700' text-anchor='end' letter-spacing='6'`)}
  ${chip(96, 210, 'silver')}
  ${txt(232, 244, 30, '#e8e8e8', 'Global', `font-weight='600' letter-spacing='3'`)}${txt(232, 282, 30, '#e8e8e8', 'Debit', `font-weight='600' letter-spacing='3'`)}
  ${contactless(746, 210, '#f1f1f1', 0.85)}
  ${mastercard(728, 412, 56)}`,
  `<linearGradient id='gold' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='#f7dc85'/><stop offset='.5' stop-color='#c7962f'/><stop offset='1' stop-color='#f1d074'/></linearGradient>
  <pattern id='leaf' width='120' height='120' patternUnits='userSpaceOnUse' patternTransform='rotate(20)'>
    <g fill='none' stroke='#2b2b2d' stroke-width='3'><path d='M20 60c20-40 60-40 80 0c-20 40-60 40-80 0z'/><path d='M20 60h80'/><path d='M60 0c-10 20-10 40 0 60'/></g>
  </pattern>`,
);

// ---------- Mandiri ----------
const dots = (() => {
  let out = '';
  for (let r = 40; r < 360; r += 24) {
    const n = Math.round((2 * Math.PI * r) / 20);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + r * 0.013;
      const x = 440 + Math.cos(a) * r, y = 270 + Math.sin(a) * r * 0.92;
      if (x < -6 || x > W + 6 || y < -6 || y > H + 6) continue;
      const k = 0.35 + 0.65 * Math.abs(Math.sin(a * 3 + r / 60));
      const s = (3 + 4 * k).toFixed(1);
      out += `<rect x='${x.toFixed(0)}' y='${y.toFixed(0)}' width='${s}' height='${s}' opacity='${(0.35 + 0.6 * k).toFixed(2)}'/>`;
    }
  }
  return out;
})();
const mandiriWord = (x, y, s, color, sub, subColor = color) =>
  `<g transform='translate(${x} ${y}) scale(${s})'>
    <path d='M110 6c40-16 70 22 110 10s50-18 64-14c-14 26-40 40-74 32s-60-20-100-28z' fill='${color}'/>
    ${txt(0, 92, 76, color, 'mandiri', `font-weight='800' letter-spacing='-2'`)}
    ${sub ? txt(4, 126, 30, subColor, sub, `font-weight='500'`) : ''}
  </g>`;
const mandiriPrioritas = svg(
  `<rect width='${W}' height='${H}' fill='#0b0b0c'/>
  <g fill='#e9e9ea'>${dots}</g>
  <circle cx='440' cy='270' r='60' fill='#0b0b0c' opacity='.55'/>
  ${mandiriWord(520, 40, 1, '#fff', '')}
  ${txt(526, 178, 40, '#e8e8e8', 'prioritas', `font-weight='400'`)}
  ${chip(94, 222, 'silver')}
  ${txt(232, 280, 30, '#fff', 'W O R L D', `font-weight='600' letter-spacing='4'`)}
  ${txt(500, 280, 26, '#d8d8d8', 'credit', `font-weight='500' letter-spacing='6'`)}
  ${contactless(752, 210, '#fff', 0.85)}
  ${mastercard(718, 412, 58)}`,
);

const mandiriBonvoy = svg(
  `<rect width='${W}' height='${H}' fill='url(#nv)'/>
  <rect width='${W}' height='${H}' fill='url(#batik)'/>
  ${txt(64, 92, 40, '#f4f4f6', 'MARRIOTT', `font-weight='600' letter-spacing='7'`)}
  ${txt(56, 168, 84, '#ffffff', 'BONV<tspan text-decoration=\'underline\'>O</tspan>Y', `font-weight='700' letter-spacing='3'`)}
  ${txt(408, 120, 18, '#fff', '®')}
  ${mandiriWord(520, 40, 0.98, '#f2f2f4', 'CREDIT', '#e6e6e8')}
  ${chip(80, 250, 'silver')}
  ${contactless(750, 260, '#fff', 0.85)}`,
  `<linearGradient id='nv' x1='0' y1='0' x2='1' y2='1'><stop offset='0' stop-color='#22409c'/><stop offset='1' stop-color='#172f7a'/></linearGradient>
  <pattern id='batik' width='110' height='110' patternUnits='userSpaceOnUse'>
    <g fill='none' stroke='#3f64c8' stroke-width='3' opacity='.85'>
      <path d='M55 22c12 0 18 10 18 18s-6 15-18 15s-18-7-18-15s6-18 18-18z'/><path d='M55 88c12 0 18-10 18-18s-6-15-18-15s-18 7-18 15s6 18 18 18z'/>
      <path d='M22 55c0-12 10-18 18-18s15 6 15 18s-7 18-15 18s-18-6-18-18z'/><path d='M88 55c0-12-10-18-18-18s-15 6-15 18s7 18 15 18s18-6 18-18z'/>
      <circle cx='55' cy='55' r='9'/>
    </g>
    <path d='M0 0l10 10-10 10-10-10zM110 0l10 10-10 10-10-10zM0 110l10 10-10 10-10-10zM110 110l10 10-10 10-10-10z' fill='#3f64c8' opacity='.8'/>
  </pattern>`,
);

// ---------- BRI ----------
const briMark = (x, y, s, color, fill = 'none', w = 10) =>
  `<g transform='translate(${x} ${y}) scale(${s})' fill='${fill}' stroke='${color}' stroke-width='${w}' stroke-linejoin='round'>
    <rect x='5' y='5' width='110' height='110' rx='18'/>
    <path d='M30 24v72M30 24h30l22 20l-22 16h-30M30 60h34l24 18l-24 18h-34' stroke-linecap='round'/>
  </g>`;
const briPrioritas = svg(
  `<rect width='${W}' height='${H}' fill='url(#br)'/>
  ${briMark(56, 200, 2.6, '#4a382b', 'none', 14)}
  ${briMark(60, 48, 0.82, '#d6ad58', 'none', 11)}
  ${txt(178, 102, 76, '#d9b25c', 'BRI', `font-weight='800' letter-spacing='-3'`)}
  ${txt(180, 146, 40, '#d9b25c', 'Prioritas', `font-weight='500'`)}
  ${chip(404, 150, 'gold', 92, 112)}
  ${contactless(752, 56, '#d9b25c', 0.8)}
  ${visa(812, 440, 112, '#dcb35e', 'Infinite', '#d9b25c')}`,
  `<linearGradient id='br' x1='0' y1='0' x2='1' y2='1'><stop offset='0' stop-color='#3a2a1f'/><stop offset='.6' stop-color='#2b1f17'/><stop offset='1' stop-color='#33251b'/></linearGradient>`,
);

// ---------- DBS live fresh ----------
const dbsLiveFresh = svg(
  `<rect width='${W}' height='${H}' fill='#f2c33f'/>
  <g stroke='#141414' stroke-width='7' stroke-linejoin='round'>
    <path d='M-20 70c120 10 210 70 330 60s190-60 300-20s150 120 270 140l20 90c-150-10-200-90-300-110s-170 50-300 40s-200-90-330-90z' fill='#e2352d'/>
    <path d='M110 150c80 0 140 40 220 30s120-40 180-20' fill='none' stroke='#f2c33f' stroke-width='16' stroke-linecap='round'/>
    <path d='M-20 360c110-20 190 30 300 10s210-80 330-40l-10 50c-110-30-200 30-320 50s-190-20-300 0z' fill='#e2352d'/>
    <path d='M60 380c70-8 120 10 190-2' fill='none' stroke='#f2c33f' stroke-width='12' stroke-linecap='round'/>
    <path d='M560 420c80-30 170-20 300 30v100h-260z' fill='#e2352d'/>
  </g>
  <g fill='#141414'><ellipse cx='380' cy='300' rx='26' ry='10' transform='rotate(-20 380 300)'/><ellipse cx='470' cy='120' rx='20' ry='8'/><ellipse cx='200' cy='250' rx='18' ry='7' transform='rotate(25 200 250)'/><ellipse cx='640' cy='300' rx='22' ry='9' transform='rotate(-30 640 300)'/></g>
  <rect x='138' y='34' width='146' height='62' fill='#fff'/>
  ${txt(40, 86, 52, '#fff', 'live', `font-weight='700' stroke='#141414' stroke-width='2' paint-order='stroke'`)}
  ${txt(148, 84, 50, '#e2352d', 'fresh', `font-weight='800'`)}
  <g transform='translate(530 44)'><rect width='54' height='54' rx='6' fill='#e2352d'/><path d='M27 6l6 15 15 6-15 6-6 15-6-15-15-6 15-6z' fill='#fff'/></g>
  ${txt(596, 86, 52, '#141414', 'digibank', `font-weight='500' letter-spacing='-1'`)}
  ${txt(812, 124, 28, '#141414', 'by DBS', `font-weight='700' text-anchor='end'`)}
  ${chip(94, 226, 'silver')}
  ${contactless(736, 150, '#141414', 0.75)}
  ${visa(812, 470, 104, '#fff')}`,
);

// ---------- custom-art e-wallets ----------
const flow = (c3) =>
  `<rect width='${W}' height='${H}' fill='url(#fl)'/>
  <g fill='none' stroke='${c3}' stroke-linecap='round'>
    <path d='M-40 400c200-120 420 40 620-60s260-220 340-240' stroke-width='40' stroke-opacity='.12'/>
    <path d='M-40 440c220-110 420 20 640-70s240-200 320-230' stroke-width='3' stroke-opacity='.55'/>
    <path d='M-40 470c220-100 440 10 650-80s230-180 300-210' stroke-width='2' stroke-opacity='.4'/>
    <path d='M300 560c80-160 240-260 560-300' stroke-width='60' stroke-opacity='.08'/>
  </g>`;
const flowDefs = (c1, c2) => `<linearGradient id='fl' x1='0' y1='0' x2='1' y2='1'><stop offset='0' stop-color='${c1}'/><stop offset='1' stop-color='${c2}'/></linearGradient>`;
const walletIcon = (x, y, s, color, bg) =>
  `<g transform='translate(${x} ${y}) scale(${s})'><circle cx='50' cy='50' r='48' fill='${color}'/>
  <rect x='22' y='32' width='56' height='40' rx='10' fill='${bg}'/><rect x='52' y='44' width='30' height='16' rx='8' fill='${color}'/><circle cx='62' cy='52' r='4' fill='${bg}'/></g>`;
const gopay = svg(
  `${flow('#ffffff')}
  <g transform='translate(560 210)' opacity='.14'><circle cx='130' cy='130' r='150' fill='#fff'/><rect x='50' y='70' width='170' height='130' rx='34' fill='#2a8fc9'/><rect x='150' y='110' width='100' height='54' rx='27' fill='#fff'/><circle cx='180' cy='137' r='12' fill='#2a8fc9'/></g>
  ${walletIcon(52, 50, 0.95, '#fff', '#3aa3dc')}
  ${txt(160, 112, 68, '#fff', 'GoPay', `font-weight='800' letter-spacing='-1'`)}
  ${txt(166, 152, 24, '#e9f6ff', 'E-WALLET', `font-weight='600' letter-spacing='7'`)}
  ${txt(56, 490, 18, '#e9f6ff', 'CUSTOM ART', `font-weight='600' letter-spacing='5' opacity='.85'`)}`,
  flowDefs('#5cc0ef', '#1f7fbf'),
);
const spaylater = svg(
  `${flow('#ffd9b8')}
  <g transform='translate(560 170)' opacity='.16'><circle cx='110' cy='110' r='110' fill='none' stroke='#fff' stroke-width='26'/><path d='M110 50v64l40 24' stroke='#fff' stroke-width='22' fill='none' stroke-linecap='round'/><rect x='120' y='150' width='200' height='150' rx='30' fill='#fff'/></g>
  <g transform='translate(52 52)'><circle cx='26' cy='26' r='24' fill='#fff'/><path d='M26 12v15l10 6' stroke='#ef5a2a' stroke-width='5' fill='none' stroke-linecap='round'/><rect x='24' y='28' width='62' height='46' rx='10' fill='#fff'/><rect x='58' y='42' width='30' height='16' rx='8' fill='#ef5a2a'/></g>
  ${txt(160, 112, 66, '#fff', 'SPayLater', `font-weight='800' letter-spacing='-1'`)}
  ${txt(166, 152, 24, '#fff1ea', 'PAYLATER', `font-weight='600' letter-spacing='7'`)}
  ${txt(56, 490, 18, '#fff1ea', 'CUSTOM ART', `font-weight='600' letter-spacing='5' opacity='.85'`)}`,
  flowDefs('#f05a28', '#f68a46'),
);

export const ART_DESIGNS = [
  { id: 'art-bca-black', name: 'Visa Black Signature', bank: 'BCA', type: 'credit', network: 'Visa', svg: bcaBlack },
  { id: 'art-bca-prioritas', name: 'Prioritas Platinum Debit', bank: 'BCA', type: 'bank', network: 'Mastercard', svg: bcaPrioritas },
  { id: 'art-ocbc-premier', name: 'Premier Global Debit', bank: 'OCBC', type: 'bank', network: 'Mastercard', svg: ocbcPremier },
  { id: 'art-mandiri-prioritas', name: 'Prioritas World', bank: 'Mandiri', type: 'credit', network: 'Mastercard', svg: mandiriPrioritas },
  { id: 'art-mandiri-bonvoy', name: 'Marriott Bonvoy', bank: 'Mandiri', type: 'credit', network: 'Visa', svg: mandiriBonvoy },
  { id: 'art-bri-prioritas', name: 'Prioritas Visa Infinite', bank: 'BRI', type: 'credit', network: 'Visa', svg: briPrioritas },
  { id: 'art-dbs-livefresh', name: 'live fresh', bank: 'DBS', type: 'credit', network: 'Visa', svg: dbsLiveFresh },
  { id: 'art-gopay', name: 'GoPay', bank: 'GoPay', type: 'ewallet', svg: gopay },
  { id: 'art-spaylater', name: 'SPayLater', bank: 'SPayLater', type: 'credit', svg: spaylater },
].map((d) => ({ ...d, full: true, fg: '#fff', bg: url(d.svg) }));
