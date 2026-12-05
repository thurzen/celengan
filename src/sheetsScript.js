// The Google Apps Script the user pastes into script.google.com (runs in their own Google account).
export const APPS_SCRIPT = `/**
 * Celengan server — runs in YOUR Google account, free.
 * - Saves Celengan data to a Google Sheet ("Celengan") + a sync file in Drive ("Celengan Sync")
 * - Lets your other phone pull the same data
 * - Reads receipts with Google OCR (needs Services → Drive API)
 * - Finds pictures of your cards (image search)
 */
var VERSION = 4;

function doGet() {
  return json({ ok: true, app: 'celengan', version: VERSION });
}

function doPost(e) {
  // one request at a time: two phones (or two quick taps) must not create duplicate folders
  var lock = LockService.getScriptLock();
  try { lock.waitLock(25000); } catch (err) { return json({ ok: false, error: 'busy' }); }
  try {
    var req = JSON.parse(e.postData.contents);
    var props = PropertiesService.getScriptProperties();
    var token = props.getProperty('TOKEN');
    if (!token) {
      // first phone to connect sets the secret code
      if (!req.token || String(req.token).length < 16) return json({ ok: false, error: 'token' });
      props.setProperty('TOKEN', req.token);
      token = req.token;
    }
    if (req.token !== token) return json({ ok: false, error: 'unauthorized' });
    switch (req.action) {
      case 'ping': return json({ ok: true, version: VERSION, url: book().getUrl() });
      case 'push': return json(push(req));
      case 'pull': return json(pull(req));
      case 'meta': return json(meta(req));
      case 'ocr': return json(ocr(req));
      case 'images': return json(images(req));
      case 'img': return json(image(req));
    }
    return json({ ok: false, error: 'unknown action' });
  } catch (err) {
    return json({ ok: false, error: String(err && err.message || err) });
  } finally {
    lock.releaseLock();
  }
}

function json(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function book() {
  var p = PropertiesService.getScriptProperties();
  var id = p.getProperty('SHEET');
  if (id) { try { return SpreadsheetApp.openById(id); } catch (e) {} }
  var ss = SpreadsheetApp.create('Celengan');
  p.setProperty('SHEET', ss.getId());
  return ss;
}

// remembered by id; if several "Celengan Sync" folders exist, use the one that has files
function folder() {
  var p = PropertiesService.getScriptProperties();
  var id = p.getProperty('FOLDER');
  if (id) { try { var known = DriveApp.getFolderById(id); if (!known.isTrashed()) return known; } catch (e) {} }
  var it = DriveApp.getFoldersByName('Celengan Sync'), pick = null;
  while (it.hasNext()) {
    var f = it.next();
    if (f.isTrashed()) continue;
    if (!pick || (!pick.getFiles().hasNext() && f.getFiles().hasNext())) pick = f;
  }
  if (!pick) pick = DriveApp.createFolder('Celengan Sync');
  p.setProperty('FOLDER', pick.getId());
  return pick;
}

function syncFile(profile) {
  var name = 'celengan-' + String(profile || 'main').replace(/[^a-z0-9_-]/gi, '') + '.json';
  var it = folder().getFilesByName(name);
  return { name: name, file: it.hasNext() ? it.next() : null };
}

function push(req) {
  var f = syncFile(req.profile);
  var now = Date.now();
  var body = JSON.stringify({ updatedAt: now, device: req.device, state: req.state });
  if (f.file) f.file.setContent(body);
  else folder().createFile(f.name, body, 'application/json');
  writeTabs(req.label, req.tables || {});
  return { ok: true, updatedAt: now };
}

function pull(req) {
  var f = syncFile(req.profile);
  if (!f.file) return { ok: true, empty: true };
  var d = JSON.parse(f.file.getBlob().getDataAsString());
  return { ok: true, updatedAt: d.updatedAt, device: d.device, state: d.state };
}

function meta(req) {
  var f = syncFile(req.profile);
  if (!f.file) return { ok: true, empty: true };
  var d = JSON.parse(f.file.getBlob().getDataAsString());
  return { ok: true, updatedAt: d.updatedAt, device: d.device };
}

// one readable tab per table; other profiles get their name in brackets
function writeTabs(label, tables) {
  var ss = book();
  Object.keys(tables).forEach(function (name) {
    var rows = tables[name];
    if (!rows || !rows.length) return;
    var title = label ? name + ' (' + label + ')' : name;
    var sh = ss.getSheetByName(title) || ss.insertSheet(title);
    sh.clearContents();
    var width = rows.reduce(function (m, r) { return Math.max(m, r.length); }, 1);
    var grid = rows.map(function (r) { var x = r.slice(); while (x.length < width) x.push(''); return x; });
    sh.getRange(1, 1, grid.length, width).setValues(grid);
    sh.getRange(1, 1, 1, width).setFontWeight('bold');
    sh.setFrozenRows(1);
  });
  var first = ss.getSheetByName('Sheet1') || ss.getSheetByName('Lembar1');
  if (first && ss.getSheets().length > 1 && first.getLastRow() === 0) ss.deleteSheet(first);
}

// Google OCR through Drive: needs the Drive API service (Services → + → Drive API)
function ocr(req) {
  if (typeof Drive === 'undefined') return { ok: false, error: 'drive-service' };
  var blob = Utilities.newBlob(Utilities.base64Decode(req.image), 'image/jpeg', 'struk.jpg');
  var file = Drive.Files.create({ name: 'celengan-ocr', mimeType: 'application/vnd.google-apps.document' }, blob, { ocrLanguage: 'id' });
  var text = DocumentApp.openById(file.id).getBody().getText();
  Drive.Files.remove(file.id);
  return { ok: true, text: text };
}
// card pictures: image search results (Bing) as { thumb, url, title, site }
function images(req) {
  var q = String(req.q || '').slice(0, 120);
  if (!q) return { ok: true, items: [] };
  var html = UrlFetchApp.fetch('https://www.bing.com/images/search?form=HDRSC2&first=1&q=' + encodeURIComponent(q), {
    muteHttpExceptions: true, headers: { 'Accept-Language': 'id,en;q=0.8' },
  }).getContentText();
  var re = / m="(\\{[^"]*\\})"/g, m, out = [], seen = {};
  while ((m = re.exec(html)) && out.length < 30) {
    try {
      var d = JSON.parse(m[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&'));
      if (!d.murl || seen[d.murl]) continue;
      seen[d.murl] = 1;
      out.push({ thumb: d.turl || d.murl, url: d.murl, title: d.t || '', site: (d.purl || '').split('/')[2] || '' });
    } catch (e) {}
  }
  return { ok: true, items: out };
}

// download one picture for the phone (the browser cannot copy pictures from other sites);
// if the original link is dead or blocked, use the search engine's own copy at card size
function image(req) {
  var tries = [String(req.url || '')];
  if (req.thumb) tries.push(String(req.thumb).replace(/&(w|h|c)=[^&]*/g, '') + '&w=1000&h=630&c=7');
  for (var i = 0; i < tries.length; i++) {
    if (!tries[i]) continue;
    try {
      var r = UrlFetchApp.fetch(tries[i], { muteHttpExceptions: true, followRedirects: true });
      if (r.getResponseCode() >= 400) continue;
      var b = r.getBlob(), type = b.getContentType() || '';
      if (type.indexOf('image/') !== 0) continue;
      var bytes = b.getBytes();
      if (bytes.length < 2000 || bytes.length > 6000000) continue;
      return { ok: true, type: type, data: Utilities.base64Encode(bytes) };
    } catch (e) {}
  }
  return { ok: false, error: 'Gambar ini tidak bisa diambil, coba yang lain' };
}
`;
