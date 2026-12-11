/*
 * Launches — worldwide rocket launch list with an estimated route map.
 *
 * Data: Launch Library 2 by The Space Devs (ll.thespacedevs.com). Free access
 * is 15 requests per hour per IP, so the app:
 *   - keeps the last list on the device and shows it straight away,
 *   - only asks the server when you press Refresh (or once on start if the
 *     saved list is older than 30 minutes),
 *   - shows how many refreshes are left this hour,
 *   - falls back to The Space Devs' unlimited dev server when the limit is
 *     reached (its copy can be a few hours behind, and the app says so).
 *
 * Real route data, both free and without a key:
 *   - NGA navigational warnings (msi.nga.mil): the official sea areas closed
 *     under a rocket's path before launch (www/warnings.js reads them). They
 *     set the real direction of flight and are drawn on the map.
 *   - CelesTrak (celestrak.org): tracked orbits of everything launched in the
 *     last 30 days. For launches that already flew, the real orbit is drawn.
 *
 * In the Android app, fetch() is routed through the phone (CapacitorHttp);
 * in the Windows app through the http_get command in src-tauri/src/main.rs.
 */
(function () {
  'use strict';

  var VERSION = '2.3';
  var API = 'https://ll.thespacedevs.com/2.3.0';
  var API_DEV = 'https://lldev.thespacedevs.com/2.3.0';
  var KEY = 'launches.';
  var AUTO_REFRESH_MIN = 30;
  var DETAIL_MAX_AGE_MIN = 30;
  var WARN_MAX_AGE_MIN = 120;
  var TRACK_MAX_AGE_MIN = 240;
  var NGA = 'https://msi.nga.mil';
  var NGA_FILES = ['DailyMemIV', 'DailyMemXII', 'DailyMemLAN', 'DailyMemPAC'];
  var CELESTRAK = 'https://celestrak.org/NORAD/elements/gp.php?GROUP=last-30-days&FORMAT=json';

  var $ = function (s, el) { return (el || document).querySelector(s); };
  var $$ = function (s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); };
  var TAURI = window.__TAURI__;
  var NATIVE = window.LaunchesNative;

  /* ---------- storage ---------- */

  function load(k, d) { try { var v = localStorage.getItem(KEY + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }
  function save(k, v) { try { localStorage.setItem(KEY + k, JSON.stringify(v)); return true; } catch (e) { return false; } }

  var state = {
    tab: 'upcoming',
    region: 'all',
    q: '',
    tz: load('tz', 'local'),
    apiKey: load('apiKey', ''),
    cartoKey: load('cartoKey', ''),
    lists: { upcoming: load('list.upcoming', null), previous: load('list.previous', null) },
    details: load('details', {}),
    throttle: load('throttle', null),
    warnings: load('warnings', null),   // { ts, items } from NGA
    tracked: load('tracked', null),     // { ts, byDes: { '2026-227': omm } } from CelesTrak
    busy: false,
    route: null
  };

  /* ---------- small helpers ---------- */

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function toast(msg, ms) {
    var t = document.createElement('div');
    t.className = 'toast'; t.setAttribute('role', 'status'); t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(function () { t.remove(); }, ms || 3600);
  }
  function openExternal(url) {
    if (!/^https?:\/\//i.test(url || '')) return;
    if (TAURI && TAURI.core) { TAURI.core.invoke('open_url', { url: url }).catch(function (e) { toast('Could not open the link: ' + e); }); return; }
    if (NATIVE && NATIVE.openUrl) { NATIVE.openUrl(url); return; }
    window.open(url, '_blank', 'noopener');
  }
  document.addEventListener('click', function (ev) {
    var a = ev.target.closest && ev.target.closest('a[data-ext]');
    if (a) { ev.preventDefault(); openExternal(a.getAttribute('href')); }
  });

  function minsAgo(ts) { return (Date.now() - ts) / 60000; }
  function agoText(ts) {
    var m = Math.round(minsAgo(ts));
    if (m < 1) return 'just now';
    if (m < 60) return m + ' min ago';
    var h = Math.round(m / 60);
    if (h < 48) return h + ' h ago';
    return Math.round(h / 24) + ' days ago';
  }

  /* ---------- time ---------- */

  var tzLabel = (function () {
    try {
      var p = new Intl.DateTimeFormat('en-GB', { timeZoneName: 'short' }).formatToParts(new Date());
      for (var i = 0; i < p.length; i++) if (p[i].type === 'timeZoneName') return p[i].value;
    } catch (e) {}
    return 'local';
  })();

  function fmtDate(iso, opts) {
    var d = new Date(iso);
    var o = Object.assign({}, opts);
    if (state.tz === 'utc') o.timeZone = 'UTC';
    return new Intl.DateTimeFormat('en-GB', o).format(d);
  }
  function fmtWhen(iso, precision) {
    var p = (precision || 'MIN').toUpperCase();
    var zone = state.tz === 'utc' ? 'UTC' : tzLabel;
    if (p === 'MONTH' || p === 'M') return fmtDate(iso, { month: 'long', year: 'numeric' }) + ' (month only)';
    if (/^(Q|QUARTER|H|HALF|Y|YEAR|FY|FYQ)/.test(p) && !/^(HR|HOUR)/.test(p)) return fmtDate(iso, { year: 'numeric' }) + ' (rough)';
    if (p === 'DAY' || p === 'D' || p === 'WEEK' || p === 'W') return fmtDate(iso, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) + (p.charAt(0) === 'W' ? ' (week of)' : ' (day only)');
    var s = fmtDate(iso, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false });
    if (p === 'HOUR' || p === 'HR') s += ' ±1 h';
    return s + ' ' + zone;
  }
  function dayKey(iso) { return fmtDate(iso, { year: 'numeric', month: '2-digit', day: '2-digit' }); }
  function dayLabel(iso) {
    var k = dayKey(iso);
    var now = new Date();
    if (k === dayKey(now.toISOString())) return 'Today';
    if (k === dayKey(new Date(now.getTime() + 864e5).toISOString())) return 'Tomorrow';
    if (k === dayKey(new Date(now.getTime() - 864e5).toISOString())) return 'Yesterday';
    return fmtDate(iso, { weekday: 'long', day: 'numeric', month: 'long' });
  }
  function countdown(iso) {
    var diff = new Date(iso).getTime() - Date.now();
    var sign = diff >= 0 ? 'T−' : 'T+';
    var s = Math.floor(Math.abs(diff) / 1000);
    var d = Math.floor(s / 86400); s -= d * 86400;
    var h = Math.floor(s / 3600); s -= h * 3600;
    var m = Math.floor(s / 60); s -= m * 60;
    var pad = function (n) { return (n < 10 ? '0' : '') + n; };
    return sign + ' ' + (d ? d + 'd ' : '') + pad(h) + ':' + pad(m) + ':' + pad(s);
  }

  /* ---------- network ---------- */

  function httpGet(url) {
    var headers = { Accept: 'application/json' };
    var useKey = state.apiKey && url.indexOf(API) === 0;
    if (useKey) headers.Authorization = 'Token ' + state.apiKey;
    if (TAURI && TAURI.core) {
      return TAURI.core.invoke('http_get', { url: url, token: useKey ? state.apiKey : null }).then(function (r) {
        return { status: r.status, text: r.body };
      });
    }
    return fetch(url, { headers: headers, cache: 'no-store' }).then(function (r) {
      return r.text().then(function (t) { return { status: r.status, text: t }; });
    });
  }

  /** Form POST (Space-Track login + query). Windows: http_post in lib.rs; Android: CapacitorHttp. */
  function httpPost(url, body) {
    if (TAURI && TAURI.core) {
      return TAURI.core.invoke('http_post', { url: url, body: body }).then(function (r) {
        return { status: r.status, text: r.body };
      });
    }
    return fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' }, body: body, cache: 'no-store' }).then(function (r) {
      return r.text().then(function (t) { return { status: r.status, text: t }; });
    });
  }

  function getJSON(path, opts) {
    opts = opts || {};
    var base = opts.dev ? API_DEV : API;
    return httpGet(base + path).then(function (r) {
      var data = null;
      try { data = JSON.parse(r.text); } catch (e) {}
      if (r.status === 429) {
        var m = /(\d+)\s*second/.exec((data && data.detail) || r.text || '');
        var err = new Error('throttled'); err.throttled = true; err.wait = m ? +m[1] : 3600;
        throw err;
      }
      if (r.status < 200 || r.status >= 300 || !data) {
        var e2 = new Error('Server answered ' + r.status); e2.status = r.status; throw e2;
      }
      return data;
    });
  }

  function updateThrottle() {
    return getJSON('/api-throttle/').then(function (t) {
      state.throttle = { limit: t.your_request_limit, used: t.current_use, next: t.next_use_secs, at: Date.now() };
      save('throttle', state.throttle);
      renderStatus();
    }).catch(function () {});
  }

  /* ---------- official hazard areas (NGA) ---------- */

  var warnBusy = null;
  function fetchWarnings(maxAgeMin) {
    var W = state.warnings;
    if (W && minsAgo(W.ts) < (maxAgeMin == null ? WARN_MAX_AGE_MIN : maxAgeMin)) return Promise.resolve(W);
    if (warnBusy) return warnBusy;
    var keys = {};
    warnBusy = httpGet(NGA + '/api/media?type=Nav%20Warnings').then(function (r) {
      try { JSON.parse(r.text).forEach(function (m) { if (NGA_FILES.indexOf(m.filenameBase) >= 0) keys[m.filenameBase] = { key: m.s3Key, name: m.displayName }; }); } catch (e) {}
    }).catch(function () {}).then(function () {
      return Promise.all(NGA_FILES.map(function (f) {
        var k = keys[f] || { key: '16694640/SFH00000/' + f + '.txt', name: f.replace('DailyMem', '') };
        return httpGet(NGA + '/api/publications/download?type=view&key=' + encodeURIComponent(k.key)).then(function (r) {
          if (r.status !== 200) throw new Error('NGA ' + r.status);
          return LaunchWarnings.parseDaily(r.text, k.name);
        }).catch(function () { return null; });
      }));
    }).then(function (lists) {
      var got = lists.filter(Boolean);
      if (!got.length) throw new Error('no warnings');
      var cutoff = Date.now() - 864e5;
      var items = [].concat.apply([], got).filter(function (w) { return !w.expires || w.expires > cutoff; });
      state.warnings = { ts: Date.now(), items: items, files: got.length };
      save('warnings', state.warnings);
      return state.warnings;
    }).finally(function () { warnBusy = null; });
    return warnBusy;
  }

  function hazardFor(s) {
    if (!state.warnings || !isFinite(s.pad.lat)) return [];
    // Only launches with a time set to the minute or hour can be matched to a window.
    if (!/^(MIN|SEC|HR|HOUR|S)$/.test((s.prec || 'MIN').toUpperCase())) return [];
    var kind = LaunchRoute.estimateProfile(asLL(s)).kind;
    if (kind === 'vertical') return [];
    return LaunchWarnings.matchLaunch(Date.parse(s.net), [s.pad.lat, s.pad.lon], state.warnings.items);
  }

  /* ---------- tracked orbits (CelesTrak) ---------- */

  var trackBusy = null;
  function fetchTracked(maxAgeMin) {
    var T = state.tracked;
    if (T && minsAgo(T.ts) < (maxAgeMin == null ? TRACK_MAX_AGE_MIN : maxAgeMin)) return Promise.resolve(T);
    if (trackBusy) return trackBusy;
    trackBusy = httpGet(CELESTRAK).then(function (r) {
      if (r.status !== 200) throw new Error('CelesTrak ' + r.status);
      var arr = JSON.parse(r.text), byDes = {};
      arr.forEach(function (o) {
        var m = /^(\d{4}-\d{3})([A-Z]+)$/.exec(o.OBJECT_ID || '');
        if (!m) return;
        var cur = byDes[m[1]];
        // keep the first piece (A = usually the main payload)
        if (!cur || m[2].length < cur._p.length || (m[2].length === cur._p.length && m[2] < cur._p)) {
          var keep = {};
          ['OBJECT_NAME', 'OBJECT_ID', 'EPOCH', 'MEAN_MOTION', 'ECCENTRICITY', 'INCLINATION', 'RA_OF_ASC_NODE', 'ARG_OF_PERICENTER', 'MEAN_ANOMALY',
           'EPHEMERIS_TYPE', 'CLASSIFICATION_TYPE', 'NORAD_CAT_ID', 'ELEMENT_SET_NO', 'REV_AT_EPOCH', 'BSTAR', 'MEAN_MOTION_DOT', 'MEAN_MOTION_DDOT'].forEach(function (k) { keep[k] = o[k]; });
          keep._p = m[2]; keep._n = 0;
          byDes[m[1]] = keep;
        }
      });
      arr.forEach(function (o) { var m = /^(\d{4}-\d{3})/.exec(o.OBJECT_ID || ''); if (m && byDes[m[1]]) byDes[m[1]]._n++; });
      // every Starlink satellite, for the Trains screen
      var OMM_KEYS = ['OBJECT_NAME', 'OBJECT_ID', 'EPOCH', 'MEAN_MOTION', 'ECCENTRICITY', 'INCLINATION', 'RA_OF_ASC_NODE', 'ARG_OF_PERICENTER', 'MEAN_ANOMALY',
        'EPHEMERIS_TYPE', 'CLASSIFICATION_TYPE', 'NORAD_CAT_ID', 'ELEMENT_SET_NO', 'REV_AT_EPOCH', 'BSTAR', 'MEAN_MOTION_DOT', 'MEAN_MOTION_DDOT'];
      var starlink = arr.filter(function (o) { return /^STARLINK/i.test(o.OBJECT_NAME || ''); }).map(function (o) {
        var k = {}; OMM_KEYS.forEach(function (x) { k[x] = o[x]; }); return k;
      });
      state.tracked = { ts: Date.now(), byDes: byDes, starlink: starlink };
      save('tracked', state.tracked);
      return state.tracked;
    }).finally(function () { trackBusy = null; });
    return trackBusy;
  }
  function trainFor(s) {
    var T = state.tracked;
    if (!s.des || !T || !T.starlink) return false;
    for (var i = 0; i < T.starlink.length; i++) if ((T.starlink[i].OBJECT_ID || '').indexOf(s.des) === 0) return true;
    return false;
  }
  function trackedFor(s) {
    return (s.des && state.tracked && state.tracked.byDes[s.des]) || null;
  }

  /* ---------- trimming what we keep ---------- */

  function img(i) { return i ? { thumb: i.thumbnail_url || i.image_url, url: i.image_url, credit: i.credit || '' } : null; }
  function vids(list) {
    return (list || []).slice().sort(function (a, b) { return (b.priority || 0) - (a.priority || 0); }).slice(0, 6).map(function (v) {
      return { url: v.url, title: v.title || v.publisher || v.source || 'Webcast', publisher: v.publisher || v.source || '', live: !!v.live, type: v.type && v.type.name };
    });
  }
  function infos(list) {
    return (list || []).slice(0, 6).map(function (v) { return { url: v.url, title: v.title || v.source || 'Info' }; });
  }

  function slim(l) {
    var pad = l.pad || {}, loc = pad.location || {}, m = l.mission || {}, cfg = (l.rocket && l.rocket.configuration) || {};
    var lsp = l.launch_service_provider || {};
    var out = {
      id: l.id, name: l.name, des: l.launch_designator || null, net: l.net, prec: l.net_precision && l.net_precision.abbrev,
      ws: l.window_start, we: l.window_end,
      status: l.status ? { abbrev: l.status.abbrev, name: l.status.name, desc: l.status.description, id: l.status.id } : null,
      lsp: { name: lsp.name, abbrev: lsp.abbrev, type: lsp.type && lsp.type.name },
      rocket: cfg.full_name || cfg.name || '',
      mission: m.name ? { name: m.name, type: m.type, desc: m.description, orbit: m.orbit ? { abbrev: m.orbit.abbrev, name: m.orbit.name } : null } : null,
      pad: {
        name: pad.name, lat: parseFloat(pad.latitude), lon: parseFloat(pad.longitude), loc: loc.name || '',
        cc: (pad.country && pad.country.alpha_2_code) || (loc.country && loc.country.alpha_2_code) || '',
        country: (pad.country && pad.country.name) || '', map: pad.map_url, wiki: pad.wiki_url, tzName: loc.timezone_name
      },
      image: img(l.image),
      live: !!l.webcast_live,
      prob: l.probability, weather: l.weather_concerns, fail: l.failreason,
      updated: l.last_updated,
      vids: vids(l.vid_urls || m.vid_urls),
      programs: (l.program || []).map(function (p) { return p.name; })
    };
    if (l.response_mode === 'detailed' || l.timeline) {
      out.full = true;
      out.info = infos(l.info_urls || m.info_urls);
      out.flightclub = l.flightclub_url || null;
      out.timeline = (l.timeline || []).map(function (e) {
        return { abbrev: e.type && e.type.abbrev, desc: e.type && e.type.description, t: LaunchRoute.isoDurationSec(e.relative_time) };
      }).filter(function (e) { return e.t != null; });
      var st = (l.rocket && l.rocket.launcher_stage) || [];
      out.boosters = st.map(function (s) {
        var ld = s.landing || {}, ll = ld.landing_location || {};
        return {
          serial: s.launcher && s.launcher.serial_number, flight: s.launcher_flight_number, reused: s.reused, type: s.type,
          landing: ld.attempt ? {
            km: ld.downrange_distance, desc: ld.description, success: ld.success,
            where: ll.name, abbrev: ll.abbrev, lat: ll.latitude, lon: ll.longitude,
            kind: ld.type && ld.type.abbrev
          } : null
        };
      });
      out.updates = (l.updates || []).slice(0, 4).map(function (u) { return { c: u.comment, by: u.created_by, on: u.created_on, url: u.info_url }; });
      out.hashtag = l.hashtag;
    }
    return out;
  }

  // The parts estimateProfile() reads, in Launch Library's own shape.
  function asLL(s) {
    return {
      name: s.name,
      pad: { latitude: s.pad.lat, longitude: s.pad.lon, name: s.pad.name, location: { name: s.pad.loc } },
      mission: s.mission ? { name: s.mission.name, description: s.mission.desc, type: s.mission.type, orbit: s.mission.orbit } : {},
      rocket: { configuration: { full_name: s.rocket } }
    };
  }

  /* ---------- refreshing ---------- */

  function listPath(tab) {
    return tab === 'previous' ? '/launches/previous/?limit=50&mode=normal' : '/launches/upcoming/?limit=100&mode=normal';
  }

  function refresh(tab, quiet) {
    if (state.busy) return Promise.resolve();
    tab = tab || state.tab;
    state.busy = true; renderStatus();
    var btn = $('#refreshBtn'); btn.classList.add('spin'); btn.disabled = true;
    var source = 'live';
    return getJSON(listPath(tab)).catch(function (e) {
      if (e.throttled) {
        state.throttle = { limit: 15, used: 15, next: e.wait, at: Date.now() };
        save('throttle', state.throttle);
        source = 'dev';
        return getJSON(listPath(tab), { dev: true });
      }
      throw e;
    }).then(function (data) {
      var list = (data.results || []).map(slim);
      state.lists[tab] = { ts: Date.now(), source: source, items: list };
      if (!save('list.' + tab, state.lists[tab])) { save('details', {}); save('list.' + tab, state.lists[tab]); }
      if (!quiet) toast(source === 'dev'
        ? 'Hourly limit reached. Showing the backup copy, which can be a few hours behind.'
        : 'Updated: ' + list.length + ' launches');
      if (source === 'live') updateThrottle();
      var extra = [fetchWarnings(30).catch(function () {})];
      if (tab === 'previous') extra.push(fetchTracked(60).catch(function () {}));
      return Promise.all(extra);
    }).catch(function (e) {
      toast(navigator.onLine === false ? 'No internet connection. Showing the saved list.' : 'Could not update: ' + (e.message || e) + '. Showing the saved list.', 5000);
    }).then(function () {
      state.busy = false; btn.classList.remove('spin'); btn.disabled = false;
      renderStatus(); renderList();
    });
  }

  function fetchDetail(id) {
    var c = state.details[id];
    if (c && minsAgo(c.ts) < DETAIL_MAX_AGE_MIN) return Promise.resolve(c.item);
    var path = '/launches/' + encodeURIComponent(id) + '/?mode=detailed';
    return getJSON(path).catch(function (e) {
      if (e.throttled) return getJSON(path, { dev: true });
      throw e;
    }).then(function (l) {
      var s = slim(l);
      state.details[id] = { ts: Date.now(), item: s };
      var keys = Object.keys(state.details).sort(function (a, b) { return state.details[b].ts - state.details[a].ts; });
      keys.slice(25).forEach(function (k) { delete state.details[k]; });
      save('details', state.details);
      return s;
    });
  }

  /* ---------- status line ---------- */

  function renderStatus() {
    var el = $('#statusline');
    var L = state.lists[state.tab];
    var parts = [];
    if (state.busy) parts.push('<span>Updating…</span>');
    else if (L) parts.push('<span>Updated ' + esc(agoText(L.ts)) + '</span>');
    else parts.push('<span>Not loaded yet</span>');
    if (L && L.source === 'dev') parts.push('<span class="warn">Backup copy (may lag)</span>');
    var t = state.throttle;
    if (t && !state.apiKey) {
      var elapsed = (Date.now() - t.at) / 1000;
      if (t.next && elapsed > t.next && t.used >= t.limit) parts.push('<span>Refresh available</span>');
      else if (t.used >= t.limit) parts.push('<span class="warn">Hourly limit reached · next in ' + Math.max(1, Math.ceil((t.next - elapsed) / 60)) + ' min</span>');
      else if (elapsed < 3600) parts.push('<span>' + Math.max(0, t.limit - t.used) + ' of ' + t.limit + ' refreshes left this hour</span>');
    } else if (state.apiKey) parts.push('<span>Using your API key</span>');
    el.innerHTML = parts.join('');
  }

  /* ---------- regions ---------- */

  var REGIONS = [
    { id: 'all', label: 'All' },
    { id: 'us', label: 'USA', cc: ['US', 'MH'] },
    { id: 'cn', label: 'China', cc: ['CN'] },
    { id: 'ru', label: 'Russia', cc: ['RU', 'KZ'] },
    { id: 'eu', label: 'Europe', cc: ['GF', 'FR', 'NO', 'GB', 'SE', 'DE', 'IT', 'ES', 'PT', 'FI'] },
    { id: 'in', label: 'India', cc: ['IN'] },
    { id: 'jp', label: 'Japan', cc: ['JP'] },
    { id: 'nz', label: 'New Zealand', cc: ['NZ'] },
    { id: 'other', label: 'Other' }
  ];
  function regionOf(cc) {
    for (var i = 1; i < REGIONS.length - 1; i++) if (REGIONS[i].cc.indexOf(cc) >= 0) return REGIONS[i].id;
    return 'other';
  }

  /* ---------- list ---------- */

  function statusClass(st) {
    var a = ((st && st.abbrev) || '').toLowerCase();
    if (a === 'go') return 'st-go';
    if (a === 'tbc') return 'st-tbc';
    if (a === 'success') return 'st-success';
    if (a === 'failure') return 'st-failure';
    if (a.indexOf('partial') >= 0) return 'st-partial';
    if (a === 'hold') return 'st-hold';
    if (a.indexOf('flight') >= 0) return 'st-flight';
    return 'st-tbd';
  }
  function statusText(st) {
    if (!st) return 'TBD';
    var map = { Go: 'Go', TBC: 'To be confirmed', TBD: 'Date not set', Success: 'Success', Failure: 'Failure', Hold: 'On hold', 'In Flight': 'In flight', 'Partial Failure': 'Partial failure' };
    return map[st.abbrev] || st.name || st.abbrev;
  }
  function isOver(s) { var a = s.status && s.status.abbrev; return a === 'Success' || a === 'Failure' || a === 'Partial Failure'; }

  function filtered() {
    var L = state.lists[state.tab];
    if (!L) return [];
    var q = state.q.trim().toLowerCase();
    return L.items.filter(function (s) {
      if (state.region !== 'all' && regionOf(s.pad.cc) !== state.region) return false;
      if (!q) return true;
      var hay = [s.name, s.rocket, s.lsp.name, s.lsp.abbrev, s.pad.name, s.pad.loc, s.pad.country, s.mission && s.mission.name, s.mission && s.mission.orbit && s.mission.orbit.name, (s.programs || []).join(' ')].join(' ').toLowerCase();
      return q.split(/\s+/).every(function (w) { return hay.indexOf(w) >= 0; });
    });
  }

  function renderRegions() {
    var L = state.lists[state.tab];
    var counts = {};
    (L ? L.items : []).forEach(function (s) { var r = regionOf(s.pad.cc); counts[r] = (counts[r] || 0) + 1; });
    var total = L ? L.items.length : 0;
    $('#regions').innerHTML = REGIONS.map(function (r) {
      var n = r.id === 'all' ? total : (counts[r.id] || 0);
      if (r.id !== 'all' && !n && state.region !== r.id) return '';
      return '<button type="button" class="chip" data-region="' + r.id + '" aria-pressed="' + (state.region === r.id) + '">' + esc(r.label) + '<span class="n">' + n + '</span></button>';
    }).join('');
  }

  function card(s) {
    var orbit = s.mission && s.mission.orbit;
    var tags = [];
    if (orbit && orbit.abbrev) tags.push('<span class="tag" title="' + esc(orbit.name) + '">' + esc(orbit.abbrev) + '</span>');
    if (s.mission && s.mission.type) tags.push('<span class="tag">' + esc(s.mission.type) + '</span>');
    if (s.live) tags.push('<span class="tag live">Live</span>');
    if (hazardFor(s).some(function (m) { return m.warning.kind === 'launch'; })) tags.push('<span class="tag real" title="Official hazard areas published">Zones</span>');
    if (trackedFor(s)) tags.push('<span class="tag real" title="Orbit tracked by CelesTrak">Tracked</span>');
    if (trainFor(s)) tags.push('<span class="tag real" title="Starlink train you can follow">Train</span>');
    var over = isOver(s);
    var showCount = !over && (s.prec || 'MIN').toUpperCase().match(/^(MIN|SEC|HR|HOUR|S|M)$/);
    var mission = s.mission ? s.mission.name : (s.name.split('|')[1] || '').trim();
    return '<a class="card' + (s.image ? ' has-thumb' : '') + '" href="#/launch/' + encodeURIComponent(s.id) + '">' +
      '<span class="row"><span class="badge ' + statusClass(s.status) + '">' + esc(statusText(s.status)) + '</span>' +
      (showCount ? '<span class="count" data-net="' + esc(s.net) + '">' + countdown(s.net) + '</span>' : '') + '</span>' +
      '<span class="rocket">' + esc(s.rocket || s.name.split('|')[0]) + '</span>' +
      '<span class="mission">' + esc(mission) + '</span>' +
      '<span class="when">' + esc(fmtWhen(s.net, s.prec)) + '</span>' +
      '<span class="meta"><span>' + esc(s.lsp.name || '') + '</span>' +
      '<span><span class="cc">' + esc(s.pad.cc || '··') + '</span>' + esc(shortLoc(s.pad)) + '</span></span>' +
      (tags.length ? '<span class="tags">' + tags.join('') + '</span>' : '') +
      (s.image ? '<img class="thumb" loading="lazy" alt="" src="' + esc(s.image.thumb) + '" onerror="this.remove()">' : '') +
      '</a>';
  }
  function shortLoc(p) {
    var loc = (p.loc || '').replace(/, (People's Republic of China|Republic of Kazakhstan|Russian Federation|United States of America)$/, '');
    return (p.name ? p.name + ' · ' : '') + loc;
  }

  function renderList() {
    renderRegions();
    var el = $('#list');
    var L = state.lists[state.tab];
    if (!L) {
      el.innerHTML = '<div class="empty">' + (state.busy ? 'Loading launches…' : 'No launches saved yet. Press Refresh.') + '</div>';
      return;
    }
    var items = filtered();
    if (!items.length) { el.innerHTML = '<div class="empty">No launches match. Try another region or search.</div>'; return; }
    var fixed = [], loose = [];
    items.forEach(function (s) {
      (/^(MIN|SEC|HR|HOUR|DAY|S|M|D)$/.test((s.prec || 'MIN').toUpperCase()) ? fixed : loose).push(s);
    });
    var groups = [], cur = null;
    fixed.forEach(function (s) {
      var k = dayKey(s.net);
      if (!cur || cur.k !== k) { cur = { k: k, label: dayLabel(s.net), items: [] }; groups.push(cur); }
      cur.items.push(s);
    });
    if (loose.length) groups.push({ label: 'Date not fixed yet', items: loose });
    var html = groups.map(function (g) {
      return '<div class="day"><span>' + esc(g.label) + '</span><span>' + g.items.length + '</span></div><div class="grid">' + g.items.map(card).join('') + '</div>';
    }).join('');
    el.innerHTML = html;
  }

  /* ---------- detail ---------- */

  var map = null, layers = null, tileLayer = null, outlineLayer = null, mapMode = 'map', playTimer = null;

  function findLaunch(id) {
    var d = state.details[id]; if (d) return d.item;
    var all = [].concat(state.lists.upcoming ? state.lists.upcoming.items : [], state.lists.previous ? state.lists.previous.items : []);
    for (var i = 0; i < all.length; i++) if (all[i].id === id) return all[i];
    return null;
  }

  function showDetail(id) {
    $('#listView').classList.add('hidden');
    $('#listBar').classList.add('hidden');
    var dv = $('#detailView'); dv.classList.remove('hidden');
    var s = findLaunch(id);
    if (s) renderDetail(s); else dv.innerHTML = '<div class="empty">Loading…</div>';
    window.scrollTo(0, 0);
    var rerender = function () {
      var cur = findLaunch(id);
      if (cur && location.hash === '#/launch/' + encodeURIComponent(id)) renderDetail(cur, true);
    };
    var hadW = state.warnings && state.warnings.ts, hadT = state.tracked && state.tracked.ts;
    fetchWarnings().then(function (W) { if (W.ts !== hadW) rerender(); }).catch(function () {});
    if (s && s.des && new Date(s.net).getTime() < Date.now()) fetchTracked().then(function (T) { if (T.ts !== hadT) rerender(); }).catch(function () {});
    if (!s || !s.full || minsAgo((state.details[id] || { ts: 0 }).ts) > DETAIL_MAX_AGE_MIN) {
      fetchDetail(id).then(function (full) {
        if (location.hash === '#/launch/' + encodeURIComponent(id)) renderDetail(full, true);
      }).catch(function (e) {
        if (!s) dv.innerHTML = '<div class="empty">Could not load this launch. ' + esc(e.message || '') + ' <a href="#/">Back to the list</a></div>';
        else { var n = $('#detailNote'); if (n) n.textContent = 'Full details (timeline, booster landing, webcasts) could not be loaded right now; the route uses the basic data.'; }
      });
    }
  }

  function renderDetail(s, keepRoute) {
    var dv = $('#detailView');
    var prev = keepRoute && state.route && state.route.id === s.id ? state.route : null;
    var profile = LaunchRoute.estimateProfile(asLL(s));
    var booster = (s.boosters || []).filter(function (b) { return b.landing; })[0];
    var seco = (s.timeline || []).filter(function (e) { return /^SECO/i.test(e.abbrev || ''); })[0];
    var hazard = hazardFor(s);
    state.route = {
      id: s.id, s: s, profile: profile,
      incl: prev ? prev.incl : profile.incl,
      dir: prev ? prev.dir : null,
      edited: prev ? prev.edited : false,
      orbits: prev ? prev.orbits : 1,
      insertionSec: seco && seco.t > 120 ? seco.t : null,
      booster: booster,
      hazard: hazard,
      areaAz: LaunchWarnings.azimuthFromAreas([s.pad.lat, s.pad.lon], hazard),
      omm: trackedFor(s)
    };

    var over = isOver(s);
    var orbit = s.mission && s.mission.orbit;
    var vids = s.vids || [];
    var links = [];
    vids.forEach(function (v) { links.push('<a class="btn' + (v.live ? ' primary' : '') + '" data-ext href="' + esc(v.url) + '">' + (v.live ? '● Live: ' : '▶ ') + esc(v.publisher || v.title) + '</a>'); });
    if (trainFor(s)) links.unshift('<a class="btn primary" href="#/train/' + esc(s.des) + '">Follow this Starlink train →</a>');
    if (s.flightclub) links.push('<a class="btn primary" data-ext href="' + esc(s.flightclub) + '">Real trajectory · Flight Club</a>');
    (s.info || []).forEach(function (v) { links.push('<a class="btn" data-ext href="' + esc(v.url) + '">' + esc(v.title) + '</a>'); });
    if (s.pad.wiki) links.push('<a class="btn" data-ext href="' + esc(s.pad.wiki) + '">Launch site</a>');

    var facts = [];
    facts.push(['When', esc(fmtWhen(s.net, s.prec)) + (state.tz !== 'utc' ? '<br><span class="note">' + esc(new Date(s.net).toISOString().slice(0, 16).replace('T', ' ')) + ' UTC</span>' : '')]);
    if (s.ws && s.we && s.ws !== s.we) facts.push(['Window', esc(fmtDate(s.ws, { hour: '2-digit', minute: '2-digit', hour12: false })) + ' – ' + esc(fmtDate(s.we, { hour: '2-digit', minute: '2-digit', hour12: false }))]);
    facts.push(['Status', '<span class="badge ' + statusClass(s.status) + '">' + esc(statusText(s.status)) + '</span>' + (s.status && s.status.desc ? '<br><span class="note">' + esc(s.status.desc) + '</span>' : '')]);
    facts.push(['Rocket', esc(s.rocket)]);
    facts.push(['Company', esc(s.lsp.name || '') + (s.lsp.type ? ' · ' + esc(s.lsp.type) : '')]);
    facts.push(['Pad', esc(s.pad.name || '') + '<br>' + esc(s.pad.loc || '')]);
    if (orbit) facts.push(['Orbit', esc(orbit.name || orbit.abbrev)]);
    if (s.mission && s.mission.type) facts.push(['Mission', esc(s.mission.type)]);
    if (s.prob != null && s.prob >= 0) facts.push(['Weather', esc(s.prob) + '% go' + (s.weather ? ' · ' + esc(s.weather) : '')]);
    if (s.fail) facts.push(['Failure', esc(s.fail)]);
    (s.boosters || []).forEach(function (b) {
      if (!b.serial) return;
      var t = esc(b.serial) + (b.flight ? ' · flight ' + esc(b.flight) : '');
      if (b.landing) t += '<br><span class="note">Landing: ' + esc(b.landing.where || b.landing.kind || '') + (b.landing.km ? ', ' + esc(Math.round(b.landing.km)) + ' km downrange' : '') + (b.landing.success === true ? ' · landed' : b.landing.success === false ? ' · lost' : '') + '</span>';
      facts.push(['Booster', t]);
    });

    var tl = (s.timeline || []).filter(function (e) { return e.t >= -3600; }).sort(function (a, b) { return a.t - b.t; });
    var since = (Date.now() - new Date(s.net).getTime()) / 1000;

    dv.innerHTML =
      '<div class="d-head">' +
        '<div class="top-row"><a class="btn" href="#/">← List</a>' +
        (!over ? '<span class="bigcount" data-net="' + esc(s.net) + '">' + countdown(s.net) + '</span>' : '<span class="badge ' + statusClass(s.status) + '">' + esc(statusText(s.status)) + '</span>') + '</div>' +
        '<div class="by"><span class="cc">' + esc(s.pad.cc || '··') + '</span>' + esc(s.lsp.name || '') + '</div>' +
        '<h2>' + esc(s.rocket) + '</h2>' +
        '<div class="sub">' + esc(s.mission ? s.mission.name : s.name) + '</div>' +
      '</div>' +
      '<div class="d-grid">' +
        '<div class="detail">' +
          '<section class="panel" aria-labelledby="routeTitle">' +
            '<h3 id="routeTitle"><span>Estimated route</span><span id="routeAz"></span></h3>' +
            '<div class="mapwrap"><div id="map" role="img" aria-label="Map of the estimated rocket route"></div><div class="tclock hidden" id="tclock"></div></div>' +
            '<div class="legend"><span><i class="pad"></i>Pad</span><span><i></i>Ascent</span><span><i class="orb"></i>Orbit track</span>' +
              '<span><i class="land"></i>Booster landing</span><span><i class="haz"></i>Official hazard area</span></div>' +
            '<div class="map-tools">' +
              '<button class="btn" type="button" id="playBtn">▶ Play</button>' +
              '<button class="btn" type="button" id="fitBtn">Fit route</button>' +
              '<div class="seg" role="group" aria-label="Map style"><button type="button" data-mapmode="map" aria-pressed="' + (mapMode === 'map') + '">Map</button><button type="button" data-mapmode="sat" aria-pressed="' + (mapMode === 'sat') + '">Satellite</button></div>' +
            '</div>' +
            '<div class="route-ctl" id="routeCtl"></div>' +
            '<div class="note" id="routeNote"></div>' +
            '<div class="note" id="detailNote"></div>' +
          '</section>' +
          (s.mission && s.mission.desc ? '<section class="panel"><h3>Mission</h3><p class="desc">' + esc(s.mission.desc) + '</p></section>' : '') +
        '</div>' +
        '<div class="detail">' +
          (s.image ? '<div><img class="hero" alt="" src="' + esc(s.image.url) + '" onerror="this.parentNode.remove()">' + (s.image.credit ? '<div class="credit">Image: ' + esc(s.image.credit) + '</div>' : '') + '</div>' : '') +
          '<section class="panel"><h3>Launch</h3><dl class="facts">' + facts.map(function (f) { return '<dt>' + f[0] + '</dt><dd>' + f[1] + '</dd>'; }).join('') + '</dl></section>' +
          noticesPanel(state.route.hazard) +
          (links.length ? '<section class="panel"><h3>Watch &amp; read</h3><div class="links">' + links.join('') + '</div></section>' : '') +
          (tl.length ? '<section class="panel"><h3><span>Timeline</span><span>' + (since > -3600 && since < 7200 ? 'live' : '') + '</span></h3><ol class="timeline">' + tl.map(function (e) {
            return '<li class="' + (since > e.t ? 'past' : '') + '"><span class="t">' + fmtRel(e.t) + '</span><span><b>' + esc(e.abbrev) + '</b> ' + esc(e.desc || '') + '</span></li>';
          }).join('') + '</ol></section>' : '') +
          (s.updates && s.updates.length ? '<section class="panel"><h3>Latest updates</h3><ul class="updates">' + s.updates.map(function (u) {
            return '<li><b>' + esc(fmtDate(u.on, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false })) + ' · ' + esc(u.by || '') + '</b>' + esc(u.c) + (u.url ? ' <a data-ext href="' + esc(u.url) + '">Source</a>' : '') + '</li>';
          }).join('') + '</ul></section>' : '') +
        '</div>' +
      '</div>';

    renderRouteControls();
    buildMap();
    drawRoute(true);
  }

  function noticesPanel(hz) {
    if (!hz || !hz.length) return '';
    var byId = {}, order = [];
    hz.forEach(function (m) {
      var id = m.warning.id;
      if (!byId[id]) { byId[id] = { w: m.warning, labels: [], win: m.window }; order.push(id); }
      if (m.area.label) byId[id].labels.push(m.area.label);
    });
    var t = function (ms) { return fmtDate(new Date(ms).toISOString(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false }); };
    return '<section class="panel"><h3><span>Official hazard areas</span><span>' + order.length + '</span></h3><ul class="notices">' + order.map(function (id) {
      var x = byId[id];
      return '<li><b>' + esc(id) + '</b> · ' + (x.w.kind === 'launch' ? 'Rocket launching' : 'Space debris (stage coming down)') +
        (x.labels.length ? ' · area' + (x.labels.length > 1 ? 's ' : ' ') + esc(x.labels.join(', ')) : '') +
        '<br><span class="note">' + esc(t(x.win.s)) + ' – ' + esc(fmtDate(new Date(x.win.e).toISOString(), { hour: '2-digit', minute: '2-digit', hour12: false })) + (state.tz === 'utc' ? ' UTC' : '') + (x.w.region ? ' · ' + esc(x.w.region) : '') + '</span>' +
        '<details><summary>Full notice</summary><pre class="ntext">' + esc(x.w.text) + '</pre></details></li>';
    }).join('') + '</ul><div class="note">Published by the launch range, from NGA navigational warnings (' + esc(agoText(state.warnings.ts)) + '). <a data-ext href="https://msi.nga.mil/NavWarnings">msi.nga.mil</a></div></section>';
  }

  function fmtRel(t) {
    var sign = t < 0 ? '−' : '+';
    var a = Math.abs(t), h = Math.floor(a / 3600), m = Math.floor((a % 3600) / 60), sec = Math.floor(a % 60);
    var p = function (n) { return (n < 10 ? '0' : '') + n; };
    return 'T' + sign + (h ? h + ':' + p(m) : p(m)) + ':' + p(sec);
  }

  function renderRouteControls() {
    var r = state.route, el = $('#routeCtl');
    if (r.profile.kind === 'vertical') { el.innerHTML = ''; return; }
    var lat = Math.abs(r.s.pad.lat || 0);
    var min = Math.ceil(lat * 10) / 10, max = Math.floor((180 - lat) * 10) / 10;
    var orbital = r.profile.kind === 'orbit';
    el.innerHTML =
      '<div class="ctl"><label for="incl"><span>Inclination</span><span id="inclVal"></span></label>' +
        '<input type="range" id="incl" min="' + min + '" max="' + max + '" step="0.1"></div>' +
      '<div class="ctl"><span class="lbl">Direction</span><div class="seg" role="group" aria-label="Launch direction">' +
        '<button type="button" data-dir="north">North</button><button type="button" data-dir="south">South</button></div></div>' +
      (orbital ? '<div class="ctl"><span class="lbl">Orbits shown</span><div class="seg" role="group" aria-label="Orbits shown">' +
        [1, 2, 3].map(function (n) { return '<button type="button" data-orbits="' + n + '">' + n + '</button>'; }).join('') + '</div></div>' : '') +
      '<div class="ctl"><span class="lbl">&nbsp;</span><button class="btn" type="button" id="resetRoute">Reset</button></div>';
  }

  function syncControls(route) {
    var r = state.route;
    var inc = $('#incl'); if (inc) { inc.value = route.incl.toFixed(1); $('#inclVal').textContent = route.incl.toFixed(1) + '°' + (r.edited ? ' (yours)' : route.source === 'tracked' ? ' (tracked)' : route.source === 'zones' ? ' (from zones)' : ''); }
    var rb = $('#resetRoute'); if (rb) rb.disabled = !r.edited;
    $$('[data-dir]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-dir') === route.dir)); });
    $$('[data-orbits]').forEach(function (b) { b.setAttribute('aria-pressed', String(+b.getAttribute('data-orbits') === r.orbits)); });
  }

  function compass(az) { return ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'][Math.round(az / 22.5) % 16]; }

  /* ---------- map ---------- */

  function cssVar(n) { return getComputedStyle(document.documentElement).getPropertyValue(n).trim(); }
  function night() { return document.documentElement.getAttribute('data-theme') === 'night'; }

  function tileUrl() {
    if (mapMode === 'sat') return { url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', attr: 'Imagery © Esri, Maxar, Earthstar Geographics', sub: '' };
    var key = state.cartoKey ? '?key=' + encodeURIComponent(state.cartoKey) : '';
    return { url: 'https://{s}.basemaps.cartocdn.com/' + (night() ? 'dark_all' : 'light_all') + '/{z}/{x}/{y}{r}.png' + key, attr: '© OpenStreetMap contributors © CARTO', sub: 'abcd' };
  }

  function buildMap() {
    stopPlay();
    if (map) { map.off(); map.remove(); map = null; }
    map = L.map('map', { worldCopyJump: false, minZoom: 1, maxZoom: 12, zoomSnap: 0.5, attributionControl: true, preferCanvas: false,
      zoomAnimation: false, fadeAnimation: false, markerZoomAnimation: false });
    map.attributionControl.setPrefix('');
    map.createPane('outline'); map.getPane('outline').style.zIndex = 150;
    // World outline under the tiles: seen when the tiles can't load (offline).
    var W = window.WORLD_OUTLINE;
    if (W) {
      var feats = [];
      [-360, 0, 360].forEach(function (off) {
        feats.push(L.geoJSON(W.land, { pane: 'outline', interactive: false, coordsToLatLng: function (c) { return L.latLng(c[1], c[0] + off); },
          style: { stroke: false, fillColor: cssVar('--land'), fillOpacity: 1 } }));
        feats.push(L.geoJSON(W.borders, { pane: 'outline', interactive: false, coordsToLatLng: function (c) { return L.latLng(c[1], c[0] + off); },
          style: { color: cssVar('--border-line'), weight: 0.6, opacity: 0.8 } }));
      });
      outlineLayer = L.layerGroup(feats).addTo(map);
    }
    setTiles();
    layers = L.layerGroup().addTo(map);
    map.setView([state.route.s.pad.lat || 0, state.route.s.pad.lon || 0], 3);
  }

  /** Tile layer for any map in the app ('map' or 'sat'). */
  function makeTiles(mode, extraAttr) {
    var keep = mapMode; mapMode = mode || 'map';
    var t = tileUrl(); mapMode = keep;
    return L.tileLayer(t.url, { subdomains: t.sub || 'abc', attribution: t.attr + (extraAttr ? ' · ' + extraAttr : ''), maxZoom: 16, detectRetina: false, crossOrigin: false });
  }
  /** Offline world outline under the tiles of any map. */
  function addOutline(m) {
    var W = window.WORLD_OUTLINE;
    if (!W) return;
    m.createPane('outline'); m.getPane('outline').style.zIndex = 150;
    var feats = [];
    [-360, 0, 360].forEach(function (off) {
      feats.push(L.geoJSON(W.land, { pane: 'outline', interactive: false, coordsToLatLng: function (c) { return L.latLng(c[1], c[0] + off); },
        style: { stroke: false, fillColor: cssVar('--land'), fillOpacity: 1 } }));
      feats.push(L.geoJSON(W.borders, { pane: 'outline', interactive: false, coordsToLatLng: function (c) { return L.latLng(c[1], c[0] + off); },
        style: { color: cssVar('--border-line'), weight: 0.6, opacity: 0.8 } }));
    });
    L.layerGroup(feats).addTo(m);
  }

  function setTiles() {
    if (!map) return;
    if (tileLayer) map.removeLayer(tileLayer);
    var t = tileUrl();
    tileLayer = L.tileLayer(t.url, { subdomains: t.sub || 'abc', attribution: t.attr + ' · Zones: NGA · Orbits: CelesTrak', maxZoom: 12, detectRetina: false, crossOrigin: false });
    tileLayer.addTo(map);
  }

  function divIcon(cls, size) { return L.divIcon({ className: '', html: '<div class="' + cls + '"></div>', iconSize: [size, size], iconAnchor: [size / 2, size / 2] }); }

  function currentRoute() {
    var r = state.route, s = r.s;
    var L0 = null;
    if (r.booster && r.booster.landing) {
      var bl = r.booster.landing;
      L0 = { downrangeKm: bl.km, lat: bl.lat, lon: bl.lon, rtls: bl.kind === 'RTLS' || /landing zone|LZ-/i.test(bl.where || '') };
    }
    var o = { orbits: r.orbits, insertionSec: r.insertionSec, landing: L0 };
    var source = 'estimate';
    var tr = r.edited ? null : trackedOrbitInfo(r);
    if (r.edited) { o.incl = r.incl; o.dir = r.dir; source = 'yours'; }
    else if (tr) { o.incl = tr.incl; o.dir = tr.dir; source = 'tracked'; }
    else if (r.areaAz) {
      // A known mission orbit (ISS, SSO...) wins when the zones agree with it
      // within 6°; otherwise the zones are the better evidence.
      var zi = LaunchRoute.inclFromAzimuth(s.pad.lat, r.areaAz.azimuth);
      if (r.profile.exact && Math.abs(zi - r.profile.incl) <= 6) { o.incl = r.profile.incl; o.dir = (r.areaAz.azimuth < 90 || r.areaAz.azimuth > 270) ? 'north' : 'south'; }
      else { o.azimuth = r.areaAz.azimuth; r.zonesOverride = r.profile.exact; }
      source = 'zones';
    } else { o.incl = r.profile.incl; }
    var route = LaunchRoute.computeRoute({ lat: s.pad.lat, lon: s.pad.lon, name: s.pad.loc + ' ' + s.pad.name }, r.profile, o);
    route.source = source;
    if (tr && r.profile.kind === 'orbit') {
      // Replace the modelled orbit with the real one from CelesTrak.
      var T = r.insertionSec || 540, t0 = Date.parse(s.net);
      var dur = r.orbits * tr.periodSec;
      var pts = [];
      for (var dt = 0; dt <= dur; dt += 30) { var p = satPos(tr.satrec, t0 + (T + dt) * 1000); if (p) pts.push(p); }
      if (pts.length > 2) {
        unwrap(pts, route.insertion ? route.insertion[1] : s.pad.lon);
        route.orbit = pts; route.tracked = tr; route.periodMin = tr.periodSec / 60;
        var at0 = route.at;
        route.at = function (t) { if (t <= T) return at0(t); var q = satPos(tr.satrec, t0 + t * 1000); return q ? unwrap([q], pts[0][1])[0] : at0(t); };
      }
    }
    return route;
  }

  /* ---------- tracked orbit helpers (satellite.js) ---------- */

  var satCache = {};
  function trackedOrbitInfo(r) {
    var o = r.omm;
    if (!o || !window.satellite || r.profile.kind !== 'orbit') return null;
    var key = o.OBJECT_ID + o.EPOCH;
    if (satCache[key]) return satCache[key];
    try {
      var satrec = satellite.json2satrec(o);
      var T = r.insertionSec || 540, t0 = Date.parse(r.s.net) + T * 1000;
      var a = satPos(satrec, t0), b = satPos(satrec, t0 + 60000);
      if (!a || !b) return null;
      var n = o.MEAN_MOTION * 2 * Math.PI / 86400;                       // rad/s
      var sma = Math.pow(398600.4418 / (n * n), 1 / 3);
      var info = {
        satrec: satrec, incl: o.INCLINATION, dir: b[0] >= a[0] ? 'north' : 'south',
        periodSec: 86400 / o.MEAN_MOTION, name: o.OBJECT_NAME, id: o.OBJECT_ID,
        perigee: sma * (1 - o.ECCENTRICITY) - 6378.137, apogee: sma * (1 + o.ECCENTRICITY) - 6378.137,
        pieces: o._n || 1
      };
      satCache[key] = info;
      return info;
    } catch (e) { return null; }
  }
  function satPos(satrec, ms) {
    var d = new Date(ms);
    var pv = satellite.propagate(satrec, d);
    if (!pv || !pv.position || typeof pv.position === 'boolean') return null;
    var g = satellite.eciToGeodetic(pv.position, satellite.gstime(d));
    return [satellite.degreesLat(g.latitude), satellite.degreesLong(g.longitude)];
  }
  function unwrap(points, lastLon) {
    for (var k = 0; k < points.length; k++) {
      var lon = points[k][1];
      while (lon - lastLon > 180) lon -= 360;
      while (lon - lastLon < -180) lon += 360;
      points[k][1] = lon; lastLon = lon;
    }
    return points;
  }

  function drawRoute(fit) {
    var r = state.route, s = r.s;
    if (!map || !isFinite(s.pad.lat)) { $('#routeNote').textContent = 'This launch has no pad position, so no route can be drawn.'; return; }
    var route = currentRoute();
    r.dir = route.dir; r.incl = route.incl; r.last = route;
    syncControls(route);
    layers.clearLayers();
    var ink = night() ? '#ecebe4' : '#0a0a0a';
    var accent = cssVar('--accent');
    if (mapMode === 'sat') ink = '#ffffff';

    if (route.orbit.length > 1) {
      if (route.tracked) L.polyline(route.orbit, { color: ink, weight: 3, opacity: 0.95, interactive: false }).addTo(layers);
      else L.polyline(route.orbit, { color: ink, weight: 2.5, dashArray: '7 6', opacity: 0.9, interactive: false }).addTo(layers);
    }
    if (route.ascent.length > 1) {
      var thin = (r.hazard || []).length > 0;
      L.polyline(route.ascent, { color: '#0a0a0a', weight: thin ? 5 : 8, opacity: 0.85, interactive: false }).addTo(layers);
      L.polyline(route.ascent, { color: accent, weight: thin ? 3 : 5, opacity: 1, interactive: false }).addTo(layers);
    }
    // Official hazard areas
    var bad = cssVar('--bad');
    (r.hazard || []).forEach(function (m) {
      var pts = unwrap(m.area.pts.map(function (p) { return [p[0], p[1]]; }), s.pad.lon);
      var isLaunch = m.warning.kind === 'launch';
      var style = { color: bad, weight: 2.5, opacity: 1, fillColor: bad, fillOpacity: isLaunch ? 0.45 : 0.2, dashArray: isLaunch ? null : '4 4' };
      var shape = m.area.shape === 'circle' ? L.circle(pts[0], { radius: (m.area.radiusNm || 1) * 1852 }) :
        (m.area.shape === 'polygon' ? L.polygon(pts) : L.polyline(pts));
      shape.setStyle(style);
      var when = fmtDate(new Date(m.window.s).toISOString(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false });
      shape.bindTooltip(esc(m.warning.id) + (m.area.label ? ' · area ' + esc(m.area.label) : '') + '<br>' + (isLaunch ? 'Rocket launching' : 'Space debris') + ' · ' + esc(when), { sticky: true });
      shape.addTo(layers);
    });

    if (route.insertion && r.profile.kind === 'orbit') {
      L.marker(route.insertion, { icon: divIcon('mk-orb', 12), keyboard: false }).bindTooltip('Orbit reached (~T+' + Math.round((r.insertionSec || 540) / 60) + ' min)', { direction: 'top' }).addTo(layers);
    }
    (s.timeline || []).forEach(function (e) {
      if (e.t <= 0 || /landing|entry|boostback/i.test(e.abbrev || '') || /^SECO/i.test(e.abbrev || '')) return;
      if (r.profile.kind === 'orbit' && e.t > route.periodMin * 60 * r.orbits + (r.insertionSec || 540)) return;
      L.marker(route.at(e.t), { icon: divIcon('mk-ev', 9), keyboard: false }).bindTooltip(esc(e.abbrev) + ' · ' + fmtRel(e.t), { direction: 'top' }).addTo(layers);
    });
    if (route.landing) {
      var bl = r.booster.landing;
      L.marker(route.landing, { icon: divIcon('mk-land', 16), keyboard: false })
        .bindTooltip('Booster landing: ' + esc(bl.where || bl.kind || '') + (bl.km ? ' · ' + Math.round(bl.km) + ' km' : ''), { direction: 'top' }).addTo(layers);
    }
    L.marker([s.pad.lat, s.pad.lon], { icon: divIcon('mk-pad', 18), keyboard: false }).bindTooltip(esc(s.pad.name || 'Pad'), { direction: 'top' }).addTo(layers);

    // Rocket position if it is flying right now
    var since = (Date.now() - new Date(s.net).getTime()) / 1000;
    if (s.status && /flight/i.test(s.status.abbrev || '') && since > 0) {
      L.marker(route.at(since), { icon: divIcon('mk-rocket', 16) }).bindTooltip('Estimated position now', { permanent: true, direction: 'right' }).addTo(layers);
    }

    var p = r.profile;
    var dirTxt = 'Launch azimuth ' + Math.round(route.azimuth) + '° (' + compass(route.azimuth) + ')';
    $('#routeAz').textContent = r.profile.kind === 'vertical' ? '' : Math.round(route.azimuth) + '° ' + compass(route.azimuth);
    var rt = $('#routeTitle span'); if (rt) rt.textContent = route.source === 'tracked' ? 'Route · real orbit' : route.source === 'zones' ? 'Route · official zones' : route.source === 'yours' ? 'Route · your setting' : 'Estimated route';
    var note;
    if (route.source === 'tracked') {
      var tr = route.tracked || trackedOrbitInfo(r);
      note = 'Real orbit tracked by CelesTrak: ' + tr.name + ' (' + tr.id + (tr.pieces > 1 ? ', 1 of ' + tr.pieces + ' objects' : '') + '), inclination ' + tr.incl.toFixed(1) + '°, ' +
        Math.round(tr.perigee) + ' × ' + Math.round(tr.apogee) + ' km. The climb to orbit is modelled. ';
    } else if (route.source === 'zones') {
      note = 'Direction from the official hazard areas (' + r.areaAz.from + (r.areaAz.label ? ', area ' + r.areaAz.label : '') + ', ' + Math.round(r.areaAz.km) + ' km out): ' + dirTxt + ', inclination ' + route.incl.toFixed(1) + '°. ' +
        (p.exact && !r.zonesOverride ? 'Matches the mission: ' + p.reason + '. ' : '') +
        (r.zonesOverride ? 'The zones differ from the usual orbit for this mission (' + p.reason + '), so the zones are used. ' : '');
    } else if (route.source === 'yours') {
      note = 'Your setting: ' + dirTxt + ', inclination ' + route.incl.toFixed(1) + '°. ';
    } else {
      note = 'Estimate: ' + p.reason + '. ';
      if (p.kind !== 'vertical') note += dirTxt + ', inclination ' + route.incl.toFixed(1) + '°. ';
      if (state.warnings && p.kind !== 'vertical' && !isOver(s)) note += 'No official hazard areas found for this launch yet (they usually appear 3–10 days before). ';
    }
    if (p.kind === 'orbit' && route.source !== 'tracked') note += 'Orbit period about ' + Math.round(route.periodMin) + ' min; each lap passes about ' + Math.round(route.periodMin * 0.25) + '° further west. ';
    if (p.highOrbitNote) note += p.highOrbitNote + ' ';
    if (route.landing && r.booster && r.booster.landing) note += 'Booster landing point from Launch Library' + (r.booster.landing.lat != null ? '' : ' (distance along the ascent line)') + '. ';
    if (!s.full) note += 'Timeline and booster landing appear once full details load. ';
    if (s.flightclub) note += 'A real simulation is available on Flight Club (in Watch & read).';
    else if (p.kind !== 'vertical' && route.source !== 'tracked') note += route.source === 'zones' ? 'The red areas are where parts fall; the line between them is modelled.' : 'Actual flights can turn ("dogleg") after launch, so treat this as the general direction.';
    $('#routeNote').textContent = note;

    if (fit) fitRoute(route, false);
  }

  function fitRoute(route, full) {
    route = route || state.route.last;
    if (!route) return;
    var pts = route.ascent.slice();
    if (route.landing) pts.push(route.landing);
    (state.route.hazard || []).forEach(function (m) { if (m.warning.kind === 'launch' || full) pts = pts.concat(unwrap(m.area.pts.map(function (p) { return [p[0], p[1]]; }), state.route.s.pad.lon)); });
    var hasZones = (state.route.hazard || []).some(function (m) { return m.warning.kind === 'launch'; });
    if (full || state.route.profile.kind !== 'orbit') pts = pts.concat(route.orbit);
    else if (!hasZones) pts = pts.concat(route.orbit.slice(0, Math.ceil(route.orbit.length * 0.08)));
    if (pts.length < 2) { map.setView([state.route.s.pad.lat, state.route.s.pad.lon], 7); return; }
    map.fitBounds(L.latLngBounds(pts), { padding: [24, 24], maxZoom: 7, animate: false });
  }

  function stopPlay() {
    if (playTimer) { cancelAnimationFrame(playTimer); playTimer = null; }
    var b = $('#playBtn'); if (b) b.textContent = '▶ Play';
    var c = $('#tclock'); if (c) c.classList.add('hidden');
    if (state.route && state.route.playMarker && map) { map.removeLayer(state.route.playMarker); state.route.playMarker = null; }
  }
  function togglePlay() {
    if (playTimer) { stopPlay(); return; }
    var r = state.route, route = r.last;
    if (!route || r.profile.kind === 'vertical') return;
    var T = (r.insertionSec || (r.profile.kind === 'suborbital' ? 360 : 540));
    var end = r.profile.kind === 'orbit' ? T + route.periodMin * 60 * r.orbits : (r.profile.kind === 'suborbital-long' ? r.profile.durationMin * 60 : T);
    var m = L.marker(route.at(0), { icon: divIcon('mk-rocket', 16), keyboard: false }).addTo(map);
    r.playMarker = m;
    var clock = $('#tclock'); clock.classList.remove('hidden');
    $('#playBtn').textContent = '■ Stop';
    var t0 = performance.now();
    // ~10 s for the ascent, then faster so an orbit takes ~20 s
    function simTime(ms) {
      var s = ms / 1000;
      if (s <= 10) return T * s / 10;
      return T + (s - 10) * (route.periodMin * 60 / 20);
    }
    function step(now) {
      var t = simTime(now - t0);
      if (t > end) t = end;
      m.setLatLng(route.at(t));
      clock.textContent = fmtRel(t);
      if (t >= end) { playTimer = null; $('#playBtn').textContent = '▶ Play'; return; }
      playTimer = requestAnimationFrame(step);
    }
    playTimer = requestAnimationFrame(step);
  }

  /* ---------- events ---------- */

  document.addEventListener('click', function (ev) {
    var t = ev.target.closest ? ev.target : null;
    if (!t) return;
    var b;
    if ((b = t.closest('[data-tab]'))) {
      state.tab = b.getAttribute('data-tab');
      $$('[data-tab]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
      state.region = 'all';
      renderStatus(); renderList();
      var L = state.lists[state.tab];
      if (!L || minsAgo(L.ts) > AUTO_REFRESH_MIN) refresh(state.tab, true);
    } else if ((b = t.closest('[data-region]'))) {
      state.region = b.getAttribute('data-region'); renderList();
    } else if ((b = t.closest('[data-dir]'))) {
      var rr = state.route, cur = rr.last;
      if (cur && !rr.edited) rr.incl = cur.incl;
      rr.dir = b.getAttribute('data-dir'); rr.edited = true; stopPlay(); drawRoute(true);
    } else if ((b = t.closest('[data-orbits]'))) {
      state.route.orbits = +b.getAttribute('data-orbits'); stopPlay(); drawRoute(false); fitRoute(null, true);
    } else if ((b = t.closest('[data-mapmode]'))) {
      mapMode = b.getAttribute('data-mapmode');
      $$('[data-mapmode]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
      setTiles(); drawRoute(false);
    } else if ((b = t.closest('[data-tz]'))) {
      state.tz = b.getAttribute('data-tz'); save('tz', state.tz);
      $$('[data-tz]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
      route();
    } else if (t.closest('#resetRoute')) { state.route.edited = false; stopPlay(); drawRoute(true); }
    else if (t.closest('#playBtn')) togglePlay();
    else if (t.closest('#fitBtn')) fitRoute(null, true);
  });
  document.addEventListener('input', function (ev) {
    if (ev.target.id === 'incl') { var rr = state.route; if (!rr.edited && rr.last) rr.dir = rr.last.dir; rr.incl = +ev.target.value; rr.edited = true; stopPlay(); drawRoute(false); }
    if (ev.target.id === 'q') { state.q = ev.target.value; renderList(); }
  });

  $('#refreshBtn').addEventListener('click', function () { refresh(state.tab, false); });

  function themeLabel() { $('#themeBtn').textContent = night() ? '☀ Day' : '☾ Night'; }
  $('#themeBtn').addEventListener('click', function () {
    var t = night() ? 'day' : 'night';
    document.documentElement.setAttribute('data-theme', t);
    try { localStorage.setItem('launches.theme', t); } catch (e) {}
    themeLabel();
    if (map && state.route && !$('#detailView').classList.contains('hidden')) { buildMap(); drawRoute(false); fitRoute(null, false); }
    if (window.SkyUI) SkyUI.onTheme();
    if (window.ReentryUI) ReentryUI.onTheme();
  });

  // Settings
  function openSheet() {
    $('#apiKey').value = state.apiKey || '';
    $('#cartoKey').value = state.cartoKey || '';
    $$('[data-tz]').forEach(function (x) { x.setAttribute('aria-pressed', String(x.getAttribute('data-tz') === state.tz)); });
    if (window.ReentryUI) $('#reSettings').innerHTML = ReentryUI.settingsHtml();
    $('#about').innerHTML = 'Launch data: <a data-ext href="https://thespacedevs.com/llapi">The Space Devs · Launch Library 2</a>. ' +
      'Maps: © OpenStreetMap contributors, © CARTO; satellite imagery © Esri. World outline: Natural Earth. ' +
      'Hazard areas: NGA navigational warnings (msi.nga.mil). Tracked orbits: CelesTrak (celestrak.org). ' +
      'Reentry predictions: The Aerospace Corporation (CORDS) and Space-Track.org (US Space Command). ' +
      'Routes combine these with a model worked out on this device from the pad, the target orbit and the mission. Launches v' + VERSION + '.';
    $('#sheet').classList.remove('hidden');
  }
  $('#settingsBtn').addEventListener('click', openSheet);
  $('#sheetClose').addEventListener('click', function () { $('#sheet').classList.add('hidden'); });
  $('#sheet').addEventListener('click', function (e) { if (e.target.id === 'sheet') $('#sheet').classList.add('hidden'); });
  $('#saveKey').addEventListener('click', function () {
    state.apiKey = $('#apiKey').value.trim(); save('apiKey', state.apiKey);
    if (window.ReentryUI) ReentryUI.saveSettings();
    var ck = $('#cartoKey').value.trim().replace(/^.*[?&]key=/, '');
    var mapChanged = ck !== state.cartoKey;
    state.cartoKey = ck; save('cartoKey', ck);
    toast('Saved' + (state.apiKey ? ' · Launch Library key in use' : '') + (ck ? ' · CARTO map key in use' : '')); renderStatus();
    if (mapChanged && map) setTiles();
    if (mapChanged && window.SkyUI) SkyUI.onTheme();
    $('#sheet').classList.add('hidden');
  });
  $('#clearCache').addEventListener('click', function () {
    ['list.upcoming', 'list.previous', 'details', 'throttle', 'warnings', 'tracked', 'reentry.aero', 'reentry.st', 'reentry.st2', 'reentry.st3', 'reentry.data', 'reentry.near', 'reentry.aeroBlocked'].forEach(function (k) { try { localStorage.removeItem(KEY + k); } catch (e) {} });
    state.lists = { upcoming: null, previous: null }; state.details = {}; state.throttle = null; state.warnings = null; state.tracked = null;
    toast('Saved launches cleared'); renderStatus(); renderList();
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !$('#sheet').classList.contains('hidden')) $('#sheet').classList.add('hidden');
    else if (e.key === 'Escape' && location.hash.indexOf('#/launch/') === 0) location.hash = '#/';
    if (e.altKey && e.key === 'ArrowLeft' && /^#\/(launch|transit|train|pass|reentry)\//.test(location.hash)) history.back();
    if ((e.key === 'F5' || (e.ctrlKey && e.key.toLowerCase() === 'r')) && /^(#\/?)?$/.test(location.hash)) { e.preventDefault(); refresh(state.tab, false); }
  });

  /* ---------- routing ---------- */

  function setMainTab(h) {
    var tab = /^#\/transit/.test(h) ? 'transits' : /^#\/(train|pass)/.test(h) ? 'trains' : /^#\/reentr/.test(h) ? 'reentries' : 'launches';
    $$('[data-main]').forEach(function (b) { b.setAttribute('aria-current', b.getAttribute('data-main') === tab ? 'page' : 'false'); });
    $('#title').textContent = tab === 'transits' ? 'Transits_' : tab === 'trains' ? 'Trains_' : tab === 'reentries' ? 'Reentries_' : 'Launches_';
  }
  function route() {
    var h = location.hash || '#/';
    setMainTab(h);
    if (window.ReentryUI && ReentryUI.handles(h)) {
      stopPlay();
      if (map) { map.remove(); map = null; }
      $('#listView').classList.add('hidden'); $('#detailView').classList.add('hidden'); $('#detailView').innerHTML = '';
      $('#listBar').classList.add('hidden');
      if (window.SkyUI) SkyUI.hide();
      ReentryUI.show(h);
      return;
    }
    if (window.ReentryUI) ReentryUI.hide();
    if (window.SkyUI && SkyUI.handles(h)) {
      stopPlay();
      if (map) { map.remove(); map = null; }
      $('#listView').classList.add('hidden'); $('#detailView').classList.add('hidden'); $('#detailView').innerHTML = '';
      $('#listBar').classList.add('hidden');
      SkyUI.show(h);
      return;
    }
    if (window.SkyUI) SkyUI.hide();
    var m = /^#\/launch\/(.+)$/.exec(h);
    if (m) { showDetail(decodeURIComponent(m[1])); return; }
    stopPlay();
    if (map) { map.remove(); map = null; }
    $('#detailView').classList.add('hidden');
    $('#detailView').innerHTML = '';
    $('#listView').classList.remove('hidden');
    $('#listBar').classList.remove('hidden');
    renderStatus(); renderList();
  }
  window.addEventListener('hashchange', route);

  // Countdowns
  setInterval(function () {
    $$('[data-net]').forEach(function (el) { el.textContent = countdown(el.getAttribute('data-net')); });
  }, 1000);
  setInterval(renderStatus, 30000);

  /* ---------- start ---------- */

  $('#ver').textContent = 'v' + VERSION + (TAURI ? ' · Windows' : NATIVE ? ' · Android' : '');
  themeLabel();
  if (!window.SkyUI) route();
  var L0 = state.lists.upcoming;
  if (!L0 || minsAgo(L0.ts) > AUTO_REFRESH_MIN) refresh('upcoming', true);
  else fetchWarnings().then(function () { if (location.hash.indexOf('#/launch/') !== 0) renderList(); }).catch(function () {});

  window.__launches = {
    state: state, refresh: refresh, slim: slim,
    // shared with sky-ui.js (Transits and Trains)
    esc: esc, toast: toast, fmtDate: fmtDate, tzLabel: tzLabel, compass: compass, cssVar: cssVar, night: night,
    httpGet: httpGet, httpPost: httpPost, native: NATIVE, tauri: TAURI, load: load, save: save, minsAgo: minsAgo, agoText: agoText, openExternal: openExternal,
    makeTiles: makeTiles, addOutline: addOutline, divIcon: divIcon, fetchTracked: fetchTracked,
    launchByDes: function (des) {
      var all = [].concat(state.lists.previous ? state.lists.previous.items : [], state.lists.upcoming ? state.lists.upcoming.items : []);
      for (var i = 0; i < all.length; i++) if (all[i].des === des) return all[i];
      return null;
    }
  };
  if (window.ReentryUI) ReentryUI.init(window.__launches);
  if (window.SkyUI) { SkyUI.init(window.__launches); route(); }
  else if (window.ReentryUI) route();
})();
