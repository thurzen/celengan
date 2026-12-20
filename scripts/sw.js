// Build step: turn src/sw.template.js into dist/sw.js with a cache name per build and a precache list.
import { createHash } from 'node:crypto';

// files bigger than this are cached when first used instead of on install (OCR data, PDF engine)
export const PRECACHE_MAX = 1_200_000;
// index.html is served (and cached) as './': a server may redirect /index.html, and a redirected
// response cannot answer a navigation
const SKIP = /\.(map|apk)$|(^|\/)version\.json$|^sw\.js$|^index\.html$/;

export function precacheList(files) {
  const list = files.filter((f) => !SKIP.test(f.name) && f.size <= PRECACHE_MAX).map((f) => './' + f.name);
  return ['./', ...new Set(list)].sort();
}
export const buildId = (files) => createHash('sha256').update(files.map((f) => f.name + ':' + f.hash).sort().join('\n')).digest('hex').slice(0, 10);

export function buildSw(template, files) {
  const id = buildId(files);
  return { id, source: template.replace('__CACHE__', 'celengan-' + id).replace('__PRECACHE__', JSON.stringify(precacheList(files))) };
}
