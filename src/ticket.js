// Ticket import: an e-ticket screenshot, image or PDF (Traveloka, Tiket.com, Agoda, KAI Access, airlines…)
// becomes a pass. The scannable code is cut out of the original image, so any format (QR, PDF417, Aztec,
// barcode) shows at check-in exactly as issued. Details come from the PDF's own text, OCR, or AI.
import { findDate } from './statement.js';
import { todayStr } from './lib.js';

// ---------- file → page image + text ----------
function toDataUrl(blobOrCanvas, max = 2000, quality = 0.88) {
  return new Promise((res, rej) => {
    if (blobOrCanvas instanceof HTMLCanvasElement) return res(blobOrCanvas.toDataURL('image/jpeg', quality));
    const img = new Image();
    const url = URL.createObjectURL(blobOrCanvas);
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      const g = c.getContext('2d');
      g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
      g.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      res(c.toDataURL('image/jpeg', quality));
    };
    img.onerror = rej;
    img.src = url;
  });
}

async function readPdf(file) {
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).href;
  const doc = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
  let text = '';
  for (let i = 1; i <= Math.min(doc.numPages, 3); i++) {
    const page = await doc.getPage(i);
    const tc = await page.getTextContent();
    // rebuild lines from text runs: a new line whenever the run's y position changes
    let lastY = null, line = '';
    for (const it of tc.items) {
      const y = Math.round(it.transform[5]);
      if (lastY != null && Math.abs(y - lastY) > 3) { text += line.trim() + '\n'; line = ''; }
      line += it.str + (it.hasEOL ? '' : ' ');
      lastY = y;
    }
    text += line.trim() + '\n';
  }
  const page = await doc.getPage(1);
  const vp = page.getViewport({ scale: 1 });
  const scale = Math.min(3, 1800 / Math.max(vp.width, vp.height));
  const view = page.getViewport({ scale });
  const c = document.createElement('canvas');
  c.width = Math.round(view.width); c.height = Math.round(view.height);
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  await page.render({ canvasContext: g, viewport: view }).promise;
  return { image: c.toDataURL('image/jpeg', 0.88), text, pdf: true };
}

export async function loadTicketFile(file) {
  if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name || '')) return readPdf(file);
  return { image: await toDataUrl(file), text: '', pdf: false };
}

// ---------- the scannable code ----------
const FORMATS = ['qr_code', 'pdf417', 'aztec', 'data_matrix', 'code_128', 'code_39', 'ean_13', 'itf'];
export const canDetectCodes = () => 'BarcodeDetector' in window;

export async function findCode(dataUrl) {
  if (!canDetectCodes()) return null;
  const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = dataUrl; });
  let det;
  try {
    const supported = await window.BarcodeDetector.getSupportedFormats();
    det = new window.BarcodeDetector({ formats: FORMATS.filter((f) => supported.includes(f)) });
  } catch { return null; }
  const found = await det.detect(img).catch(() => []);
  if (!found.length) return null;
  // the biggest code on the page is the one gate staff scan
  const best = found.sort((a, b) => b.boundingBox.width * b.boundingBox.height - a.boundingBox.width * a.boundingBox.height)[0];
  const bb = best.boundingBox;
  const pad = Math.max(16, Math.min(bb.width, bb.height) * 0.12);
  const x = Math.max(0, bb.x - pad), y = Math.max(0, bb.y - pad);
  const w = Math.min(img.width - x, bb.width + pad * 2), h = Math.min(img.height - y, bb.height + pad * 2);
  const k = Math.max(1, 520 / Math.max(w, h)); // upscale small codes so they stay crisp on a phone screen
  const c = document.createElement('canvas');
  c.width = Math.round(w * k); c.height = Math.round(h * k);
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  g.drawImage(img, x, y, w, h, 0, 0, c.width, c.height);
  return { value: best.rawValue, format: best.format, image: c.toDataURL('image/png') };
}

// small copy of the whole e-ticket to show if staff ask for it
export const thumbnail = (dataUrl) =>
  new Promise((res) => {
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, 1300 / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      res(c.toDataURL('image/jpeg', 0.72));
    };
    img.onerror = () => res(null);
    img.src = dataUrl;
  });

// ---------- text → pass fields ----------
const AIRLINES = [
  [/garuda/i, 'Garuda Indonesia', 'GA'], [/citilink/i, 'Citilink', 'QG'], [/lion\s*air/i, 'Lion Air', 'JT'], [/batik/i, 'Batik Air', 'ID'],
  [/super\s*air\s*jet/i, 'Super Air Jet', 'IU'], [/wings\s*air/i, 'Wings Air', 'IW'], [/air\s*asia/i, 'AirAsia', 'QZ'], [/pelita/i, 'Pelita Air', 'IP'],
  [/sriwijaya/i, 'Sriwijaya Air', 'SJ'], [/nam\s*air/i, 'NAM Air', 'IN'], [/transnusa/i, 'TransNusa', '8B'], [/scoot/i, 'Scoot', 'TR'],
  [/singapore\s*airlines/i, 'Singapore Airlines', 'SQ'], [/malaysia\s*airlines/i, 'Malaysia Airlines', 'MH'], [/emirates/i, 'Emirates', 'EK'],
  [/qatar/i, 'Qatar Airways', 'QR'], [/cathay/i, 'Cathay Pacific', 'CX'], [/japan\s*airlines/i, 'Japan Airlines', 'JL'], [/\bana\b|all nippon/i, 'ANA', 'NH'],
  [/korean\s*air/i, 'Korean Air', 'KE'], [/thai\s*airways/i, 'Thai Airways', 'TG'], [/saudia/i, 'Saudia', 'SV'], [/turkish/i, 'Turkish Airlines', 'TK'],
];
const CODES = 'GA|QG|JT|ID|IU|IW|QZ|IP|SJ|IN|8B|TR|SQ|MH|AK|OD|TN|XT|EK|QR|CX|JL|NH|KE|OZ|TG|VN|5J|PR|CI|BR|EY|SV|TK|FD|D7|VJ|MI';
const AIRPORTS = { CGK: 'Jakarta', HLP: 'Jakarta Halim', DPS: 'Denpasar', SUB: 'Surabaya', KNO: 'Medan', YIA: 'Yogyakarta', JOG: 'Yogyakarta', UPG: 'Makassar', BPN: 'Balikpapan', PLM: 'Palembang', PKU: 'Pekanbaru', PDG: 'Padang', BTH: 'Batam', SRG: 'Semarang', SOC: 'Solo', BDO: 'Bandung', LOP: 'Lombok', BDJ: 'Banjarmasin', PNK: 'Pontianak', MDC: 'Manado', AMQ: 'Ambon', DJJ: 'Jayapura', BTJ: 'Banda Aceh', TKG: 'Lampung', KOE: 'Kupang', LBJ: 'Labuan Bajo', DJB: 'Jambi', PGK: 'Pangkal Pinang', TJQ: 'Belitung', SIN: 'Singapura', KUL: 'Kuala Lumpur', BKK: 'Bangkok', DMK: 'Bangkok Don Mueang', HKG: 'Hong Kong', NRT: 'Tokyo Narita', HND: 'Tokyo Haneda', KIX: 'Osaka', ICN: 'Seoul', DXB: 'Dubai', DOH: 'Doha', JED: 'Jeddah', MED: 'Madinah', TPE: 'Taipei', MNL: 'Manila', SGN: 'Ho Chi Minh', HAN: 'Hanoi', PEN: 'Penang', BKI: 'Kota Kinabalu', SYD: 'Sydney', MEL: 'Melbourne', PER: 'Perth', IST: 'Istanbul', AMS: 'Amsterdam', LHR: 'London' };
const STATIONS = { GMR: 'Gambir', PSE: 'Pasar Senen', BD: 'Bandung', KAC: 'Kiaracondong', CN: 'Cirebon', SMT: 'Semarang Tawang', YK: 'Yogyakarta', LPN: 'Lempuyangan', SLO: 'Solo Balapan', ML: 'Malang', SGU: 'Surabaya Gubeng', SBI: 'Surabaya Pasar Turi', PWT: 'Purwokerto', TG: 'Tegal', PK: 'Pekalongan', BJR: 'Banjar', JR: 'Jember', BWI: 'Banyuwangi', HLM: 'Halim (Whoosh)', PDL: 'Padalarang', TGL: 'Tegalluar' };

const grab = (t, re, i = 1) => { const m = t.match(re); return m ? m[i].trim() : ''; };
const times = (t) => [...t.matchAll(/\b([01]?\d|2[0-3])[:.]([0-5]\d)\b(?!\s*(?:wib)?\s*[-–]\s*\d{2}[:.])/g)].map((m) => m[1].padStart(2, '0') + ':' + m[2]);
function datesAfter(t, label) {
  const i = t.search(label);
  if (i < 0) return '';
  const d = findDate(t.slice(i, i + 80));
  return d ? d[0] : '';
}
function allDates(t) {
  const out = [];
  for (const line of t.split('\n')) { const d = findDate(line); if (d && d[0]) out.push(d[0]); }
  return out;
}

// passenger names from numbered rows ("1 . ANDI FATHUR RAHMAN") or "Mr/Mrs NAME" lines
function paxNames(lines) {
  const out = [];
  for (const l of lines) {
    const m = l.match(/^\d{1,2}\s*\.?\s+(?:(?:MR|MRS|MS|MISS|TN|NY|NN)\.?\s+)?([A-Z][A-Z .'-]{3,40})$/);
    if (m && !/BAGGAGE|KG|ADULT|CHILD|ROUTE|FLIGHT/.test(m[1])) out.push(m[1].trim().replace(/\s+/g, ' '));
  }
  return out;
}
// a table whose header mentions `re`: map the first data row's columns by header name
function tableRow(lines, re) {
  for (let i = 0; i < lines.length - 1; i++) {
    const head = lines[i].split(/\s{2,}/);
    if (head.length < 3 || !head.some((h) => re.test(h))) continue;
    const cells = lines[i + 1].split(/\s{2,}/);
    if (cells.length < 3) continue;
    const at = (rx) => { const k = head.findIndex((h) => rx.test(h)); return k >= 0 ? (cells[k] || '').trim() : ''; };
    return { room: at(/room|kamar/i), guest: at(/^guest\(?s?\)?$|guest\s*name|nama\s*tamu|^tamu$/i), per: at(/per\s*room|adult|dewasa/i) };
  }
  return {};
}

export function kindOf(t) {
  if (/check-?\s?in.*check-?\s?out|agoda|hotel|resort|villa|homestay|guest\s?house|\bmalam\b|night\(s\)|nights|tipe kamar|room type/is.test(t) && !/boarding pass|penerbangan|flight no/i.test(t)) return 'hotel';
  // trains first: KAI also calls its ticket a "boarding pass"
  if (/\bkai\b|kereta|gerbong|stasiun|whoosh|commuter|\bargo\b/i.test(t)) return 'train';
  if (new RegExp(`\\b(${CODES})\\s?-?\\d{2,4}\\b`).test(t) || /penerbangan|flight|boarding pass|bandara|airport|maskapai|airlines?\b/i.test(t)) return 'flight';
  if (/bioskop|cinema|\bxxi\b|\bcgv\b|cinepolis|studio\s*\d|film/i.test(t)) return 'movie';
  if (/konser|concert|festival|e-?ticket|tiket masuk|venue|gate|tribun|\bcat\s?\d/i.test(t)) return 'event';
  return 'event';
}

export function parseTicketText(text) {
  const t = String(text || '');
  const flat = t.replace(/\s+/g, ' ');
  const kind = kindOf(flat);
  const ref = grab(flat, /(?:(?:no\.?|nomor)\s*(?:booking|reservasi)|kode\s*booking|booking\s*(?:code|id|no\.?|number)|\bpnr\b|kode\s*pemesanan|no\.?\s*pesanan|order\s*(?:id|no)|itinerary\s*(?:id|no\.?)|nomor\s*pesanan|reservation\s*(?:no|id|code))\s*[:#.]?\s*([A-Z0-9][A-Z0-9-]{4,15})/i);
  const holder = grab(flat, /(?:penumpang|passenger|nama\s*(?:penumpang|tamu|pemesan)?|guest\s*name|tamu|name)\s*[:]?\s*(?:\d\.\s*)?((?:MR|MRS|MS|MISS|TN|NY|NN|SDR|SDRI)\.?\s+)?([A-Z][A-Za-z .'-]{2,40}?)(?=\s{2,}|\s(?:\d|dewasa|adult|anak|child|kursi|seat|tipe|no\b)|$)/i, 2);
  const d = allDates(t).filter((x) => x >= todayStr()).sort()[0] || allDates(t)[0] || '';
  const hm = times(flat);
  const lines = t.split('\n').map((l) => l.trim()).filter(Boolean);
  const base = { kind, ref, holder: holder.slice(0, 40), date: d };
  if (kind === 'flight') {
    // airports: "City (CGK)" on any ticket, so unknown airports still work; the fixed list is a fallback
    const named = [...t.matchAll(/([A-Za-z][A-Za-z .'-]{1,40}?)\s*\(([A-Z]{3})\)/g)].map((m) => ({ city: m[1].trim(), code: m[2] }));
    const known = [...flat.matchAll(/\b([A-Z]{3})\b/g)].map((m) => m[1]).filter((c) => AIRPORTS[c]).map((code) => ({ city: AIRPORTS[code], code }));
    const stops = (named.length >= 2 ? named : [...named, ...known]).filter((x, i, arr) => arr.findIndex((y) => y.code === x.code) === i);
    const from = stops[0], to = stops[1];
    const air = AIRLINES.find(([re]) => re.test(flat));
    // flight number like MF-8674, GA 404, QZ7510 (a 2-character airline code, then 2-4 digits)
    const fnLine = lines.find((l) => /^\s*([A-Z]{2}|[A-Z]\d|\d[A-Z])\s?-?\s?\d{2,4}\s*$/.test(l));
    const fn = (fnLine || flat).match(new RegExp(`\\b(${CODES}|[A-Z]{2}|[A-Z]\\d|\\d[A-Z])\\s?-\\s?(\\d{2,4})\\b|\\b(${CODES})\\s?(\\d{2,4})\\b`));
    const fnCode = fn ? fn[1] || fn[3] : '', fnNum = fn ? fn[2] || fn[4] : '';
    // the airline name usually sits on the line just above the flight number
    const fi = fnLine ? lines.indexOf(fnLine) : -1;
    const above = fi > 0 ? lines[fi - 1] : '';
    const carrier = air?.[1] || (/^[A-Za-z][A-Za-z .&'-]{2,30}$/.test(above) && !/flight|ticket|tiket|departure|return|pergi|pulang/i.test(above) ? above : '') || fnCode;
    // departure / arrival time: the times on or next to each airport line
    const timeNear = (code) => {
      const i = lines.findIndex((l) => l.includes('(' + code + ')'));
      if (i < 0) return '';
      for (const j of [i, i - 1, i - 2, i + 1]) { const m = (lines[j] || '').match(/\b([01]?\d|2[0-3])[:.]([0-5]\d)\b/); if (m) return m[1].padStart(2, '0') + ':' + m[2]; }
      return '';
    };
    const terminal = (code) => { const i = lines.findIndex((l) => l.includes('(' + code + ')')); const near = [lines[i], lines[i + 1], lines[i + 2]].join(' '); const m = near.match(/terminal\s*([0-9A-Z]{1,2})\b/i); return m ? 'T' + m[1] : ''; };
    const dep = from ? timeNear(from.code) : hm[0] || '';
    const arr = to ? timeNear(to.code) : '';
    const nextDay = to && /\b\d{1,2}\s+[A-Za-z]{3}\b/.test(lines[lines.findIndex((l) => l.includes('(' + to.code + ')')) - 1] || '');
    // the airline's own booking code (PNR) is what check-in staff ask for; keep the platform ID in the note
    const pnr = grab(flat, /(?:\bPNR\b\)?|airline\s*booking\s*code(?:\s*\(PNR\))?|kode\s*booking\s*maskapai|booking\s*code|kode\s*booking)\s*[:#]?\s*([A-Z0-9]{6})\b/i);
    const platformId = grab(flat, /(traveloka|tiket\.com|agoda|trip\.com|pegipegi)\s*booking\s*id\s*[:#]?\s*(\d{6,14})/i, 2);
    const pax = paxNames(lines);
    const notes = [platformId && grab(flat, /(traveloka|tiket\.com|agoda|trip\.com|pegipegi)/i) + ' ID ' + platformId, pax.length > 1 && 'Penumpang: ' + pax.join(', '), /\d+\s*x\s*\d+\s*kg/i.test(flat) && 'Bagasi ' + grab(flat, /(\d+\s*x\s*\d+\s*KG)/i)].filter(Boolean);
    return { ...base, ref: pnr || ref, holder: pax[0] || (holder !== 'Details' ? holder : ''), carrier: carrier.trim(), number: fnNum ? `${fnCode} ${fnNum}` : '',
      from: from?.code || '', to: to?.code || '', fromCity: [from?.city || AIRPORTS[from?.code] || '', from && terminal(from.code)].filter(Boolean).join(' · '), toCity: [to?.city || AIRPORTS[to?.code] || '', to && terminal(to.code)].filter(Boolean).join(' · '),
      boarding: grab(flat, /boarding\s*(?:time)?\s*[:]?\s*(\d{1,2}[:.]\d{2})/i).replace('.', ':') || dep, arrive: arr ? arr + (nextDay ? ' (+1)' : '') : '',
      seat: grab(flat, /(?:seat|kursi|tempat duduk)\s*(?:no\.?)?\s*[:#]?\s*(\d{1,2}[A-K])\b/i), gate: grab(flat, /\bgate\s*[:#]?\s*([A-Z]?\d{1,3}[A-Z]?)\b/i),
      klass: grab(flat, /\b(ekonomi|economy|bisnis|business|first|premium economy|kelas utama)\b/i), title: to ? (/\b(return flight|penerbangan pulang|kepulangan)\b/i.test(lines.slice(0, 8).join(' ')) ? 'Pulang ke ' : '') + (to.city || to.code) : '', note: notes.join(' · ') };
  }
  if (kind === 'train') {
    const stations = [...flat.matchAll(/\b([A-Z]{2,3})\b/g)].map((m) => m[1]).filter((c) => STATIONS[c]);
    const from = stations[0] || '', to = stations.find((c) => c !== from) || '';
    return { ...base, carrier: /whoosh/i.test(flat) ? 'Whoosh' : 'KAI', from, to, fromCity: STATIONS[from] || '', toCity: STATIONS[to] || '',
      number: grab(flat, /\b(argo\s+[a-z]+(?:\s+[a-z]+)?|whoosh|taksaka|bima|gajayana|lodaya|serayu|matarmaja|jayakarta|brantas|bengawan|progo|gumarang|sembrani|harina|turangga|mutiara\s+[a-z]+|pasundan|kutojaya\s+\w+|jaka\s+tingkir|fajar\s+utama\s+\w+|senja\s+utama\s+\w+|papandayan|pangandaran|ciremai|kertajaya|gaya\s+baru\s+\w+|tawang\s+jaya|menoreh|singasari|majapahit|ranggajati|sancaka|wijayakusuma|malioboro\s+ekspres|joglosemarkerto)\b(?=\s*(?:\(|\d|kelas|eksekutif|ekonomi|bisnis|$|\s))/i).replace(/\b\w/g, (c) => c.toUpperCase()) || grab(flat, /(?:nama kereta|kereta|train)\s*[:]\s*([A-Za-z][A-Za-z ]{2,30}?)(?=\s*(?:\(|\d|kelas|eksekutif|ekonomi|bisnis|$))/i), coach: grab(flat, /(?:gerbong|coach|kereta\s*\/\s*kursi)\s*[:]?\s*([A-Z]{2,4}\s?-?\s?\d{1,2})/i),
      seat: grab(flat, /(?:kursi|seat)\s*[:]?\s*(\d{1,2}\s?[A-E])\b/i), boarding: hm[0] || '', title: STATIONS[to] || to || '' };
  }
  if (kind === 'hotel') {
    const bad = /voucher|booking|confirmation|konfirmasi|policy|kebijakan|room name|tipe kamar|special|important|cancel|refund|reschedule|guest|includes/i;
    const name = (lines.find((l) => /\b(hotel|resort|villa|inn|residence|suites?|homestay|hostel|lodge|apartment|hostel|guest\s*house|kempinski|marriott|hilton|hyatt|accor|ibis|novotel|aston|swiss-?belhotel|fave|favehotel|harris|santika|grand)\b/i.test(l) && !bad.test(l) && l.length < 70) || '').replace(/[★☆*]+/g, '').trim();
    const ni = lines.indexOf(lines.find((l) => l.replace(/[★☆*]+/g, '').trim() === name));
    const addrRe = /\b(jl\.?|jalan|street|st\.|road|rd\.|avenue|ave\.?|district|kecamatan|kabupaten|kota|no\.\s?\d|blok|\d{5})\b/i;
    const address = (ni >= 0 && addrRe.test(lines[ni + 1] || '') ? lines[ni + 1] : lines.find((l) => addrRe.test(l) && l.length < 120 && !bad.test(l)) || '').slice(0, 110);
    // check-in / check-out: the date (and time) right under or after each label, skipping sentences that only mention it
    const stay = (re) => {
      for (let i = 0; i < lines.length; i++) {
        if (!re.test(lines[i]) || lines[i].length > 40) continue;
        const chunk = [lines[i].replace(re, ''), lines[i + 1] || '', lines[i + 2] || ''].join(' \n');
        const dd = findDate(chunk);
        if (dd && dd[0]) { const tm = chunk.match(/\b([01]?\d|2[0-3])[:.]([0-5]\d)\b/); return { date: dd[0], time: tm ? tm[1].padStart(2, '0') + ':' + tm[2] : '' }; }
      }
      return { date: '', time: '' };
    };
    const cin = stay(/check-?\s?in\b/i), cout = stay(/check-?\s?out\b/i);
    const checkin = cin.date || d;
    const checkout = cout.date && cout.date > checkin ? cout.date : '';
    const nights = grab(flat, /(\d{1,2})\s*(?:malam|night)/i) || (checkin && checkout ? String(Math.round((new Date(checkout) - new Date(checkin)) / 864e5)) : '');
    // the booking table: header row, then one row per room, columns separated by wide gaps
    const row = tableRow(lines, /room|kamar/i);
    const room = row.room || grab(flat, /(?:tipe kamar|room type)\s*[:]?\s*([A-Za-z][A-Za-z0-9 ,+-]{3,50}?)(?=\s{2,}|$)/i);
    const guests = grab(row.per || flat, /(\d{1,2})\s*(?:tamu|guest|dewasa|adult)/i);
    const special = grab(t, /special\s*request\s*\n\s*([^\n]{3,90})/i);
    const phone = grab(flat, /(?:phone|telepon|telp)\s*[:]?\s*(\+?\d[\d -]{6,18}\d)/i) || grab(flat, /(\+\d{8,15})\s*phone/i);
    const platformId = grab(flat, /\b(?:booking\s*id|no\.?\s*booking|nomor\s*pesanan)\s*[:#]?\s*(\d{6,14})/i);
    const notes = [special && 'Permintaan: ' + special, cout.time && 'Check-out ' + cout.time, phone && 'Telp hotel ' + phone, grab(flat, /itinerary\s*id\s*[:#]?\s*(\d{6,16})/i) && 'Itinerary ' + grab(flat, /itinerary\s*id\s*[:#]?\s*(\d{6,16})/i)].filter(Boolean);
    return { ...base, kind: 'hotel', title: name || 'Hotel', venue: name, address, date: checkin, until: checkout, boarding: cin.time || grab(flat, /check-?\s?in[^0-9]{0,40}(?:dari|from|mulai|after)?\s*(\d{1,2}[:.]\d{2})/i).replace('.', ':') || '14:00',
      nights, room, guests, ref: platformId || ref, holder: row.guest || holder, note: notes.join(' · ') };
  }
  if (kind === 'movie') return { ...base, venue: grab(t, /^(.*\b(?:xxi|cgv|cinepolis|cinema)\b.*)$/im).slice(0, 50), boarding: hm[0] || '', studio: grab(flat, /studio\s*[:]?\s*(\w{1,3})/i), seat: grab(flat, /(?:kursi|seat)\s*[:]?\s*([A-Z]\d{1,2}(?:\s*,\s*[A-Z]\d{1,2})*)/i), title: '' };
  return { ...base, venue: grab(flat, /(?:venue|lokasi|tempat|location)\s*[:]?\s*([A-Za-z0-9][^:]{3,50}?)(?=\s{2,}|\s(?:tanggal|date|jam|gate)|$)/i), boarding: hm[0] || '', gate: grab(flat, /\b(?:gate|pintu)\s*[:#]?\s*(\w{1,5})/i), section: grab(flat, /\b(?:cat(?:egory)?|kategori|tribun|section|zona|zone)\s*[:#]?\s*([A-Za-z0-9 ]{1,15}?)(?=\s{2,}|$|\s[A-Z][a-z])/i), seat: grab(flat, /(?:kursi|seat)\s*[:]?\s*([A-Za-z0-9 ,-]{1,15})/i), title: grab(t, /^(.{6,60})$/m) };
}

// ---------- calendar (.ics) ----------
export function icsFor(p, milestones = []) {
  const pad = (n) => String(n).padStart(2, '0');
  const stamp = (date, time) => {
    const [y, m, d] = date.split('-').map(Number);
    const [hh, mm] = (time || '09:00').split(':').map(Number);
    const dt = new Date(y, m - 1, d, hh || 0, mm || 0);
    return `${dt.getUTCFullYear()}${pad(dt.getUTCMonth() + 1)}${pad(dt.getUTCDate())}T${pad(dt.getUTCHours())}${pad(dt.getUTCMinutes())}00Z`;
  };
  const start = stamp(p.date, p.boarding);
  const endDate = p.kind === 'hotel' && p.until ? stamp(p.until, '12:00') : stamp(p.date, addHours(p.boarding, p.kind === 'flight' ? 2 : 3));
  const what = p.kind === 'flight' ? `Penerbangan ${p.number || ''} ${p.from || ''} → ${p.to || ''}` : p.kind === 'train' ? `Kereta ${p.number || ''} ${p.from || ''} → ${p.to || ''}` : p.kind === 'hotel' ? `Menginap: ${p.venue || p.title}` : p.title;
  const desc = [p.ref && 'Kode booking: ' + p.ref, p.seat && 'Kursi: ' + p.seat, p.gate && 'Gate: ' + p.gate, p.room && 'Kamar: ' + p.room].filter(Boolean).join('\\n');
  // one calendar alarm per countdown milestone before the start: these fire on time even when Celengan is closed
  const startMs = new Date(p.date + 'T' + (p.boarding || '09:00')).getTime();
  const alarms = milestones.filter((m) => m.at < startMs).map((m) => `BEGIN:VALARM\nTRIGGER:-PT${Math.round((startMs - m.at) / 6e4)}M\nACTION:DISPLAY\nDESCRIPTION:${m.title.replace(/[\n,;]/g, ' ')}\nEND:VALARM\n`);
  const alarm = alarms.join('') || 'BEGIN:VALARM\nTRIGGER:-PT2H\nACTION:DISPLAY\nDESCRIPTION:Pengingat\nEND:VALARM\n';
  const loc = p.kind === 'flight' ? `Bandara ${(p.fromCity || '').split(' · ')[0] || p.from || ''}` : p.kind === 'train' ? `Stasiun ${p.fromCity || p.from || ''}` : p.address || p.venue || '';
  return `BEGIN:VCALENDAR\nVERSION:2.0\nPRODID:-//Celengan//Tiket//ID\nBEGIN:VEVENT\nUID:${p.id}@celengan\nDTSTAMP:${stamp(todayStr(), '00:00')}\nDTSTART:${start}\nDTEND:${endDate}\nSUMMARY:${what.replace(/\n/g, ' ')}\nLOCATION:${loc}\nDESCRIPTION:${desc}\n${alarm}END:VEVENT\nEND:VCALENDAR\n`;
}
function addHours(hhmm, h) {
  const [a, b] = (hhmm || '09:00').split(':').map(Number);
  const t = ((a || 0) + h) % 24;
  return String(t).padStart(2, '0') + ':' + String(b || 0).padStart(2, '0');
}
