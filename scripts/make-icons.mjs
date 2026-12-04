// Rasterises the Celengan logo (same shapes as public/icon.svg) to PNG without extra dependencies.
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const inRRect = (x, y, rx, ry, w, h, r) => {
  const cx = Math.max(rx + r, Math.min(x, rx + w - r));
  const cy = Math.max(ry + r, Math.min(y, ry + h - r));
  return x >= rx && x <= rx + w && y >= ry && y <= ry + h && (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
};
const inCircle = (x, y, cx, cy, r) => (x - cx) ** 2 + (y - cy) ** 2 <= r * r;

// shapes in 512 space, painted in order
const layers = (bgRadius) => [
  [(x, y) => inRRect(x, y, 0, 0, 512, 512, bgRadius), '#111216'],
  [(x, y) => inCircle(x, y, 256, 206, 92), '#c8f169'],
  [(x, y) => inCircle(x, y, 256, 206, 67) && !inCircle(x, y, 256, 206, 53), '#9fd23f'],
  [(x, y) => inRRect(x, y, 92, 240, 328, 190, 56), '#262a33'],
  [(x, y) => inRRect(x, y, 150, 232, 212, 18, 9), '#0b0c0f'],
  [(x, y) => inRRect(x, y, 136, 342, 132, 20, 10), '#c8f169'],
  [(x, y) => inRRect(x, y, 136, 378, 76, 14, 7), '#5b6170'],
];

function render(size, { maskable = false } = {}) {
  const L = layers(maskable ? 0 : 116);
  const S = 4; // supersampling
  const px = Buffer.alloc(size * size * 4);
  const scale = 512 / size;
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sj = 0; sj < S; sj++) {
        for (let si = 0; si < S; si++) {
          let x = (i + (si + 0.5) / S) * scale;
          let y = (j + (sj + 0.5) / S) * scale;
          let col = null;
          // background always full-bleed for maskable; content shrunk into the safe zone
          if (maskable) {
            col = '#111216';
            const cx = 256 + (x - 256) / 0.78, cy = 256 + (y - 256) / 0.78;
            for (let k = 1; k < L.length; k++) if (L[k][0](cx, cy)) col = L[k][1];
          } else {
            for (const [f, c] of L) if (f(x, y)) col = c;
          }
          if (col) {
            const [cr, cg, cb] = hex(col);
            r += cr; g += cg; b += cb; a += 255;
          }
        }
      }
      const n = S * S, o = (j * size + i) * 4;
      const cov = a / 255;
      px[o] = cov ? r / cov : 0;
      px[o + 1] = cov ? g / cov : 0;
      px[o + 2] = cov ? b / cov : 0;
      px[o + 3] = a / n;
    }
  }
  return png(size, size, px);
}

function png(w, h, rgba) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 4 + 1)] = 0;
    rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  }
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (buf) => {
    let c = 0xffffffff;
    for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]);
    const c = Buffer.alloc(4); c.writeUInt32BE(crc(td));
    return Buffer.concat([len, td, c]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

const out = new URL('../public/', import.meta.url);
writeFileSync(new URL('icon-192.png', out), render(192));
writeFileSync(new URL('icon-512.png', out), render(512));
writeFileSync(new URL('icon-maskable-512.png', out), render(512, { maskable: true }));
console.log('icons written');
