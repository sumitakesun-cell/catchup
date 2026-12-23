/* 赤旗キャッチアップ PWA
 * データ: 赤旗_記事リスト の「記事リスト」シート（掲載日・紙面・掲載面・見出し・副見出し・テーマ・タグ・要旨・リンク）
 * 状態（未読/既読/保存・メモ）は記事URLをキーに localStorage へ保存（catchup とは別の保存場所 ak.*）
 */
(function () {
  'use strict';

  // ---------- 定数 ----------
  // 赤旗の記事リストの「テーマ」（件数の多い順）
  var CHANNELS = [
    { id: 'all', title: 'すべて', emoji: '📰', color: '#c8102e' },
    { id: 't01', title: '政治・国会', emoji: '🏛️', color: '#0a84ff' },
    { id: 't02', title: '国際', emoji: '🌏', color: '#32ade6' },
    { id: 't03', title: '平和・安保・基地', emoji: '🕊️', color: '#30b158' },
    { id: 't04', title: '日本共産党', emoji: '🚩', color: '#e0301e' },
    { id: 't05', title: 'スポーツ', emoji: '⚽', color: '#ff9500' },
    { id: 't06', title: '経済・物価・税', emoji: '💴', color: '#a2845e' },
    { id: 't07', title: '社会', emoji: '🏙️', color: '#8e8e93' },
    { id: 't08', title: '文化・芸術', emoji: '🎭', color: '#af52de' },
    { id: 't09', title: '社会保障・医療・介護', emoji: '🩺', color: '#ff2d55' },
    { id: 't10', title: '教育・子ども', emoji: '🎒', color: '#ffcc00' },
    { id: 't11', title: '選挙', emoji: '🗳️', color: '#5856d6' },
    { id: 't12', title: '労働', emoji: '🛠️', color: '#ff6b22' },
    { id: 't13', title: 'くらし・健康', emoji: '🏠', color: '#34c759' },
    { id: 't14', title: '地方・地域', emoji: '🗾', color: '#00a3a3' },
    { id: 't15', title: 'ジェンダー・人権', emoji: '🤝', color: '#d63384' },
    { id: 't16', title: '災害・防災', emoji: '⛑️', color: '#ff3b30' },
    { id: 't17', title: '環境・気候・エネルギー', emoji: '🌱', color: '#248a3d' },
    { id: 't18', title: '沖縄', emoji: '🌺', color: '#ff7aa2' },
    { id: 't19', title: '科学・技術', emoji: '🔬', color: '#007aff' },
    { id: 't20', title: 'メディア・ＳＮＳ・ＡＩ', emoji: '📱', color: '#6e6e73' },
    { id: 't21', title: '憲法・民主主義', emoji: '📜', color: '#b8860b' },
    { id: 't22', title: '農業・食料', emoji: '🌾', color: '#8db600' },
    { id: 't23', title: '歴史・戦争の記憶', emoji: '🕯️', color: '#7d5a50' },
    { id: 'other', title: 'その他', emoji: '✨', color: '#5e5ce6' }
  ];
  var CH = {}, CH_BY_TITLE = {};
  CHANNELS.forEach(function (c) { CH[c.id] = c; CH_BY_TITLE[c.title] = c.id; });
  var PAPERS = [
    { id: 'all', title: 'すべて' },
    { id: '日刊', title: '日刊紙' },
    { id: '日曜版', title: '日曜版' }
  ];
  var DAYS_OPTIONS = [14, 30, 60, 90];
  var RANGES = [
    { id: 'all', title: 'すべての期間', days: 0 },
    { id: 'd3', title: '直近3日間', days: 3 },
    { id: 'd7', title: '今週（7日間）', days: 7 },
    { id: 'd30', title: '直近30日間', days: 30 }
  ];
  var WD = '日月火水木金土';
  var SVG = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">';
  var ICON = {
    gear: SVG + '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
    filter: SVG + '<path d="M3 5h18M6 12h12M10 19h4"/></svg>',
    back: SVG + '<path d="M15 18l-6-6 6-6"/></svg>',
    fwd: SVG + '<path d="M9 18l6-6-6-6"/></svg>',
    filterOn: SVG.replace('fill="none"', 'fill="none"') + '<path d="M3 5h18M6 12h12M10 19h4"/><circle cx="20" cy="18" r="3" fill="currentColor" stroke="none"/></svg>'
  };
  var PAGE = 60;

  // ---------- 保存 ----------
  function load(key, fallback) {
    try { var v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; } catch (e) { return fallback; }
  }
  function store(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { toast('端末への保存に失敗しました（容量不足の可能性）'); }
  }

  var prefs = Object.assign({ mode: 'cards', sort: 'new', paper: 'all', days: 30, api: '', a2hsDismissed: false }, load('ak.prefs', {}));
  var states = load('ak.states', {}); // url -> { s: 'read'|'saved'|'unread', m: memo, t: time }
  var fresh = {}; // 新着URL
  var undoStack = [];
  var redoStack = []; // 「進む」用（元に戻した操作をやり直す）
  var articles = [];
  var byUrl = {};
  var extras = {}; // 検索で見つけた古い記事（キャッチアップには出さない） url -> article
  var bodies = {}; // 本文のキャッシュ url -> text
  var remote = { q: '', busy: false, list: null, error: null };
  var usingRemote = false;
  var lastUpdated = load('ak.updated', null);
  var pending = load('ak.pending', {}); // スプレッドシートへ未送信の変更 url -> state
  var sync = { pulling: false, pushing: false, last: load('ak.synced', 0), error: null, timer: null, warned: false };

  var ui = {
    tab: 'catchup', ch: 'all', range: 'all', tag: null,
    expanded: null, tlLimit: PAGE, enterAnim: false,
    savedQ: '', savedLimit: PAGE,
    archScope: 'read', archQ: '', archTag: null, archLimit: PAGE,
    busy: false
  };

  function savePrefs() { store('ak.prefs', prefs); }
  var saveTimer = null;
  function saveStates() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () { store('ak.states', states); }, 300);
  }
  window.addEventListener('pagehide', function () { clearTimeout(saveTimer); store('ak.states', states); });
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') { clearTimeout(saveTimer); store('ak.states', states); }
  });

  // ---------- ユーティリティ ----------
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function rgba(hex, a) {
    var n = parseInt(hex.slice(1), 16);
    return 'rgba(' + (n >> 16 & 255) + ',' + (n >> 8 & 255) + ',' + (n & 255) + ',' + a + ')';
  }
  function cvars(color) {
    return '--c:' + color + ';--c10:' + rgba(color, 0.10) + ';--c14:' + rgba(color, 0.14) +
      ';--c18:' + rgba(color, 0.18) + ';--c25:' + rgba(color, 0.25) + ';--c40:' + rgba(color, 0.4);
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function ymd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function parseYmd(s) {
    var m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s || '');
    return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null;
  }
  function daysAgo(n) { var d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - n); return ymd(d); }
  function dLong(s) {
    var d = parseYmd(s); if (!d) return s;
    return d.getFullYear() + '年' + (d.getMonth() + 1) + '月' + d.getDate() + '日（' + WD[d.getDay()] + '）';
  }
  function dShort(s) {
    var d = parseYmd(s); if (!d) return s;
    if (s === daysAgo(0)) return '今日';
    if (s === daysAgo(1)) return '昨日';
    if (d.getFullYear() !== new Date().getFullYear()) return s.replace(/-/g, '/');
    return (d.getMonth() + 1) + '/' + d.getDate() + '（' + WD[d.getDay()] + '）';
  }
  function normDate(raw) {
    var s = String(raw || '').trim();
    var m = /^(\d{4})[\/\-.](\d{1,2})[\/\-.](\d{1,2})/.exec(s);
    return m ? m[1] + '-' + pad(+m[2]) + '-' + pad(+m[3]) : s;
  }
  function splitTags(v) {
    var list = Array.isArray(v) ? v.map(String) : String(v || '').split(/[\s　、，,]+/);
    return list.map(function (t) { return t.replace(/^[#＃]+/, ''); });
  }
  function channelOf(theme) {
    return CH_BY_TITLE[String(theme || '').trim()] || 'other';
  }

  function makeArticle(o) {
    var url = String(o.url || '').trim();
    var title = String(o.title || '').trim();
    if (!url || !title) return null;
    var seen = {};
    var tags = splitTags(o.tags).map(function (t) { return t.trim(); })
      .filter(function (t) { if (!t || seen[t]) return false; seen[t] = 1; return true; });
    function str(v) { return String(v == null ? '' : v).trim(); }
    var theme = str(o.theme);
    tags = tags.filter(function (t) { return t !== theme; });
    var a = {
      date: normDate(o.published_at), title: title, sub: str(o.sub), theme: theme, tags: tags,
      gist: str(o.gist), summary: '', url: url, memo: str(o.memo),
      no: str(o.no), paper: str(o.paper), page: str(o.page), chars: str(o.chars)
    };
    a.ch = channelOf(a.theme);
    a.q = [a.title, a.sub, a.gist, a.theme, a.memo, a.page].concat(tags).join(' ').toLowerCase();
    return a;
  }
  function rawOf(a) {
    return { published_at: a.date, title: a.title, sub: a.sub, theme: a.theme, tags: a.tags, gist: a.gist, url: a.url, memo: a.memo,
      no: a.no, paper: a.paper, page: a.page, chars: a.chars };
  }
  function findArticle(url) { return byUrl[url] || extras[url]; }

  function setArticles(list) {
    var seen = {};
    list = list.filter(function (a) { if (!a || seen[a.url]) return false; seen[a.url] = 1; return true; });
    articles = list.map(function (a, i) { return [a, i]; })
      .sort(function (x, y) { return x[0].date === y[0].date ? x[1] - y[1] : (x[0].date < y[0].date ? 1 : -1); })
      .map(function (p) { return p[0]; });
    byUrl = {};
    articles.forEach(function (a) { byUrl[a.url] = a; delete extras[a.url]; });
  }

  // ---------- 記事データ（同梱 / 前回取得分） ----------
  function loadBundled() {
    return fetch('articles.json', { cache: 'no-cache' }).then(function (r) {
      if (!r.ok) return [];
      return r.json().then(function (list) { return list.map(makeArticle).filter(Boolean); });
    }).catch(function () { return []; });
  }

  function loadRemoteCache() {
    if (!load('ak.remote', false) || !window.caches) return Promise.resolve(null);
    return caches.open('akahata-data')
      .then(function (c) { return c.match('remote-articles.json'); })
      .then(function (r) { return r ? r.json() : null; })
      .then(function (list) { return list ? list.map(makeArticle).filter(Boolean) : null; })
      .catch(function () { return null; });
  }

  function saveRemoteCache(list) {
    store('ak.remote', true);
    if (!window.caches) return Promise.resolve();
    return caches.open('akahata-data').then(function (c) {
      return c.put('remote-articles.json', new Response(JSON.stringify(list.map(rawOf)), { headers: { 'Content-Type': 'application/json' } }));
    }).catch(function () {});
  }

  // ---------- スプレッドシート同期（Google Apps Script） ----------
  function isApiUrl(u) { return /^https:\/\/script\.google(usercontent)?\.com\//.test(String(u || '').trim()); }

  function apiGet(action, params) {
    var extra = '';
    Object.keys(params || {}).forEach(function (k) { extra += '&' + k + '=' + encodeURIComponent(params[k]); });
    var url = prefs.api + (prefs.api.indexOf('?') >= 0 ? '&' : '?') + 'action=' + action + extra + '&_=' + Date.now();
    return fetch(url, { cache: 'no-store' }).then(apiJson);
  }
  function apiPost(payload) {
    // text/plain で送ると Apps Script でも CORS のプリフライトが発生しない
    return fetch(prefs.api, {
      method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(payload)
    }).then(apiJson);
  }
  function apiJson(r) {
    if (!r.ok) throw new Error('通信エラー（HTTP ' + r.status + '）');
    return r.text().then(function (t) {
      var d;
      try { d = JSON.parse(t); } catch (e) {
        throw new Error('連携URLの応答を読めません。デプロイ時の「アクセスできるユーザー」を「全員」にしてください。');
      }
      if (!d.ok) throw new Error(d.error || 'スプレッドシート側でエラーが発生しました');
      return d;
    });
  }
  function netMessage(e) {
    var m = e && e.message;
    return !m || m === 'Failed to fetch' || m === 'Load failed' || /NetworkError/.test(m)
      ? 'スプレッドシートに接続できませんでした（オフライン、またはURLの誤り）' : m;
  }

  function markDirty(url) {
    if (!states[url]) return;
    pending[url] = Object.assign({}, states[url]);
    store('ak.pending', pending);
    schedulePush();
  }
  function pendingCount() { return Object.keys(pending).length; }

  function schedulePush(delay) {
    if (!prefs.api) return;
    clearTimeout(sync.timer);
    sync.timer = setTimeout(push, delay == null ? 1200 : delay);
  }

  function push() {
    if (!prefs.api || sync.pushing) return Promise.resolve();
    var urls = Object.keys(pending);
    if (!urls.length) return Promise.resolve();
    var sent = {};
    var changes = urls.map(function (u) { sent[u] = pending[u].t; return Object.assign({ url: u }, pending[u]); });
    sync.pushing = true;
    return apiPost({ action: 'save', changes: changes })
      .then(function () {
        urls.forEach(function (u) { if (pending[u] && pending[u].t === sent[u]) delete pending[u]; });
        store('ak.pending', pending);
        sync.error = null; sync.last = Date.now(); store('ak.synced', sync.last);
      })
      .catch(function (e) { syncFailed(e); })
      .then(function () {
        sync.pushing = false;
        renderSheetIfSettings();
        if (!sync.error && pendingCount()) schedulePush(300);
      });
  }

  // 送信できずに閉じられても、次回起動時に未送信分を再送します
  function beaconPush() {
    if (!prefs.api || !pendingCount() || !navigator.sendBeacon) return;
    var changes = Object.keys(pending).map(function (u) { return Object.assign({ url: u }, pending[u]); });
    try { navigator.sendBeacon(prefs.api, new Blob([JSON.stringify({ action: 'save', changes: changes })], { type: 'text/plain' })); } catch (e) { /* noop */ }
  }

  function syncFailed(e) {
    sync.error = netMessage(e);
    if (!sync.warned) { sync.warned = true; toast(sync.error); }
  }

  // スプレッドシートの状態と端末の状態を突き合わせる（新しい方を採用）
  function mergeStates(remote) {
    var changed = false;
    Object.keys(remote).forEach(function (url) {
      var r = remote[url], l = states[url];
      if (!l || (r.t || 0) > (l.t || 0)) {
        states[url] = { s: r.s, m: r.m || '', t: r.t || 0, n: r.n || (l && l.n) || '' };
        if (pending[url]) delete pending[url];
        changed = true;
      }
    });
    Object.keys(states).forEach(function (url) {
      var r = remote[url], l = states[url];
      if (!r || (l.t || 0) > (r.t || 0)) pending[url] = Object.assign({}, l);
    });
    store('ak.pending', pending);
    if (changed) store('ak.states', states);
    return changed;
  }

  function pull(withArticles) {
    if (!prefs.api || sync.pulling) return Promise.resolve(false);
    sync.pulling = true;
    renderSheetIfSettings();
    return apiGet(withArticles ? 'all' : 'states', withArticles ? { days: prefs.days || 30 } : null)
      .then(function (d) {
        if (withArticles && Array.isArray(d.articles)) {
          var list = d.articles.map(makeArticle).filter(Boolean);
          if (list.length) {
            // 新着（前回の一番新しい日付以降に増えた記事）に NEW を付ける
            var newest = articles.length ? articles[0].date : null;
            if (newest) list.forEach(function (a) { if (!byUrl[a.url] && a.date >= newest) fresh[a.url] = 1; });
            setArticles(list);
            usingRemote = true;
            lastUpdated = Date.now(); store('ak.updated', lastUpdated);
            saveRemoteCache(list);
          }
        }
        if (withArticles && Array.isArray(d.audio)) setAudioList(d.audio);
        if (d.states) mergeStates(d.states);
        sync.error = null; sync.last = Date.now(); store('ak.synced', sync.last);
        return true;
      })
      .catch(function (e) { syncFailed(e); return false; })
      .then(function (ok) {
        sync.pulling = false;
        if (articles.length) render(); else renderOnboarding();
        renderSheetIfSettings();
        if (ok) schedulePush(0);
        return ok;
      });
  }

  function connect(url) {
    url = String(url || '').trim();
    if (!isApiUrl(url)) { toast('Apps Script のウェブアプリURL（https://script.google.com/…/exec）を貼り付けてください'); return; }
    prefs.api = url; savePrefs();
    sync.warned = false;
    toast('スプレッドシートに接続しています…');
    pull(true).then(function (ok) {
      if (ok) toast('接続しました（記事 ' + articles.length + '件）。未読・保存・メモが同期されます');
      else { toast(sync.error || '接続できませんでした'); }
    });
  }

  function syncLabel() {
    if (!prefs.api) return '未接続';
    if (sync.pulling || sync.pushing) return '同期中…';
    if (sync.error) return '⚠️ ' + sync.error;
    var n = pendingCount();
    if (n) return '未送信 ' + n + '件（自動で再送します）';
    return sync.last ? '同期済み（' + new Date(sync.last).toLocaleTimeString('ja-JP', { hour: '2-digit', minute: '2-digit' }) + '）' : '接続済み';
  }

  // ---------- 状態 ----------
  function statusOf(a) { var s = states[a.url]; return (s && s.s) || 'unread'; }
  // アプリで書いたメモ（なければ記事リストの「メモ」列）
  function memoOf(a) { var s = states[a.url]; return (s && s.m) || a.memo || ''; }

  function setStatus(list, s) {
    var batch = [];
    list.forEach(function (a) {
      var prev = states[a.url];
      if (((prev && prev.s) || 'unread') === s) return;
      batch.push({ url: a.url, prev: prev ? Object.assign({}, prev) : null });
      var next = Object.assign({ m: '' }, prev || {});
      next.s = s; next.t = Date.now(); if (a.no) next.n = a.no;
      states[a.url] = next;
      delete fresh[a.url];
    });
    if (!batch.length) return 0;
    undoStack.push(batch);
    if (undoStack.length > 50) undoStack.shift();
    redoStack = []; // 新しい操作をしたら「進む」は消える（ブラウザと同じ）
    saveStates();
    batch.forEach(function (b) { markDirty(b.url); });
    return batch.length;
  }
  function setMemo(a, text) {
    var cur = states[a.url] || { s: 'unread' };
    states[a.url] = Object.assign({}, cur, { m: text, t: Date.now() }, a.no ? { n: a.no } : {});
    a.memo = text; // 記事リストの「メモ」列にも同じものが入る
    saveStates();
    markDirty(a.url);
  }
  // 状態を batch の prev に入れかえ、入れかえる前の状態を返す（元に戻す・進む で共通）
  function swapBatch(batch) {
    return batch.map(function (e) {
      var cur = states[e.url] ? Object.assign({}, states[e.url]) : null;
      var memo = (cur && cur.m) || (e.prev && e.prev.m) || '';
      var next = { s: (e.prev && e.prev.s) || 'unread', m: memo, t: Date.now() };
      var n = (cur && cur.n) || (e.prev && e.prev.n);
      if (n) next.n = n;
      states[e.url] = next;
      delete fresh[e.url];
      markDirty(e.url);
      return { url: e.url, prev: cur };
    });
  }
  function undo() {
    var batch = undoStack.pop();
    if (!batch) { toast('元に戻す操作はありません'); return; }
    redoStack.push(swapBatch(batch));
    saveStates();
    toast(batch.length === 1 ? '↩︎ 元に戻しました' : batch.length + '件を元に戻しました');
  }
  function redo() {
    var batch = redoStack.pop();
    if (!batch) { toast('進める操作はありません'); return; }
    undoStack.push(swapBatch(batch));
    saveStates();
    toast(batch.length === 1 ? '↪︎ やり直しました' : batch.length + '件をやり直しました');
  }
  function syncNav() {
    var u = $top.querySelector('[data-act="undo"]'), r = $top.querySelector('[data-act="redo"]');
    if (u) u.disabled = !undoStack.length;
    if (r) r.disabled = !redoStack.length;
  }

  // ---------- フィルタ ----------
  function rangeCutoff() {
    var r = RANGES.filter(function (x) { return x.id === ui.range; })[0];
    return r && r.days ? daysAgo(r.days - 1) : null;
  }
  function passesBase(a, cutoff) {
    if (prefs.paper !== 'all' && a.paper !== prefs.paper) return false;
    if (cutoff && a.date < cutoff) return false;
    if (ui.tag && a.tags.indexOf(ui.tag) < 0) return false;
    return true;
  }
  function scope() {
    var cutoff = rangeCutoff();
    return articles.filter(function (a) { return (ui.ch === 'all' || a.ch === ui.ch) && passesBase(a, cutoff); });
  }
  function unreadQueue() {
    var q = scope().filter(function (a) { return statusOf(a) === 'unread'; });
    return prefs.sort === 'old' ? q.reverse() : q;
  }
  function channelCounts() {
    var cutoff = rangeCutoff(), c = {};
    CHANNELS.forEach(function (x) { c[x.id] = 0; });
    articles.forEach(function (a) {
      if (statusOf(a) === 'unread' && passesBase(a, cutoff)) { c.all++; c[a.ch]++; }
    });
    return c;
  }
  function hasFilters() { return ui.ch !== 'all' || ui.range !== 'all' || !!ui.tag; }
  function clearFilters() { ui.ch = 'all'; ui.range = 'all'; ui.tag = null; }
  function byRecent(s) {
    var extraList = Object.keys(extras).map(function (u) { return extras[u]; });
    return articles.concat(extraList).filter(function (a) { return statusOf(a) === s; })
      .sort(function (x, y) { return ((states[y.url] || {}).t || 0) - ((states[x.url] || {}).t || 0); });
  }
  function search(list, text, tag) {
    var terms = String(text || '').toLowerCase().split(/[\s　]+/).filter(Boolean);
    return list.filter(function (a) {
      if (tag && a.tags.indexOf(tag) < 0) return false;
      if (!terms.length) return true;
      var m = memoOf(a).toLowerCase();
      return terms.every(function (t) { return a.q.indexOf(t) >= 0 || m.indexOf(t) >= 0; });
    });
  }
  function totalUnread() {
    var n = 0;
    for (var i = 0; i < articles.length; i++) if (statusOf(articles[i]) === 'unread') n++;
    return n;
  }

  // ---------- 部品 ----------
  function pageLabel(a) {
    if (!a.paper && !a.page) return '';
    if (a.paper === '日曜版') return '日曜版' + (a.page && a.page !== '日曜版' ? ' ' + a.page : '');
    return a.page || a.paper;
  }
  function metaHTML(a, withDate) {
    var c = CH[a.ch], pl = pageLabel(a);
    return '<div class="meta"><span class="theme"># ' + esc(a.theme || c.title) + '</span>' +
      (fresh[a.url] ? '<span class="lbl new">NEW</span>' : '') +
      (pl ? '<span class="lbl">' + esc(pl) + '</span>' : '') +
      (withDate === false ? '' : '<span class="date">' + esc(dShort(a.date)) + '</span>') + '</div>';
  }
  function gistHTML(a) {
    return a.gist ? '<div class="gist"><div><b>要旨</b><p>' + esc(a.gist) + '</p></div></div>' : '';
  }
  function subHTML(a, cls) {
    return a.sub ? '<div class="' + (cls || 'subt') + '">' + esc(a.sub) + '</div>' : '';
  }
  function tagsHTML(tags, limit) {
    if (!tags.length) return '';
    return '<div class="tags">' + tags.slice(0, limit).map(function (t) {
      return '<button class="tag" data-act="tag" data-tag="' + esc(t) + '">#' + esc(t) + '</button>';
    }).join('') + '</div>';
  }

  // ---------- 描画 ----------
  var $view = document.getElementById('view');
  var $top = document.getElementById('topbar');

  function render() {
    renderTop();
    renderView();
    renderTabs();
    renderPlayer();
  }

  function renderTabs() {
    var btns = document.querySelectorAll('#tabbar button');
    for (var i = 0; i < btns.length; i++) btns[i].classList.toggle('on', btns[i].getAttribute('data-tab') === ui.tab);
    var u = totalUnread();
    document.getElementById('b-catchup').textContent = u ? (u > 999 ? '999+' : u) : '';
    var s = byRecent('saved').length;
    document.getElementById('b-saved').textContent = s || '';
    syncNav();
  }

  function renderTop() {
    if (ui.tab === 'catchup') {
      var filtered = hasFilters() || prefs.paper !== 'all';
      $top.innerHTML =
        '<div class="tb-side">' +
        '<button class="icon-btn" data-act="undo" aria-label="元に戻す"' + (undoStack.length ? '' : ' disabled') + '>' + ICON.back + '</button>' +
        '<button class="icon-btn" data-act="redo" aria-label="進む"' + (redoStack.length ? '' : ' disabled') + '>' + ICON.fwd + '</button>' +
        '</div>' +
        '<div class="seg">' +
        '<button data-act="mode" data-mode="cards" class="' + (prefs.mode === 'cards' ? 'on' : '') + '">カード</button>' +
        '<button data-act="mode" data-mode="timeline" class="' + (prefs.mode === 'timeline' ? 'on' : '') + '">タイムライン</button>' +
        '</div>' +
        '<div class="tb-side r">' +
        '<button class="icon-btn' + (filtered ? ' on' : '') + '" data-act="filter" aria-label="フィルタ">' + (filtered ? ICON.filterOn : ICON.filter) + '</button>' +
        '<button class="icon-btn" data-act="settings" aria-label="設定">' + ICON.gear + '</button>' +
        '</div>';
    } else {
      $top.innerHTML = '<span></span><h1>' + (ui.tab === 'saved' ? '保存済み' : 'アーカイブ') +
        '</h1><div class="tb-side r"><button class="icon-btn" data-act="settings" aria-label="設定">' + ICON.gear + '</button></div>';
    }
  }

  function keepScroll(fn) {
    var sc = $view.querySelector('.scroll'), pills = $view.querySelector('.pills');
    var top = sc ? sc.scrollTop : 0, left = pills ? pills.scrollLeft : 0;
    fn();
    sc = $view.querySelector('.scroll'); pills = $view.querySelector('.pills');
    if (sc) sc.scrollTop = top;
    if (pills) pills.scrollLeft = left;
  }

  function renderView() {
    if (ui.tab === 'catchup') keepScroll(renderCatchUp);
    else if (ui.tab === 'saved') renderSaved();
    else renderArchive();
  }

  // ----- キャッチアップ -----
  function headHTML() {
    var sc = scope();
    var total = sc.length;
    var unread = sc.filter(function (a) { return statusOf(a) === 'unread'; }).length;
    var pct = total ? Math.floor((total - unread) / total * 100) : 100;
    var counts = channelCounts();
    var color = CH[ui.ch].color;
    var chips = '';
    if (ui.tag) chips += '<button class="chip" data-act="clear-tag">🏷 #' + esc(ui.tag) + '</button>';
    if (ui.range !== 'all') chips += '<button class="chip" data-act="clear-range">📅 ' + esc(RANGES.filter(function (r) { return r.id === ui.range; })[0].title) + '</button>';
    if (prefs.paper !== 'all') chips += '<button class="chip" data-act="clear-paper">📰 ' + esc(prefs.paper) + 'のみ</button>';
    return '<section class="cu-head">' +
      '<div class="progress-row"><span>未読 <b>' + unread + '</b><span class="sub">件 / 全' + total + '件</span></span>' +
      '<span class="pct">' + (unread ? '<button class="listen-btn" data-act="listen">🎧 聞く</button>' : '') + pct + '% 消化</span></div>' +
      '<div class="bar"><i style="width:' + pct + '%;background:' + color + '"></i></div>' +
      '<div class="pills">' + CHANNELS.filter(function (c) {
        return c.id === 'all' || c.id === ui.ch || counts[c.id] > 0;
      }).map(function (c) {
        var n = counts[c.id];
        return '<button class="pill' + (ui.ch === c.id ? ' on' : '') + '" style="' + cvars(c.color) + '" data-act="ch" data-ch="' + c.id + '"># ' + c.title +
          (n ? '<span class="n">' + (n > 999 ? '999+' : n) + '</span>' : '') + '</button>';
      }).join('') + '</div>' +
      (chips ? '<div class="chips">' + chips + '</div>' : '') +
      '</section>' + syncHintHTML() + a2hsHTML();
  }

  function syncHintHTML() {
    if (prefs.api || prefs.syncHintDismissed) return '';
    return '<div class="a2hs"><span>☁️</span><p>スプレッドシートと連携すると、記事が自動で最新になり、未読・保存・メモを全端末で同期できます。<button class="linkbtn" data-act="open-settings" style="display:inline">設定する</button></p><button data-act="hint-x" aria-label="閉じる">✕</button></div>';
  }

  function a2hsHTML() {
    var standalone = window.navigator.standalone || (window.matchMedia && matchMedia('(display-mode: standalone)').matches);
    var ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    if (standalone || !ios || prefs.a2hsDismissed) return '';
    return '<div class="a2hs"><span>📲</span><p>Safariの共有ボタン（□↑）→「ホーム画面に追加」で、アプリとして全画面で使えます。</p><button data-act="a2hs-x" aria-label="閉じる">✕</button></div>';
  }

  function renderCatchUp() {
    var q = unreadQueue();
    var body;
    if (!q.length) body = zeroHTML();
    else if (prefs.mode === 'cards') body = cardsHTML(q);
    else body = timelineHTML(q);
    $view.innerHTML = headHTML() + body;
    if (q.length && prefs.mode === 'cards') bindCard();
    observeMore();
    ui.enterAnim = false;
  }

  function zeroHTML() {
    var saved = byRecent('saved').length;
    return '<div class="scroll" style="display:flex"><div class="zero">' +
      '<div class="seal">✅</div><h2>すべてキャッチアップしました！</h2>' +
      '<p>' + (ui.ch === 'all' ? '未読の記事はもうありません 🎉' : '# ' + esc(CH[ui.ch].title) + ' の未読はもうありません 🎉') + '</p>' +
      '<div class="stackv">' +
      '<button class="btn primary" data-act="goto-saved"' + (saved ? '' : ' disabled') + '>🔖 保存済みの記事を読む（' + saved + '件）</button>' +
      (hasFilters() ? '<button class="btn" data-act="clear-filters">ほかのチャンネルを見る</button>' : '') +
      (undoStack.length ? '<button class="btn" data-act="undo">↩︎ 直前の操作を元に戻す</button>' : '') +
      '</div></div></div>';
  }

  // カードモード
  function cardsHTML(q) {
    var top3 = q.slice(0, 3);
    var cards = '';
    for (var i = top3.length - 1; i >= 0; i--) cards += cardHTML(top3[i], i);
    return '<div class="cards-wrap"><div class="stack">' + cards + '</div>' +
      '<div class="actions two">' +
      '<button class="act big" data-act="card-read" style="' + cvars('#8e8e93') + '"><span class="c">✓</span>既読</button>' +
      '<button class="act big" data-act="card-save" style="' + cvars('#30b158') + '"><span class="c">🔖</span>保存</button>' +
      '</div></div>';
  }

  function cardHTML(a, i) {
    var exp = ui.expanded === a.url;
    return '<article class="card' + (i === 0 ? ' top' : '') + (i === 0 && ui.enterAnim ? ' enter' : '') + (exp ? ' expanded' : '') +
      '" style="' + cvars(CH[a.ch].color) + ';--i:' + i + '" data-url="' + esc(a.url) + '">' +
      (i === 0 ? '<div class="stamp save">🔖 保存</div><div class="stamp skip">既読 ✓</div>' : '') +
      metaHTML(a) +
      '<h2 class="title">' + esc(a.title) + '</h2>' + subHTML(a) +
      gistHTML(a) +
      (a.summary ? '<p class="summary">' + esc(a.summary) + '</p><div class="more">' + (exp ? '▴ タップで閉じる' : '▾ タップで要約をすべて表示') + '</div>' : '') +
      '<div class="spacer"></div>' +
      (i === 0 ? '<button class="card-more" data-act="card-detail">📄 くわしく・本文を読む</button>' : '') +
      tagsHTML(a.tags, 5) +
      '</article>';
  }

  function topCard() { return $view.querySelector('.card.top'); }

  function bindCard() {
    var el = topCard();
    if (!el) return;
    var a = byUrl[el.getAttribute('data-url')];
    var save = el.querySelector('.stamp.save'), skip = el.querySelector('.stamp.skip');
    var sx = 0, sy = 0, dx = 0, dy = 0, t0 = 0, id = null, moved = false, dragging = false;

    function apply() {
      el.style.transform = 'translate(' + dx + 'px,' + dy + 'px) rotate(' + (dx / 22) + 'deg)';
      save.style.opacity = Math.max(0, Math.min(1, (dx - 20) / 80));
      skip.style.opacity = Math.max(0, Math.min(1, (-dx - 20) / 80));
    }
    el.addEventListener('pointerdown', function (e) {
      if (ui.busy || e.target.closest('button')) return;
      dragging = true; moved = false; id = e.pointerId;
      sx = e.clientX; sy = e.clientY; dx = dy = 0; t0 = Date.now();
      el.style.transition = 'none';
      try { el.setPointerCapture(id); } catch (err) { /* noop */ }
    });
    el.addEventListener('pointermove', function (e) {
      if (!dragging || e.pointerId !== id) return;
      dx = e.clientX - sx; dy = e.clientY - sy;
      if (Math.abs(dx) > 6 || Math.abs(dy) > 6) moved = true;
      if (moved) apply();
    });
    function end() {
      if (!dragging) return;
      dragging = false;
      if (!moved) { toggleExpand(el, a); return; }
      var v = dx / Math.max(1, Date.now() - t0); // px/ms
      if (dx > 110 || (dx > 40 && v > 0.5)) commit('saved');
      else if (dx < -110 || (dx < -40 && v < -0.5)) commit('read');
      else {
        el.style.transition = 'transform .35s cubic-bezier(.2,1.4,.4,1)';
        el.style.transform = '';
        save.style.opacity = 0; skip.style.opacity = 0;
      }
    }
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
  }

  function toggleExpand(el, a) {
    ui.expanded = ui.expanded === a.url ? null : a.url;
    el.classList.toggle('expanded', ui.expanded === a.url);
    var more = el.querySelector('.more');
    if (more) more.textContent = ui.expanded === a.url ? '▴ タップで閉じる' : '▾ タップで要約をすべて表示';
  }

  function commit(status) {
    var el = topCard();
    if (!el || ui.busy) return;
    var a = byUrl[el.getAttribute('data-url')];
    ui.busy = true;
    if (navigator.vibrate) navigator.vibrate(8);
    var dir = status === 'saved' ? 1 : -1;
    var cur = el.style.transform || '';
    var m = /translate\(([-\d.]+)px,\s*([-\d.]+)px\)/.exec(cur);
    var y = m ? parseFloat(m[2]) : 0;
    el.style.transition = 'transform .24s ease-in, opacity .24s ease-in';
    el.style.transform = 'translate(' + (dir * window.innerWidth * 1.2) + 'px,' + (y + 40) + 'px) rotate(' + (dir * 18) + 'deg)';
    el.style.opacity = '0.6';
    var stamp = el.querySelector(dir > 0 ? '.stamp.save' : '.stamp.skip');
    if (stamp) stamp.style.opacity = 1;
    setTimeout(function () {
      setStatus([a], status);
      ui.expanded = null; ui.busy = false; ui.enterAnim = true;
      renderView(); renderTabs();
    }, 240);
  }

  // タイムラインモード
  function timelineHTML(q) {
    var shown = q.slice(0, ui.tlLimit), html = '', cur = null;
    shown.forEach(function (a) {
      if (a.date !== cur) { cur = a.date; html += '<div class="sep"><span>' + esc(dLong(a.date)) + '</span></div>'; }
      html += postHTML(a);
    });
    if (q.length > shown.length) html += '<button class="more-btn" data-act="more-tl">さらに表示（残り ' + (q.length - shown.length) + '件）</button>';
    return '<div class="scroll">' + html + '</div>';
  }

  function postHTML(a) {
    var c = CH[a.ch], m = memoOf(a);
    return '<div class="post" data-url="' + esc(a.url) + '" style="' + cvars(c.color) + '">' +
      '<div class="avatar">' + c.emoji + '</div><div class="pbody">' +
      '<div class="pmeta"><b>' + esc(a.theme || c.title) + '</b>' +
      (fresh[a.url] ? '<span class="lbl new">NEW</span>' : '') +
      (pageLabel(a) ? '<span class="lbl">' + esc(pageLabel(a)) + '</span>' : '') +
      '<span class="date">' + esc(dShort(a.date)) + '</span></div>' +
      '<div class="ptitle">' + esc(a.title) + '</div>' + subHTML(a) +
      (a.gist ? '<div class="pgist">' + esc(a.gist) + '</div>' : '') +
      (a.summary ? '<button class="linkbtn" data-act="toggle-sum">▾ 要約を読む</button><div class="psum" hidden>' + esc(a.summary) + '</div>' : '') +
      tagsHTML(a.tags, 4) +
      (m ? '<div class="memo">📝 ' + esc(m) + '</div>' : '') +
      '<div class="reacts">' +
      '<button data-act="read">👀 既読</button><button data-act="save">🔖 保存</button>' +
      '<button data-act="detail-post">📄 本文</button><button data-act="memo"' + (m ? ' class="on"' : '') + '>📝 メモ</button>' +
      '</div></div></div>';
  }

  // 「さらに表示」を画面に入ったら自動で押す
  var io = window.IntersectionObserver ? new IntersectionObserver(function (entries) {
    entries.forEach(function (en) { if (en.isIntersecting) en.target.click(); });
  }, { rootMargin: '400px' }) : null;
  function observeMore() {
    if (!io) return;
    io.disconnect();
    var b = $view.querySelectorAll('.more-btn');
    for (var i = 0; i < b.length; i++) io.observe(b[i]);
  }

  // ----- 保存済み -----
  function renderSaved() {
    var saved = byRecent('saved');
    if (!saved.length) {
      $view.innerHTML = '<div class="empty"><div class="e">🔖</div><h3>保存済みの記事はありません</h3><p>キャッチアップで右にスワイプ、または🔖を押すとここに保存されます。</p></div>';
      return;
    }
    $view.innerHTML = '<div class="listbar"><input class="search" id="q-saved" type="search" placeholder="🔍 保存済みを検索" value="' + esc(ui.savedQ) + '"></div>' +
      '<div class="scroll" id="list"></div>';
    renderSavedList();
  }
  function renderSavedList() {
    var list = document.getElementById('list');
    if (!list) return;
    var items = search(byRecent('saved'), ui.savedQ);
    list.innerHTML = listHTML(items, ui.savedLimit, 'more-saved', false);
    observeMore();
  }

  // ----- アーカイブ -----
  function renderArchive() {
    $view.innerHTML = '<div class="listbar">' +
      '<input class="search" id="q-arch" type="search" placeholder="🔍 見出し・要旨・タグ・メモ" value="' + esc(ui.archQ) + '">' +
      '<div class="seg full"><button data-act="arch-scope" data-scope="read" class="' + (ui.archScope === 'read' ? 'on' : '') + '">既読</button>' +
      '<button data-act="arch-scope" data-scope="all" class="' + (ui.archScope === 'all' ? 'on' : '') + '">すべての記事</button></div>' +
      (ui.archTag ? '<div class="chips" style="margin:0"><button class="chip" data-act="arch-clear-tag">🏷 #' + esc(ui.archTag) + '</button></div>' : '') +
      '</div><div class="scroll" id="list"></div>';
    renderArchiveList();
  }
  function renderArchiveList() {
    var list = document.getElementById('list');
    if (!list) return;
    var base = ui.archScope === 'read' ? byRecent('read') : articles;
    var items = search(base, ui.archQ, ui.archTag);
    var q = String(ui.archQ || '').trim();
    var remoteHTML = '';
    if (ui.archScope === 'all' && prefs.api) {
      if (remote.list && remote.q === q && q) {
        var seen = {};
        items.forEach(function (a) { seen[a.url] = 1; });
        var more = search(remote.list.map(findArticleOr), '', ui.archTag).filter(function (a) { return !seen[a.url]; });
        items = items.concat(more);
        remoteHTML = '<div class="count">過去の記事も含めて検索しました（最大100件）</div>';
      } else if (q) {
        remoteHTML = '<div style="padding:8px 16px"><button class="btn block" data-act="remote-search"' + (remote.busy ? ' disabled' : '') + '>' +
          (remote.busy ? '🔎 シート全体を検索中…（10秒ほどかかります）' : '🔎「' + esc(q) + '」を過去の記事（シート全体）からも探す') + '</button></div>' +
          (remote.error ? '<p class="note" style="color:#ff3b30;padding:0 16px">' + esc(remote.error) + '</p>' : '');
      }
    }
    if (!items.length) {
      list.innerHTML = remoteHTML + '<div class="empty"><p>' + (ui.archScope === 'read' && !ui.archQ && !ui.archTag ? '既読の記事はまだありません。' : '該当する記事が見つかりません。') + '</p></div>';
      return;
    }
    list.innerHTML = remoteHTML + listHTML(items, ui.archLimit, 'more-arch', ui.archScope === 'all');
    observeMore();
  }
  function findArticleOr(a) { return findArticle(a.url) || a; }
  function remoteSearch() {
    var q = String(ui.archQ || '').trim();
    if (!q || remote.busy || !prefs.api) return;
    remote.busy = true; remote.error = null; remote.q = q; remote.list = null;
    renderArchiveList();
    apiGet('search', { q: q })
      .then(function (d) {
        var list = (d.articles || []).map(makeArticle).filter(Boolean);
        list.forEach(function (a) { if (!byUrl[a.url]) extras[a.url] = a; });
        remote.list = list;
        if (!list.length) toast('過去の記事にも見つかりませんでした');
      })
      .catch(function (e) { remote.error = netMessage(e); })
      .then(function () { remote.busy = false; if (ui.tab === 'archive') renderArchiveList(); });
  }

  function listHTML(items, limit, moreAct, showStatus) {
    var shown = items.slice(0, limit);
    var label = { unread: '○ 未読', read: '✓ 既読', saved: '🔖 保存' };
    return '<div class="count">' + items.length + '件</div>' + shown.map(function (a) {
      var m = memoOf(a);
      var saved = statusOf(a) === 'saved';
      return '<div class="row" role="button" tabindex="0" data-act="detail" data-url="' + esc(a.url) + '" style="' + cvars(CH[a.ch].color) + '">' +
        '<button class="row-save' + (saved ? ' on' : '') + '" data-act="row-save" aria-label="' + (saved ? '保存をやめる' : '保存する') + '">' + (saved ? '🔖' : '＋🔖') + '</button>' +
        metaHTML(a) + '<div class="rt">' + esc(a.title) + '</div>' + subHTML(a, 'rsub') + '<div class="rg">' + esc(a.gist) + '</div>' +
        (m ? '<div class="memo">📝 ' + esc(m) + '</div>' : '') +
        (showStatus ? '<div class="rs">' + label[statusOf(a)] + '</div>' : '') + '</div>';
    }).join('') +
      (items.length > shown.length ? '<button class="more-btn" data-act="' + moreAct + '">さらに表示（残り ' + (items.length - shown.length) + '件）</button>' : '');
  }

  // ---------- シート ----------
  var $sheet = document.getElementById('sheet'), $back = document.getElementById('backdrop');
  var sheetKind = null, sheetArticle = null;

  function openSheet(kind, html) {
    sheetKind = kind;
    $sheet.innerHTML = '<div class="grabber"></div>' + html;
    $sheet.scrollTop = 0;
    $back.classList.add('on');
    // 次フレームでアニメーション
    requestAnimationFrame(function () { $sheet.classList.add('on'); });
  }
  function closeSheet() {
    var wasDetail = sheetKind === 'detail';
    sheetKind = null; sheetArticle = null;
    if (wasDetail) { renderView(); renderTabs(); }
    $sheet.classList.remove('on'); $back.classList.remove('on');
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  }

  function openDetail(a) {
    sheetArticle = a;
    var st = statusOf(a);
    var segs = [['unread', '未読'], ['read', '既読'], ['saved', '保存']].map(function (s) {
      return '<button data-act="set-status" data-s="' + s[0] + '" class="' + (st === s[0] ? 'on' : '') + '">' + s[1] + '</button>';
    }).join('');
    openSheet('detail',
      '<div class="sheet-head"><span></span><button data-act="close-sheet">完了</button></div>' +
      '<div class="detail" style="' + cvars(CH[a.ch].color) + '">' + metaHTML(a, false) +
      '<h1>' + esc(a.title) + '</h1>' + subHTML(a, 'dsub') +
      '<div class="d">' + esc(dLong(a.date)) + (pageLabel(a) ? '・' + esc(pageLabel(a)) : '') + (a.chars ? '・' + esc(a.chars) + '字' : '') + '</div>' +
      gistHTML(a) +
      '<div class="sum" id="body-box">' + bodyBoxHTML(a) + '</div>' +
      tagsHTML(a.tags, 50) +
      '<div class="seg full">' + segs + '</div>' +
      '<div class="memo-box"><h3>📝 メモ</h3><textarea class="textin" id="detail-memo" placeholder="感想やメモを書く">' + esc(memoOf(a)) + '</textarea></div>' +
      '<div class="row2"><button class="btn primary" data-act="open">🔗 電子版で開く</button>' +
      '<button class="btn" data-act="listen-from">🎧 ここから聞く</button>' +
      (navigator.share ? '<button class="btn" data-act="share">共有</button>' : '') + '</div>' +
      '</div>');
  }

  function bodyBoxHTML(a) {
    var b = bodies[a.url];
    if (b && b.text) return '<h3>本文</h3>' + b.text.split(/\n+/).map(function (p) { return '<p>' + esc(p) + '</p>'; }).join('');
    if (b && b.loading) return '<h3>本文</h3><p class="note">読み込んでいます…</p>';
    if (b && b.none) return '<h3>本文</h3><p class="note">本文が見つかりませんでした。「電子版で開く」から読んでください。</p>';
    if (!prefs.api || !a.no) return '';
    return '<button class="btn block" data-act="load-body">📄 本文を読む</button>' +
      (b && b.error ? '<p class="note" style="color:#ff3b30">' + esc(b.error) + '</p>' : '');
  }
  // 本文を取ってくる（取れなかったら '' を返す。結果は bodies に残す）
  function fetchBody(a) {
    var b = bodies[a.url];
    if (b && b.text) return Promise.resolve(b.text);
    if (b && b.none) return Promise.resolve('');
    if (b && b.promise) return b.promise;
    if (!a.no || !prefs.api) return Promise.resolve('');
    var p = apiGet('body', { no: a.no, title: a.title })
      .then(function (d) { bodies[a.url] = d.body ? { text: String(d.body) } : { none: true }; return d.body ? String(d.body) : ''; })
      .catch(function (e) { bodies[a.url] = { error: netMessage(e) }; return ''; });
    bodies[a.url] = { loading: true, promise: p };
    return p;
  }
  function loadBody(a) {
    if (!a || !a.no || !prefs.api) return;
    var b = bodies[a.url];
    if (b && (b.loading || b.text)) return;
    var p = fetchBody(a);
    refreshBody(a);
    p.then(function () { refreshBody(a); });
  }
  // ---------- 🎧 音声で聞く ----------
  // 聞き終わったら既読にして、次の未読へ自動で進みます。
  // Mac mini が作った音声ファイルがある記事は、それを流します（画面を消しても流れやすい・ロック画面で操作できる）。
  // ない記事は、端末の読み上げ機能で読みます（画面をつけたまま）。
  var tts = window.speechSynthesis || null;
  var player = { on: false, paused: false, loading: false, a: null, chunks: [], i: 0, token: 0, lock: null, mode: 'tts' };
  var RATES = [1, 1.25, 1.5, 2];
  var $player = document.getElementById('player');
  var audioSet = load('ak.audio', {}); // 音声ファイルがある記事の No
  var audioCache = {}; // No -> { promise, url }
  var audioEl = null;
  var lastTimeRender = 0;

  function hasAudio(a) { return !!(a && a.no && audioSet[a.no]); }
  function setAudioList(list) {
    audioSet = {};
    (list || []).forEach(function (n) { audioSet[String(n)] = 1; });
    store('ak.audio', audioSet);
  }
  function b64ToBytes(b64) {
    var bin = atob(b64), out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  // 0.1秒の無音（ボタンを押した瞬間に1回鳴らして、あとから自動で流せるようにする）
  function silentWav() {
    var n = 800, buf = new Uint8Array(44 + n), dv = new DataView(buf.buffer);
    function str(o, s) { for (var i = 0; i < s.length; i++) buf[o + i] = s.charCodeAt(i); }
    str(0, 'RIFF'); dv.setUint32(4, 36 + n, true); str(8, 'WAVEfmt '); dv.setUint32(16, 16, true);
    dv.setUint16(20, 1, true); dv.setUint16(22, 1, true); dv.setUint32(24, 8000, true); dv.setUint32(28, 8000, true);
    dv.setUint16(32, 1, true); dv.setUint16(34, 8, true); str(36, 'data'); dv.setUint32(40, n, true);
    for (var i = 0; i < n; i++) buf[44 + i] = 128;
    var s = ''; for (var j = 0; j < buf.length; j++) s += String.fromCharCode(buf[j]);
    return 'data:audio/wav;base64,' + btoa(s);
  }
  function getAudioEl() {
    if (audioEl) return audioEl;
    audioEl = new Audio();
    audioEl.preload = 'auto';
    audioEl.addEventListener('ended', function () {
      if (player.on && player.mode === 'audio' && !player.loading) finishArticle();
    });
    audioEl.addEventListener('timeupdate', function () {
      if (player.on && player.mode === 'audio' && Date.now() - lastTimeRender > 900) { lastTimeRender = Date.now(); renderPlayer(); }
    });
    audioEl.addEventListener('error', function () {
      if (!player.on || player.mode !== 'audio' || player.loading || !player.a) return;
      // 音声ファイルが読めなかったら、読み上げに切りかえる
      var a = player.a; delete audioCache[a.no];
      player.mode = 'tts'; startTts(a, player.token);
    });
    // ロック画面などで止めた・再開したとき
    audioEl.addEventListener('pause', function () {
      if (player.on && player.mode === 'audio' && !player.loading && audioEl.paused && !audioEl.ended && !player.paused) { player.paused = true; renderPlayer(); }
    });
    audioEl.addEventListener('play', function () {
      if (player.on && player.mode === 'audio' && player.paused && !audioEl.paused) { player.paused = false; renderPlayer(); }
    });
    return audioEl;
  }
  function fetchAudio(a) {
    var c = audioCache[a.no];
    if (c) return c.promise;
    c = audioCache[a.no] = {};
    c.promise = apiGet('audio', { no: a.no })
      .then(function (d) {
        if (!d.data) { delete audioSet[a.no]; return null; }
        c.url = URL.createObjectURL(new Blob([b64ToBytes(d.data)], { type: d.mime || 'audio/mp4' }));
        trimAudioCache(a.no);
        return c.url;
      })
      .catch(function () { delete audioCache[a.no]; return null; });
    return c.promise;
  }
  function trimAudioCache(keepNo) {
    var keys = Object.keys(audioCache).filter(function (k) { return audioCache[k].url; });
    var cur = player.a && player.a.no;
    while (keys.length > 6) {
      var k = keys.shift();
      if (k === keepNo || k === cur) continue;
      URL.revokeObjectURL(audioCache[k].url);
      delete audioCache[k];
    }
  }

  function jaVoice() {
    if (!tts || !tts.getVoices) return null;
    var vs = tts.getVoices().filter(function (v) { return /^ja/i.test(v.lang); });
    return vs.filter(function (v) { return /Kyoko|O-ren|Otoya|Hattori|Google/i.test(v.name); })[0] || vs[0] || null;
  }
  // 読み上げ用に、文ごと（長すぎるときは読点で）に区切る
  function speechChunks(a, body) {
    var text = a.title + '。\n' + (a.sub ? a.sub + '。\n' : '') + (body || a.gist || '');
    var out = [];
    text.split(/\n+/).forEach(function (para) {
      var buf = '';
      para.replace(/([。！？!?])/g, '$1\u0000').split('\u0000').forEach(function (s) {
        s = s.trim();
        if (!s) return;
        while (s.length > 180) {
          var cut = s.lastIndexOf('、', 180);
          if (cut < 40) cut = 180; else cut++;
          if (buf) { out.push(buf); buf = ''; }
          out.push(s.slice(0, cut)); s = s.slice(cut);
        }
        if ((buf + s).length > 180) { out.push(buf); buf = s; } else buf += s;
      });
      if (buf) out.push(buf);
    });
    return out.filter(function (s) { return /\S/.test(s); });
  }
  function speakNext(token) {
    if (token !== player.token || !player.on || player.paused || player.mode !== 'tts') return;
    if (player.i >= player.chunks.length) { finishArticle(); return; }
    var u = new SpeechSynthesisUtterance(player.chunks[player.i]);
    u.lang = 'ja-JP';
    var v = jaVoice(); if (v) u.voice = v;
    u.rate = prefs.rate || 1;
    u.onend = function () { if (token !== player.token) return; player.i++; renderPlayer(); speakNext(token); };
    u.onerror = function (ev) {
      if (token !== player.token) return;
      if (ev && (ev.error === 'interrupted' || ev.error === 'canceled')) return;
      player.i++; speakNext(token);
    };
    tts.speak(u);
  }
  function finishArticle() {
    var a = player.a;
    if (a && statusOf(a) !== 'read') { setStatus([a], 'read'); renderView(); renderTabs(); }
    playNext(true);
  }
  function nextTarget() {
    var cur = player.a;
    return unreadQueue().filter(function (x) { return x !== cur; })[0] || null;
  }
  function prefetchNext() {
    var n = nextTarget();
    if (!n) return;
    if (hasAudio(n)) fetchAudio(n); else fetchBody(n);
  }
  function stopOutputs(keepTts) {
    if (tts && !keepTts) tts.cancel();
    if (audioEl && !audioEl.paused) audioEl.pause();
  }
  function startTts(a, token) {
    if (!tts || !window.SpeechSynthesisUtterance) { toast('この記事は音声ファイルがなく、この端末は読み上げに対応していません'); finishArticle(); return; }
    player.loading = true; renderPlayer();
    requestWakeLock(); // 読み上げは画面がついている間だけ動くので、画面を消さない
    fetchBody(a).then(function (body) {
      if (token !== player.token) return;
      player.loading = false;
      player.chunks = speechChunks(a, body); player.i = 0;
      renderPlayer();
      speakNext(token);
      prefetchNext();
    });
  }
  function playArticle(a, keep) {
    player.token++;
    var token = player.token;
    stopOutputs(keep);
    player.a = a; player.chunks = []; player.i = 0; player.loading = true; player.paused = false;
    player.mode = hasAudio(a) ? 'audio' : 'tts';
    updateMediaSession(a);
    renderPlayer();
    if (player.mode === 'tts') { startTts(a, token); return; }
    fetchAudio(a).then(function (url) {
      if (token !== player.token) return;
      if (!url) { player.mode = 'tts'; startTts(a, token); return; }
      player.loading = false;
      releaseWakeLock(); // 音声ファイルは画面を消しても流れる
      var el = getAudioEl();
      el.src = url;
      el.defaultPlaybackRate = el.playbackRate = prefs.rate || 1;
      var p = el.play();
      if (p && p.catch) p.catch(function () { if (token === player.token) { player.paused = true; renderPlayer(); } });
      renderPlayer();
      prefetchNext();
    });
  }
  function playNext(keep) {
    var a = nextTarget();
    if (!a) { stopPlayer(); toast('未読をすべて聞き終わりました 🎉'); return; }
    playArticle(a, keep);
  }
  function startPlayer(from) {
    if (!prefs.api) { toast('先にスプレッドシートと接続してください'); return; }
    var first = from || nextTarget();
    if (!first) { toast('未読の記事はありません'); return; }
    if (!hasAudio(first) && (!tts || !window.SpeechSynthesisUtterance)) { toast('この端末は読み上げに対応していません'); return; }
    // iPhone は「ボタンを押した瞬間」に音を出しておかないと、あとから自動で流せない
    var el = getAudioEl();
    try { el.src = silentWav(); var p = el.play(); if (p && p.catch) p.catch(function () {}); } catch (err) { /* noop */ }
    if (tts && window.SpeechSynthesisUtterance) {
      tts.cancel();
      var hello = new SpeechSynthesisUtterance(hasAudio(first) ? '。' : '読み上げます');
      hello.lang = 'ja-JP'; var v = jaVoice(); if (v) hello.voice = v; hello.rate = prefs.rate || 1;
      if (hasAudio(first)) hello.volume = 0;
      tts.speak(hello);
    }
    player.on = true;
    setupMediaSession();
    if (from) playArticle(from, true);
    else { player.a = null; playNext(true); }
  }
  function stopPlayer() {
    player.on = false; player.paused = false; player.token++; player.a = null; player.loading = false;
    if (tts) tts.cancel();
    if (audioEl) { audioEl.pause(); audioEl.removeAttribute('src'); }
    releaseWakeLock();
    if ('mediaSession' in navigator) { try { navigator.mediaSession.playbackState = 'none'; navigator.mediaSession.metadata = null; } catch (err) { /* noop */ } }
    renderPlayer();
  }
  function togglePause() {
    if (!player.on || !player.a) return;
    if (player.mode === 'audio') {
      var el = getAudioEl();
      if (!player.paused) { player.paused = true; el.pause(); }
      else if (player.loading || !el.src) { playArticle(player.a); return; }
      else { player.paused = false; var p = el.play(); if (p && p.catch) p.catch(function () {}); }
      renderPlayer();
      return;
    }
    if (!player.paused) { player.paused = true; player.token++; tts.cancel(); releaseWakeLock(); renderPlayer(); return; }
    player.paused = false; requestWakeLock();
    if (!player.chunks.length) { playArticle(player.a); return; }
    player.token++;
    renderPlayer();
    speakNext(player.token);
  }
  function skipWith(status) {
    if (!player.on || !player.a) return;
    var a = player.a;
    setStatus([a], status); renderView(); renderTabs();
    toast(status === 'saved' ? '🔖 保存して次へ' : '⏭ 既読にして次へ');
    player.paused = false;
    playNext();
  }
  function cycleRate() {
    var i = RATES.indexOf(prefs.rate || 1);
    prefs.rate = RATES[(i + 1) % RATES.length]; savePrefs();
    if (player.on && player.mode === 'audio' && audioEl) audioEl.defaultPlaybackRate = audioEl.playbackRate = prefs.rate;
    else if (player.on && !player.paused && player.chunks.length) { player.token++; tts.cancel(); speakNext(player.token); }
    renderPlayer();
  }
  // ロック画面・イヤホンのボタンで操作できるようにする
  var mediaReady = false;
  function setupMediaSession() {
    if (mediaReady || !('mediaSession' in navigator)) return;
    mediaReady = true;
    var ms = navigator.mediaSession;
    function on(name, fn) { try { ms.setActionHandler(name, fn); } catch (err) { /* 対応していない操作 */ } }
    on('play', function () { if (player.on && player.paused) togglePause(); });
    on('pause', function () { if (player.on && !player.paused) togglePause(); });
    on('nexttrack', function () { skipWith('read'); });
    on('seekbackward', function () { if (audioEl && player.mode === 'audio') audioEl.currentTime = Math.max(0, audioEl.currentTime - 15); });
    on('seekforward', function () { if (audioEl && player.mode === 'audio') audioEl.currentTime = Math.min(audioEl.duration || 0, audioEl.currentTime + 15); });
  }
  function updateMediaSession(a) {
    if (!('mediaSession' in navigator) || !window.MediaMetadata) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: a.title, artist: '赤旗' + (pageLabel(a) ? ' ' + pageLabel(a) : ''), album: '赤旗キャッチアップ',
        artwork: [{ src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' }]
      });
    } catch (err) { /* noop */ }
  }
  function requestWakeLock() {
    try {
      if (navigator.wakeLock && !player.lock) navigator.wakeLock.request('screen').then(function (l) { player.lock = l; l.addEventListener('release', function () { player.lock = null; }); }).catch(function () {});
    } catch (err) { /* noop */ }
  }
  function releaseWakeLock() {
    try { if (player.lock) player.lock.release(); } catch (err) { /* noop */ }
    player.lock = null;
  }
  function mmss(sec) { sec = Math.max(0, Math.floor(sec || 0)); return Math.floor(sec / 60) + ':' + pad(sec % 60); }
  function renderPlayer() {
    if (!$player) return;
    if (!player.on || !player.a) { $player.hidden = true; $player.innerHTML = ''; return; }
    var a = player.a, pct = 0, state;
    if (player.mode === 'audio' && audioEl && !player.loading) {
      var dur = isFinite(audioEl.duration) ? audioEl.duration : 0;
      pct = dur ? Math.round(audioEl.currentTime / dur * 100) : 0;
      state = (player.paused ? '一時停止中' : '🎵 音声') + ' ' + mmss(audioEl.currentTime) + (dur ? ' / ' + mmss(dur) : '');
    } else {
      var n = player.chunks.length;
      pct = n ? Math.round(player.i / n * 100) : 0;
      state = player.loading ? (player.mode === 'audio' ? '音声を読み込み中…' : '本文を読み込み中…') : player.paused ? '一時停止中' : '🔊 読み上げ ' + Math.min(player.i + 1, n) + ' / ' + n;
    }
    var left = unreadQueue().length;
    if ('mediaSession' in navigator) { try { navigator.mediaSession.playbackState = player.paused ? 'paused' : 'playing'; } catch (err) { /* noop */ } }
    $player.hidden = false;
    $player.innerHTML = '<div class="pl-bar"><i style="width:' + pct + '%"></i></div><div class="pl-row">' +
      '<button class="pl-info" data-act="pl-detail"><span class="pl-t">' + esc(a.title) + '</span><span class="pl-s">' + state + '・未読 残り' + left + '件</span></button>' +
      '<button class="pl-btn pl-rate" data-act="pl-rate" aria-label="速さ">' + (prefs.rate || 1) + 'x</button>' +
      '<button class="pl-btn" data-act="pl-toggle" aria-label="' + (player.paused ? '再生' : '一時停止') + '">' + (player.paused ? '▶︎' : '⏸') + '</button>' +
      '<button class="pl-btn" data-act="pl-save" aria-label="保存して次へ">🔖</button>' +
      '<button class="pl-btn" data-act="pl-skip" aria-label="既読にして次へ">⏭</button>' +
      '<button class="pl-btn" data-act="pl-stop" aria-label="やめる">✕</button></div>';
  }
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible' && player.on && !player.paused && player.mode === 'tts') requestWakeLock();
  });

  function refreshBody(a) {
    var box = document.getElementById('body-box');
    if (box && sheetArticle === a) box.innerHTML = bodyBoxHTML(a);
  }

  function openMemo(a) {
    sheetArticle = a;
    openSheet('memo',
      '<div class="sheet-head"><button data-act="close-sheet">キャンセル</button><h2>📝 メモ</h2><button data-act="memo-save">保存</button></div>' +
      '<div style="font-weight:700;font-size:14px;margin-bottom:8px">' + esc(a.title) + '</div>' +
      '<div class="group"><textarea class="textin" id="memo-ta" placeholder="感想やメモを書く">' + esc(memoOf(a)) + '</textarea></div>');
    setTimeout(function () { var t = document.getElementById('memo-ta'); if (t) t.focus(); }, 320);
  }

  function openFilter() {
    openSheet('filter', filterHTML());
  }
  function filterHTML() {
    return '<div class="sheet-head"><span></span><h2>フィルタ</h2><button data-act="close-sheet">完了</button></div>' +
      '<div class="gtitle">期間</div><div class="group">' + RANGES.map(function (r) {
        return '<button class="opt' + (ui.range === r.id ? ' on' : '') + '" data-act="set-range" data-range="' + r.id + '">' + r.title + '</button>';
      }).join('') + '</div>' +
      '<div class="gtitle">並び順</div><div class="group">' +
      '<button class="opt' + (prefs.sort === 'new' ? ' on' : '') + '" data-act="set-sort" data-sort="new">新しい順</button>' +
      '<button class="opt' + (prefs.sort === 'old' ? ' on' : '') + '" data-act="set-sort" data-sort="old">古い順</button></div>' +
      '<div class="gtitle">紙面</div><div class="group">' + PAPERS.map(function (p) {
        return '<button class="opt' + (prefs.paper === p.id ? ' on' : '') + '" data-act="set-paper" data-paper="' + esc(p.id) + '">' + p.title + '</button>';
      }).join('') + '</div>' +
      '<div class="group">' +
      (hasFilters() ? '<button class="link" data-act="clear-filters">フィルタを解除</button>' : '') +
      '<button class="link" data-act="mark-scope">表示中の未読（' + unreadQueue().length + '件）をすべて既読にする</button></div>';
  }

  function settingsHTML() {
    var saved = byRecent('saved').length, read = byRecent('read').length;
    return '<div class="sheet-head"><span></span><h2>設定</h2><button data-act="close-sheet">完了</button></div>' +
      '<div class="gtitle">スプレッドシート連携</div><div class="group">' +
      '<div class="kv"><span>状態</span><span>' + esc(syncLabel()) + '</span></div>' +
      '<div class="kv"><span>記事数</span><span>' + articles.length + '件' + (usingRemote ? '' : '（同梱データ）') + '</span></div>' +
      (prefs.api
        ? '<button class="link" data-act="sync-now">' + (sync.pulling ? '同期中…' : '今すぐ同期（記事も再取得）') + '</button>' +
          '<button class="link red" data-act="disconnect">連携を解除</button>'
        : '<div><input class="textin" id="api-in" type="url" inputmode="url" autocapitalize="off" autocorrect="off" placeholder="https://script.google.com/macros/s/…/exec"></div>' +
          '<button class="link" data-act="connect">接続する</button>') +
      '</div><p class="note">' + (prefs.api
        ? '起動時と、アプリに戻ったときに自動で同期します。未読・既読・保存・メモは別ファイル「赤旗キャッチアップ_アプリ状態」に保存され、iPhone・iPad・PCで共有されます。メモと保存の印は、記事リストの「メモ」「保存」列にも書き写します。'
        : '赤旗_記事リストの「拡張機能 → Apps Script」で公開したウェブアプリのURLを貼り付けると、記事の自動取得と、未読・保存・メモの全端末同期が有効になります。') + '</p>' +
      '<div class="gtitle">読み込む期間</div><div class="group">' + DAYS_OPTIONS.map(function (d) {
        return '<button class="opt' + ((prefs.days || 30) === d ? ' on' : '') + '" data-act="set-days" data-days="' + d + '">直近' + d + '日分</button>';
      }).join('') + '</div>' +
      '<p class="note">記事は2万件以上あるので、ふだんは直近の分だけ読み込みます。それより前の記事は「アーカイブ → すべての記事」の検索で探せます。保存した記事は期間を過ぎても残ります。</p>' +
      '<div class="gtitle">表示</div><div class="group">' +
      '<button class="opt' + (prefs.mode === 'cards' ? ' on' : '') + '" data-act="set-mode" data-mode="cards">カードモード</button>' +
      '<button class="opt' + (prefs.mode === 'timeline' ? ' on' : '') + '" data-act="set-mode" data-mode="timeline">タイムラインモード</button></div>' +
      '<div class="gtitle">一括整理</div><div class="group">' +
      '<label><span><input class="num" id="old-days" type="number" min="1" max="365" value="7"> 日より前の記事</span></label>' +
      '<button class="link" data-act="mark-old">古い未読をまとめて既読にする</button></div>' +
      '<p class="note">1日に60件ほど記事があるので、最初に古い記事を既読にしておくと、最新の記事だけをテンポよくキャッチアップできます。</p>' +
      '<div class="gtitle">統計</div><div class="group">' +
      '<div class="kv"><span>未読</span><span>' + totalUnread() + '件</span></div>' +
      '<div class="kv"><span>保存済み</span><span>' + saved + '件</span></div>' +
      '<div class="kv"><span>既読</span><span>' + read + '件</span></div></div>' +
      '<div class="gtitle">データの持ち出し</div><div class="group">' +
      '<button class="link" data-act="export">未読・保存・メモを書き出す（JSON）</button>' +
      '<label class="link" style="color:var(--accent)">書き出したファイルから読み込む<input type="file" id="import" accept="application/json,.json" hidden></label></div>' +
      '<div class="group"><button class="link red" data-act="reset">未読・保存・メモをすべてリセット</button></div>' +
      '<p class="note">ホーム画面に追加するには、Safariの共有ボタン（□↑）→「ホーム画面に追加」。</p>';
  }
  function renderSheetIfSettings() {
    if (sheetKind === 'settings') {
      var top = $sheet.scrollTop;
      $sheet.innerHTML = '<div class="grabber"></div>' + settingsHTML();
      $sheet.scrollTop = top;
    }
  }

  // ---------- トースト ----------
  var toastTimer = null;
  function toast(text) {
    var t = document.getElementById('toast');
    t.textContent = text;
    t.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('on'); }, 2600);
  }

  // ---------- 操作 ----------
  function articleFrom(el) {
    var host = el.closest('[data-url]');
    if (host) return findArticle(host.getAttribute('data-url'));
    return sheetArticle;
  }
  function openLink(a) {
    if (!a || !/^https?:\/\//i.test(a.url)) { toast('この記事には電子版のリンクがありません'); return; }
    window.open(a.url, '_blank', 'noopener');
  }
  function leaveThen(el, fn) {
    var post = el.closest('.post');
    if (post) { post.classList.add('leaving'); setTimeout(fn, 200); } else fn();
  }

  document.addEventListener('click', function (e) {
    var el = e.target.closest('[data-act]');
    if (!el) return;
    var act = el.getAttribute('data-act');
    if (el.tagName === 'INPUT' || el.tagName === 'LABEL') return; // change で処理
    var a;
    switch (act) {
      case 'tab':
        ui.tab = el.getAttribute('data-tab');
        render();
        var sc = $view.querySelector('.scroll'); if (sc) sc.scrollTop = 0;
        break;
      case 'mode':
        prefs.mode = el.getAttribute('data-mode'); savePrefs(); render(); break;
      case 'settings':
        openSheet('settings', settingsHTML()); break;
      case 'filter':
        openFilter(); break;
      case 'close-sheet':
        closeSheet(); break;
      case 'ch':
        ui.ch = el.getAttribute('data-ch'); ui.tlLimit = PAGE; ui.expanded = null;
        renderView();
        var sc2 = $view.querySelector('.scroll'); if (sc2) sc2.scrollTop = 0;
        var pill = $view.querySelector('.pill.on'); if (pill && pill.scrollIntoView) pill.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
        break;
      case 'tag':
        e.stopPropagation();
        var tag = el.getAttribute('data-tag');
        if (sheetKind === 'detail' && ui.tab === 'archive') { ui.archTag = tag; ui.archScope = 'all'; closeSheet(); renderView(); }
        else { ui.tag = tag; ui.tab = 'catchup'; ui.tlLimit = PAGE; closeSheet(); render(); toast('#' + tag + ' で絞り込みました'); }
        break;
      case 'clear-tag': ui.tag = null; render(); break;
      case 'clear-range': ui.range = 'all'; render(); break;
      case 'clear-paper': prefs.paper = 'all'; savePrefs(); render(); break;
      case 'set-paper': prefs.paper = el.getAttribute('data-paper'); savePrefs(); ui.tlLimit = PAGE; $sheet.innerHTML = '<div class="grabber"></div>' + filterHTML(); render(); break;
      case 'set-days':
        prefs.days = parseInt(el.getAttribute('data-days'), 10) || 30; savePrefs(); renderSheetIfSettings();
        if (prefs.api) { sync.warned = false; toast('直近' + prefs.days + '日分を読み込んでいます…'); pull(true).then(function (ok) { if (ok) toast('記事 ' + articles.length + '件を読み込みました'); }); }
        break;
      case 'card-detail': var tcd = topCard(); if (tcd) openDetail(findArticle(tcd.getAttribute('data-url'))); break;
      case 'detail-post': openDetail(articleFrom(el)); break;
      case 'load-body': loadBody(sheetArticle); break;
      case 'remote-search': remoteSearch(); break;
      case 'row-save':
        e.stopPropagation();
        a = articleFrom(el);
        if (!a) break;
        if (statusOf(a) === 'saved') { setStatus([a], 'read'); toast('保存をやめました（既読にしました）'); }
        else { setStatus([a], 'saved'); toast('🔖 保存しました'); }
        if (ui.tab === 'saved') renderSavedList(); else renderArchiveList();
        renderTabs();
        break;
      case 'listen': startPlayer(); break;
      case 'listen-from': var lf = sheetArticle; closeSheet(); startPlayer(lf); break;
      case 'pl-toggle': togglePause(); break;
      case 'pl-skip': skipWith('read'); break;
      case 'pl-save': skipWith('saved'); break;
      case 'pl-stop': stopPlayer(); break;
      case 'pl-rate': cycleRate(); break;
      case 'pl-detail': if (player.a) openDetail(player.a); break;
      case 'clear-filters': clearFilters(); closeSheet(); render(); break;
      case 'a2hs-x': prefs.a2hsDismissed = true; savePrefs(); renderView(); break;
      case 'goto-saved': ui.tab = 'saved'; render(); break;
      case 'undo': undo(); ui.enterAnim = true; render(); break;
      case 'redo': redo(); ui.enterAnim = true; render(); break;
      case 'card-read': commit('read'); break;
      case 'card-save': commit('saved'); break;
      case 'card-open': var tc = topCard(); if (tc) openLink(byUrl[tc.getAttribute('data-url')]); break;
      case 'read':
      case 'save':
        a = articleFrom(el);
        leaveThen(el, function () { setStatus([a], act === 'read' ? 'read' : 'saved'); renderView(); renderTabs(); });
        break;
      case 'open': openLink(articleFrom(el)); break;
      case 'share':
        a = sheetArticle;
        if (a && navigator.share) navigator.share({ title: a.title, url: a.url }).catch(function () {});
        break;
      case 'memo': openMemo(articleFrom(el)); break;
      case 'memo-save':
        var ta = document.getElementById('memo-ta');
        if (sheetArticle && ta) { setMemo(sheetArticle, ta.value.trim()); toast('メモを保存しました'); }
        closeSheet(); renderView();
        break;
      case 'toggle-sum':
        var sum = el.nextElementSibling;
        var open = sum.hasAttribute('hidden');
        if (open) sum.removeAttribute('hidden'); else sum.setAttribute('hidden', '');
        el.textContent = open ? '▴ 要約を閉じる' : '▾ 要約を読む';
        break;
      case 'detail': openDetail(findArticle(el.getAttribute('data-url'))); break;
      case 'set-status':
        if (!sheetArticle) break;
        setStatus([sheetArticle], el.getAttribute('data-s'));
        var bs = $sheet.querySelectorAll('[data-act="set-status"]');
        for (var i = 0; i < bs.length; i++) bs[i].classList.toggle('on', bs[i] === el);
        renderView(); renderTabs();
        break;
      case 'more-tl': ui.tlLimit += PAGE; keepScroll(renderCatchUp); break;
      case 'more-saved': ui.savedLimit += PAGE; renderSavedList(); break;
      case 'more-arch': ui.archLimit += PAGE; renderArchiveList(); break;
      case 'arch-scope': ui.archScope = el.getAttribute('data-scope'); ui.archLimit = PAGE; renderArchive(); break;
      case 'arch-clear-tag': ui.archTag = null; renderArchive(); break;
      case 'set-range': ui.range = el.getAttribute('data-range'); ui.tlLimit = PAGE; $sheet.innerHTML = '<div class="grabber"></div>' + filterHTML(); render(); break;
      case 'set-sort': prefs.sort = el.getAttribute('data-sort'); savePrefs(); $sheet.innerHTML = '<div class="grabber"></div>' + filterHTML(); render(); break;
      case 'set-mode': prefs.mode = el.getAttribute('data-mode'); savePrefs(); renderSheetIfSettings(); render(); break;
      case 'mark-scope':
        var q = unreadQueue();
        if (q.length && confirm('表示中の未読 ' + q.length + '件をすべて既読にしますか？\n（「元に戻す」で取り消せます）')) {
          setStatus(q, 'read'); toast(q.length + '件を既読にしました'); closeSheet(); render();
        }
        break;
      case 'mark-old':
        var days = parseInt((document.getElementById('old-days') || {}).value, 10) || 7;
        var cut = daysAgo(days);
        var olds = articles.filter(function (x) { return x.date < cut && statusOf(x) === 'unread'; });
        if (!olds.length) { toast('対象の未読記事はありません'); break; }
        if (confirm(days + '日より前の未読 ' + olds.length + '件をすべて既読にしますか？\n（「元に戻す」で取り消せます）')) {
          setStatus(olds, 'read'); toast(olds.length + '件を既読にしました'); renderSheetIfSettings(); render();
        }
        break;
      case 'connect':
        var inp = document.getElementById('api-in') || document.getElementById('api-onb');
        connect(inp ? inp.value : '');
        break;
      case 'sync-now':
        sync.warned = false; pull(true).then(function (ok) { if (ok) toast('同期しました'); }); break;
      case 'disconnect':
        if (confirm('スプレッドシート連携を解除しますか？\n（スプレッドシート側のデータは消えません）')) {
          prefs.api = ''; savePrefs(); pending = {}; store('ak.pending', pending); sync.error = null;
          toast('連携を解除しました'); renderSheetIfSettings();
        }
        break;
      case 'open-settings': openSheet('settings', settingsHTML()); break;
      case 'hint-x': prefs.syncHintDismissed = true; savePrefs(); renderView(); break;
      case 'export':
        var blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), states: states }, null, 1)], { type: 'application/json' });
        var link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = 'akahata-backup-' + daysAgo(0) + '.json';
        document.body.appendChild(link); link.click(); link.remove();
        setTimeout(function () { URL.revokeObjectURL(link.href); }, 5000);
        break;
      case 'reset':
        if (confirm('未読・保存・メモをすべて消去しますか？\nこの操作は取り消せません。')) {
          states = {}; undoStack = []; redoStack = []; fresh = {}; pending = {}; store('ak.states', states); store('ak.pending', pending);
          if (prefs.api) apiPost({ action: 'reset' }).catch(syncFailed);
          toast('すべての状態をリセットしました'); renderSheetIfSettings(); render();
        }
        break;
    }
  });

  document.addEventListener('change', function (e) {
    var t = e.target;
    if (t.id === 'import' && t.files && t.files[0]) {
      var reader = new FileReader();
      reader.onload = function () {
        try {
          var data = JSON.parse(reader.result);
          var s = data.states || data;
          if (!s || typeof s !== 'object') throw new Error();
          states = s; store('ak.states', states);
          Object.keys(states).forEach(function (u) { states[u].t = Date.now(); markDirty(u); });
          toast('読み込みました'); renderSheetIfSettings(); render();
        } catch (err) { toast('ファイルを読み込めませんでした'); }
      };
      reader.readAsText(t.files[0]);
    }
  });

  var inputTimer = null;
  document.addEventListener('input', function (e) {
    var t = e.target;
    if (t.id === 'q-saved') { ui.savedQ = t.value; ui.savedLimit = PAGE; clearTimeout(inputTimer); inputTimer = setTimeout(renderSavedList, 120); }
    else if (t.id === 'q-arch') { ui.archQ = t.value; ui.archLimit = PAGE; remote.error = null; clearTimeout(inputTimer); inputTimer = setTimeout(renderArchiveList, 120); }
    else if (t.id === 'detail-memo' && sheetArticle) { setMemo(sheetArticle, t.value); }
  });


  // ---------- 初回接続画面 ----------
  function renderOnboarding() {
    $top.innerHTML = '<span></span><h1>はじめに</h1><span></span>';
    $view.innerHTML = '<div class="scroll"><div class="onb">' +
      '<div class="e">🔗</div><h2>スプレッドシートと接続</h2>' +
      '<p>「赤旗_記事リスト」のスプレッドシートで公開した Apps Script の<b>ウェブアプリURL</b>を貼り付けてください。</p>' +
      '<div class="group"><div><input class="textin" id="api-onb" type="url" inputmode="url" autocapitalize="off" autocorrect="off" placeholder="https://script.google.com/macros/s/…/exec" value="' + esc(prefs.api) + '"></div></div>' +
      '<button class="btn primary block" data-act="connect">' + (sync.pulling ? '接続中…' : '接続する') + '</button>' +
      (sync.error ? '<p class="note" style="color:#ff3b30">' + esc(sync.error) + '</p>' : '') +
      '<p class="note">URLの発行方法：スプレッドシートの「拡張機能 → Apps Script」に akahata/gas/Code.gs を貼り付け →「デプロイ → 新しいデプロイ → ウェブアプリ（アクセス：全員）」。</p>' +
      '</div></div>';
  }

  // ---------- 起動 ----------
  function consumeApiParam() {
    var m = /[?&]api=([^&#]+)/.exec(location.search);
    if (!m) return;
    var url = decodeURIComponent(m[1]);
    if (isApiUrl(url)) { prefs.api = url; savePrefs(); }
    if (history.replaceState) history.replaceState(null, '', location.pathname);
  }

  function start() {
    consumeApiParam();
    loadRemoteCache()
      .then(function (list) {
        if (list && list.length) { usingRemote = true; return list; }
        return loadBundled();
      })
      .then(function (list) {
        setArticles(list);
        if (articles.length) render();
        else if (prefs.api) $view.querySelector('.loading p').textContent = 'スプレッドシートから記事を読み込んでいます…';
        else renderOnboarding();
        if (prefs.api) pull(true);
      });

    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible') {
        if (prefs.api && Date.now() - sync.last > 30000) pull(false);
      } else {
        beaconPush();
      }
    });
    window.addEventListener('online', function () { sync.warned = false; if (prefs.api) { pull(false); } });

    if ('serviceWorker' in navigator && location.protocol === 'https:') {
      navigator.serviceWorker.register('sw.js').catch(function () {});
    }
  }
  start();
})();
