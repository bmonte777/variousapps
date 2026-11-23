/*
 * Notebook sync (own Gist, separate from Field Tools): keeps Notebook, Navios para Fotografar and the Recomp
 * log (plus the plan's shopping list) the same on
 * every device (Android app, Windows app, browser) through a private
 * GitHub Gist ("Notebook sync") on the owner's account.
 *
 * Each synced localStorage key is merged three ways: the version this
 * device last downloaded (base), this device's (local) and the Gist's
 * (remote). A side that did not change gives way to the side that did;
 * additions and deletions from both sides are combined; for list items
 * with an "id" (notes) the fields are merged, and for plain rows (ships)
 * an edit on both devices keeps both versions rather than losing one.
 *
 * Loaded by native.js on every tool page and by sync.html (settings).
 */
(function (root) {
  var KEYS = {
    'bruno-notebook-v2': 'notebook.html',
    'navios-para-fotografar:data': 'navios.html',
    'recomp-log-v1': 'recomp.html',
    'recomp7-shop': 'recomp-plan.html'
  };
  var META = 'notebook-sync:meta';
  var FILE = 'notebook-sync.json';
  var DESCRIPTION = 'Notebook sync';
  var API = 'https://api.github.com';

  // ---------------------------------------------------------------- merge
  function eq(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
  function isObj(x) { return x && typeof x === 'object' && !Array.isArray(x); }

  function merge3(b, l, r) {
    if (eq(l, r)) return l;
    if (eq(l, b)) return r;
    if (eq(r, b)) return l;
    if (Array.isArray(l) && Array.isArray(r)) return mergeArray(Array.isArray(b) ? b : [], l, r);
    if (isObj(l) && isObj(r)) return mergeObject(isObj(b) ? b : {}, l, r);
    if (typeof l === 'number' && typeof r === 'number') return Math.max(l, r);
    return l;                                    // both changed: this device's edit wins
  }

  function mergeObject(b, l, r) {
    var out = {}, keys = {};
    [b, l, r].forEach(function (o) { Object.keys(o).forEach(function (k) { keys[k] = 1; }); });
    Object.keys(keys).forEach(function (k) {
      var inB = k in b, inL = k in l, inR = k in r;
      if (inL && inR) { out[k] = merge3(inB ? b[k] : undefined, l[k], r[k]); return; }
      if (inL && !inR) { if (!inB || !eq(l[k], b[k])) out[k] = l[k]; return; }   // deleted remotely unless changed here
      if (inR && !inL) { if (!inB || !eq(r[k], b[k])) out[k] = r[k]; }
    });
    return out;
  }

  function keyOf(e) {
    return isObj(e) && (typeof e.id === 'string' || typeof e.id === 'number') ? 'id:' + e.id : 'v:' + JSON.stringify(e);
  }
  function index(arr) {
    var m = {};
    arr.forEach(function (e) { m[keyOf(e)] = e; });
    return m;
  }

  function mergeArray(b, l, r) {
    var B = index(b), L = index(l), R = index(r), out = [], placed = {};
    r.forEach(function (e) {
      var k = keyOf(e);
      if (!(k in L) && k in B) {                 // deleted on this device…
        if (eq(e, B[k])) return;                 // …and untouched remotely: drop
      }
      out.push(k in L ? merge3(k in B ? B[k] : undefined, L[k], e) : e);
      placed[k] = 1;
    });
    l.forEach(function (e, i) {
      var k = keyOf(e);
      if (placed[k]) return;
      if (k in B && !(k in R) && eq(e, B[k])) return;   // deleted remotely
      // added (or changed) here: place it after its predecessor in this device's order
      var at = 0;
      for (var j = i - 1; j >= 0; j--) {
        var pk = keyOf(l[j]), pos = -1;
        for (var x = 0; x < out.length; x++) if (keyOf(out[x]) === pk) { pos = x; break; }
        if (pos >= 0) { at = pos + 1; break; }
      }
      out.splice(at, 0, e);
      placed[k] = 1;
    });
    return out;
  }

  function mergeText(base, local, remote) {
    if (local === remote) return local;
    if (local === null || local === undefined) return remote;
    if (remote === null || remote === undefined) return local;
    var b, l, r;
    try { l = JSON.parse(local); r = JSON.parse(remote); } catch (e) { return local; }
    try { b = base ? JSON.parse(base) : undefined; } catch (e) { b = undefined; }
    return JSON.stringify(merge3(b === undefined ? (Array.isArray(l) ? [] : {}) : b, l, r));
  }

  // ----------------------------------------------------------------- state
  var store = null;
  try { store = root.localStorage; } catch (e) { store = null; }
  var rawSet = store ? Storage.prototype.setItem : null;

  function meta() {
    try { return JSON.parse(store.getItem(META)) || {}; } catch (e) { return {}; }
  }
  function saveMeta(m) { try { rawSet.call(store, META, JSON.stringify(m)); } catch (e) {} }

  function api(path, opts, token) {
    opts = opts || {};
    opts.cache = 'no-store';                   // always the Gist as it is now
    opts.headers = Object.assign({
      'Accept': 'application/vnd.github+json',
      'Authorization': 'Bearer ' + token,
      'X-GitHub-Api-Version': '2022-11-28'
    }, opts.headers || {});
    return fetch(API + path, opts).then(function (res) {
      if (res.status === 401) throw new Error('GitHub refused the token (check it has Gist access)');
      if (!res.ok) throw new Error('GitHub error ' + res.status);
      return res.status === 204 ? null : res.json();
    });
  }

  function readGist(gist, token) {
    var f = gist.files && gist.files[FILE];
    if (!f) return Promise.resolve({ version: 1, keys: {} });
    if (f.truncated && f.raw_url) {
      return fetch(f.raw_url, { cache: 'no-store', headers: { Authorization: 'Bearer ' + token } })
        .then(function (r) { return r.json(); });
    }
    try { return Promise.resolve(JSON.parse(f.content)); } catch (e) { return Promise.resolve({ version: 1, keys: {} }); }
  }

  /** Finds the Notebook sync Gist on the account, or creates it (private). */
  function findOrCreate(token) {
    function page(n) {
      return api('/gists?per_page=100&page=' + n, {}, token).then(function (list) {
        for (var i = 0; i < list.length; i++) {
          if (list[i].description === DESCRIPTION && list[i].files && list[i].files[FILE]) return list[i].id;
        }
        return list.length === 100 && n < 10 ? page(n + 1) : null;
      });
    }
    return page(1).then(function (id) {
      if (id) return { id: id, created: false };
      var body = { description: DESCRIPTION, public: false, files: {} };
      body.files[FILE] = { content: JSON.stringify({ version: 1, keys: {} }) };
      return api('/gists', { method: 'POST', body: JSON.stringify(body) }, token)
        .then(function (g) { return { id: g.id, created: true }; });
    });
  }

  var running = null, listeners = [];
  function notify() { var m = meta(); listeners.forEach(function (f) { try { f(m); } catch (e) {} }); }

  function topVersion(gist) { return gist && gist.history && gist.history[0] ? gist.history[0].version : null; }

  /**
   * One sync round. Resolves to {changedHere: [keys]}: the keys this device
   * received changes for.
   */
  function sync() {
    var m = meta();
    if (!m.token || !m.gistId || !store) return Promise.resolve({ changedHere: [] });
    if (running) return running;
    m.state = 'syncing'; saveMeta(m); notify();
    var changedHere = [], common = {};

    // Merges a downloaded Gist document into this device and returns what
    // to upload, or null when the Gist already matches.
    function mergeIn(doc, base) {
      doc.keys = doc.keys || {};
      var push = false, now = Date.now();
      Object.keys(KEYS).forEach(function (k) {
        var local = store.getItem(k), remote = doc.keys[k] ? doc.keys[k].value : null;
        var merged = mergeText(base[k], local, remote);
        if (merged === null || merged === undefined) return;
        common[k] = merged;                      // what this device and the Gist hold after this round
        if (merged !== local) { rawSet.call(store, k, merged); if (changedHere.indexOf(k) < 0) changedHere.push(k); }
        if (merged !== remote) { doc.keys[k] = { value: merged, t: now, by: m.device || 'device' }; push = true; }
      });
      doc.version = 1;
      return push ? doc : null;
    }
    function remoteValues(doc) {
      var out = {};
      Object.keys(KEYS).forEach(function (k) { out[k] = doc.keys && doc.keys[k] ? doc.keys[k].value : null; });
      return out;
    }

    // Uploads, then checks the Gist's history: if another device saved in
    // the moment between our download and upload, our upload replaced its
    // version, so that version is merged back in and uploaded again.
    function push(doc, basedOn, sent, tries) {
      var files = {};
      files[FILE] = { content: JSON.stringify(doc) };
      return api('/gists/' + m.gistId, { method: 'PATCH', body: JSON.stringify({ files: files }) }, m.token).then(function (g) {
        var h = (g && g.history) || [], prev = h[1] && h[1].version;
        if (!basedOn || !prev || prev === basedOn || tries >= 3) return;
        return api('/gists/' + m.gistId + '/' + prev, {}, m.token).then(function (old) {
          return readGist(old, m.token);
        }).then(function (theirs) {
          var again = mergeIn(theirs, sent);
          if (again) return push(again, prev, remoteValues(theirs), tries + 1);
        });
      });
    }

    running = api('/gists/' + m.gistId, {}, m.token).then(function (gist) {
      return readGist(gist, m.token).then(function (doc) {
        var sent = remoteValues(doc), out = mergeIn(doc, m.base || {});
        return out ? push(out, topVersion(gist), sent, 0) : null;
      });
    }).then(function () {
      m = meta();
      m.base = common;                           // the common version: the base for the next merge
      m.last = Date.now(); m.state = 'ok'; m.error = '';
      saveMeta(m);
      return { changedHere: changedHere };
    }).catch(function (e) {
      m = meta(); m.state = 'error'; m.error = String(e.message || e); saveMeta(m);
      return { changedHere: changedHere, error: m.error };
    }).then(function (res) { running = null; notify(); return res; });
    return running;
  }

  // ------------------------------------------------------------- triggers
  var timer = null;
  function soon(ms) { clearTimeout(timer); timer = setTimeout(function () {
      if (running) { running.then(function () { soon(ms); }); return; }   // edit made mid-sync: go again after
      (typeof document !== 'undefined' ? pageSync : sync)();
    }, ms); }

  if (store && rawSet) {
    // Any save to a synced key schedules a sync a few seconds later.
    Storage.prototype.setItem = function (k, v) {
      rawSet.call(this, k, v);
      if (this === store && KEYS[k] && meta().gistId) soon(4000);
    };
  }

  function page() { return (location.pathname.split('/').pop() || '').toLowerCase(); }

  // The tool pages keep their data in memory and save it whole, so when a
  // sync brings in changes for the open page, the page is reloaded to pick
  // them up (otherwise its next save would undo them). The reload waits
  // while a text field is being edited, so nothing typed is lost.
  var reloadWanted = false;
  function editing() {
    var a = document.activeElement;
    return a && (a.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName));
  }
  function reloadPage() {
    if (!reloadWanted) return;
    if (editing() || document.querySelector('dialog[open]')) return;   // try again on blur / next sync
    var last = +sessionStorage.getItem('notebook-sync:reloaded') || 0;
    if (Date.now() - last < 10000) return;                              // never loop
    sessionStorage.setItem('notebook-sync:reloaded', String(Date.now()));
    location.reload();
  }
  function afterSync(res) {
    if (res && res.changedHere.some(function (k) { return KEYS[k] === page(); })) {
      reloadWanted = true;
      reloadPage();
    }
    return res;
  }
  function pageSync() { return sync().then(afterSync); }

  if (typeof document !== 'undefined' && store && meta().gistId) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', pageSync); else pageSync();
    setInterval(function () { if (!document.hidden) pageSync(); }, 120000);
    document.addEventListener('visibilitychange', function () { pageSync(); });
    document.addEventListener('focusout', function () { setTimeout(reloadPage, 300); });
  }

  // ------------------------------------------------------------ settings
  function connect(token, device) {
    token = String(token || '').trim();
    if (!token) return Promise.reject(new Error('Paste a GitHub token first'));
    return findOrCreate(token).then(function (g) {
      var m = meta();
      m.token = token; m.gistId = g.id; m.device = device || m.device || 'device';
      m.base = {}; m.state = 'ok'; m.error = '';
      saveMeta(m);
      return sync().then(function (res) { return { created: g.created, result: res }; });
    });
  }
  function disconnect() {
    var m = meta();
    saveMeta({ device: m.device });
    notify();
  }

  root.LucidSync = {
    merge3: merge3, mergeText: mergeText, sync: sync, connect: connect, disconnect: disconnect,
    meta: meta, onChange: function (f) { listeners.push(f); }, keys: KEYS, gistDescription: DESCRIPTION
  };
})(typeof window !== 'undefined' ? window : globalThis);
