// Find the receipt paper in a photo and cut it out, so its text fills the picture instead of the table around it.
// Used before both on-device OCR and Claude: a long receipt shrunk as a whole photo leaves letters a few pixels tall.

const load = (src) => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });

// bounding box of the bright paper: rows/columns whose brightness stands out from the photo's own average
function paperBox(img) {
  const k = Math.min(1, 400 / Math.max(img.width, img.height));
  const w = Math.max(1, Math.round(img.width * k)), h = Math.max(1, Math.round(img.height * k));
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, w, h);
  const px = g.getImageData(0, 0, w, h).data;
  const lum = new Float32Array(w * h); let mean = 0;
  for (let i = 0; i < w * h; i++) { const v = 0.299 * px[i * 4] + 0.587 * px[i * 4 + 1] + 0.114 * px[i * 4 + 2]; lum[i] = v; mean += v; }
  mean /= w * h;
  const sorted = Array.from(lum).sort((a, b) => a - b);
  const bright = Math.max(mean, sorted[Math.floor(sorted.length * 0.75)] * 0.82);
  const col = new Float32Array(w), row = new Float32Array(h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (lum[y * w + x] >= bright) { col[x]++; row[y]++; }
  // edges where the count drops below half of the brightest row/column: works whether the paper is wide or a thin strip
  const span = (arr, n) => { const top = Math.max(...arr), cut = top * 0.5; let a = 0, b = n - 1; while (a < n && arr[a] < cut) a++; while (b > a && arr[b] < cut) b--; return [a, b, top]; };
  const [x0, x1, cTop] = span(col, w), [y0, y1, rTop] = span(row, h);
  if (cTop < h * 0.15 || rTop < w * 0.1) return null; // no clear paper
  const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
  // nothing clear found, or the paper already fills the photo: keep it whole
  if (bw < w * 0.2 || bh < h * 0.2 || (bw > w * 0.92 && bh > h * 0.92)) return null;
  const pad = 0.025;
  return {
    x: Math.max(0, (x0 / w - pad) * img.width), y: Math.max(0, (y0 / h - pad) * img.height),
    w: Math.min(img.width, ((bw / w) + pad * 2) * img.width), h: Math.min(img.height, ((bh / h) + pad * 2) * img.height),
  };
}

// the paper only, scaled so the receipt is `width` px wide (never more than `maxSide` on the long side)
export async function cropPaper(dataUrl, { width = 1400, maxSide = 4800, type = 'image/jpeg', quality = 0.9 } = {}) {
  let img;
  try { img = await load(dataUrl); } catch { return dataUrl; }
  const box = paperBox(img) || { x: 0, y: 0, w: img.width, h: img.height };
  const k = Math.min(width / box.w, maxSide / Math.max(box.w, box.h), 3);
  const c = document.createElement('canvas');
  c.width = Math.round(box.w * k); c.height = Math.round(box.h * k);
  const g = c.getContext('2d');
  g.imageSmoothingQuality = 'high';
  g.drawImage(img, box.x, box.y, box.w, box.h, 0, 0, c.width, c.height);
  return c.toDataURL(type, quality);
}

// Claude reads at most ~1.15 MP: a tall receipt is sent in overlapping slices so each keeps readable letters
export async function slicesForAi(dataUrl) {
  const paper = await cropPaper(dataUrl, { width: 1000, maxSide: 6000 });
  const img = await load(paper).catch(() => null);
  if (!img || img.height <= img.width * 2.2) return [paper];
  // at most 4 slices with 15% overlap; a very long receipt gets taller slices so the totals at the bottom are never cut
  const sliceH = Math.round(Math.max(img.width * 1.6, img.height / (4 * 0.85 + 0.15))), step = Math.round(sliceH * 0.85), out = [];
  for (let y = 0; y < img.height; y += step) {
    const h = Math.min(sliceH, img.height - y);
    const c = document.createElement('canvas'); c.width = img.width; c.height = h;
    c.getContext('2d').drawImage(img, 0, y, img.width, h, 0, 0, img.width, h);
    out.push(c.toDataURL('image/jpeg', 0.88));
    if (y + h >= img.height) break;
  }
  return out;
}
