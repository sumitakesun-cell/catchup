/* 記事キャッチアップ PWA
 * データ: wired_tmp_v3_p1（公開日・タイトル・テーマ・タグ・要旨・要約・URL・メモ）
 * 状態（未読/既読/保存・メモ）は記事URLをキーに localStorage へ保存
 */
(function () {
  'use strict';

  // ---------- 定数 ----------
  var DEFAULT_SHEET_CSV = 'https://docs.google.com/spreadsheets/d/1qvfv1lmEd3fOzrDtumNNDnzWgAoX_UJqKnhvebKdnI0/export?format=csv&gid=1330171518';
  var CHANNELS = [
    { id: 'all', title: 'すべて', emoji: '📰', color: '#613cc7' },
    { id: 'business', title: 'Business', emoji: '💼', color: '#0a84ff' },
    { id: 'security', title: 'Security', emoji: '🔐', color: '#ff453a' },
    { id: 'science', title: 'Science', emoji: '🔬', color: '#af52de' },
    { id: 'culture', title: 'Culture', emoji: '🎭', color: '#ff9500' },
    { id: 'gear', title: 'Gear', emoji: '📱', color: '#8e8e93' },
    { id: 'health', title: 'Health', emoji: '🩺', color: '#30b158' },
    { id: 'mobility', title: 'Mobility', emoji: '🚗', color: '#32ade6' },
    { id: 'other', title: 'その他', emoji: '✨', color: '#5e5ce6' }
  ];
  var CH = {};
  CHANNELS.forEach(function (c) { CH[c.id] = c; });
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

  var prefs = Object.assign({ mode: 'cards', sort: 'new', hidePR: false, source: '', a2hsDismissed: false }, load('cu.prefs', {}));
  var states = load('cu.states', {}); // url -> { s: 'read'|'saved'|'unread', m: memo, t: time }
  var fresh = {}; // 新着URL
  var undoStack = [];
  var articles = [];
  var byUrl = {};
  var usingRemote = false;
  var lastUpdated = load('cu.updated', null);

  var ui = {
    tab: 'catchup', ch: 'all', range: 'all', tag: null,
    expanded: null, tlLimit: PAGE, enterAnim: false,
    savedQ: '', savedLimit: PAGE,
    archScope: 'read', archQ: '', archTag: null, archLimit: PAGE,
    busy: false, refreshing: false
  };

  function savePrefs() { store('cu.prefs', prefs); }
  var saveTimer = null;
  function saveStates() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () { store('cu.states', states); }, 300);
  }
  window.addEventListener('pagehide', function () { clearTimeout(saveTimer); store('cu.states', states); });
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') { clearTimeout(saveTimer); store('cu.states', states); }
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
    if (Array.isArray(v)) return v.map(String);
    return String(v || '').split(/[、，,]/);
  }
  function channelOf(theme) {
    var t = String(theme || '').trim().toLowerCase();
    return CH[t] && t !== 'all' ? t : 'other';
  }

  function makeArticle(o) {
    var url = String(o.url || '').trim();
    var title = String(o.title || '').trim();
    if (!url || !title) return null;
    var seen = {};
    var tags = splitTags(o.tags).map(function (t) { return t.trim(); })
      .filter(function (t) { if (!t || seen[t]) return false; seen[t] = 1; return true; });
    var a = {
      date: normDate(o.published_at), title: title, theme: String(o.theme || '').trim(), tags: tags,
      gist: String(o.gist || '').trim(), summary: String(o.summary || '').trim(), url: url, memo: String(o.memo || '').trim()
    };
    a.ch = channelOf(a.theme);
    a.pr = /PR/i.test(a.memo);
    a.q = [a.title, a.gist, a.summary, a.theme, a.memo].concat(tags).join(' ').toLowerCase();
    return a;
  }
  function rawOf(a) {
    return { published_at: a.date, title: a.title, theme: a.theme, tags: a.tags, gist: a.gist, summary: a.summary, url: a.url, memo: a.memo };
  }

  function setArticles(list) {
    var seen = {};
    list = list.filter(function (a) { if (!a || seen[a.url]) return false; seen[a.url] = 1; return true; });
    articles = list.map(function (a, i) { return [a, i]; })
      .sort(function (x, y) { return x[0].date === y[0].date ? x[1] - y[1] : (x[0].date < y[0].date ? 1 : -1); })
      .map(function (p) { return p[0]; });
    byUrl = {};
    articles.forEach(function (a) { byUrl[a.url] = a; });
  }

  // ---------- 読み込み（CSV / JSON） ----------
  var COLS = {
    date: ['公開日', 'published_at', 'date'], title: ['タイトル', 'title'], theme: ['テーマ', 'theme'],
    tags: ['タグ', 'tags'], gist: ['要旨', 'gist'], summary: ['要約', 'summary'], url: ['url', 'link'], memo: ['メモ', 'memo']
  };
  var FALLBACK = { date: 0, title: 1, theme: 2, tags: 3, gist: 4, summary: 5, url: 6, memo: 7 };

  function parseCSV(text) {
    if (text.charCodeAt(0) === 0xFEFF) text = text.slice(1);
    var rows = [], row = [], field = '', q = false;
    for (var i = 0; i < text.length; i++) {
      var c = text[i];
      if (q) {
        if (c === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else q = false; }
        else field += c;
      } else if (c === '"') q = true;
      else if (c === ',') { row.push(field); field = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && text[i + 1] === '\n') i++;
        row.push(field); rows.push(row); row = []; field = '';
      } else field += c;
    }
    if (field || row.length) { row.push(field); rows.push(row); }
    return rows;
  }

  function fromRows(rows) {
    if (!rows.length) return [];
    var head = rows[0].map(function (h) { return String(h).trim().toLowerCase(); });
    var hasHead = head.indexOf('url') >= 0 || head.indexOf('タイトル') >= 0 || head.indexOf('title') >= 0;
    var idx = {};
    Object.keys(COLS).forEach(function (k) {
      idx[k] = FALLBACK[k];
      if (hasHead) {
        for (var j = 0; j < COLS[k].length; j++) {
          var p = head.indexOf(COLS[k][j].toLowerCase());
          if (p >= 0) { idx[k] = p; break; }
        }
      }
    });
    return (hasHead ? rows.slice(1) : rows).map(function (r) {
      function col(k) { var v = r[idx[k]]; return v == null ? '' : String(v); }
      return makeArticle({
        published_at: col('date'), title: col('title'), theme: col('theme'), tags: col('tags'),
        gist: col('gist'), summary: col('summary'), url: col('url'), memo: col('memo')
      });
    }).filter(Boolean);
  }

  function fromObj(d) {
    function pick(keys) {
      for (var i = 0; i < keys.length; i++) {
        if (d[keys[i]] != null) return d[keys[i]];
        for (var k in d) if (k.toLowerCase() === keys[i].toLowerCase()) return d[k];
      }
      return '';
    }
    return makeArticle({
      published_at: pick(COLS.date), title: pick(COLS.title), theme: pick(COLS.theme), tags: pick(COLS.tags),
      gist: pick(COLS.gist), summary: pick(COLS.summary), url: pick(['URL'].concat(COLS.url)), memo: pick(COLS.memo)
    });
  }

  function fromJSON(obj) {
    if (Array.isArray(obj)) {
      if (!obj.length) return [];
      if (Array.isArray(obj[0])) return fromRows(obj);
      return obj.map(fromObj).filter(Boolean);
    }
    if (obj && typeof obj === 'object') {
      var keys = ['articles', 'values', 'data', 'items', 'rows'];
      for (var i = 0; i < keys.length; i++) if (obj[keys[i]]) return fromJSON(obj[keys[i]]);
    }
    throw new Error('データ形式を読み取れませんでした（CSV または JSON に対応）');
  }

  function parseAny(text) {
    var t = text.trim();
    if (t[0] === '{' || t[0] === '[') return fromJSON(JSON.parse(t));
    if (t[0] === '<') throw new Error('CSV/JSONではなくWebページが返されました。スプレッドシートの共有設定（リンクを知っている全員が閲覧可、またはウェブに公開）を確認してください。');
    return fromRows(parseCSV(text));
  }

  function loadBundled() {
    return fetch('articles.json').then(function (r) {
      if (!r.ok) throw new Error('articles.json を読み込めませんでした');
      return r.json();
    }).then(function (list) { return list.map(makeArticle).filter(Boolean); });
  }

  function loadRemoteCache() {
    if (!load('cu.remote', false) || !window.caches) return Promise.resolve(null);
    return caches.open('catchup-data')
      .then(function (c) { return c.match('remote-articles.json'); })
      .then(function (r) { return r ? r.json() : null; })
      .then(function (list) { return list ? list.map(makeArticle).filter(Boolean) : null; })
      .catch(function () { return null; });
  }

  function saveRemoteCache(list) {
    store('cu.remote', true);
    if (!window.caches) return Promise.resolve();
    return caches.open('catchup-data').then(function (c) {
      return c.put('remote-articles.json', new Response(JSON.stringify(list.map(rawOf)), { headers: { 'Content-Type': 'application/json' } }));
    }).catch(function () {});
  }

  function refresh() {
    var url = (prefs.source || '').trim();
    if (!/^https?:\/\//i.test(url)) { toast('設定でデータソースのURLを入力してください'); return Promise.resolve(); }
    if (ui.refreshing) return Promise.resolve();
    ui.refreshing = true; renderSheetIfSettings();
    return fetch(url, { cache: 'no-store' })
      .then(function (r) { if (!r.ok) throw new Error('取得に失敗しました（HTTP ' + r.status + '）'); return r.text(); })
      .then(function (text) {
        var list = parseAny(text);
        if (!list.length) throw new Error('記事が0件でした。列名（公開日・タイトル・テーマ・タグ・要旨・要約・URL・メモ）を確認してください。');
        var n = 0;
        list.forEach(function (a) { if (!byUrl[a.url]) { fresh[a.url] = 1; n++; } });
        setArticles(list);
        usingRemote = true;
        lastUpdated = Date.now(); store('cu.updated', lastUpdated);
        toast(n ? '新着 ' + n + '件を取り込みました' : '最新の状態です（' + list.length + '件）');
        return saveRemoteCache(list);
      })
      .catch(function (e) {
        toast(e && e.message && e.message !== 'Failed to fetch' && e.message !== 'Load failed'
          ? e.message : '取得できませんでした。URLと共有設定（CORS）を確認してください。');
      })
      .then(function () { ui.refreshing = false; render(); renderSheetIfSettings(); });
  }

  // ---------- 状態 ----------
  function statusOf(a) { var s = states[a.url]; return (s && s.s) || 'unread'; }
  function memoOf(a) { var s = states[a.url]; return (s && s.m) || ''; }

  function setStatus(list, s) {
    var batch = [];
    list.forEach(function (a) {
      var prev = states[a.url];
      if (((prev && prev.s) || 'unread') === s) return;
      batch.push({ url: a.url, prev: prev ? Object.assign({}, prev) : null });
      var next = Object.assign({ m: '' }, prev || {});
      next.s = s; next.t = Date.now();
      states[a.url] = next;
      delete fresh[a.url];
    });
    if (!batch.length) return 0;
    undoStack.push(batch);
    if (undoStack.length > 50) undoStack.shift();
    saveStates();
    return batch.length;
  }
  function setMemo(a, text) {
    var cur = states[a.url] || { s: 'unread', t: Date.now() };
    states[a.url] = Object.assign({}, cur, { m: text });
    saveStates();
  }
  function undo() {
    var batch = undoStack.pop();
    if (!batch) return;
    batch.forEach(function (e) {
      var memo = memoOf({ url: e.url });
      if (e.prev) states[e.url] = Object.assign({}, e.prev, { m: memo || e.prev.m || '' });
      else if (memo) states[e.url] = { s: 'unread', m: memo, t: Date.now() };
      else delete states[e.url];
    });
    saveStates();
    toast(batch.length === 1 ? '元に戻しました' : batch.length + '件を元に戻しました');
  }

  // ---------- フィルタ ----------
  function rangeCutoff() {
    var r = RANGES.filter(function (x) { return x.id === ui.range; })[0];
    return r && r.days ? daysAgo(r.days - 1) : null;
  }
  function passesBase(a, cutoff) {
    if (prefs.hidePR && a.pr) return false;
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
    return articles.filter(function (a) { return statusOf(a) === s; })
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
  function metaHTML(a, withDate) {
    var c = CH[a.ch];
    return '<div class="meta"><span class="theme"># ' + esc(a.theme || c.title) + '</span>' +
      (fresh[a.url] ? '<span class="lbl new">NEW</span>' : '') +
      (a.memo ? '<span class="lbl">' + esc(a.memo) + '</span>' : '') +
      (withDate === false ? '' : '<span class="date">' + esc(dShort(a.date)) + '</span>') + '</div>';
  }
  function gistHTML(a) {
    return a.gist ? '<div class="gist"><div><b>TL;DR</b><p>' + esc(a.gist) + '</p></div></div>' : '';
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
  }

  function renderTabs() {
    var btns = document.querySelectorAll('#tabbar button');
    for (var i = 0; i < btns.length; i++) btns[i].classList.toggle('on', btns[i].getAttribute('data-tab') === ui.tab);
    var u = totalUnread();
    document.getElementById('b-catchup').textContent = u ? (u > 999 ? '999+' : u) : '';
    var s = byRecent('saved').length;
    document.getElementById('b-saved').textContent = s || '';
  }

  function renderTop() {
    if (ui.tab === 'catchup') {
      var filtered = hasFilters() || prefs.hidePR;
      $top.innerHTML =
        '<button class="icon-btn" data-act="settings" aria-label="設定">' + ICON.gear + '</button>' +
        '<div class="seg">' +
        '<button data-act="mode" data-mode="cards" class="' + (prefs.mode === 'cards' ? 'on' : '') + '">カード</button>' +
        '<button data-act="mode" data-mode="timeline" class="' + (prefs.mode === 'timeline' ? 'on' : '') + '">タイムライン</button>' +
        '</div>' +
        '<button class="icon-btn' + (filtered ? ' on' : '') + '" data-act="filter" aria-label="フィルタ">' + (filtered ? ICON.filterOn : ICON.filter) + '</button>';
    } else {
      $top.innerHTML = '<span></span><h1>' + (ui.tab === 'saved' ? '保存済み' : 'アーカイブ') +
        '</h1><button class="icon-btn" data-act="settings" aria-label="設定">' + ICON.gear + '</button>';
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
    if (prefs.hidePR) chips += '<button class="chip" data-act="clear-pr">PR非表示</button>';
    return '<section class="cu-head">' +
      '<div class="progress-row"><span>未読 <b>' + unread + '</b><span class="sub">件 / 全' + total + '件</span></span>' +
      '<span class="pct">' + pct + '% 消化</span></div>' +
      '<div class="bar"><i style="width:' + pct + '%;background:' + color + '"></i></div>' +
      '<div class="pills">' + CHANNELS.map(function (c) {
        var n = counts[c.id];
        return '<button class="pill' + (ui.ch === c.id ? ' on' : '') + '" style="' + cvars(c.color) + '" data-act="ch" data-ch="' + c.id + '"># ' + c.title +
          (n ? '<span class="n">' + (n > 999 ? '999+' : n) + '</span>' : '') + '</button>';
      }).join('') + '</div>' +
      (chips ? '<div class="chips">' + chips + '</div>' : '') +
      '</section>' + a2hsHTML();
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
      '<div class="actions">' +
      '<button class="act" data-act="undo"' + (undoStack.length ? '' : ' disabled') + ' style="' + cvars('#8e8e93') + '"><span class="c">↩︎</span>元に戻す</button>' +
      '<button class="act big" data-act="card-read" style="' + cvars('#8e8e93') + '"><span class="c">✕</span>既読スキップ</button>' +
      '<button class="act" data-act="card-open" style="' + cvars('#0a84ff') + '"><span class="c">🔗</span>元記事</button>' +
      '<button class="act big" data-act="card-save" style="' + cvars('#30b158') + '"><span class="c">🔖</span>あとで読む</button>' +
      '</div></div>';
  }

  function cardHTML(a, i) {
    var exp = ui.expanded === a.url;
    return '<article class="card' + (i === 0 ? ' top' : '') + (i === 0 && ui.enterAnim ? ' enter' : '') + (exp ? ' expanded' : '') +
      '" style="' + cvars(CH[a.ch].color) + ';--i:' + i + '" data-url="' + esc(a.url) + '">' +
      (i === 0 ? '<div class="stamp save">🔖 あとで読む</div><div class="stamp skip">既読 ✓</div>' : '') +
      metaHTML(a) +
      '<h2 class="title">' + esc(a.title) + '</h2>' +
      gistHTML(a) +
      (a.summary ? '<p class="summary">' + esc(a.summary) + '</p><div class="more">' + (exp ? '▴ タップで閉じる' : '▾ タップで要約をすべて表示') + '</div>' : '') +
      '<div class="spacer"></div>' +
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
    return '<div class="scroll">' + html + '</div>' +
      (undoStack.length ? '<button class="float-undo" data-act="undo">↩︎ 元に戻す</button>' : '');
  }

  function postHTML(a) {
    var c = CH[a.ch], m = memoOf(a);
    return '<div class="post" data-url="' + esc(a.url) + '" style="' + cvars(c.color) + '">' +
      '<div class="avatar">' + c.emoji + '</div><div class="pbody">' +
      '<div class="pmeta"><b>' + esc(a.theme || c.title) + '</b>' +
      (fresh[a.url] ? '<span class="lbl new">NEW</span>' : '') + (a.memo ? '<span class="lbl">' + esc(a.memo) + '</span>' : '') +
      '<span class="date">' + esc(dShort(a.date)) + '</span></div>' +
      '<div class="ptitle">' + esc(a.title) + '</div>' +
      (a.gist ? '<div class="pgist">' + esc(a.gist) + '</div>' : '') +
      (a.summary ? '<button class="linkbtn" data-act="toggle-sum">▾ 要約を読む</button><div class="psum" hidden>' + esc(a.summary) + '</div>' : '') +
      tagsHTML(a.tags, 4) +
      (m ? '<div class="memo">📝 ' + esc(m) + '</div>' : '') +
      '<div class="reacts">' +
      '<button data-act="read">👀 既読</button><button data-act="save">🔖 保存</button>' +
      '<button data-act="open">🔗 元記事</button><button data-act="memo"' + (m ? ' class="on"' : '') + '>📝 メモ</button>' +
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
      '<input class="search" id="q-arch" type="search" placeholder="🔍 タイトル・要旨・要約・タグ・メモ" value="' + esc(ui.archQ) + '">' +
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
    if (!items.length) {
      list.innerHTML = '<div class="empty"><p>' + (ui.archScope === 'read' && !ui.archQ && !ui.archTag ? '既読の記事はまだありません。' : '該当する記事が見つかりません。') + '</p></div>';
      return;
    }
    list.innerHTML = listHTML(items, ui.archLimit, 'more-arch', ui.archScope === 'all');
    observeMore();
  }

  function listHTML(items, limit, moreAct, showStatus) {
    var shown = items.slice(0, limit);
    var label = { unread: '○ 未読', read: '✓ 既読', saved: '🔖 保存' };
    return '<div class="count">' + items.length + '件</div>' + shown.map(function (a) {
      var m = memoOf(a);
      return '<button class="row" data-act="detail" data-url="' + esc(a.url) + '" style="' + cvars(CH[a.ch].color) + '">' +
        metaHTML(a) + '<div class="rt">' + esc(a.title) + '</div><div class="rg">' + esc(a.gist) + '</div>' +
        (m ? '<div class="memo">📝 ' + esc(m) + '</div>' : '') +
        (showStatus ? '<div class="rs">' + label[statusOf(a)] + '</div>' : '') + '</button>';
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
      '<h1>' + esc(a.title) + '</h1><div class="d">' + esc(dLong(a.date)) + '</div>' +
      gistHTML(a) +
      (a.summary ? '<div class="sum"><h3>要約</h3><p>' + esc(a.summary) + '</p></div>' : '') +
      tagsHTML(a.tags, 50) +
      '<div class="seg full">' + segs + '</div>' +
      '<div class="memo-box"><h3>📝 メモ</h3><textarea class="textin" id="detail-memo" placeholder="感想やメモを書く">' + esc(memoOf(a)) + '</textarea></div>' +
      '<div class="row2"><button class="btn primary" data-act="open">🔗 元記事を開く</button>' +
      (navigator.share ? '<button class="btn" data-act="share">共有</button>' : '') + '</div>' +
      '</div>');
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
      '<div class="group"><label>PR記事を隠す<input type="checkbox" class="switch" data-act="toggle-pr"' + (prefs.hidePR ? ' checked' : '') + '></label></div>' +
      '<div class="group">' +
      (hasFilters() ? '<button class="link" data-act="clear-filters">フィルタを解除</button>' : '') +
      '<button class="link" data-act="mark-scope">表示中の未読（' + unreadQueue().length + '件）をすべて既読にする</button></div>';
  }

  function settingsHTML() {
    var saved = byRecent('saved').length, read = byRecent('read').length;
    return '<div class="sheet-head"><span></span><h2>設定</h2><button data-act="close-sheet">完了</button></div>' +
      '<div class="gtitle">データソース</div><div class="group">' +
      '<div class="kv"><span>記事数</span><span>' + articles.length + '件</span></div>' +
      '<div class="kv"><span>データ</span><span>' + (usingRemote ? 'URLから取得' : 'アプリ同梱（2026-11-20時点）') + '</span></div>' +
      (lastUpdated && usingRemote ? '<div class="kv"><span>最終更新</span><span>' + new Date(lastUpdated).toLocaleString('ja-JP') + '</span></div>' : '') +
      '<div><input class="textin" id="src" type="url" inputmode="url" autocapitalize="off" autocorrect="off" placeholder="CSV / JSON の URL" value="' + esc(prefs.source) + '"></div>' +
      '<button class="link" data-act="src-default">元スプレッドシートのCSV書き出しURLを入力</button>' +
      '<button class="link" data-act="refresh">' + (ui.refreshing ? '読み込み中…' : '今すぐ再読み込み') + '</button>' +
      (usingRemote ? '<button class="link" data-act="use-bundled">同梱データに戻す</button>' : '') +
      '</div><p class="note">スプレッドシートを「リンクを知っている全員が閲覧可」にするか「ウェブに公開（CSV）」したURL、または Google Apps Script のWebアプリURL（JSON）を指定すると、最新の記事を取り込めます。未読・保存・メモは記事URLをキーに保存されるので消えません。</p>' +
      '<div class="gtitle">表示</div><div class="group">' +
      '<button class="opt' + (prefs.mode === 'cards' ? ' on' : '') + '" data-act="set-mode" data-mode="cards">カードモード</button>' +
      '<button class="opt' + (prefs.mode === 'timeline' ? ' on' : '') + '" data-act="set-mode" data-mode="timeline">タイムラインモード</button>' +
      '<label>PR記事を隠す<input type="checkbox" class="switch" data-act="toggle-pr"' + (prefs.hidePR ? ' checked' : '') + '></label></div>' +
      '<div class="gtitle">一括整理</div><div class="group">' +
      '<label><span><input class="num" id="old-days" type="number" min="1" max="365" value="7"> 日より前の記事</span></label>' +
      '<button class="link" data-act="mark-old">古い未読をまとめて既読にする</button></div>' +
      '<p class="note">バックナンバーが約3,000件あるので、最初に古い記事を既読にしておくと最新記事だけをテンポよくキャッチアップできます。</p>' +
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
    if (host) return byUrl[host.getAttribute('data-url')];
    return sheetArticle;
  }
  function openLink(a) {
    if (!a || !/^https?:\/\//i.test(a.url)) { toast('URLを開けませんでした'); return; }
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
      case 'clear-pr': prefs.hidePR = false; savePrefs(); render(); break;
      case 'clear-filters': clearFilters(); closeSheet(); render(); break;
      case 'a2hs-x': prefs.a2hsDismissed = true; savePrefs(); renderView(); break;
      case 'goto-saved': ui.tab = 'saved'; render(); break;
      case 'undo': undo(); ui.enterAnim = true; render(); break;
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
      case 'detail': openDetail(byUrl[el.getAttribute('data-url')]); break;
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
      case 'src-default':
        prefs.source = DEFAULT_SHEET_CSV; savePrefs(); renderSheetIfSettings(); break;
      case 'refresh':
        var src = document.getElementById('src'); if (src) { prefs.source = src.value.trim(); savePrefs(); }
        refresh(); break;
      case 'use-bundled':
        store('cu.remote', false);
        if (window.caches) caches.delete('catchup-data');
        loadBundled().then(function (list) { setArticles(list); usingRemote = false; toast('同梱データ（' + list.length + '件）に戻しました'); render(); renderSheetIfSettings(); });
        break;
      case 'export':
        var blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), states: states }, null, 1)], { type: 'application/json' });
        var link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = 'catchup-backup-' + daysAgo(0) + '.json';
        document.body.appendChild(link); link.click(); link.remove();
        setTimeout(function () { URL.revokeObjectURL(link.href); }, 5000);
        break;
      case 'reset':
        if (confirm('未読・保存・メモをすべて消去しますか？\nこの操作は取り消せません。')) {
          states = {}; undoStack = []; fresh = {}; store('cu.states', states);
          toast('すべての状態をリセットしました'); renderSheetIfSettings(); render();
        }
        break;
    }
  });

  document.addEventListener('change', function (e) {
    var t = e.target;
    if (t.getAttribute('data-act') === 'toggle-pr') {
      prefs.hidePR = t.checked; savePrefs(); render();
      if (sheetKind === 'filter') { $sheet.innerHTML = '<div class="grabber"></div>' + filterHTML(); }
    } else if (t.id === 'src') {
      prefs.source = t.value.trim(); savePrefs();
    } else if (t.id === 'import' && t.files && t.files[0]) {
      var reader = new FileReader();
      reader.onload = function () {
        try {
          var data = JSON.parse(reader.result);
          var s = data.states || data;
          if (!s || typeof s !== 'object') throw new Error();
          states = s; store('cu.states', states); toast('読み込みました'); renderSheetIfSettings(); render();
        } catch (err) { toast('ファイルを読み込めませんでした'); }
      };
      reader.readAsText(t.files[0]);
    }
  });

  var inputTimer = null;
  document.addEventListener('input', function (e) {
    var t = e.target;
    if (t.id === 'q-saved') { ui.savedQ = t.value; ui.savedLimit = PAGE; clearTimeout(inputTimer); inputTimer = setTimeout(renderSavedList, 120); }
    else if (t.id === 'q-arch') { ui.archQ = t.value; ui.archLimit = PAGE; clearTimeout(inputTimer); inputTimer = setTimeout(renderArchiveList, 120); }
    else if (t.id === 'detail-memo' && sheetArticle) { setMemo(sheetArticle, t.value); }
  });


  // ---------- 起動 ----------
  function start() {
    loadRemoteCache()
      .then(function (list) {
        if (list && list.length) { usingRemote = true; return list; }
        return loadBundled();
      })
      .then(function (list) { setArticles(list); render(); })
      .catch(function (e) {
        $view.innerHTML = '<div class="empty"><div class="e">⚠️</div><h3>記事を読み込めませんでした</h3><p>' + esc(e.message || e) +
          '<br><br>index.html をファイルとして直接開くと読み込めません。Webサーバー（Netlify や GitHub Pages など）に置いて https で開いてください。</p></div>';
      });

    if ('serviceWorker' in navigator && location.protocol === 'https:') {
      navigator.serviceWorker.register('sw.js').catch(function () {});
    }
  }
  start();
})();
