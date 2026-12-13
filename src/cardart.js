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
    <g fill='${petals}'><path d='M44 14C54 26 54 42 44 52C34 42 34 26 44 14Z'/><path d='M18 34C32 32 42 42 42 56C28 56 18 46 18 34Z'/><path d='M70 34C56 32 46 42 46 56C60 56 70 46 70 34Z'/><path d='M30 62h28l-4 10H34z'/></g>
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
    <path transform='translate(0 -24)' d='M104 40C134 4 180 6 210 28C236 46 264 42 294 8C280 52 240 70 204 52C174 36 138 30 104 40Z' fill='${color}'/>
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


// ---------- more brands: one builder, per-card parameters ----------
const gpn = (x, y, color = '#fff') =>
  `<g transform='translate(${x} ${y})' fill='${color}'><path d='M30 0c-8 14-6 26 6 34c-14-2-24 6-26 18c-4-14-12-20-10-30c4 6 10 8 14 6c-6-10 2-22 16-28z' opacity='.95'/>${txt(4, 82, 30, color, 'GPN', `font-weight='800'`)}</g>`;
const network = (n, color = '#fff') =>
  n === 'visa' ? visa(812, 470, 96, color) :
  n === 'visa-sig' ? visa(812, 440, 96, color, 'Signature') :
  n === 'visa-plat' ? visa(812, 440, 96, color, 'Platinum') :
  n === 'visa-inf' ? visa(812, 440, 96, color, 'Infinite') :
  n === 'mc' ? mastercard(728, 430, 52) :
  n === 'mc-world' ? mastercard(728, 412, 52) + txt(728, 492, 22, color, 'World', `font-weight='600' text-anchor='middle'`) :
  n === 'gpn' ? gpn(720, 380, color) :
  n === 'amex' ? '' : '';
const metalBg = (a, b, c) =>
  `<defs><linearGradient id='mt' x1='0' y1='0' x2='1' y2='1'><stop offset='0' stop-color='${a}'/><stop offset='.5' stop-color='${b}'/><stop offset='1' stop-color='${c}'/></linearGradient>
  <linearGradient id='mts' x1='0' y1='0' x2='1' y2='0'><stop offset='.3' stop-color='#fff' stop-opacity='0'/><stop offset='.5' stop-color='#fff' stop-opacity='.22'/><stop offset='.7' stop-color='#fff' stop-opacity='0'/></linearGradient></defs>
  <rect width='${W}' height='${H}' fill='url(#mt)'/><rect width='${W}' height='${H}' fill='url(#mts)'/>`;
const gradBg = (a, b, angle = 1) =>
  `<defs><linearGradient id='gb' x1='0' y1='0' x2='${angle}' y2='1'><stop offset='0' stop-color='${a}'/><stop offset='1' stop-color='${b}'/></linearGradient></defs><rect width='${W}' height='${H}' fill='url(#gb)'/>`;
const arcs = (color, o = 0.12) =>
  `<g fill='none' stroke='${color}' stroke-opacity='${o}' stroke-width='2'>${[120, 170, 220, 270, 320, 370].map((r) => `<circle cx='760' cy='560' r='${r}'/>`).join('')}</g>`;
const swirl = (color, o = 0.14) =>
  `<g fill='none' stroke='${color}' stroke-opacity='${o}' stroke-width='2.5'>${[0, 1, 2, 3, 4, 5, 6].map((k) => `<path d='M-20 ${330 + k * 26}C200 ${240 + k * 18} 420 ${470 + k * 10} 880 ${260 + k * 24}'/>`).join('')}</g>`;
const bigMark = (mark, o = 0.12) => `<g opacity='${o}'>${mark}</g>`;

// logos (flat marks that read as the brand at card size)
const L = {
  bca: (c = '#fff', ink = '#0b3d91') => bcaLogo(48, 40, 0.92, c, ink, c),
  mandiri: (c = '#fff', sub = '') => mandiriWord(520, 38, 0.98, c, sub, c),
  bni: (c = '#fff') => `<g transform='translate(52 46)'><path d='M0 70L30 0h26L26 70z' fill='#f37021'/><path d='M38 70L68 0h12L50 70z' fill='#f37021' opacity='.8'/>${txt(96, 64, 72, c, 'BNI', `font-weight='900' letter-spacing='-2'`)}</g>`,
  bri: (c = '#fff') => `${briMark(52, 44, 0.66, c, 'none', 12)}${txt(148, 104, 70, c, 'BRI', `font-weight='800' letter-spacing='-3'`)}`,
  cimb: (c = '#fff') => `<g transform='translate(52 48)'><path d='M0 34L34 0l34 34-34 34z' fill='#ec1c24'/><path d='M16 34L34 16l18 18-18 18z' fill='#fff'/>${txt(84, 56, 60, c, 'CIMB', `font-weight='900' letter-spacing='-1'`)}${txt(258, 56, 40, c, 'NIAGA', `font-weight='400' letter-spacing='2'`)}</g>`,
  permata: (c = '#fff') => `<g transform='translate(52 46)'><circle cx='34' cy='34' r='32' fill='none' stroke='#e2231a' stroke-width='10' stroke-dasharray='120 90'/><circle cx='34' cy='34' r='32' fill='none' stroke='#00a651' stroke-width='10' stroke-dasharray='80 130' stroke-dashoffset='-120'/>${txt(84, 52, 50, c, 'Permata', `font-weight='800' letter-spacing='-1'`)}${txt(286, 52, 50, c, 'Bank', `font-weight='400'`)}</g>`,
  danamon: (c = '#fff') => `<g transform='translate(52 46)'><circle cx='34' cy='34' r='32' fill='#f9a01b'/><path d='M14 34a20 20 0 0 1 40 0' fill='none' stroke='#ee3124' stroke-width='9'/><circle cx='34' cy='38' r='8' fill='#ee3124'/>${txt(84, 56, 58, c, 'Danamon', `font-weight='800' letter-spacing='-1'`)}</g>`,
  ocbc: (c = '#f2c230') => `${ocbcSun(52, 52, 0.9, c)}${txt(150, 120, 74, c, 'OCBC', `font-weight='900' letter-spacing='-1'`)}`,
  uob: (c = '#fff') => `<g transform='translate(52 44)'><rect width='70' height='70' rx='4' fill='#fff'/><rect x='8' y='8' width='54' height='12' fill='#ed1c24'/><rect x='8' y='28' width='54' height='12' fill='#005eb8'/><rect x='8' y='48' width='54' height='12' fill='#005eb8'/>${txt(92, 60, 64, c, 'UOB', `font-weight='900' letter-spacing='1'`)}</g>`,
  jago: (c = '#2a1600') => `${txt(52, 112, 92, c, 'jago', `font-weight='900' letter-spacing='-4'`)}<circle cx='262' cy='60' r='14' fill='#7a3cff'/>`,
  seabank: (c = '#fff') => `<g transform='translate(52 48)'><path d='M0 44c16-26 40-26 56 0s40 26 56 0' fill='none' stroke='${c}' stroke-width='12' stroke-linecap='round'/>${txt(128, 60, 60, c, 'SeaBank', `font-weight='800' letter-spacing='-1'`)}</g>`,
  blu: (c = '#fff') => `${txt(52, 120, 110, c, 'blu', `font-weight='900' letter-spacing='-6'`)}${txt(56, 158, 24, c, 'by BCA Digital', `font-weight='500' opacity='.85'`)}`,
  jenius: (c = '#04222e') => `<g transform='translate(52 52)'><circle cx='30' cy='30' r='28' fill='${c}'/><circle cx='30' cy='30' r='12' fill='#00c8f0'/>${txt(74, 52, 64, c, 'Jenius', `font-weight='800' letter-spacing='-1'`)}</g>`,
  ovo: (c = '#fff') => `${txt(56, 116, 96, c, 'OVO', `font-weight='900' letter-spacing='2'`)}`,
  dana: (c = '#fff') => `<g transform='translate(52 46)'><circle cx='36' cy='36' r='34' fill='${c}'/><path d='M18 36h36M36 18v36' stroke='#108ee9' stroke-width='10' stroke-linecap='round'/>${txt(88, 62, 66, c, 'DANA', `font-weight='900' letter-spacing='1'`)}</g>`,
  shopeepay: (c = '#fff') => `<g transform='translate(52 40)'><path d='M8 26h64l-6 54H14z' fill='${c}'/><path d='M24 26c0-22 32-22 32 0' fill='none' stroke='${c}' stroke-width='7'/>${txt(40, 68, 34, '#ee4d2d', 'S', `font-weight='900' text-anchor='middle'`)}${txt(92, 72, 60, c, 'ShopeePay', `font-weight='800' letter-spacing='-1'`)}</g>`,
  amex: (bg = '#2e77bc') => `<g transform='translate(52 40)'><rect width='150' height='96' rx='6' fill='${bg}'/>${txt(75, 42, 24, '#fff', 'AMERICAN', `font-weight='900' text-anchor='middle' letter-spacing='1'`)}${txt(75, 74, 24, '#fff', 'EXPRESS', `font-weight='900' text-anchor='middle' letter-spacing='1'`)}</g>`,
  centurion: (x, y, s, c) => `<g transform='translate(${x} ${y}) scale(${s})' fill='none' stroke='${c}' stroke-width='3'><circle cx='100' cy='100' r='96'/><circle cx='100' cy='100' r='84'/><path d='M60 150c0-40 10-70 40-86c20-10 44-4 52 14c-20-4-30 4-34 18c10 0 22 6 22 18c-10-6-22-6-28 2c8 6 10 18 4 34'/><path d='M100 64c-4-20 6-36 26-42c-6 10-6 22 0 30'/></g>`,
  citi: (c = '#fff') => `<g transform='translate(52 40)'><path d='M44 24C70 -2 118 -2 144 24' fill='none' stroke='#ee1c25' stroke-width='9' stroke-linecap='round'/>${txt(40, 92, 80, c, 'citi', `font-weight='700' letter-spacing='-2'`)}</g>`,
  hsbc: (c = '#fff') => `<g transform='translate(52 48)'><path d='M0 34L34 0h56l34 34-34 34H34z' fill='#fff'/><path d='M0 34L34 0v68zM124 34L90 0v68z' fill='#db0011'/><path d='M34 0l28 34L34 68zM90 0L62 34l28 34z' fill='#db0011'/>${txt(140, 56, 54, c, 'HSBC', `font-weight='800' letter-spacing='1'`)}</g>`,
  dbs: (c = '#fff') => `<g transform='translate(52 44)'><rect width='60' height='60' rx='6' fill='#e2352d'/><path d='M30 6l7 17 17 7-17 7-7 17-7-17-17-7 17-7z' fill='#fff'/>${txt(78, 52, 62, c, 'DBS', `font-weight='800' letter-spacing='1'`)}</g>`,
};

const brand = ({ bg, deco = '', logo, tier = '', tierColor = '#fff', tier2 = '', chipTone = 'silver', net = '', netColor = '#fff', cl = '#fff', defs = '' }) =>
  svg(
    `${bg}${deco}${logo}
    ${tier ? txt(812, 92, 34, tierColor, tier, `font-weight='700' text-anchor='end' letter-spacing='3'`) : ''}
    ${tier2 ? txt(812, 130, 24, tierColor, tier2, `font-weight='500' text-anchor='end' letter-spacing='2' opacity='.85'`) : ''}
    ${chip(80, 226, chipTone)}
    ${contactless(756, 220, cl, 0.8)}
    ${network(net, netColor)}`,
    defs,
  );

const MORE = {
  'bca-platinum': { bank: 'BCA', name: 'Platinum', type: 'credit', svg: brand({ bg: metalBg('#b9c0c9', '#eef1f4', '#9aa3ae'), deco: arcs('#1d2430', 0.1), logo: L.bca('#1d2a44', '#e9edf2'), tier: 'PLATINUM', tierColor: '#1d2a44', net: 'visa-plat', netColor: '#1a1f71', cl: '#1d2a44' }) },
  'bca-blue': { bank: 'BCA', name: 'Paspor Biru', type: 'bank', svg: brand({ bg: gradBg('#0a4fa8', '#1e79d8'), deco: swirl('#ffffff', 0.12), logo: L.bca('#fff', '#0a4fa8'), tier: 'Paspor', tier2: 'BCA', net: 'gpn' }) },
  'mandiri-platinum': { bank: 'Mandiri', name: 'Debit Platinum', type: 'bank', svg: brand({ bg: metalBg('#cfd5dd', '#f4f6f8', '#aeb7c2'), deco: arcs('#22303f', 0.1), logo: L.mandiri('#0b3c7d', 'debit platinum'), chipTone: 'silver', net: 'mc', cl: '#22303f' }) },
  'mandiri-signature': { bank: 'Mandiri', name: 'Visa Signature', type: 'credit', svg: brand({ bg: gradBg('#0f1830', '#1d2c52'), deco: arcs('#f0c64a', 0.16), logo: L.mandiri('#f0c64a', 'signature'), chipTone: 'gold', net: 'visa-sig', netColor: '#f0c64a', cl: '#f0c64a' }) },
  'mandiri-gold': { bank: 'Mandiri', name: 'Gold', type: 'credit', svg: brand({ bg: metalBg('#b88a2e', '#f2d17f', '#a87b22'), deco: swirl('#5a4108', 0.16), logo: L.mandiri('#2c2006', 'gold'), chipTone: 'gold', net: 'mc', cl: '#2c2006' }) },
  'bni-emerald': { bank: 'BNI', name: 'Emerald', type: 'bank', svg: brand({ bg: gradBg('#022a1f', '#0b5a41'), deco: arcs('#e9c77b', 0.2), logo: L.bni('#f4e3b5'), tier: 'EMERALD', tierColor: '#e9c77b', chipTone: 'gold', net: 'mc', cl: '#e9c77b' }) },
  'bni-orange': { bank: 'BNI', name: 'Taplus', type: 'bank', svg: brand({ bg: gradBg('#f15a22', '#f7863d'), deco: `<path d='M520 540C600 380 720 300 856 280V540z' fill='#0d6e75'/>` + swirl('#ffffff', 0.12), logo: L.bni('#fff'), tier: 'TAPLUS', net: 'gpn' }) },
  'bni-titanium': { bank: 'BNI', name: 'Titanium', type: 'credit', svg: brand({ bg: metalBg('#3d444f', '#59616d', '#2a3038'), deco: arcs('#ffffff', 0.08), logo: L.bni('#eef1f4'), tier: 'TITANIUM', tierColor: '#eef1f4', net: 'mc' }) },
  'bri-britama': { bank: 'BRI', name: 'BritAma', type: 'bank', svg: brand({ bg: gradBg('#00529c', '#1a8ae0'), deco: bigMark(briMark(520, 150, 3, '#fff', 'none', 10), 0.12), logo: L.bri('#fff'), tier: 'BritAma', net: 'gpn' }) },
  'bri-touch': { bank: 'BRI', name: 'Touch', type: 'credit', svg: brand({ bg: gradBg('#121a2c', '#2a3a62'), deco: swirl('#7fb2ff', 0.18), logo: L.bri('#fff'), tier: 'touch', net: 'visa' }) },
  'cimb-preferred': { bank: 'CIMB Niaga', name: 'Preferred', type: 'bank', svg: brand({ bg: gradBg('#1a0306', '#4a0a14'), deco: arcs('#f6dcdc', 0.12), logo: L.cimb('#f6e7e7'), tier: 'PREFERRED', tierColor: '#e9c77b', chipTone: 'gold', net: 'mc-world', cl: '#e9c77b' }) },
  'cimb-red': { bank: 'CIMB Niaga', name: 'Debit', type: 'bank', svg: brand({ bg: gradBg('#a3001b', '#e0202f'), deco: bigMark(`<path d='M560 270L760 70l200 200-200 200z' fill='#fff'/>`, 0.1), logo: L.cimb('#fff'), tier: 'DEBIT', net: 'mc' }) },
  'permata': { bank: 'Permata', name: 'Prioritas', type: 'bank', svg: brand({ bg: gradBg('#0d1f16', '#1d4a2e'), deco: arcs('#e9c77b', 0.16), logo: L.permata('#f2f2f2'), tier: 'PRIORITAS', tierColor: '#e9c77b', chipTone: 'gold', net: 'mc', cl: '#e9c77b' }) },
  'danamon': { bank: 'Danamon', name: 'Platinum', type: 'credit', svg: brand({ bg: gradBg('#e86a10', '#f5a020'), deco: swirl('#ffffff', 0.16), logo: L.danamon('#fff'), tier: 'PLATINUM', net: 'visa-plat' }) },
  'ocbc': { bank: 'OCBC', name: 'Premier Global Debit', type: 'bank', alias: 'art-ocbc-premier' },
  'uob': { bank: 'UOB', name: 'Privilege', type: 'credit', svg: brand({ bg: gradBg('#0b1b4a', '#173a86'), deco: arcs('#cfe0ff', 0.14), logo: L.uob('#fff'), tier: 'PRIVILEGE', net: 'visa-inf' }) },
  'jago': { bank: 'Jago', name: 'Debit', type: 'bank', svg: brand({ bg: gradBg('#ffc23d', '#ff9a1a'), deco: `<circle cx='720' cy='110' r='220' fill='#ffd86b' opacity='.5'/><circle cx='120' cy='520' r='180' fill='#ff8a00' opacity='.35'/>`, logo: L.jago('#1e1200'), net: 'visa', netColor: '#1e1200', cl: '#1e1200' }) },
  'seabank': { bank: 'SeaBank', name: 'Debit', type: 'bank', svg: brand({ bg: gradBg('#ff5a1f', '#ff9d4a'), deco: swirl('#ffffff', 0.2), logo: L.seabank('#fff'), net: 'mc' }) },
  'blu': { bank: 'blu', name: 'Debit', type: 'bank', svg: brand({ bg: gradBg('#1a37e8', '#2f6bff'), deco: `<circle cx='80' cy='520' r='260' fill='#3fd0ff' opacity='.35'/>`, logo: L.blu('#fff'), net: 'visa' }) },
  'jenius': { bank: 'Jenius', name: 'Debit', type: 'bank', svg: brand({ bg: gradBg('#00c8f0', '#4fe0ff'), deco: swirl('#04222e', 0.12), logo: L.jenius('#04222e'), net: 'visa', netColor: '#04222e', cl: '#04222e' }) },
  'gopay': { bank: 'GoPay', name: 'GoPay', type: 'ewallet', alias: 'art-gopay' },
  'ovo': { bank: 'OVO', name: 'OVO', type: 'ewallet', svg: brand({ bg: gradBg('#4c2a86', '#7346c2'), deco: bigMark(`<circle cx='700' cy='330' r='170' fill='none' stroke='#fff' stroke-width='56'/>`, 0.1), logo: L.ovo('#fff'), tier: 'OVO Cash', chipTone: '', net: '' }).replace(/<rect x='80' y='226'[\s\S]*?<\/g>/, '') },
  'dana': { bank: 'DANA', name: 'DANA', type: 'ewallet', svg: brand({ bg: gradBg('#108ee9', '#3aa8ff'), deco: swirl('#ffffff', 0.18), logo: L.dana('#fff'), tier: 'Dompet Digital', net: '' }).replace(/<rect x='80' y='226'[\s\S]*?<\/g>/, '') },
  'shopeepay': { bank: 'ShopeePay', name: 'ShopeePay', type: 'ewallet', svg: brand({ bg: gradBg('#ee4d2d', '#ff7a45'), deco: swirl('#ffffff', 0.18), logo: L.shopeepay('#fff'), net: '' }).replace(/<rect x='80' y='226'[\s\S]*?<\/g>/, '') },
  'amex-platinum': { bank: 'American Express', name: 'Platinum', type: 'credit', svg: brand({ bg: metalBg('#c9ccd1', '#eef0f2', '#a4a9b0'), deco: L.centurion(300, 110, 1.6, '#7c838c') + `<g opacity='.25' fill='none' stroke='#7c838c'>${[0, 1, 2, 3, 4, 5].map((k) => `<path d='M0 ${60 + k * 80}H856' stroke-dasharray='2 8'/>`).join('')}</g>`, logo: L.amex('#2e77bc'), tier: 'PLATINUM', tierColor: '#3d434b', cl: '#3d434b' }) },
  'amex-gold': { bank: 'American Express', name: 'Gold', type: 'credit', svg: brand({ bg: metalBg('#b98a3a', '#ecc97a', '#a8792c'), deco: L.centurion(300, 110, 1.6, '#7a5518'), logo: L.amex('#2e77bc'), tier: 'GOLD', tierColor: '#3b2a08', chipTone: 'gold', cl: '#3b2a08' }) },
  'amex-black': { bank: 'American Express', name: 'Centurion', type: 'credit', svg: brand({ bg: metalBg('#1a1a1c', '#2a2a2d', '#050505'), deco: L.centurion(300, 110, 1.6, '#5a5a5e'), logo: L.amex('#1a1a1c').replace("fill='#1a1a1c'", "fill='none' stroke='#cfcfd2' stroke-width='3'"), tier: 'CENTURION', tierColor: '#cfcfd2', cl: '#cfcfd2' }) },
  'dbs-treasures': { bank: 'DBS', name: 'Treasures', type: 'bank', svg: brand({ bg: gradBg('#1c0507', '#3c0b10'), deco: arcs('#e9c77b', 0.16), logo: L.dbs('#f5dede'), tier: 'TREASURES', tierColor: '#e9c77b', chipTone: 'gold', net: 'visa-plat', netColor: '#e9c77b', cl: '#e9c77b' }) },
  'citi-prestige': { bank: 'Citi', name: 'Prestige', type: 'credit', svg: brand({ bg: metalBg('#2c3138', '#3c434c', '#121418'), deco: arcs('#ffffff', 0.08), logo: L.citi('#fff'), tier: 'PRESTIGE', net: 'mc-world' }) },
  'hsbc-premier': { bank: 'HSBC', name: 'Premier', type: 'credit', svg: brand({ bg: metalBg('#2b2d31', '#45484e', '#16171a'), deco: bigMark(`<path d='M430 270L600 100h220l170 170-170 170H600z' fill='#fff'/>`, 0.06), logo: L.hsbc('#fff'), tier: 'PREMIER', net: 'mc-world' }) },
  'bca-prioritas': { alias: 'art-bca-prioritas' },
  'bca-black': { alias: 'art-bca-black' },
  'mandiri-prioritas': { alias: 'art-mandiri-prioritas' },
  'bri-prioritas': { alias: 'art-bri-prioritas' },
};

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

const ART_BY = Object.fromEntries(ART_DESIGNS.map((d) => [d.id, d]));
// the older generic bank presets now draw as close-to-real art; ids stay the same so saved accounts update by themselves
export const BANK_ART = Object.entries(MORE).map(([id, m]) =>
  m.alias ? { ...ART_BY[m.alias], id, aliasOf: m.alias } : { id, ...m, full: true, fg: '#fff', bg: url(m.svg) },
);

// ---------- e-money cards (prepaid chip cards: toll, KRL, MRT, parking) ----------
const emoneyCard = ({ bg, deco = '', name, nameColor = '#fff', sub = '', subColor = nameColor, bank = '', bankColor = nameColor, chipTone = 'gold' }) =>
  svg(`${bg}${deco}
    ${txt(56, 108, 78, nameColor, name, `font-weight='900' letter-spacing='-2'`)}
    ${sub ? txt(60, 150, 26, subColor, sub, `font-weight='600' letter-spacing='3'`) : ''}
    ${bank ? txt(812, 92, 40, bankColor, bank, `font-weight='900' text-anchor='end' font-style='italic'`) : ''}
    ${chip(80, 250, chipTone)}
    ${contactless(756, 250, nameColor, 0.8)}
    ${txt(812, 490, 22, subColor, 'PREPAID', `font-weight='700' text-anchor='end' letter-spacing='4' opacity='.8'`)}`);
export const EMONEY = [
  { id: 'flazz', name: 'Flazz', bank: 'BCA', color: '#0a4fa8', svg: emoneyCard({ bg: gradBg('#0b3d91', '#1e6fd9'), deco: swirl('#7fd1ff', 0.22) + `<circle cx='720' cy='420' r='200' fill='#e6007e' opacity='.18'/>`, name: 'flazz', sub: 'KARTU PRABAYAR', bank: 'BCA' }) },
  { id: 'emoney', name: 'e-money', bank: 'Mandiri', color: '#f2b705', svg: emoneyCard({ bg: gradBg('#ffcc29', '#f2a900'), deco: `<path d='M0 380C220 300 520 460 856 330V540H0z' fill='#003d79'/>` + swirl('#ffffff', 0.2), name: 'e-money', nameColor: '#003d79', sub: 'MANDIRI', subColor: '#003d79', bank: 'mandiri', bankColor: '#003d79' }) },
  { id: 'brizzi', name: 'BRIZZI', bank: 'BRI', color: '#00529c', svg: emoneyCard({ bg: gradBg('#00529c', '#0a86d6'), deco: arcs('#ffffff', 0.16), name: 'BRIZZI', sub: 'KARTU PRABAYAR BRI', bank: 'BRI' }) },
  { id: 'tapcash', name: 'TapCash', bank: 'BNI', color: '#f15a22', svg: emoneyCard({ bg: gradBg('#f15a22', '#f7863d'), deco: `<path d='M540 540C620 380 740 300 856 280V540z' fill='#0d6e75'/>` + swirl('#ffffff', 0.16), name: 'TapCash', sub: 'BNI', bank: 'BNI' }) },
  { id: 'jakcard', name: 'JakCard', bank: 'Bank DKI', color: '#d7261e', svg: emoneyCard({ bg: gradBg('#c81f1a', '#f04e23'), deco: swirl('#ffd23f', 0.22), name: 'JakCard', sub: 'BANK DKI', bank: 'DKI' }) },
  { id: 'kmt', name: 'KMT', bank: 'KAI Commuter', color: '#d71920', svg: emoneyCard({ bg: gradBg('#ffffff', '#e9edf2'), deco: `<rect y='400' width='856' height='60' fill='#d71920'/><rect y='460' width='856' height='24' fill='#2a3990'/>`, name: 'KMT', nameColor: '#d71920', sub: 'KARTU MULTI TRIP', subColor: '#2a3990', bank: 'KCI', bankColor: '#2a3990', chipTone: 'silver' }) },
  { id: 'other', name: 'Kartu lain', bank: '', color: '#3a3f4a', svg: emoneyCard({ bg: gradBg('#2c313a', '#454c58'), deco: arcs('#ffffff', 0.1), name: 'e-money', sub: 'PRABAYAR', chipTone: 'silver' }) },
].map((d) => ({ ...d, bg: url(d.svg) }));
