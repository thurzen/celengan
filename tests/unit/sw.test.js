import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { buildSw, precacheList, PRECACHE_MAX } from '../../scripts/sw.js';
import { safeToReload } from '../../src/swclient.js';

const tpl = readFileSync('src/sw.template.js', 'utf8');
const files = [
  { name: 'index.html', size: 900, hash: 'a' }, { name: 'assets/index-1.js', size: 900000, hash: 'b' },
  { name: 'assets/pdf.worker.mjs', size: PRECACHE_MAX + 1, hash: 'c' }, { name: 'version.json', size: 40, hash: 'd' },
  { name: 'sw.js', size: 4000, hash: 'e' }, { name: 'splash/1170x2532.png', size: 20000, hash: 'f' },
];

describe('P2-14 automatic cache versioning per build', () => {
  it('cache name changes whenever any file changes, without a manual bump', () => {
    const a = buildSw(tpl, files), b = buildSw(tpl, files.map((f) => (f.name === 'assets/index-1.js' ? { ...f, hash: 'b2' } : f)));
    expect(a.id).not.toBe(b.id);
    expect(buildSw(tpl, files).id).toBe(a.id); // same build, same name
    expect(a.source).toContain(`'celengan-${a.id}'`);
    expect(a.source).not.toContain('__CACHE__');
  });
  it('precaches the app shell and code, not the version file, the worker itself or huge files', () => {
    const l = precacheList(files);
    expect(l).toEqual(expect.arrayContaining(['./', './assets/index-1.js', './splash/1170x2532.png']));
    expect(l).not.toContain('./version.json');
    expect(l).not.toContain('./sw.js');
    expect(l).not.toContain('./assets/pdf.worker.mjs');
  });
  it('a new worker waits for the person: no skipWaiting on install, and user caches are kept', () => {
    const install = tpl.slice(tpl.indexOf("addEventListener('install'"), tpl.indexOf("addEventListener('message'"));
    expect(install).not.toMatch(/skipWaiting\(\)/);
    expect(tpl).toMatch(/KEEP = \['celengan-share', 'celengan-alerts'\]/);
    expect(tpl.replace(/\/\/.*$/gm, '')).not.toMatch(/localStorage/); // updates never touch user data
  });
  it('never reloads while typing or with a sheet open', () => {
    const doc = (tag, layer = '') => ({ activeElement: { tagName: tag }, documentElement: { dataset: { layer } } });
    expect(safeToReload(doc('BODY'))).toBe(true);
    expect(safeToReload(doc('INPUT'))).toBe(false);
    expect(safeToReload(doc('TEXTAREA'))).toBe(false);
    expect(safeToReload(doc('BODY', 'sheet'))).toBe(false);
  });
});
