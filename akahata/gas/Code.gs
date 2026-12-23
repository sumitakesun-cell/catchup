/**
 * 赤旗キャッチアップ 連携スクリプト
 *
 * 「赤旗_記事リスト」スプレッドシートの「拡張機能 → Apps Script」に貼り付けて、
 * ウェブアプリとしてデプロイします（実行ユーザー：自分／アクセス：全員）。
 *
 * - 未読・既読・保存・メモは、別のスプレッドシート「赤旗キャッチアップ_アプリ状態」に保存します（初回に自動で作成）
 * - あわせて「記事リスト」シートにも書き写します（ほかの列はさわりません）
 *     メモ → 「メモ」列
 *     保存した記事 → 右はしに足す「保存」列に「🔖保存」
 *   記事リストが作り直されて消えたときは、testRead の下の syncToSheet を ▶実行 すると書き戻せます
 * - 🎵 Mac mini が作った読み上げの音声ファイルを受け取り、マイドライブの「赤旗キャッチアップ_音声」に置いて、アプリに渡します
 */

var CONFIG = {
  LIST_SHEET: '記事リスト',
  BODY_SHEET: '本文',
  STATE_FILE_NAME: '赤旗キャッチアップ_アプリ状態',
  STATE_SHEET: 'アプリ状態',
  TZ: 'Asia/Tokyo',
  DEFAULT_DAYS: 30,
  MAX_DAYS: 400,
  SEARCH_LIMIT: 100,
  SAVED_LIMIT: 300,
  AUDIO_FOLDER_NAME: '赤旗キャッチアップ_音声',
  AUDIO_DAYS: 3,        // Mac が音声を作る対象：直近◯日の未読
  AUDIO_LIMIT: 100,     // 1回に作る最大の件数
  AUDIO_KEEP_DAYS: 21,  // これより古い音声ファイルはゴミ箱へ
  SAVED_HEADER: '保存',
  SAVED_MARK: '🔖保存'
};

// 記事リストの列（1行目の見出しで探します。列の順番が変わっても大丈夫）
var COLS = {
  no: ['No', 'NO', 'no', '番号'],
  date: ['掲載日', '日付'],
  paper: ['紙面'],
  pageNo: ['面'],
  page: ['掲載面'],
  title: ['見出し'],
  sub: ['副見出し'],
  theme: ['テーマ'],
  tags: ['タグ'],
  gist: ['記事内容（要旨）', '記事内容(要旨)', '要旨', '記事内容'],
  memo: ['メモ'],
  chars: ['文字数'],
  link: ['リンク', 'URL', 'url'],
  saved: ['保存']
};

var STATUS_JA = { unread: '未読', read: '既読', saved: '保存' };
var STATUS_EN = { '未読': 'unread', '既読': 'read', '保存': 'saved' };

// ---------- 入口 ----------
function doGet(e) {
  var p = (e && e.parameter) || {};
  try {
    var action = p.action || 'all';
    if (action === 'ping') return json_({ ok: true });
    if (action === 'states') return json_({ ok: true, states: readStates_() });
    if (action === 'all') {
      var states = readStates_();
      var days = clampDays_(p.days);
      return json_({ ok: true, days: days, articles: recentArticles_(days, states), states: states, audio: audioNosSafe_() });
    }
    if (action === 'search') return json_({ ok: true, articles: searchArticles_(p.q || '') });
    if (action === 'body') return json_({ ok: true, body: readBody_(p.no, p.title || '') });
    if (action === 'audio') return json_(readAudio_(p.no));
    if (action === 'audioList') return json_({ ok: true, audio: audioNos_() });
    if (action === 'audioTodo') return text_(audioTodoTsv_(p.days, p.limit));
    return json_({ ok: false, error: '不明な操作です: ' + action });
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message || err) });
  }
}

function doPost(e) {
  try {
    var body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (body.action === 'save') { saveStates_(body.changes || []); return json_({ ok: true }); }
    if (body.action === 'reset') { resetStates_(); return json_({ ok: true }); }
    if (body.action === 'putAudio') { putAudio_(body.no, body.data, body.mime); return json_({ ok: true }); }
    return json_({ ok: false, error: '不明な操作です' });
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message || err) });
  }
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
function text_(s) {
  return ContentService.createTextOutput(s).setMimeType(ContentService.MimeType.TEXT);
}

// ---------- 記事リスト ----------
function listSheet_() {
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(CONFIG.LIST_SHEET);
  if (!sh) throw new Error('「' + CONFIG.LIST_SHEET + '」シートが見つかりません');
  return sh;
}

function headerMap_(sh) {
  var head = sh.getRange(1, 1, 1, sh.getLastColumn()).getDisplayValues()[0].map(function (h) { return String(h).trim(); });
  var map = {};
  Object.keys(COLS).forEach(function (key) {
    var idx = -1;
    COLS[key].some(function (name) { idx = head.indexOf(name); return idx >= 0; });
    map[key] = idx; // 0始まり。ない列は -1
  });
  if (map.date < 0 || map.title < 0) throw new Error('「掲載日」「見出し」の列が見つかりません（1行目の見出しを変えていませんか？）');
  return map;
}

function clampDays_(v) {
  var n = parseInt(v, 10);
  if (!(n > 0)) n = CONFIG.DEFAULT_DAYS;
  return Math.min(n, CONFIG.MAX_DAYS);
}

function ymdDaysAgo_(days) {
  var d = new Date(Date.now() - (days - 1) * 86400000);
  return Utilities.formatDate(d, CONFIG.TZ, 'yyyy-MM-dd');
}

function normDate_(s) {
  var m = /^(\d{4})[\/\-.年](\d{1,2})[\/\-.月](\d{1,2})/.exec(String(s || '').trim());
  if (!m) return String(s || '').trim();
  return m[1] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[3]).slice(-2);
}

function cleanTags_(raw, theme) {
  var seen = {}, out = [];
  String(raw || '').split(/[\s　,、，]+/).forEach(function (t) {
    t = t.replace(/^[#＃]+/, '').trim();
    if (!t || t === theme || seen[t]) return;
    seen[t] = 1; out.push(t);
  });
  return out;
}

// リンク列：「電子版で開く」の文字の中にあるURLを取り出す
function linkOf_(rich, formula, display) {
  var url = '';
  if (rich) {
    url = rich.getLinkUrl() || '';
    if (!url && rich.getRuns) {
      rich.getRuns().some(function (r) { url = r.getLinkUrl() || ''; return !!url; });
    }
  }
  if (!url && formula) {
    var m = /HYPERLINK\(\s*"([^"]+)"/i.exec(formula);
    if (m) url = m[1];
  }
  if (!url && /^https?:\/\//i.test(String(display || '').trim())) url = String(display).trim();
  return url;
}

function toArticle_(row, map, url) {
  function v(key) { return map[key] >= 0 ? String(row[map[key]] == null ? '' : row[map[key]]).trim() : ''; }
  var no = v('no');
  var title = v('title');
  if (!title) return null;
  var theme = v('theme');
  return {
    no: no,
    published_at: normDate_(v('date')),
    title: title,
    sub: v('sub'),
    theme: theme,
    tags: cleanTags_(v('tags'), theme),
    gist: v('gist'),
    paper: v('paper'),
    page: v('page') || (v('pageNo') ? v('pageNo') + '面' : ''),
    chars: v('chars'),
    memo: v('memo'),
    url: url || ('akahata:' + (no || title))
  };
}

// 行 r1〜r2（1始まり・見出しを含まない）をまとめて読む
function readRows_(sh, map, r1, r2) {
  var n = r2 - r1 + 1;
  if (n <= 0) return [];
  var lastCol = sh.getLastColumn();
  var values = sh.getRange(r1, 1, n, lastCol).getDisplayValues();
  var rich = null, formulas = null;
  if (map.link >= 0) {
    var lr = sh.getRange(r1, map.link + 1, n, 1);
    rich = lr.getRichTextValues();
    formulas = lr.getFormulas();
  }
  var out = [];
  for (var i = 0; i < n; i++) {
    var url = map.link >= 0 ? linkOf_(rich[i][0], formulas[i][0], values[i][map.link]) : '';
    var a = toArticle_(values[i], map, url);
    if (a) { a._row = r1 + i; out.push(a); }
  }
  return out;
}

function recentArticles_(days, states) {
  var sh = listSheet_();
  var map = headerMap_(sh);
  var last = sh.getLastRow();
  if (last < 2) return [];
  var cutoff = ymdDaysAgo_(days);
  var dates = sh.getRange(2, map.date + 1, last - 1, 1).getDisplayValues();
  var first = -1;
  for (var i = 0; i < dates.length; i++) {
    if (normDate_(dates[i][0]) >= cutoff) { first = i + 2; break; }
  }
  var list = [];
  var seen = {};
  if (first > 0) {
    readRows_(sh, map, first, last).forEach(function (a) {
      if (a.published_at >= cutoff && !seen[a.url]) { seen[a.url] = 1; list.push(a); }
    });
  }
  // 期間外でも「保存」している記事は一緒に返す（保存済みタブから消えないように）
  var noCol = map.no;
  var extra = 0;
  Object.keys(states || {}).forEach(function (url) {
    var st = states[url];
    if (seen[url] || st.s !== 'saved' || !st.n || extra >= CONFIG.SAVED_LIMIT) return;
    var row = findRowByNo_(sh, noCol, st.n, last);
    if (!row) return;
    var got = readRows_(sh, map, row, row)[0];
    if (got && got.url === url) { seen[url] = 1; list.push(got); extra++; }
  });
  list.forEach(function (a) { delete a._row; });
  return list;
}

function findRowByNo_(sh, noCol, no, last) {
  if (noCol < 0 || !no) return 0;
  var guess = parseInt(no, 10) + 1; // ふつうは No = 行番号 - 1
  if (guess >= 2 && guess <= last && String(sh.getRange(guess, noCol + 1).getDisplayValue()).trim() === String(no)) return guess;
  var hit = sh.getRange(2, noCol + 1, last - 1, 1).createTextFinder(String(no)).matchEntireCell(true).findNext();
  return hit ? hit.getRow() : 0;
}

// ---------- 検索（シート全体から） ----------
function searchArticles_(q) {
  var terms = String(q || '').toLowerCase().split(/[\s　]+/).filter(String);
  if (!terms.length) return [];
  var sh = listSheet_();
  var map = headerMap_(sh);
  var last = sh.getLastRow();
  if (last < 2) return [];
  var values = sh.getRange(2, 1, last - 1, sh.getLastColumn()).getDisplayValues();
  var keys = ['title', 'sub', 'theme', 'tags', 'gist', 'memo', 'page'].map(function (k) { return map[k]; }).filter(function (i) { return i >= 0; });
  var hits = [];
  for (var i = 0; i < values.length; i++) {
    var text = keys.map(function (k) { return values[i][k]; }).join(' ').toLowerCase();
    if (terms.every(function (t) { return text.indexOf(t) >= 0; })) hits.push({ row: i + 2, date: normDate_(values[i][map.date]) });
  }
  hits.sort(function (a, b) { return a.date === b.date ? a.row - b.row : (a.date < b.date ? 1 : -1); });
  hits = hits.slice(0, CONFIG.SEARCH_LIMIT);
  return hits.map(function (h) {
    var a = readRows_(sh, map, h.row, h.row)[0];
    if (a) delete a._row;
    return a;
  }).filter(Boolean);
}

// ---------- 本文 ----------
function readBody_(no, title) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(CONFIG.BODY_SHEET);
  if (!sh || !no) return '';
  var last = sh.getLastRow();
  if (last < 2) return '';
  var head = sh.getRange(1, 1, 1, sh.getLastColumn()).getDisplayValues()[0].map(function (h) { return String(h).trim(); });
  var noCol = head.indexOf('No'), bodyCol = head.indexOf('本文'), titleCol = head.indexOf('見出し');
  if (noCol < 0 || bodyCol < 0) return '';
  var row = findRowByNo_(sh, noCol, String(no), last);
  if (!row) return '';
  var vals = sh.getRange(row, 1, 1, sh.getLastColumn()).getDisplayValues()[0];
  // 念のため見出しも確かめる（行がずれていたら返さない）
  if (title && titleCol >= 0 && String(vals[titleCol]).trim() && String(vals[titleCol]).trim() !== String(title).trim()) return '';
  return String(vals[bodyCol] || '');
}

// ---------- 未読・既読・保存・メモ（別ファイル） ----------
function stateSheet_() {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty('STATE_ID');
  var ss = null;
  if (id) { try { ss = SpreadsheetApp.openById(id); } catch (e) { ss = null; } }
  if (!ss) {
    ss = SpreadsheetApp.create(CONFIG.STATE_FILE_NAME);
    props.setProperty('STATE_ID', ss.getId());
  }
  var sh = ss.getSheetByName(CONFIG.STATE_SHEET);
  if (!sh) {
    sh = ss.getSheets()[0];
    sh.setName(CONFIG.STATE_SHEET);
    sh.getRange(1, 1, 1, 6).setValues([['URL', 'No', 'ステータス', 'メモ', '更新時刻(ms)', '更新日時']]);
    sh.setFrozenRows(1);
  }
  return sh;
}

function readStates_() {
  var sh = stateSheet_();
  var last = sh.getLastRow();
  var out = {};
  if (last < 2) return out;
  sh.getRange(2, 1, last - 1, 5).getValues().forEach(function (r) {
    var url = String(r[0] || '').trim();
    if (!url) return;
    out[url] = { s: STATUS_EN[String(r[2]).trim()] || 'unread', m: String(r[3] || ''), t: Number(r[4]) || 0, n: String(r[1] || '') };
  });
  return out;
}

function saveStates_(changes) {
  if (!changes.length) return;
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var sh = stateSheet_();
    var last = sh.getLastRow();
    var rows = last >= 2 ? sh.getRange(2, 1, last - 1, 6).getValues() : [];
    var index = {};
    rows.forEach(function (r, i) { index[String(r[0]).trim()] = i; });
    // 記事リストへの書き写しは「保存」か「メモ」が関係する記事だけ（まとめて既読にしたときに重くならないように）
    function marked(r) { return !!r && (String(r[2]) === '保存' || !!String(r[3] || '')); }
    var before = {};
    changes.forEach(function (c) { var u = String(c.url || '').trim(); if (u && !(u in before)) before[u] = index[u] != null && marked(rows[index[u]]); });
    changes.forEach(function (c) {
      var url = String(c.url || '').trim();
      if (!url) return;
      var t = Number(c.t) || Date.now();
      var i = index[url];
      if (i != null && (Number(rows[i][4]) || 0) > t) return; // 新しい方を残す
      var row = [url, String(c.n || (i != null ? rows[i][1] : '') || ''), STATUS_JA[c.s] || '未読', String(c.m || ''), t,
        Utilities.formatDate(new Date(t), CONFIG.TZ, 'yyyy-MM-dd HH:mm:ss')];
      if (i != null) rows[i] = row; else { index[url] = rows.length; rows.push(row); }
    });
    if (rows.length) {
      sh.getRange(2, 2, rows.length, 1).setNumberFormat('@'); // No を文字として保存
      sh.getRange(2, 1, rows.length, 6).setValues(rows);
    }
    // 記事リストにも書き写す（今回変わった記事だけ）
    var touched = {};
    changes.forEach(function (c) {
      var u = String(c.url || '').trim();
      if (u && index[u] != null && (before[u] || marked(rows[index[u]]))) touched[u] = rows[index[u]];
    });
    try { mirrorToList_(Object.keys(touched).map(function (u) { return touched[u]; })); }
    catch (err) { console.error('記事リストへの書き写しに失敗：' + err); } // 状態の保存は済んでいるので続ける
  } finally {
    lock.releaseLock();
  }
}

// 状態の行 [URL, No, ステータス, メモ, ...] を記事リストの「メモ」「保存」列へ書き写す
function mirrorToList_(stateRows) {
  if (!stateRows.length) return 0;
  var sh = listSheet_();
  var map = headerMap_(sh);
  var last = sh.getLastRow();
  var savedCol = ensureSavedCol_(sh, map);
  var n = 0;
  stateRows.forEach(function (r) {
    var url = String(r[0] || '').trim(), no = String(r[1] || '').trim();
    var row = findRowByNo_(sh, map.no, no, last);
    if (!row) return;
    // 念のため、同じ記事か（リンクが同じか）を確かめてから書く
    var got = readRows_(sh, map, row, row)[0];
    if (!got || got.url !== url) return;
    var memo = String(r[3] || '');
    var mark = String(r[2]) === '保存' ? CONFIG.SAVED_MARK : '';
    if (map.memo >= 0 && String(got.memo) !== memo.trim()) sh.getRange(row, map.memo + 1).setValue(memo);
    if (savedCol > 0) sh.getRange(row, savedCol).setValue(mark);
    n++;
  });
  return n;
}

// 「保存」列がなければ右はしに作る（1始まりの列番号を返す）
function ensureSavedCol_(sh, map) {
  if (map.saved >= 0) return map.saved + 1;
  var col = sh.getLastColumn() + 1;
  if (sh.getMaxColumns() < col) sh.insertColumnsAfter(sh.getMaxColumns(), 1);
  sh.getRange(1, col).setValue(CONFIG.SAVED_HEADER);
  map.saved = col - 1;
  return col;
}

// 記事リストが作り直されたときなどに、アプリの状態（メモ・保存）を全部書き戻す
function syncToSheet() {
  var sh = stateSheet_();
  var last = sh.getLastRow();
  if (last < 2) { Logger.log('書き戻す記録はありません'); return; }
  var rows = sh.getRange(2, 1, last - 1, 6).getValues().filter(function (r) { return String(r[2]) === '保存' || String(r[3] || ''); });
  Logger.log('記事リストに書き戻しました：' + mirrorToList_(rows) + '件');
}

function resetStates_() {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var sh = stateSheet_();
    var last = sh.getLastRow();
    if (last < 2) return;
    var rows = sh.getRange(2, 1, last - 1, 6).getValues();
    // 記事リストに書いたメモ・保存の印も消す
    mirrorToList_(rows.filter(function (r) { return String(r[2]) === '保存' || String(r[3] || ''); })
      .map(function (r) { return [r[0], r[1], '未読', '']; }));
    sh.getRange(2, 1, last - 1, 6).clearContent();
  } finally {
    lock.releaseLock();
  }
}

// ---------- 🎵 音声ファイル（Mac mini が作って送ってくる） ----------
function audioFolder_() {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty('AUDIO_FOLDER_ID');
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) { /* 作り直す */ } }
  var f = DriveApp.createFolder(CONFIG.AUDIO_FOLDER_NAME);
  props.setProperty('AUDIO_FOLDER_ID', f.getId());
  return f;
}
function audioName_(no) { return String(no).replace(/[^0-9A-Za-z_-]/g, '') + '.m4a'; }

// 音声の一覧（Googleドライブの許可がまだでも、記事の読み込みは止めない）
function audioNosSafe_() {
  try { return audioNos_(); } catch (err) { console.error('音声の一覧を読めません：' + err); return []; }
}
// 音声がある記事の No の一覧
function audioNos_() {
  var out = [];
  var it = audioFolder_().getFiles();
  while (it.hasNext()) {
    var m = /^([0-9A-Za-z_-]+)\.m4a$/.exec(it.next().getName());
    if (m) out.push(m[1]);
  }
  return out;
}
function findAudioFile_(no) {
  var it = audioFolder_().getFilesByName(audioName_(no));
  return it.hasNext() ? it.next() : null;
}
function putAudio_(no, data, mime) {
  if (!no || !data) throw new Error('No か音声がありません');
  var name = audioName_(no);
  var blob = Utilities.newBlob(Utilities.base64Decode(String(data)), mime || 'audio/mp4', name);
  var folder = audioFolder_();
  var old = folder.getFilesByName(name);
  while (old.hasNext()) old.next().setTrashed(true); // 作り直したときは古い方をゴミ箱へ
  folder.createFile(blob);
}
function readAudio_(no) {
  var f = no ? findAudioFile_(no) : null;
  if (!f) return { ok: true, data: null };
  var blob = f.getBlob();
  return { ok: true, mime: blob.getContentType() || 'audio/mp4', data: Utilities.base64Encode(blob.getBytes()) };
}

// Mac に「音声を作ってほしい記事」を渡す（1行1記事：No<TAB>読み上げる文章。段落の切れ目は ¶）
// 対象：直近◯日の未読＋保存した記事のうち、まだ音声がないもの
function audioTodoTsv_(daysParam, limitParam) {
  var days = Math.min(parseInt(daysParam, 10) || CONFIG.AUDIO_DAYS, 30);
  var limit = Math.min(parseInt(limitParam, 10) || CONFIG.AUDIO_LIMIT, 300);
  cleanupAudio_();
  var have = {};
  audioNos_().forEach(function (n) { have[n] = 1; });
  var states = readStates_();
  var list = recentArticles_(days, states).filter(function (a) {
    var st = states[a.url];
    var s = st ? st.s : 'unread';
    return a.no && !have[a.no] && s !== 'read';
  });
  // 保存した記事を先に、あとは新しい順
  list.sort(function (x, y) {
    var sx = (states[x.url] || {}).s === 'saved' ? 0 : 1, sy = (states[y.url] || {}).s === 'saved' ? 0 : 1;
    if (sx !== sy) return sx - sy;
    return x.published_at === y.published_at ? 0 : (x.published_at < y.published_at ? 1 : -1);
  });
  var lines = [];
  for (var i = 0; i < list.length && lines.length < limit; i++) {
    var a = list[i];
    var body = readBody_(a.no, a.title) || a.gist || '';
    // 段落の切れ目は「¶」にして渡す（Mac 側で改行に戻し、そこで少し間をあける）
    var text = [a.title, a.sub].filter(String).join('。¶') + '。¶' + String(body).replace(/\r?\n+/g, '¶');
    lines.push(a.no + '\t' + text.replace(/\t/g, ' '));
  }
  return lines.join('\n');
}
function cleanupAudio_() {
  var limit = Date.now() - CONFIG.AUDIO_KEEP_DAYS * 86400000;
  var it = audioFolder_().getFiles();
  while (it.hasNext()) {
    var f = it.next();
    if (f.getDateCreated().getTime() < limit) f.setTrashed(true);
  }
}

// ---------- 動作確認用（Apps Script の画面で ▶実行 できます） ----------
function testRead() {
  var list = recentArticles_(3, {});
  Logger.log('直近3日の記事：' + list.length + '件');
  if (list.length) Logger.log(JSON.stringify(list[0], null, 1));
  Logger.log('状態ファイル：' + stateSheet_().getParent().getUrl());
}
