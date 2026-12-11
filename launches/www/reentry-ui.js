/*
 * Launches — Reentries screens.
 *
 *   #/reentries          predicted reentries of large objects (or everything), by day
 *   #/reentry/<norad>    one object: time and window, sources, ground track over the
 *                        window, and when that track passes near Portugal and the Azores
 *
 * Data maths lives in reentries.js. app.js calls ReentryUI.init() with its shared helpers.
 *
 * Alerts: a large object due within 48 h raises a notification once.
 *   Windows  the app checks every hour while it is open (tray-less, like the rest of Launches).
 *   Android  the list is handed to the phone (LaunchesNative.setAlerts), which schedules each
 *            alert for 48 h before the predicted time, so it comes even with the app closed.
 *            Space-Track's predictions reach weeks ahead, so opening the app now and then is enough.
 */
(function () {
  'use strict';
  var api = null, R = null;
  var $ = function (s, el) { return (el || document).querySelector(s); };
  var H = 3600e3;
  var MAX_AGE_MIN = 60;          // both sources update a few times a day; once an hour is plenty
  var ORBIT_MAX_AGE_MIN = 120;   // CelesTrak asks for no more than one download per object every 2 h
  var ALERT_H = 48;
  var CT = 'https://celestrak.org/NORAD/elements/gp.php';

  var S = { data: null, busy: false, map: null, orbits: {}, near: {}, timer: null };

  function esc(x) { return api.esc(x); }
  function iso(ms) { return new Date(ms).toISOString(); }
  function zone() { return api.state.tz === 'utc' ? 'UTC' : api.tzLabel; }
  function tHM(ms) { return api.fmtDate(iso(ms), { hour: '2-digit', minute: '2-digit', hour12: false }); }
  function tDay(ms) { return api.fmtDate(iso(ms), { weekday: 'short', day: 'numeric', month: 'short' }); }
  function tFull(ms) { return tDay(ms) + ' ' + tHM(ms); }
  function dayKey(ms) { return api.fmtDate(iso(ms), { year: 'numeric', month: '2-digit', day: '2-digit' }); }
  function dayLabel(ms) {
    var k = dayKey(ms), now = Date.now();
    if (k === dayKey(now)) return 'Today';
    if (k === dayKey(now + 864e5)) return 'Tomorrow';
    if (k === dayKey(now - 864e5)) return 'Yesterday';
    return api.fmtDate(iso(ms), { weekday: 'long', day: 'numeric', month: 'long' });
  }
  function winText(h) {
    if (h == null) return '';
    if (h < 1) return '± ' + Math.round(h * 60) + ' min';
    if (h >= 48) return '± ' + Math.round(h / 24) + ' days';
    return '± ' + (h < 10 ? Math.round(h * 10) / 10 : Math.round(h)) + ' h';
  }
  function typeName(t) { return t === 'rocket' ? 'Rocket body' : t === 'payload' ? 'Satellite' : t === 'debris' ? 'Debris' : 'Object'; }
  function srcName(s) { return s === 'tip' ? 'Space-Track TIP' : s === 'aerospace' ? 'Aerospace' : 'Space-Track'; }
  function creds() { var c = api.load('spacetrack', null); return c && c.user && c.pass ? c : null; }
  function showAll() { return api.load('reentryAll', false) === true; }
  function alertsOn() { return api.load('reentryAlerts', true) !== false; }

  /* ---------- fetching ---------- */

  /**
   * Aerospace (no account). Their site may refuse requests from apps (403); the app then leaves
   * it alone for a day, says so, and offers the page to open in the browser instead.
   */
  var AERO_PAUSE = 24 * H;
  function fetchAerospace() {
    var blocked = api.load('reentry.aeroBlocked', 0);
    if (blocked && Date.now() - blocked < AERO_PAUSE) {
      var e0 = new Error('refuses requests from apps'); e0.blocked = true;
      return Promise.reject(e0);
    }
    return api.httpGet(R.AERO_LIST + '?page=0').then(function (r) {
      if (r.status === 403) {
        api.save('reentry.aeroBlocked', Date.now());
        var e = new Error('refuses requests from apps'); e.blocked = true; throw e;
      }
      if (r.status !== 200) throw new Error('answered ' + r.status);
      api.save('reentry.aeroBlocked', 0);
      var rows = R.parseAerospace(r.text);
      if (!rows.length) throw new Error('the list could not be read');
      // a second page keeps objects whose window is still open after newer ones push them down
      return api.httpGet(R.AERO_LIST + '?page=1').then(function (r2) {
        return r2.status === 200 ? rows.concat(R.parseAerospace(r2.text)) : rows;
      }, function () { return rows; });
    });
  }

  /**
   * Space-Track needs a sign-in session: log in, keep its cookie, run the queries, log out.
   * Web code cannot keep that cookie, so the app's native side does it (spacetrack in lib.rs on
   * Windows, LaunchesNative.spaceTrack on Android) and returns one answer per query.
   */
  var nativeWait = {};
  window.__launchesNativeDone = function (id, json) {
    var p = nativeWait[id]; if (!p) return;
    delete nativeWait[id];
    var r = null; try { r = JSON.parse(json); } catch (e) {}
    if (r) p.res(r); else p.rej(new Error('the phone sent an unreadable answer'));
  };
  function stSession(c, urls) {
    var p;
    if (api.tauri) {
      p = api.tauri.core.invoke('spacetrack', { user: c.user, pass: c.pass, urls: urls });
    } else if (api.native && api.native.spaceTrack) {
      p = new Promise(function (res, rej) {
        var id = 's' + Date.now() + Math.floor(Math.random() * 1e6);
        nativeWait[id] = { res: res, rej: rej };
        try { api.native.spaceTrack(id, c.user, c.pass, JSON.stringify(urls)); } catch (e) { delete nativeWait[id]; rej(e); return; }
        setTimeout(function () { if (nativeWait[id]) { delete nativeWait[id]; rej(new Error('took too long to answer')); } }, 120000);
      });
    } else {
      return Promise.reject(new Error('needs the Windows or Android app'));
    }
    return p.then(function (r) {
      if (r.loginFailed) { var e = new Error('login failed: check the e-mail and password'); e.login = true; throw e; }
      if (r.error) throw new Error(r.error);
      return r.results || [];
    });
  }
  function stRows(r) {
    if (!r) throw new Error('no answer');
    if (r.status === 429) throw new Error('asks to wait before the next request');
    if (r.status !== 200) throw new Error('answered ' + r.status + ': ' + R.snippet(r.body));
    return R.stParse(r.body);
  }

  /**
   * Space-Track, on its own schedule (space-track.org/documentation#/api):
   *   decay once a day; TIP once an hour, or every 10 min while an object is within 12 h.
   * Refresh does not bypass this. TIPs are kept between checks, as Space-Track asks.
   * One sign-in per check, for both queries.
   */
  var DAY = 864e5;
  var ST_STORE = 'reentry.st3';
  function fetchSpaceTrack() {
    var c = creds();
    if (!c) return Promise.resolve(null);
    var st = api.load(ST_STORE, null) || { decay: [], tip: [] };
    var now = Date.now(), errs = [];
    var decayDue = !st.decayTry || now - st.decayTry > (st.decayTs && st.decayTry === st.decayTs ? 23 * H : 6 * H);
    var tipGap = soonest(st) < 12 ? 10 * 60e3 : 60 * 60e3;
    var tipDue = !st.tipTry || now - st.tipTry >= tipGap;
    if (!decayDue && !tipDue) return Promise.resolve(st);
    var urls = [], which = [];
    if (decayDue) { urls.push(R.stQueries().decay); which.push('decay'); st.decayTry = now; }
    if (tipDue) { urls.push(R.stQueries(st.tipTs ? (now - st.tipTs) / DAY + 0.003 : 4).tip); which.push('tip'); st.tipTry = now; }
    return stSession(c, urls).then(function (results) {
      which.forEach(function (w, i) {
        try {
          var rows = stRows(results[i]);
          if (w === 'decay') {
            // keep only the newest message per object: that is all the app uses
            var by = {};
            slim(rows).forEach(function (r) {
              var k = r.NORAD_CAT_ID, p = by[k];
              if (!p || (R.parseStDate(r.MSG_EPOCH) || 0) > (R.parseStDate(p.MSG_EPOCH) || 0)) by[k] = r;
            });
            st.decay = Object.keys(by).map(function (k) { return by[k]; }); st.decayTs = st.decayTry;
          } else {
            st.tip = (st.tip || []).concat(slim(rows)).filter(function (r) {
              var a = R.parseStDate(r.DECAY_EPOCH); return a && a > Date.now() - 2 * DAY;
            });
            st.tipTs = st.tipTry;
          }
        } catch (e) { errs.push(e); }
      });
    }, function (e) {
      errs.push(e);
      // a failed sign-in or connection spent no data: allow a new try in 10 minutes
      if (decayDue && st.decayTry === now) st.decayTry = st.decayTs && now - st.decayTs < 23 * H ? st.decayTs : now - 6 * H + 10 * 60e3;
      if (tipDue && st.tipTry === now) st.tipTry = now - 50 * 60e3;
    }).then(function () {
      api.save(ST_STORE, st);
      if (errs.length && !st.decayTs && !st.tipTs) throw errs[0];
      if (errs.length) { var e = errs[0]; st.warn = e.message; st.login = !!e.login; } else { st.warn = null; st.login = false; }
      return st;
    });
  }
  function soonest(st) {
    var t = Infinity;
    ((st && st.tip) || []).forEach(function (r) { var a = R.parseStDate(r.DECAY_EPOCH); if (a && a > Date.now()) t = Math.min(t, (a - Date.now()) / H); });
    return t;
  }
  function slim(rows) {
    var keep = ['NORAD_CAT_ID', 'OBJECT_NAME', 'INTLDES', 'COUNTRY', 'RCS_SIZE', 'RCS', 'MSG_EPOCH', 'INSERT_EPOCH', 'DECAY_EPOCH', 'MSG_TYPE', 'WINDOW', 'LAT', 'LON', 'DIRECTION', 'HIGH_INTEREST', 'NEXT_REPORT', 'INCL'];
    return (rows || []).map(function (r) { var x = {}; keep.forEach(function (k) { if (r[k] != null && r[k] !== '') x[k] = r[k]; }); return x; });
  }

  /** Both sources; whichever works is used. */
  function refresh(force) {
    if (S.busy) return S.busy;
    var D = S.data;
    if (!force && D && api.minsAgo(D.ts) < MAX_AGE_MIN) return Promise.resolve(D);
    setBusy(true);
    var errs = {};
    var aP = fetchAerospace().then(function (rows) { api.save('reentry.aero', { ts: Date.now(), rows: rows }); return rows; }, function (e) {
      errs.aerospace = String(e.message || e).replace(/^Aerospace:?\s*/i, '');
      var old = api.load('reentry.aero', null); return old ? old.rows : [];
    });
    var sP = fetchSpaceTrack().then(function (st) {
      if (st && st.warn) { errs.spacetrack = st.warn; if (st.login) errs.login = true; }
      return st;
    }, function (e) {
      errs.spacetrack = e.message || String(e); if (e.login) errs.login = true;
      return api.load(ST_STORE, null);
    });
    S.busy = Promise.all([aP, sP]).then(function (res) {
      var st = res[1];
      var list = R.merge(res[0], st ? R.parseDecay(st.decay) : [], st ? R.parseTip(st.tip) : {}, Date.now());
      S.data = { ts: Date.now(), list: list, errs: errs, stTs: st ? Math.max(st.decayTs || 0, st.tipTs || 0) || null : null };
      api.save('reentry.data', { ts: S.data.ts, errs: errs, stTs: S.data.stTs });
      return checkNear().then(function () { alerts(); return S.data; });
    }).then(function (d) { setBusy(false); S.busy = null; return d; }, function (e) { setBusy(false); S.busy = null; throw e; });
    return S.busy;
  }
  function setBusy(b) {
    var btn = $('#reRefresh');
    if (btn) { btn.classList.toggle('spin', b); btn.disabled = b; }
  }

  /** Rebuild the list from what is saved, without the network (start-up). */
  function fromSaved() {
    var a = api.load('reentry.aero', null), st = api.load(ST_STORE, null), meta = api.load('reentry.data', null);
    if (!a && !st) return null;
    var list = R.merge(a ? a.rows : [], st ? R.parseDecay(st.decay) : [], st ? R.parseTip(st.tip) : {}, Date.now());
    return { ts: meta ? meta.ts : (a ? a.ts : 0), list: list, errs: meta ? meta.errs || {} : {}, stTs: st ? Math.max(st.decayTs || 0, st.tipTs || 0) || null : null };
  }

  /* ---------- orbits (CelesTrak) and the Portugal check ---------- */

  function orbit(norad, force) {
    var c = S.orbits[norad] || api.load('reentry.orbit.' + norad, null);
    if (c && !force && api.minsAgo(c.ts) < ORBIT_MAX_AGE_MIN) { S.orbits[norad] = c; return Promise.resolve(c.omm); }
    return api.httpGet(CT + '?CATNR=' + norad + '&FORMAT=json').then(function (r) {
      var j = null; try { j = JSON.parse(r.text); } catch (e) {}
      var omm = Array.isArray(j) && j.length ? j[0] : null;
      if (!omm) { if (c) return c.omm; throw new Error(/No GP data/i.test(r.text || '') ? 'CelesTrak has no orbit for this object any more (it may have reentered)' : 'CelesTrak answered ' + r.status); }
      var rec = { ts: Date.now(), omm: omm };
      S.orbits[norad] = rec; api.save('reentry.orbit.' + norad, rec);
      return omm;
    }, function (e) { if (c) return c.omm; throw e; });
  }

  /** For large objects due within 48 h: does the track during the window pass near Portugal? */
  function checkNear() {
    var due = R.dueWithin(S.data.list, ALERT_H, Date.now()).slice(0, 8);
    return Promise.all(due.map(function (o) {
      return orbit(o.norad).then(function (omm) {
        var sp = R.trackSpan(o, 12), tr = R.track(omm, sp[0], sp[1]);
        S.near[o.norad] = tr ? { at: o.at, near: tr.near } : null;
      }, function () { S.near[o.norad] = null; });
    })).then(function () { api.save('reentry.near', S.near); });
  }
  function nearOf(o) {
    var n = S.near[o.norad];
    return n && Math.abs(n.at - o.at) < 6 * H ? n.near : null;
  }
  function nearRegions(list) {
    var r = {}; (list || []).forEach(function (x) { r[x.region] = 1; });
    return ['Mainland', 'Azores', 'Madeira'].filter(function (k) { return r[k]; });
  }

  /* ---------- alerts ---------- */

  function alertText(o) {
    var n = nearOf(o), regs = nearRegions(n);
    return {
      title: 'Reentry ' + (o.at > Date.now() ? 'in ' + hoursLeft(o.at) : 'due now') + ': ' + o.name,
      body: typeName(o.type) + ' · ' + tFull(o.at) + ' ' + zone() + ' ' + winText(o.winH) +
        (regs.length ? ' · track passes near ' + (regs.length === 1 && regs[0] === 'Mainland' ? 'Portugal' : regs.join(', ')) : '')
    };
  }
  function hoursLeft(t) { var h = Math.max(0, (t - Date.now()) / H); return h < 1 ? Math.round(h * 60) + ' min' : Math.round(h) + ' h'; }

  function alerts() {
    if (!alertsOn() || !S.data) return;
    var list = S.data.list.filter(function (o) { return o.large && !o.over; });
    if (api.native && api.native.setAlerts) {
      // the phone schedules each alert itself (48 h before), and re-times it when predictions move
      try {
        api.native.setAlerts(JSON.stringify(list.slice(0, 40).map(function (o) {
          var t = alertText(o);
          return { id: o.norad, at: o.at, winH: o.winH, title: t.title.replace(/^Reentry in [^:]+:/, 'Reentry within 48 h:'), body: t.body };
        })));
      } catch (e) {}
      return;
    }
    if (!api.tauri) return;
    var sent = api.load('reentry.notified', {}), now = Date.now(), changed = false;
    R.dueWithin(list, ALERT_H, now).forEach(function (o) {
      var prev = sent[o.norad];
      if (prev && Math.abs(prev - o.at) < 12 * H) return;   // already told about this reentry
      var t = alertText(o);
      api.tauri.core.invoke('notify', { title: t.title, body: t.body }).catch(function () {});
      sent[o.norad] = o.at; changed = true;
    });
    Object.keys(sent).forEach(function (k) { if (sent[k] < now - 7 * 24 * H) { delete sent[k]; changed = true; } });
    if (changed) api.save('reentry.notified', sent);
  }

  /* ---------- list ---------- */

  function statusLine(D) {
    var bits = [];
    if (D && D.ts) bits.push('<span>Updated ' + esc(api.agoText(D.ts)) + '</span>');
    var e = (D && D.errs) || {};
    bits.push(e.aerospace ? '<span class="warn">Aerospace ' + esc(e.aerospace) + ' · <a data-ext href="' + esc(R.AERO_LIST) + '">open its list</a></span>' : '<span>Aerospace ✓</span>');
    if (creds()) bits.push(e.spacetrack ? '<span class="warn">Space-Track ' + esc(e.spacetrack) + '</span>' : '<span>Space-Track ✓' + (D && D.stTs ? ' (' + esc(api.agoText(D.stTs)) + ')' : '') + '</span>');
    else bits.push('<span>Space-Track: add your login in Settings</span>');
    return bits.join('');
  }

  function card(o) {
    var now = Date.now(), soon = o.large && !o.over && o.at - now <= ALERT_H * H;
    var n = nearOf(o), regs = nearRegions(n);
    var w0 = o.at - o.winH * H, w1 = o.at + o.winH * H;
    var state = o.over ? '<span class="badge st-success">Window closed</span>' :
      (w0 <= now ? '<span class="badge st-flight">Window open</span>' : soon ? '<span class="badge st-go">Within 48 h</span>' : '<span class="badge st-tbd">Predicted</span>');
    return '<a class="card" href="#/reentry/' + o.norad + '">' +
      '<span class="row">' + state + '<span class="count" data-net="' + iso(o.at) + '"></span></span>' +
      '<span class="bigtime">' + tHM(o.at) + '<small> ' + esc(winText(o.winH)) + '</small></span>' +
      '<span class="when">' + esc(tDay(o.at)) + ' · ' + esc(zone()) + '</span>' +
      '<span class="rocket">' + esc(o.name) + '</span>' +
      (o.mission ? '<span class="mission">' + esc(o.mission) + '</span>' : '') +
      '<span class="tags"><span class="tag">' + typeName(o.type) + '</span>' + (o.rcs ? '<span class="tag">' + esc(o.rcs.toLowerCase()) + '</span>' : '') +
      (regs.length ? '<span class="tag real">Near ' + esc(regs.join(' · ').replace('Mainland', 'Portugal')) + '</span>' : '') + '</span>' +
      '<span class="meta"><span>Between ' + esc(tFull(w0)) + ' and ' + esc(tFull(w1)) + '</span>' +
      '<span>NORAD ' + o.norad + ' · ' + srcName(o.best) + (o.windowGuessed ? ' (window estimated)' : '') + '</span></span></a>';
  }

  function renderList() {
    var v = $('#reView'), D = S.data, all = showAll();
    var head = '<section class="controls">' +
      '<div class="top-row"><div class="statusline">' + statusLine(D) + '</div>' +
      '<button class="btn primary" id="reRefresh" type="button"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="square" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.3-5.7"/><path d="M20 4v5h-5"/></svg><span>Refresh</span></button></div>' +
      '<div class="seg" role="group" aria-label="Which objects"><button type="button" data-reall="0" aria-pressed="' + !all + '">Large objects</button><button type="button" data-reall="1" aria-pressed="' + all + '">Everything</button></div></section>';
    if (!D) { v.innerHTML = head + '<div class="empty">Loading reentry predictions…</div>'; return; }
    var now = Date.now();
    var list = D.list.filter(function (o) { return (all || o.large) && o.at + o.winH * H > now - 2 * 864e5; });
    if (!list.length) {
      v.innerHTML = head + '<div class="empty">' + (D.list.length ? 'No large objects are predicted to reenter right now. Switch to Everything to see satellites and debris.' : 'No predictions could be loaded. Check the connection and press Refresh.') + '</div>';
      return;
    }
    var html = '', day = null, group = [];
    function flush() { if (group.length) html += '<div class="day"><span>' + esc(day) + '</span><span>' + group.length + '</span></div><div class="grid">' + group.join('') + '</div>'; group = []; }
    list.forEach(function (o) { var d = dayLabel(o.at); if (d !== day) { flush(); day = d; } group.push(card(o)); });
    flush();
    v.innerHTML = head + '<div class="list">' + html + '</div>' +
      '<div class="note">Times are predictions. Days ahead the window is hours wide and the object can come down anywhere along its ground track; it narrows to minutes only in the last hours. Use it to know which nights to watch.</div>';
  }

  /* ---------- detail ---------- */

  function renderDetail(norad) {
    var v = $('#reView'), D = S.data;
    var o = D && D.list.filter(function (x) { return x.norad === norad; })[0];
    if (!o) { v.innerHTML = '<div class="empty">NORAD ' + norad + ' is not in the current predictions. <a href="#/reentries">Back to reentries</a></div>'; return; }
    var s = o.sources, w0 = o.at - o.winH * H, w1 = o.at + o.winH * H;
    var rows = [];
    if (s.tip) rows.push(['Space-Track TIP', tFull(s.tip.at) + ' ' + winText(s.tip.winH) + (s.tip.lat != null ? ' · at ' + s.tip.lat.toFixed(1) + '°, ' + s.tip.lon.toFixed(1) + '°' : '') + (s.tip.next ? ' · next report ' + tFull(s.tip.next) : '')]);
    if (s.aerospace) rows.push(['Aerospace', tFull(s.aerospace.at) + ' ' + winText(s.aerospace.winH)]);
    if (s.decay) rows.push(['Space-Track', tFull(s.decay.at) + ' (issued ' + api.agoText(s.decay.msg) + ')']);
    v.innerHTML =
      '<div class="d-head"><a class="btn" href="#/reentries">← Reentries</a>' +
      '<h2>' + esc(o.name) + '</h2>' + (o.mission ? '<div class="sub">' + esc(o.mission) + '</div>' : '') +
      '<div class="bigcount" data-net="' + iso(o.at) + '"></div>' +
      '<div class="sub">' + esc(tFull(o.at)) + ' ' + esc(zone()) + ' ' + esc(winText(o.winH)) + '</div></div>' +
      '<div class="d-grid">' +
      '<section class="panel"><h3><span>Ground track during the window</span><span>' + esc(tHM(R.trackSpan(o, 12)[0])) + '–' + esc(tHM(R.trackSpan(o, 12)[1])) + '</span></h3>' +
      '<div class="mapwrap"><div id="reMap" class="midmap" role="img" aria-label="Map of the object\'s ground track during the reentry window"></div></div>' +
      '<div class="legend"><span><i></i>Track in the window</span><span><i class="pad"></i>Position at the predicted time</span>' + (s.tip && s.tip.lat != null ? '<span><i class="land"></i>Space-Track TIP point</span>' : '') + '</div>' +
      '<div id="reNear" class="note">Working out the ground track…</div></section>' +
      '<section class="panel"><h3><span>Prediction</span><span>' + srcName(o.best) + '</span></h3><dl class="facts">' +
      '<dt>Window</dt><dd>' + esc(tFull(w0)) + ' → ' + esc(tFull(w1)) + ' ' + esc(zone()) + (o.windowGuessed ? ' (estimated: this source gives no window)' : '') + '</dd>' +
      rows.map(function (r) { return '<dt>' + esc(r[0]) + '</dt><dd>' + esc(r[1]) + '</dd>'; }).join('') + '</dl></section>' +
      '<section class="panel"><h3><span>Object</span><span>NORAD ' + o.norad + '</span></h3><dl class="facts">' +
      '<dt>Type</dt><dd>' + typeName(o.type) + '</dd>' +
      (o.rcs ? '<dt>Radar size</dt><dd>' + esc(o.rcs.toLowerCase()) + '</dd>' : '') +
      (o.intl ? '<dt>Int\'l ID</dt><dd>' + esc(o.intl) + '</dd>' : '') +
      (o.country ? '<dt>Owner</dt><dd>' + esc(o.country) + '</dd>' : '') +
      (o.launched ? '<dt>Launched</dt><dd>' + esc(api.fmtDate(iso(o.launched), { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })) + '</dd>' : '') +
      '</dl><div class="links"><a class="btn" data-ext href="' + esc(R.aeroPage(o.norad)) + '">Aerospace page</a>' +
      '<a class="btn" data-ext href="https://www.n2yo.com/satellite/?s=' + o.norad + '">Live position (N2YO)</a></div></section></div>';
    drawTrack(o);
  }

  function killMap() { if (S.map) { S.map.remove(); S.map = null; } }

  function drawTrack(o) {
    killMap();
    var el = document.getElementById('reMap');
    if (!el) return;
    var m = L.map(el, { minZoom: 1, maxZoom: 10, zoomSnap: 0.5, zoomAnimation: false, fadeAnimation: false, markerZoomAnimation: false, worldCopyJump: false });
    m.attributionControl.setPrefix('');
    api.addOutline(m);
    api.makeTiles('map', 'Orbit: CelesTrak').addTo(m);
    S.map = m;
    m.setView([30, -15], 2);
    R.PLACES.forEach(function (p) { L.circleMarker([p.lat, p.lon], { radius: 3, color: api.cssVar('--ink'), weight: 1, fillOpacity: 1 }).addTo(m); });
    var tip = o.sources.tip;
    if (tip && tip.lat != null) L.marker([tip.lat, tip.lon], { icon: api.divIcon('mk-land', 16), keyboard: false }).bindTooltip('TIP ' + tHM(tip.at)).addTo(m);
    orbit(o.norad).then(function (omm) {
      if (S.map !== m) return;
      var sp = R.trackSpan(o, 12), tr = R.track(omm, sp[0], sp[1]);
      if (!tr || !tr.pieces.length) throw new Error('The orbit could not be propagated over the window');
      var col = api.cssVar('--accent'), ink = api.cssVar('--ink'), pts = [];
      tr.pieces.forEach(function (p) {
        var ll = p.map(function (x) { return [x[0], x[1]]; });
        L.polyline(ll, { color: ink, weight: 6, opacity: 0.35, interactive: false }).addTo(m);
        L.polyline(ll, { color: col, weight: 3, opacity: 0.95, interactive: false }).addTo(m);
        pts = pts.concat(ll);
      });
      // object position at the predicted time
      var best = null;
      tr.pieces.forEach(function (p) { p.forEach(function (x) { if (!best || Math.abs(x[2] - o.at) < Math.abs(best[2] - o.at)) best = x; }); });
      if (best) L.marker([best[0], best[1]], { icon: api.divIcon('mk-pad', 16), keyboard: false }).bindTooltip(tHM(o.at), { permanent: true, direction: 'right' }).addTo(m);
      if (pts.length) m.fitBounds(L.latLngBounds(pts), { padding: [12, 12], maxZoom: 4, animate: false });
      S.near[o.norad] = { at: o.at, near: tr.near }; api.save('reentry.near', S.near);
      var nr = $('#reNear');
      if (nr) nr.innerHTML = tr.near.length ?
        '<b>Passes near Portugal in the window</b> (if it is still up then): ' + tr.near.map(function (x) {
          return esc(tHM(x.start)) + (x.end - x.start > 60e3 ? '–' + esc(tHM(x.end)) : '') + ' ' + esc(zone()) + ' · closest ' + Math.round(x.km) + ' km from ' + esc(x.place);
        }).join('; ') + '. A breaking-up stage is bright from several hundred km away.' :
        'The track does not pass within 900 km of mainland Portugal, the Azores or Madeira during the window.';
    }).catch(function (e) {
      var nr = $('#reNear'); if (nr) nr.textContent = 'No ground track: ' + (e.message || e);
    });
  }

  /* ---------- routing ---------- */

  function handles(h) { return /^#\/(reentries|reentry\/)/.test(h); }
  function show(h) {
    killMap();
    var v = $('#reView');
    v.classList.remove('hidden');
    var m = /^#\/reentry\/(\d+)/.exec(h);
    var draw = function () { if (location.hash !== h) return; if (m) renderDetail(+m[1]); else renderList(); };
    draw();
    refresh(false).then(function () { if (!m) draw(); else if (!$('#reMap')) draw(); }, function () { draw(); });
    if (m) window.scrollTo(0, 0);
  }
  function hide() { killMap(); var v = $('#reView'); if (v) { v.classList.add('hidden'); v.innerHTML = ''; } }
  function onTheme() { if (handles(location.hash)) show(location.hash); }

  /* ---------- settings ---------- */

  function settingsHtml() {
    var c = api.load('spacetrack', null) || {};
    return '<div class="field"><label for="stUser">Space-Track login (reentries)</label>' +
      '<input id="stUser" type="email" autocomplete="username" spellcheck="false" placeholder="E-mail" value="' + esc(c.user || '') + '">' +
      '<input id="stPass" type="password" autocomplete="current-password" placeholder="Password" value="' + esc(c.pass || '') + '">' +
      '<div class="note">Free account from space-track.org: the main source for reentries (predictions weeks ahead for everything tracked, radar size and, in the last 4 days, the official TIP messages). Asked once a day, and TIPs once an hour, as Space-Track allows. Aerospace adds its list when its site answers. Kept on this device only.</div></div>' +
      '<div class="field"><label>Reentry alerts</label><div class="seg" role="group" aria-label="Reentry alerts">' +
      '<button type="button" data-realert="1" aria-pressed="' + alertsOn() + '">On</button><button type="button" data-realert="0" aria-pressed="' + !alertsOn() + '">Off</button></div>' +
      '<div class="note">A notification when a rocket body or other large object is due within 48 hours.</div></div>';
  }
  function saveSettings() {
    var u = $('#stUser'), p = $('#stPass');
    if (!u) return;
    var c = { user: u.value.trim(), pass: p.value };
    var old = api.load('spacetrack', null) || {};
    if (c.user !== old.user || c.pass !== old.pass) {
      api.save('spacetrack', c.user && c.pass ? c : null);
      try { localStorage.removeItem('launches.reentry.st'); localStorage.removeItem('launches.reentry.st2'); localStorage.removeItem('launches.' + ST_STORE); } catch (e) {}
      if (S.data) S.data.ts = 0;
    }
  }

  function init(a) {
    api = a; R = window.Reentries;
    S.data = fromSaved();
    S.near = api.load('reentry.near', {}) || {};
    document.addEventListener('click', function (ev) {
      var t = ev.target; if (!t || !t.closest) return;
      var al = t.closest('[data-realert]');
      if (al) {
        var on = al.getAttribute('data-realert') === '1';
        api.save('reentryAlerts', on);
        document.querySelectorAll('[data-realert]').forEach(function (b) { b.setAttribute('aria-pressed', String(b === al)); });
        if (api.native && api.native.setAlerts && !on) try { api.native.setAlerts('[]'); } catch (e) {}
        if (on) alerts();
        return;
      }
      if (!handles(location.hash)) return;
      if (t.closest('#reRefresh')) {
        refresh(true).then(function () { if (location.hash === '#/reentries') renderList(); }, function (e) { api.toast(String(e.message || e)); });
        return;
      }
      var b = t.closest('[data-reall]');
      if (b) { api.save('reentryAll', b.getAttribute('data-reall') === '1'); renderList(); }
    });
    // 2.3.1 had a background check of the Aerospace list on Android; Aerospace refuses app
    // requests, so it is switched off. Alerts are scheduled from the predictions the app loads.
    if (api.native && api.native.setBackground) try { api.native.setBackground(false); } catch (e) {}
    setTimeout(function () { refresh(false).then(function () { if (location.hash === '#/reentries') renderList(); }).catch(function () {}); }, 4000);
    S.timer = setInterval(function () {
      refresh(false).then(function () { if (location.hash === '#/reentries') renderList(); }).catch(function () {});
    }, 15 * 60e3);
  }

  window.ReentryUI = { init: init, handles: handles, show: show, hide: hide, onTheme: onTheme, settingsHtml: settingsHtml, saveSettings: saveSettings };
})();
