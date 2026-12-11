/*
 * Launches — Transits and Trains screens.
 *
 *   #/transits          search satellite transits of the Sun and Moon
 *   #/transit/<n>       one transit: map with centerline and strip, disc drawing
 *   #/trains            Starlink trains: recent launches and visible passes
 *   #/train/<des>       one train: live map, passes
 *   #/pass/<des>/<n>    one pass: sky chart, ground track, times
 *
 * The maths lives in sky.js, transits.js and trains.js; this file is the
 * interface. app.js calls SkyUI.init() with its shared helpers.
 */
(function () {
  'use strict';
  var api = null, $ = function (s, el) { return (el || document).querySelector(s); };
  var $$ = function (s, el) { return Array.prototype.slice.call((el || document).querySelectorAll(s)); };
  var CT = 'https://celestrak.org/NORAD/elements/gp.php';
  var SAT_MAX_AGE_MIN = 360;
  var DEFAULT_SATS = [25544, 48274, 20580];

  var S = {
    loc: null, places: [], topt: null, tres: null, sats: {},
    map: null, mapEl: null, live: null, passes: null, busy: false, view: null, picking: null
  };

  /* ---------- helpers ---------- */
  function esc(x) { return api.esc(x); }
  function iso(ms) { return new Date(ms).toISOString(); }
  function zone() { return api.state.tz === 'utc' ? 'UTC' : api.tzLabel; }
  function tFull(ms, tenths) {
    var s = api.fmtDate(iso(ms), { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
    if (tenths) s += '.' + Math.floor((ms % 1000 + 1000) % 1000 / 100);
    return s;
  }
  function tDay(ms) { return api.fmtDate(iso(ms), { weekday: 'short', day: 'numeric', month: 'short' }); }
  function tHM(ms) { return api.fmtDate(iso(ms), { hour: '2-digit', minute: '2-digit', hour12: false }); }
  function deg(x, d) { return (x == null || !isFinite(x)) ? '–' : x.toFixed(d || 0) + '°'; }
  function km(x) { return x < 10 ? x.toFixed(2) + ' km' : x < 100 ? x.toFixed(1) + ' km' : Math.round(x) + ' km'; }
  function cmp(az) { return api.compass(az); }
  function dur(sec) { return sec < 60 ? Math.round(sec) + ' s' : Math.floor(sec / 60) + ' min ' + (Math.round(sec % 60) ? Math.round(sec % 60) + ' s' : ''); }
  function bodyName(b) { return b === 'sun' ? 'Sun' : 'Moon'; }
  function obs() { return S.loc ? Sky.observer(S.loc.lat, S.loc.lon, (S.loc.alt || 0) / 1000) : null; }
  function satName(n) { var k = Transits.KNOWN[n]; return k ? k.name : (S.sats[n] && S.sats[n].omm ? S.sats[n].omm.OBJECT_NAME : '#' + n); }
  function trainName(des) {
    var l = api.launchByDes(des);
    if (l && l.mission && l.mission.name) return l.mission.name;
    return 'Starlink ' + des;
  }

  /* ---------- maps ---------- */
  function newMap(id, mode) {
    killMap();
    var el = document.getElementById(id);
    if (!el) return null;
    var m = L.map(el, { minZoom: 1, maxZoom: 16, zoomSnap: 0.5, zoomAnimation: false, fadeAnimation: false, markerZoomAnimation: false, worldCopyJump: false });
    m.attributionControl.setPrefix('');
    api.addOutline(m);
    api.makeTiles(mode || 'map', 'Orbits: CelesTrak').addTo(m);
    S.map = m;
    return m;
  }
  function killMap() {
    if (S.live) { clearInterval(S.live); S.live = null; }
    if (S.map) { S.map.off(); S.map.remove(); S.map = null; }
  }
  function you(m, label) {
    if (!S.loc) return;
    L.marker([S.loc.lat, S.loc.lon], { icon: api.divIcon('mk-you', 16), keyboard: false }).bindTooltip(esc(label || S.loc.name || 'You'), { direction: 'top' }).addTo(m);
  }

  /* ---------- storage ---------- */
  function loadAll() {
    S.loc = api.load('loc', null);
    S.places = api.load('places', []);
    S.topt = api.load('transitOpts', { sats: DEFAULT_SATS.slice(), custom: [], bodies: ['sun', 'moon'], days: 7, radius: 50 });
    if (!S.topt.trains) S.topt.trains = [];
    S.tres = api.load('transitResults', null);
    S.tmode = api.load('transitMode', 'sat');
    S.aopt = api.load('aircraftOpts', { bodies: ['sun', 'moon'], radius: 60, alerts: true });
    S.sats = api.load('satOmm', {});
  }
  function setLoc(l, quiet) {
    S.loc = { name: l.name || 'My spot', lat: +(+l.lat).toFixed(5), lon: +(+l.lon).toFixed(5), alt: Math.round(+l.alt || 0) };
    api.save('loc', S.loc);
    S.passes = null;
    if (!quiet) api.toast('Location: ' + S.loc.name);
  }

  /* ---------- location panel ---------- */
  function locPanel() {
    var l = S.loc;
    var opts = S.places.map(function (p, i) { return '<option value="' + i + '">' + esc(p.name) + '</option>'; }).join('');
    return '<section class="panel loc">' +
      '<h3><span>Your location</span><span>' + (l ? esc(l.name) : 'not set') + '</span></h3>' +
      (l ? '<div class="locline"><b>' + l.lat.toFixed(4) + ', ' + l.lon.toFixed(4) + '</b> · ' + l.alt + ' m</div>' : '<div class="note">Set where you will observe from. Transit strips are only a few km wide, so the spot matters.</div>') +
      '<div class="links">' +
        '<button class="btn" type="button" data-loc="gps">◎ GPS</button>' +
        '<button class="btn" type="button" data-loc="pick">Pick on map</button>' +
        '<button class="btn" type="button" data-loc="edit">Search / type</button>' +
        (S.places.length ? '<label class="sr" for="placeSel">Saved places</label><select class="btn sel" id="placeSel"><option value="">Saved places…</option>' + opts + '</select>' : '') +
      '</div>' +
      '<div id="locBox"></div>' +
      '</section>';
  }
  function locEditor() {
    var l = S.loc || { name: '', lat: '', lon: '', alt: 0 };
    $('#locBox').innerHTML =
      '<div class="field"><label for="locQ">Search a place</label><div class="row2"><input id="locQ" type="search" placeholder="Cabo Espichel, Sintra…" autocomplete="off"><button class="btn" type="button" data-loc="find">Find</button></div><div id="locHits"></div></div>' +
      '<div class="grid3">' +
        '<div class="field"><label for="locLat">Latitude</label><input id="locLat" inputmode="decimal" value="' + esc(l.lat) + '"></div>' +
        '<div class="field"><label for="locLon">Longitude</label><input id="locLon" inputmode="decimal" value="' + esc(l.lon) + '"></div>' +
        '<div class="field"><label for="locAlt">Height (m)</label><input id="locAlt" inputmode="numeric" value="' + esc(l.alt) + '"></div>' +
      '</div>' +
      '<div class="field"><label for="locName">Name</label><input id="locName" value="' + esc(l.name) + '" placeholder="Home, Cabo da Roca…"></div>' +
      '<div class="links"><button class="btn primary" type="button" data-loc="use">Use</button><button class="btn" type="button" data-loc="savePlace">Use and save place</button>' +
      (S.places.length ? '<button class="btn" type="button" data-loc="delPlace">Delete saved place…</button>' : '') + '</div>';
  }
  function locPicker() {
    $('#locBox').innerHTML = '<div class="note">Tap the map where you will stand.</div><div class="mapwrap"><div id="pickMap" class="smallmap"></div></div>' +
      '<div class="links"><button class="btn primary" type="button" data-loc="usePick" disabled id="usePick">Use this spot</button></div>';
    var m = newMap('pickMap');
    var c = S.loc ? [S.loc.lat, S.loc.lon] : [38.72, -9.14];
    m.setView(c, S.loc ? 10 : 6);
    var mk = null;
    S.picking = null;
    m.on('click', function (e) {
      var ll = e.latlng.wrap();
      S.picking = { lat: ll.lat, lon: ll.lng };
      if (mk) mk.setLatLng(ll); else mk = L.marker(ll, { icon: api.divIcon('mk-you', 16) }).addTo(m);
      $('#usePick').disabled = false;
    });
  }
  function gps() {
    if (!navigator.geolocation) { api.toast('This device has no location service'); return; }
    api.toast('Finding your position…', 2500);
    navigator.geolocation.getCurrentPosition(function (p) {
      setLoc({ name: 'GPS position', lat: p.coords.latitude, lon: p.coords.longitude, alt: p.coords.altitude != null ? p.coords.altitude : (S.loc ? S.loc.alt : 0) });
      rerender();
    }, function (e) {
      api.toast(e.code === 1 ? 'Location permission refused. Allow it in the app settings, or pick on the map.' : 'Could not get a GPS position: ' + e.message, 5000);
    }, { enableHighAccuracy: true, timeout: 20000, maximumAge: 60000 });
  }
  function findPlace() {
    var q = ($('#locQ').value || '').trim();
    if (!q) return;
    $('#locHits').innerHTML = '<div class="note">Searching…</div>';
    api.httpGet('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=6&q=' + encodeURIComponent(q)).then(function (r) {
      var a = JSON.parse(r.text || '[]');
      if (!a.length) { $('#locHits').innerHTML = '<div class="note">Nothing found.</div>'; return; }
      $('#locHits').innerHTML = '<ul class="hits">' + a.map(function (h, i) {
        return '<li><button type="button" class="hit" data-hit="' + i + '" data-lat="' + h.lat + '" data-lon="' + h.lon + '" data-name="' + esc(h.name || h.display_name.split(',')[0]) + '">' + esc(h.display_name) + '</button></li>';
      }).join('') + '</ul><div class="note">Place search: © OpenStreetMap contributors (Nominatim).</div>';
    }).catch(function () { $('#locHits').innerHTML = '<div class="note">Place search is not reachable. Type the coordinates instead.</div>'; });
  }
  function onLocClick(t) {
    var b = t.closest('[data-loc]');
    if (b) {
      var a = b.getAttribute('data-loc');
      if (a === 'gps') gps();
      else if (a === 'edit') locEditor();
      else if (a === 'pick') locPicker();
      else if (a === 'find') findPlace();
      else if (a === 'usePick' && S.picking) { setLoc({ name: 'Map pin', lat: S.picking.lat, lon: S.picking.lon, alt: S.loc ? S.loc.alt : 0 }); rerender(); }
      else if (a === 'use' || a === 'savePlace') {
        var la = parseFloat(($('#locLat').value || '').replace(',', '.')), lo = parseFloat(($('#locLon').value || '').replace(',', '.'));
        if (!isFinite(la) || !isFinite(lo) || Math.abs(la) > 90 || Math.abs(lo) > 180) { api.toast('Latitude −90…90 and longitude −180…180, in decimal degrees'); return; }
        var l = { name: ($('#locName').value || '').trim() || 'My spot', lat: la, lon: lo, alt: parseFloat($('#locAlt').value) || 0 };
        setLoc(l);
        if (a === 'savePlace') {
          S.places = S.places.filter(function (p) { return p.name !== S.loc.name; }).concat([S.loc]);
          api.save('places', S.places);
        }
        rerender();
      } else if (a === 'delPlace') {
        var n = ($('#locName').value || '').trim();
        var before = S.places.length;
        S.places = S.places.filter(function (p) { return p.name !== n; });
        api.save('places', S.places);
        api.toast(before !== S.places.length ? 'Deleted "' + n + '"' : 'Type the name of the saved place to delete in Name');
        if (before !== S.places.length) rerender();
      }
      return true;
    }
    var h = t.closest('[data-hit]');
    if (h) {
      $('#locLat').value = (+h.getAttribute('data-lat')).toFixed(5);
      $('#locLon').value = (+h.getAttribute('data-lon')).toFixed(5);
      $('#locName').value = h.getAttribute('data-name');
      $('#locHits').innerHTML = '';
      return true;
    }
    return false;
  }

  /* ---------- satellite orbits for transits ---------- */
  function satOmm(norad, force) {
    var c = S.sats[norad];
    if (c && !force && api.minsAgo(c.ts) < SAT_MAX_AGE_MIN) return Promise.resolve(c);
    if (c && force && api.minsAgo(c.ts) < 120) return Promise.resolve(c); // CelesTrak asks for no more than one download per 2 h
    return api.httpGet(CT + '?CATNR=' + encodeURIComponent(norad) + '&FORMAT=json').then(function (r) {
      if (r.status !== 200) throw new Error('CelesTrak ' + r.status);
      var a = JSON.parse(r.text);
      if (!a || !a.length) throw new Error('No orbit for satellite ' + norad);
      S.sats[norad] = { ts: Date.now(), omm: a[0] };
      api.save('satOmm', S.sats);
      return S.sats[norad];
    }).catch(function (e) {
      if (c) return c; // keep the older orbit
      throw e;
    });
  }

  /* ---------- TRANSITS ---------- */
  function modeSeg() {
    return '<div class="seg modes" role="group" aria-label="What to look for">' +
      '<button type="button" data-tmode="sat" aria-pressed="' + (S.tmode !== 'air') + '">Satellites</button>' +
      '<button type="button" data-tmode="air" aria-pressed="' + (S.tmode === 'air') + '">✈ Aircraft · live</button></div>';
  }

  function renderTransits() {
    if (S.tmode === 'air') { renderAircraft(); return; }
    var o = S.topt, v = $('#skyView');
    var satChips = DEFAULT_SATS.concat(o.custom).map(function (n) {
      return '<button type="button" class="chip" data-tsat="' + n + '" aria-pressed="' + (o.sats.indexOf(n) >= 0) + '">' + esc(satName(n)) + '</button>';
    }).join('');
    var orbitAge = DEFAULT_SATS.map(function (n) { return S.sats[n] ? api.minsAgo(S.sats[n].ts) : Infinity; });
    var oldest = Math.max.apply(null, orbitAge);
    v.innerHTML = modeSeg() + locPanel() +
      '<section class="panel"><h3><span>Find transits</span><span>Sun · Moon</span></h3>' +
        '<div class="ctl"><span class="lbl">Satellites</span><div class="chips wrap">' + satChips + '</div>' +
          '<div class="row2"><input id="addNorad" inputmode="numeric" placeholder="Other satellite: NORAD number" aria-label="Other satellite NORAD number"><button class="btn" type="button" id="addSat">Add</button></div></div>' +
        '<div class="ctl"><span class="lbl">Starlink trains</span><div class="chips wrap" id="tTrains">' + trainChips() + '</div></div>' +
        '<div class="ctl"><span class="lbl">In front of</span><div class="chips wrap">' +
          ['sun', 'moon'].map(function (b) { return '<button type="button" class="chip" data-tbody="' + b + '" aria-pressed="' + (o.bodies.indexOf(b) >= 0) + '">' + (b === 'sun' ? '☀ Sun' : '☾ Moon') + '</button>'; }).join('') + '</div></div>' +
        '<div class="grid2">' +
          '<div class="ctl"><span class="lbl">Days ahead</span><div class="seg">' + [3, 7, 14].map(function (d) { return '<button type="button" data-tdays="' + d + '" aria-pressed="' + (o.days === d) + '">' + d + '</button>'; }).join('') + '</div></div>' +
          '<div class="ctl"><span class="lbl">Within (km)</span><div class="seg">' + [25, 50, 100, 200].map(function (d) { return '<button type="button" data-trad="' + d + '" aria-pressed="' + (o.radius === d) + '">' + d + '</button>'; }).join('') + '</div></div>' +
        '</div>' +
        '<div class="links"><button class="btn primary" type="button" id="tFind"' + (S.loc ? '' : ' disabled') + '>Find transits</button></div>' +
        '<div class="progress hidden" id="tProg"><i></i></div>' +
        '<div class="note">' + (isFinite(oldest) ? 'Orbits from CelesTrak, updated ' + api.agoText(Date.now() - oldest * 60000) + '. ' : '') +
          'Predictions are best within 2–3 days of the orbit update: re-check on the day, the ISS sometimes raises its orbit. Never look at the Sun without a proper solar filter.</div>' +
      '</section>' +
      '<div id="tResults"></div>';
    renderTransitResults();
    if (!S.trainList) trainData(false).then(function (G) {
      S.trainList = G.groups.map(function (g) { return { g: g, inf: Trains.info(g, Date.now()) }; })
        .filter(function (x) { return x.inf.state !== 'dispersed' || (x.inf.ageDays != null && x.inf.ageDays < 21); });
      var live = S.trainList.map(function (x) { return x.g.des; });
      S.topt.trains = S.topt.trains.filter(function (d) { return live.indexOf(d) >= 0; });
      var el = $('#tTrains'); if (el) el.innerHTML = trainChips();
    }).catch(function () { S.trainList = []; var el = $('#tTrains'); if (el) el.innerHTML = trainChips(); });
  }

  function trainChips() {
    if (!S.trainList) return '<span class="note">Loading recent Starlink launches…</span>';
    if (!S.trainList.length) return '<span class="note">No Starlink train is flying right now (none launched in the last three weeks is still bunched up).</span>';
    return S.trainList.map(function (x) {
      return '<button type="button" class="chip" data-ttrain="' + esc(x.g.des) + '" aria-pressed="' + (S.topt.trains.indexOf(x.g.des) >= 0) + '">🚂 ' + esc(trainName(x.g.des)) +
        '<span class="n">' + (x.inf.ageDays != null ? Math.round(x.inf.ageDays) + 'd' : '') + ' · ' + x.g.sats.length + '</span></button>';
    }).join('');
  }

  function renderTransitResults() {
    var el = $('#tResults'); if (!el) return;
    var R = S.tres;
    if (!R) { el.innerHTML = ''; return; }
    var fresh = R.events.filter(function (e) { return e.t > Date.now() - 3600e3; });
    var head = '<div class="day"><span>' + fresh.length + ' transit' + (fresh.length === 1 ? '' : 's') + ' within ' + R.radius + ' km of ' + esc(R.locName) + '</span><span>' + api.agoText(R.ts) + '</span></div>';
    if (!fresh.length) { el.innerHTML = head + '<div class="empty">None in the next ' + R.days + ' days. Try a wider radius, more days, or both bodies.</div>'; return; }
    el.innerHTML = head + '<div class="grid">' + fresh.map(function (e) {
      if (e.type === 'train') return trainCard(e, R.events.indexOf(e));
      var i = R.events.indexOf(e), y = e.fromYou;
      var here = y && y.insideDisc;
      return '<a class="card tcard" href="#/transit/' + i + '">' +
        '<span class="row"><span class="badge ' + (e.body === 'sun' ? 'st-sun' : 'st-moon') + '">' + esc(e.satName) + ' × ' + bodyName(e.body) + '</span>' + (here ? '<span class="badge st-go">From your spot</span>' : '') + '</span>' +
        '<span class="bigtime">' + tFull(e.t, true) + '</span>' +
        '<span class="when">' + esc(tDay(e.t)) + ' · ' + esc(zone()) + '</span>' +
        '<span class="mission">' + (here ? 'Visible where you are · ' + y.duration.toFixed(2) + ' s' : km(e.distKm) + ' ' + cmp(e.bearing) + ' to the centerline') + '</span>' +
        '<span class="meta"><span>' + e.duration.toFixed(2) + ' s across · strip ' + km(e.widthKm) + ' wide</span><span>' + bodyName(e.body) + ' ' + deg(e.bodyPos.el) + ' high, ' + cmp(e.bodyPos.az) + (e.body === 'moon' && e.moonIllum != null ? ' · ' + Math.round(e.moonIllum * 100) + '% lit' : '') + (e.body === 'moon' && e.sunAlt > -6 ? ' · daylight' : '') + '</span></span>' +
        '</a>';
    }).join('') + '</div>';
  }

  function trainCard(e, i) {
    return '<a class="card tcard" href="#/transit/' + i + '">' +
      '<span class="row"><span class="badge ' + (e.body === 'sun' ? 'st-sun' : 'st-moon') + '">🚂 ' + esc(e.satName) + ' × ' + bodyName(e.body) + '</span>' + (e.nAtYou ? '<span class="badge st-go">' + e.nAtYou + ' from your spot</span>' : '') + '</span>' +
      '<span class="bigtime">' + tFull(e.t, true) + '</span>' +
      '<span class="when">' + esc(tDay(e.t)) + ' · ' + esc(zone()) + '</span>' +
      '<span class="mission">' + e.nAtSpot + ' of ' + e.n + ' satellites cross from one spot, ' + km(e.distKm) + ' ' + cmp(e.bearing) + '</span>' +
      '<span class="meta"><span>Crossings spread over ' + dur(Math.max(0, (e.tEnd - e.t) / 1000)) + ' · strips ~' + km(e.widthKm) + ' wide</span><span>' + bodyName(e.body) + ' ' + deg(e.bodyPos.el) + ' high, ' + cmp(e.bodyPos.az) + (e.body === 'moon' && e.moonIllum != null ? ' · ' + Math.round(e.moonIllum * 100) + '% lit' : '') + '</span></span>' +
      '</a>';
  }

  async function runTransitSearch() {
    if (S.busy || !S.loc) return;
    var o = S.topt;
    if ((!o.sats.length && !o.trains.length) || !o.bodies.length) { api.toast('Choose at least one satellite or train, and the Sun or Moon'); return; }
    S.busy = true;
    var btn = $('#tFind'), prog = $('#tProg');
    btn.disabled = true; btn.textContent = 'Getting orbits…'; prog.classList.remove('hidden');
    try {
      var got = await Promise.all(o.sats.map(function (n) { return satOmm(n).catch(function () { return null; }); }));
      var sats = [];
      got.forEach(function (c, i) {
        if (!c) return;
        var rec = Sky.satrecFromOmm(c.omm), n = o.sats[i], k = Transits.KNOWN[n];
        if (rec) sats.push({ norad: n, name: k ? k.name : c.omm.OBJECT_NAME, size: k ? k.size : null, rec: rec });
      });
      var trains = (S.trainList || []).filter(function (x) { return o.trains.indexOf(x.g.des) >= 0; });
      if (!sats.length && !trains.length) throw new Error('No orbits could be downloaded (no internet?)');
      btn.textContent = 'Searching…';
      var stages = (sats.length ? 1 : 0) + trains.length, stage = 0;
      var bar = function (f) { var i = $('#tProg i'); if (i) i.style.width = Math.round((stage + f) / stages * 100) + '%'; };
      var start = Date.now() - 600000, ev = [];
      if (sats.length) {
        ev = await Transits.search({ sats: sats, bodies: o.bodies, obs: obs(), startMs: start, days: o.days, radiusKm: o.radius, onProgress: bar });
        stage++;
      }
      for (var ti = 0; ti < trains.length; ti++) {
        var g = trains[ti].g;
        var tsats = g.sats.map(function (x) { return { norad: x.norad, name: x.name, size: 30, rec: x.rec }; });
        var tev = await Transits.searchTrain({ sats: tsats, bodies: o.bodies, obs: obs(), startMs: start, days: o.days, radiusKm: o.radius, onProgress: bar, des: g.des, label: trainName(g.des) });
        ev = ev.concat(tev);
        stage++;
      }
      ev.sort(function (a, b) { return a.t - b.t; });
      S.tres = { ts: Date.now(), locName: S.loc.name, loc: S.loc, radius: o.radius, days: o.days, events: ev };
      if (!api.save('transitResults', S.tres)) api.save('transitResults', null);
      if (got.some(function (c) { return !c; })) api.toast('Some orbits could not be downloaded; those satellites were skipped.', 4500);
    } catch (e) {
      api.toast(String(e.message || e), 5000);
    }
    S.busy = false;
    if (location.hash === '#/transits') renderTransits();
  }

  function onTransitClick(t) {
    var b;
    if ((b = t.closest('[data-tsat]'))) {
      var n = +b.getAttribute('data-tsat'), i = S.topt.sats.indexOf(n);
      if (i >= 0) S.topt.sats.splice(i, 1); else S.topt.sats.push(n);
      b.setAttribute('aria-pressed', String(i < 0)); api.save('transitOpts', S.topt); return true;
    }
    if ((b = t.closest('[data-ttrain]'))) {
      var d = b.getAttribute('data-ttrain'), k = S.topt.trains.indexOf(d);
      if (k >= 0) S.topt.trains.splice(k, 1); else S.topt.trains.push(d);
      b.setAttribute('aria-pressed', String(k < 0)); api.save('transitOpts', S.topt); return true;
    }
    if ((b = t.closest('[data-tbody]'))) {
      var bd = b.getAttribute('data-tbody'), j = S.topt.bodies.indexOf(bd);
      if (j >= 0) S.topt.bodies.splice(j, 1); else S.topt.bodies.push(bd);
      b.setAttribute('aria-pressed', String(j < 0)); api.save('transitOpts', S.topt); return true;
    }
    if ((b = t.closest('[data-tdays]'))) { S.topt.days = +b.getAttribute('data-tdays'); api.save('transitOpts', S.topt); $$('[data-tdays]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); }); return true; }
    if ((b = t.closest('[data-trad]'))) { S.topt.radius = +b.getAttribute('data-trad'); api.save('transitOpts', S.topt); $$('[data-trad]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); }); return true; }
    if (t.closest('#tFind')) { runTransitSearch(); return true; }
    if (t.closest('#addSat')) {
      var v = parseInt(($('#addNorad').value || '').trim(), 10);
      if (!(v > 0 && v < 1e6)) { api.toast('Type the satellite\'s NORAD catalogue number, e.g. 25544 for the ISS'); return true; }
      api.toast('Getting the orbit of #' + v + '…', 2000);
      satOmm(v, true).then(function (c) {
        if (S.topt.custom.indexOf(v) < 0 && DEFAULT_SATS.indexOf(v) < 0) S.topt.custom.push(v);
        if (S.topt.sats.indexOf(v) < 0) S.topt.sats.push(v);
        api.save('transitOpts', S.topt); api.toast('Added ' + c.omm.OBJECT_NAME); renderTransits();
      }).catch(function (e) { api.toast(String(e.message || e)); });
      return true;
    }
    return false;
  }

  /* ---------- AIRCRAFT · LIVE ---------- */
  var AIR = { timer: null, on: false, planes: [], events: [], source: '', ts: 0, err: '', sel: null, fired: {}, audio: null, wake: null, tracks: {}, map: null, layer: null, fitKey: null, tick: null };

  function renderAircraft() {
    var v = $('#skyView'), o = S.aopt, ob = obs();
    var bodies = ob ? ['sun', 'moon'].map(function (b) { var l = Sky.look(ob, Sky.bodyEcefExact(b, Date.now())); return bodyName(b) + ' ' + (l.el > 0 ? deg(l.el) + ' ' + cmp(l.az) : 'below the horizon'); }).join(' · ') : '';
    v.innerHTML = modeSeg() + locPanel() +
      '<section class="panel"><h3><span>Live aircraft</span><span id="aState">' + (AIR.on ? 'watching' : 'stopped') + '</span></h3>' +
        '<div class="ctl"><span class="lbl">In front of</span><div class="chips wrap">' +
          ['sun', 'moon'].map(function (b) { return '<button type="button" class="chip" data-abody="' + b + '" aria-pressed="' + (o.bodies.indexOf(b) >= 0) + '">' + (b === 'sun' ? '☀ Sun' : '☾ Moon') + '</button>'; }).join('') + '</div></div>' +
        '<div class="grid2">' +
          '<div class="ctl"><span class="lbl">Planes within (km)</span><div class="seg">' + [30, 60, 100].map(function (d) { return '<button type="button" data-arad="' + d + '" aria-pressed="' + (o.radius === d) + '">' + d + '</button>'; }).join('') + '</div></div>' +
          '<div class="ctl"><span class="lbl">Alerts</span><div class="seg"><button type="button" data-aalert="1" aria-pressed="' + !!o.alerts + '">Beep + vibrate</button><button type="button" data-aalert="0" aria-pressed="' + !o.alerts + '">Off</button></div></div>' +
        '</div>' +
        '<div class="links"><button class="btn primary" type="button" id="aStart"' + (S.loc ? '' : ' disabled') + '>' + (AIR.on ? '■ Stop' : '▶ Start watching') + '</button></div>' +
        '<div class="statusline" id="aStatus">' + esc(bodies) + '</div>' +
        '<div class="note">Looks 10 minutes ahead using the positions planes broadcast (ADS-B, from adsb.lol, backup adsb.fi), updated every 5 s. Lists planes that cross the disc from your spot, pass just outside it, or whose centre line is within 2 km of you. Keep the app open while you wait. The strip of a plane is only 100–300 m wide, so follow the "step" advice. Never look at the Sun without a proper solar filter.</div>' +
      '</section>' +
      '<div id="aList"></div><div id="aSel"></div>';
    AIR.map = null; AIR.layer = null; AIR.fitKey = null;
    renderAirList();
    if (AIR.on) startAir(true);
  }

  function airKey(e) { return e.hex + '|' + e.body; }

  function airCard(e) {
    var near = e.sepRadii < 1.5;
    return '<button type="button" class="card acard' + (AIR.sel === airKey(e) ? ' sel' : '') + '" data-aev="' + esc(airKey(e)) + '">' +
      '<span class="row"><span class="badge ' + (e.body === 'sun' ? 'st-sun' : 'st-moon') + '">✈ ' + esc(e.flight || e.reg || e.hex) + ' × ' + bodyName(e.body) + '</span>' +
        (e.inside ? '<span class="badge st-go">Crosses from here</span>' : near ? '<span class="badge st-tbc">Step to catch it</span>' : '') + '</span>' +
      '<span class="bigtime" data-net="' + iso(e.t) + '"></span>' +
      '<span class="when">' + tFull(e.t, true) + ' ' + esc(zone()) + '</span>' +
      '<span class="mission">' + (e.inside ? 'Across the disc ' + e.duration.toFixed(2) + ' s' : 'Passes ' + fmtArc(e.missArcmin) + ' outside the edge') + ' · ' +
        (e.inStrip ? 'you are in the strip' : 'step ' + Math.round(e.step.km * 1000) + ' m ' + cmp(e.step.bearing) + ' for the centre') + '</span>' +
      '<span class="meta"><span>' + esc([e.acType, e.reg].filter(Boolean).join(' · ') || 'Aircraft') + ' · ' + Math.round(e.altM / 0.3048 / 100) * 100 + ' ft (' + (e.altM / 1000).toFixed(1) + ' km) · ' + km(e.range) + ' away</span>' +
        '<span>Looks ' + e.sizeArcmin.toFixed(1) + '′ long vs a ' + (2 * e.radiusArcmin).toFixed(0) + '′ disc · strip ' + Math.round(2 * e.halfWidthKm * 1000) + ' m</span></span>' +
      '</button>';
  }
  function fmtArc(a) { return a >= 60 ? (a / 60).toFixed(1) + '°' : a.toFixed(1) + '′'; }

  function renderAirList() {
    var el = $('#aList'); if (!el) return;
    var now = Date.now();
    var list = AIR.events.filter(function (e) { return e.t > now - 3000; });
    if (!AIR.on && !list.length) { el.innerHTML = ''; $('#aSel').innerHTML = ''; return; }
    var head = '<div class="day"><span>Coming up · next 10 min</span><span>' + list.length + '</span></div>';
    if (!list.length) {
      el.innerHTML = head + '<div class="empty">' + (AIR.err ? esc(AIR.err) : AIR.ts ? 'No plane is heading for the ' + S.aopt.bodies.map(bodyName).join(' or ') + ' right now. Watching ' + AIR.planes.length + ' aircraft.' : 'Getting aircraft…') + '</div>';
      $('#aSel').innerHTML = ''; AIR.map = null;
      return;
    }
    if (!AIR.sel || !list.some(function (e) { return airKey(e) === AIR.sel; })) AIR.sel = airKey(list.filter(function (e) { return e.sepRadii < 1.5; })[0] || list[0]);
    el.innerHTML = head + '<div class="grid">' + list.map(airCard).join('') + '</div>';
    renderAirSel(list.filter(function (e) { return airKey(e) === AIR.sel; })[0]);
  }

  function renderAirSel(e) {
    var box = $('#aSel'); if (!box || !e) return;
    var facts = '<dl class="facts">' +
      '<dt>Time</dt><dd>' + tFull(e.t, true) + ' ' + esc(zone()) + ' (from your spot)</dd>' +
      '<dt>From you</dt><dd>' + (e.inside ? '<b>Crosses</b> ' + (e.sepRadii < 0.25 ? 'near the centre' : 'off-centre') + ', ' + e.duration.toFixed(2) + ' s' : 'Misses the edge by ' + fmtArc(e.missArcmin)) + '</dd>' +
      '<dt>Centre line</dt><dd>' + (e.inStrip && e.step.km < 0.01 ? 'You are on it' : Math.round(e.step.km * 1000) + ' m ' + cmp(e.step.bearing) + ' (' + deg(e.step.bearing) + ') · ' + e.durationCenter.toFixed(2) + ' s there, at ' + tFull(e.step.t, true)) + '</dd>' +
      '<dt>Strip</dt><dd>' + Math.round(2 * e.halfWidthKm * 1000) + ' m wide, running ' + cmp(e.along) + '–' + cmp((e.along + 180) % 360) + '</dd>' +
      '<dt>' + bodyName(e.body) + '</dt><dd>' + deg(e.bodyPos.el, 1) + ' high, ' + cmp(e.bodyPos.az) + ' (' + deg(e.bodyPos.az) + ')</dd>' +
      '<dt>Plane</dt><dd>' + esc(e.flight || '–') + ' · ' + esc(e.desc || e.acType || '') + (e.reg ? ' · ' + esc(e.reg) : '') + '<br><span class="note">' + Math.round(e.altM / 0.3048) + ' ft' + (e.geoAlt ? ' (GPS)' : ' (pressure)') + ' · ' + Math.round(e.plane.speed / 0.514444) + ' kt · ' + km(e.range) + ' away · ' + e.sizeArcmin.toFixed(1) + '′ long</span></dd>' +
      '</dl>';
    var key = airKey(e);
    if (!AIR.map || !document.getElementById('aMap')) {
      box.innerHTML = '<div class="d-grid"><div class="detail"><section class="panel"><h3><span>Where to stand</span><span id="aSelName"></span></h3>' +
        '<div class="mapwrap"><div id="aMap" class="smallmap" role="img" aria-label="Map of the plane\'s strip near you"></div></div>' +
        '<div class="legend"><span><i class="you"></i>You</span><span><i></i>Centre line</span><span><i class="strip"></i>Strip</span><span><i class="land"></i>Nearest centre point</span></div>' +
        '<div class="links"><button class="btn" type="button" id="aSetHere">Use the centre point as my spot</button></div></section></div>' +
        '<div class="detail"><section class="panel"><h3><span>Across the ' + '<span id="aBodyName"></span>' + '</span><span>path</span></h3><div id="aDisc"></div></section>' +
        '<section class="panel"><h3>Details</h3><div id="aFacts"></div></section></div></div>';
      AIR.map = newMap('aMap');
      AIR.layer = L.layerGroup().addTo(AIR.map);
      AIR.fitKey = null;
    }
    $('#aSelName').textContent = (e.flight || e.hex) + ' × ' + bodyName(e.body);
    $('#aBodyName').textContent = bodyName(e.body);
    $('#aFacts').innerHTML = facts;
    $('#aDisc').innerHTML = airDisc(e);
    var m = AIR.map, acc = api.cssVar('--accent');
    AIR.layer.clearLayers();
    // strip: centre line ± half width
    var left = [], right = [];
    e.line.forEach(function (p, i) {
      var nb = e.line[Math.min(e.line.length - 1, i + 1)], pb = e.line[Math.max(0, i - 1)], brg = Sky.bearingDeg(pb[0], pb[1], nb[0], nb[1]);
      left.push(Sky.destination(p[0], p[1], brg - 90, e.halfWidthKm)); right.push(Sky.destination(p[0], p[1], brg + 90, e.halfWidthKm));
    });
    L.polygon(left.concat(right.reverse()), { color: acc, weight: 1, fillColor: acc, fillOpacity: 0.25, interactive: false }).addTo(AIR.layer);
    L.polyline(e.line, { color: '#0a0a0a', weight: 5, opacity: 0.8, interactive: false }).addTo(AIR.layer);
    L.polyline(e.line, { color: acc, weight: 3 }).addTo(AIR.layer);
    L.marker([e.step.lat, e.step.lon], { icon: api.divIcon('mk-land', 16) }).bindTooltip('Centre · ' + tFull(e.step.t, true), { direction: 'top' }).addTo(AIR.layer);
    L.marker([S.loc.lat, S.loc.lon], { icon: api.divIcon('mk-you', 16) }).addTo(AIR.layer);
    if (AIR.fitKey !== key) {
      var pts = [[S.loc.lat, S.loc.lon], [e.step.lat, e.step.lon]];
      var b = L.latLngBounds(pts).pad(1.2), span = Math.max(0.4, e.step.km * 2.5);
      var c = L.latLng((S.loc.lat + e.step.lat) / 2, (S.loc.lon + e.step.lon) / 2);
      m.fitBounds(c.toBounds(span * 1000), { animate: false, maxZoom: 17 });
      AIR.fitKey = key;
    }
  }

  function airDisc(e) {
    var sun = e.body === 'sun', fromYou = e.inside || e.sepRadii < 1.3;
    var pts = (fromYou ? e.path : e.pathCenter).map(function (p) { return (p[0] * 100).toFixed(1) + ',' + (-p[1] * 100).toFixed(1); }).join(' ');
    var len = Math.max(4, e.sizeArcmin / e.radiusArcmin * 100);
    return '<svg class="disc" viewBox="-135 -135 270 270" role="img" aria-label="Path of the plane across the ' + bodyName(e.body) + '">' +
      '<defs><clipPath id="dc3"><rect x="-135" y="-135" width="270" height="270"/></clipPath></defs>' +
      '<circle r="100" class="' + (sun ? 'd-sun' : 'd-moon') + '"/><g clip-path="url(#dc3)">' +
      '<polyline points="' + pts + '" class="d-under"/><polyline points="' + pts + '" class="d-path"/></g>' +
      '<line x1="-125" y1="122" x2="' + (-125 + len).toFixed(1) + '" y2="122" class="d-size"/><text x="-125" y="114" class="d-cap">plane size</text>' +
      '<text x="0" y="-118" class="d-lbl">UP</text></svg>' +
      '<div class="note">' + (fromYou ? 'As seen from your spot.' : 'From your spot it passes outside the disc; this is the view from the centre line, ' + Math.round(e.step.km * 1000) + ' m ' + cmp(e.step.bearing) + '.') + '</div>';
  }

  function beep(n, ms, freq) {
    try {
      var A = AIR.audio || (AIR.audio = new (window.AudioContext || window.webkitAudioContext)());
      for (var i = 0; i < n; i++) {
        var o = A.createOscillator(), g = A.createGain(), t = A.currentTime + i * (ms + 90) / 1000;
        o.frequency.value = freq || 1200; o.type = 'square';
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.25, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + ms / 1000);
        o.connect(g); g.connect(A.destination); o.start(t); o.stop(t + ms / 1000 + 0.02);
      }
    } catch (x) {}
  }
  function buzz(pattern) { try { if (navigator.vibrate) navigator.vibrate(pattern); } catch (x) {} }

  function airAlerts() {
    if (!S.aopt.alerts) return;
    var now = Date.now();
    AIR.events.forEach(function (e) {
      if (e.sepRadii > 1.5 && !e.inside) return;
      var k = airKey(e), f = AIR.fired[k] || (AIR.fired[k] = {}), left = (e.t - now) / 1000;
      if (left <= 30 && left > 25 && !f.a30) { f.a30 = 1; beep(2, 120, 900); buzz([200, 100, 200]); }
      if (left <= 10 && left > 7 && !f.a10) { f.a10 = 1; beep(3, 120, 1100); buzz([150, 80, 150, 80, 150]); }
      [3, 2, 1].forEach(function (s) { if (left <= s && left > s - 0.5 && !f['c' + s]) { f['c' + s] = 1; beep(1, 80, 1400); } });
      if (left <= 0.15 && left > -0.6 && !f.go) { f.go = 1; beep(1, 500, 1800); buzz([500]); }
    });
  }

  function poll() {
    if (!S.loc) return;
    var ob = obs(), urls = Aircraft.feedUrls(S.loc.lat, S.loc.lon, S.aopt.radius / 1.852);
    var tryFeed = function (i) {
      if (i >= urls.length) return Promise.reject(new Error('Aircraft data not reachable (no internet?)'));
      return api.httpGet(urls[i].url).then(function (r) {
        if (r.status !== 200) throw new Error(urls[i].name + ' ' + r.status);
        return { json: JSON.parse(r.text), name: urls[i].name };
      }).catch(function () { return tryFeed(i + 1); });
    };
    return tryFeed(0).then(function (res) {
      var now = Date.now();
      AIR.planes = Aircraft.parseFeed(res.json, now);
      // the feed's clock and ours can differ: report times are taken relative to the feed's "now"
      var fNow = res.json.now ? (res.json.now > 1e12 ? res.json.now : res.json.now * 1000) : now, skew = now - fNow;
      AIR.planes.forEach(function (p) { p.t0 += skew; });
      AIR.source = res.name; AIR.ts = now; AIR.err = '';
      var bodies = S.aopt.bodies.length ? S.aopt.bodies : ['sun', 'moon'];
      AIR.events = Aircraft.predict({ obs: ob, planes: AIR.planes, bodies: bodies, nowMs: now, tracks: AIR.tracks });
      if (location.hash === '#/transits' && S.tmode === 'air') renderAirList();
    }).catch(function (e) {
      AIR.err = String(e.message || e);
      if (location.hash === '#/transits' && S.tmode === 'air') renderAirList();
    });
  }

  function airStatus() {
    var el = $('#aStatus'); if (!el) return;
    var ob = obs();
    var bodies = ob ? ['sun', 'moon'].map(function (b) { var l = Sky.look(ob, Sky.bodyEcefExact(b, Date.now())); return bodyName(b) + ' ' + (l.el > 0 ? deg(l.el) + ' ' + cmp(l.az) : 'down'); }).join(' · ') : '';
    el.innerHTML = '<span>' + esc(bodies) + '</span>' + (AIR.ts ? '<span>' + AIR.planes.length + ' aircraft · ' + esc(AIR.source) + ' · ' + Math.round((Date.now() - AIR.ts) / 1000) + ' s ago</span>' : '') + (AIR.err ? '<span class="warn">' + esc(AIR.err) + '</span>' : '');
    airAlerts();
  }

  function startAir(resume) {
    if (AIR.timer) clearInterval(AIR.timer);
    if (AIR.tick) clearInterval(AIR.tick);
    AIR.on = true;
    if (!resume) { AIR.tracks = {}; AIR.fired = {}; beep(1, 60, 800); }
    try { if (navigator.wakeLock && !AIR.wake) navigator.wakeLock.request('screen').then(function (w) { AIR.wake = w; }).catch(function () {}); } catch (x) {}
    poll();
    AIR.timer = setInterval(poll, 5000);
    AIR.tick = setInterval(airStatus, 250);
    var b = $('#aStart'); if (b) b.textContent = '■ Stop';
    var st = $('#aState'); if (st) st.textContent = 'watching';
  }
  function stopAir(keepFlag) {
    if (AIR.timer) { clearInterval(AIR.timer); AIR.timer = null; }
    if (AIR.tick) { clearInterval(AIR.tick); AIR.tick = null; }
    if (!keepFlag) {
      AIR.on = false;
      try { if (AIR.wake) { AIR.wake.release(); AIR.wake = null; } } catch (x) {}
    }
    var b = $('#aStart'); if (b) b.textContent = '▶ Start watching';
    var st = $('#aState'); if (st) st.textContent = 'stopped';
  }

  function onAircraftClick(t) {
    var b;
    if ((b = t.closest('[data-abody]'))) {
      var bd = b.getAttribute('data-abody'), j = S.aopt.bodies.indexOf(bd);
      if (j >= 0) S.aopt.bodies.splice(j, 1); else S.aopt.bodies.push(bd);
      b.setAttribute('aria-pressed', String(j < 0)); api.save('aircraftOpts', S.aopt); if (AIR.on) poll(); return true;
    }
    if ((b = t.closest('[data-arad]'))) { S.aopt.radius = +b.getAttribute('data-arad'); api.save('aircraftOpts', S.aopt); $$('[data-arad]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); }); if (AIR.on) poll(); return true; }
    if ((b = t.closest('[data-aalert]'))) { S.aopt.alerts = b.getAttribute('data-aalert') === '1'; api.save('aircraftOpts', S.aopt); $$('[data-aalert]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); }); if (S.aopt.alerts) beep(1, 80, 1200); return true; }
    if (t.closest('#aStart')) { if (AIR.on) { stopAir(); renderAirList(); } else startAir(false); return true; }
    if ((b = t.closest('[data-aev]'))) { AIR.sel = b.getAttribute('data-aev'); renderAirList(); var sel = $('#aSel'); if (sel && sel.scrollIntoView) sel.scrollIntoView({ block: 'start' }); return true; }
    if (t.closest('#aSetHere')) {
      var e = AIR.events.filter(function (x) { return airKey(x) === AIR.sel; })[0];
      if (e) { setLoc({ name: 'Centre line', lat: e.step.lat, lon: e.step.lon, alt: S.loc.alt }); renderAircraft(); }
      return true;
    }
    return false;
  }

  /* ---------- one transit ---------- */
  function renderTransitDetail(i) {
    var R = S.tres, e = R && R.events[i], v = $('#skyView');
    if (!e) { v.innerHTML = '<div class="empty">This transit is no longer saved. <a href="#/transits">Back to transits</a></div>'; return; }
    if (e.type === 'train') { renderTrainTransit(e, i); return; }
    var y = e.fromYou, here = y && y.insideDisc;
    var gmaps = 'https://www.google.com/maps/dir/?api=1&destination=' + e.spot[0].toFixed(5) + ',' + e.spot[1].toFixed(5);
    var facts = [
      ['Time (centerline)', tFull(e.t, true) + ' ' + esc(zone()) + '<br><span class="note">' + iso(e.t).slice(0, 21).replace('T', ' ') + ' UTC · ' + esc(tDay(e.t)) + '</span>'],
      ['Across the disc', e.duration.toFixed(2) + ' s on the centerline'],
      ['Strip width', km(e.widthKm) + '<br><span class="note">The shadow line moves at ' + e.groundSpeed.toFixed(1) + ' km/s, heading ' + cmp(e.along) + '</span>'],
      [bodyName(e.body), deg(e.bodyPos.el, 1) + ' high, azimuth ' + deg(e.bodyPos.az, 1) + ' (' + cmp(e.bodyPos.az) + ') · ' + (e.bodyPos.radiusArcmin * 2).toFixed(1) + '′ across' +
        (e.body === 'moon' && e.moonIllum != null ? '<br><span class="note">' + Math.round(e.moonIllum * 100) + '% lit' + (e.sunAlt > -6 ? ' · in daylight (Sun ' + deg(e.sunAlt) + ')' : '') + '</span>' : '')],
      [esc(e.satName), Math.round(e.sat.range) + ' km away' + (e.sat.sizeArcsec ? ' · ' + e.sat.sizeArcsec.toFixed(1) + '″ across' : '') + (e.body === 'moon' ? (e.sat.sunlit ? ' · lit by the Sun' : ' · dark silhouette') : '')],
      ['Best spot', e.spot[0].toFixed(5) + ', ' + e.spot[1].toFixed(5) + '<br><span class="note">' + km(e.distKm) + ' ' + cmp(e.bearing) + ' (' + deg(e.bearing) + ') from ' + esc(R.locName) + '</span>'],
      ['From your spot', y ? (here ? '<b>Visible</b>: ' + tFull(y.t, true) + ', ' + y.duration.toFixed(2) + ' s' : 'Misses the edge by ' + (y.missArcmin >= 60 ? (y.missArcmin / 60).toFixed(1) + '°' : y.missArcmin.toFixed(1) + '′') + ' at ' + tFull(y.t, true)) : '–']
    ];
    v.innerHTML =
      '<div class="d-head"><div class="top-row"><a class="btn" href="#/transits">← Transits</a><span class="bigcount sm" data-net="' + iso(e.t) + '"></span></div>' +
        '<div class="by">' + esc(e.satName) + ' × ' + bodyName(e.body) + '</div><h2>' + tFull(e.t, true) + '</h2><div class="sub">' + esc(tDay(e.t)) + ' · ' + esc(zone()) + '</div></div>' +
      '<div class="d-grid"><div class="detail">' +
        '<section class="panel"><h3><span>Where to stand</span><span>' + km(e.widthKm) + ' strip</span></h3>' +
          '<div class="mapwrap"><div id="tMap" class="midmap" role="img" aria-label="Map of the transit centerline"></div></div>' +
          '<div class="legend"><span><i class="you"></i>You</span><span><i></i>Centerline</span><span><i class="strip"></i>Visible strip</span><span><i class="land"></i>Best spot</span><span><i class="circ"></i>' + R.radius + ' km</span></div>' +
          '<div class="links"><a class="btn primary" data-ext href="' + gmaps + '">Directions to the best spot</a><button class="btn" type="button" id="copySpot">Copy coordinates</button></div>' +
          '<div class="note">Anywhere on the orange line the ' + esc(e.satName) + ' crosses the middle of the ' + bodyName(e.body) + '; inside the strip it still crosses the disc, nearer the edge and for less time. Each km along the line shifts the time by about ' + (1000 / e.groundSpeed).toFixed(0) + ' ms.</div>' +
        '</section>' +
      '</div><div class="detail">' +
        '<section class="panel"><h3><span>Across the ' + bodyName(e.body) + '</span><span>as you see it</span></h3>' + discSvg(e) +
          '<div class="note">Solid line: from the centerline. ' + (e.pathYou && y && y.sepDeg < 3 ? 'Dashed: from your spot. ' : '') + 'Top of the drawing is up (toward the zenith).</div></section>' +
        '<section class="panel"><h3>Details</h3><dl class="facts">' + facts.map(function (f) { return '<dt>' + f[0] + '</dt><dd>' + f[1] + '</dd>'; }).join('') + '</dl></section>' +
      '</div></div>';
    var m = newMap('tMap');
    var ink = api.night() ? '#ecebe4' : '#0a0a0a', acc = api.cssVar('--accent');
    if (S.loc) L.circle([R.loc.lat, R.loc.lon], { radius: R.radius * 1000, color: ink, weight: 1.5, dashArray: '5 6', fill: false, interactive: false }).addTo(m);
    var strip = e.left.concat(e.right.slice().reverse());
    L.polygon(strip, { color: acc, weight: 1, opacity: 0.9, fillColor: acc, fillOpacity: 0.22, interactive: false }).addTo(m);
    var line = e.line.map(function (p) { return [p[0], p[1]]; });
    L.polyline(line, { color: '#0a0a0a', weight: 6, opacity: 0.8, interactive: false }).addTo(m);
    L.polyline(line, { color: acc, weight: 3.5, opacity: 1 }).bindTooltip('Centerline', { sticky: true }).addTo(m);
    L.marker(e.spot, { icon: api.divIcon('mk-land', 16) }).bindTooltip('Best spot · ' + tFull(e.t, true), { direction: 'top' }).addTo(m);
    L.marker([R.loc.lat, R.loc.lon], { icon: api.divIcon('mk-you', 16) }).bindTooltip(esc(R.locName), { direction: 'top' }).addTo(m);
    m.fitBounds(L.latLngBounds(strip.concat([[R.loc.lat, R.loc.lon]])), { padding: [26, 26], maxZoom: 13, animate: false });
  }

  /* ---------- one train transit ---------- */
  function renderTrainTransit(e, i) {
    var R = S.tres, v = $('#skyView');
    var from = S.trainFrom === 'you' ? 'you' : 'spot';
    var view = function (m) { return from === 'you' ? m.atYou : m.atSpot; };
    var shown = e.members.filter(function (m) { return view(m); }).sort(function (a, b) { return view(a).t - view(b).t; });
    var crossing = shown.filter(function (m) { return view(m).inside; });
    var gmaps = 'https://www.google.com/maps/dir/?api=1&destination=' + e.spot[0].toFixed(5) + ',' + e.spot[1].toFixed(5);
    var prevT = null;
    var rows = shown.map(function (m, k) {
      var w = view(m), gap = prevT != null ? '+' + ((w.t - prevT) / 1000).toFixed(1) + ' s' : '';
      if (w.inside) prevT = w.t;
      return '<tr class="' + (w.inside ? 'in' : 'out') + '"><td>' + (k + 1) + '</td><td>' + esc(m.name.replace('STARLINK-', '')) + '</td><td class="num">' + tFull(w.t, true) + '</td><td class="num">' + (w.inside ? gap : '') + '</td><td>' +
        (w.inside ? '✓ ' + w.duration.toFixed(2) + ' s' : '✗ ' + (w.missArcmin >= 60 ? (w.missArcmin / 60).toFixed(1) + '°' : w.missArcmin.toFixed(1) + '′') + ' off') + '</td></tr>';
    }).join('');
    v.innerHTML =
      '<div class="d-head"><div class="top-row"><a class="btn" href="#/transits">← Transits</a><span class="bigcount sm" data-net="' + iso(e.t) + '"></span></div>' +
        '<div class="by">🚂 ' + esc(e.satName) + ' × ' + bodyName(e.body) + '</div><h2>' + tFull(e.t, true) + '</h2>' +
        '<div class="sub">' + esc(tDay(e.t)) + ' · ' + esc(zone()) + ' · ' + e.nAtSpot + ' of ' + e.n + ' satellites from the best spot' + (e.nAtYou ? ', ' + e.nAtYou + ' from yours' : '') + '</div></div>' +
      '<div class="d-grid"><div class="detail">' +
        '<section class="panel"><h3><span>Where to stand</span><span>' + e.n + ' strips</span></h3>' +
          '<div class="mapwrap"><div id="tMap" class="midmap" role="img" aria-label="Map of the strips of every satellite in the train"></div></div>' +
          '<div class="legend"><span><i class="you"></i>You</span><span><i></i>Centerlines</span><span><i class="strip"></i>Strips (darker = more satellites)</span><span><i class="land"></i>Best spot</span></div>' +
          '<div class="links"><a class="btn primary" data-ext href="' + gmaps + '">Directions to the best spot</a><button class="btn" type="button" id="copySpot">Copy coordinates</button></div>' +
          '<div class="note">Each satellite has its own strip; they lie side by side because the Earth turns a little between one satellite and the next. The best spot (' + km(e.distKm) + ' ' + cmp(e.bearing) + ' of ' + esc(R.locName) + ') is where the most strips overlap.</div>' +
        '</section>' +
      '</div><div class="detail">' +
        '<section class="panel"><h3><span>Across the ' + bodyName(e.body) + '</span><span>' + crossing.length + ' of ' + shown.length + '</span></h3>' +
          '<div class="seg" role="group" aria-label="Seen from"><button type="button" data-tfrom="spot" aria-pressed="' + (from === 'spot') + '">Best spot</button><button type="button" data-tfrom="you" aria-pressed="' + (from === 'you') + '">' + esc(R.locName) + '</button></div>' +
          trainDiscSvg(e, shown, view) +
          '<div class="note">Numbered in the order they cross. Solid: crosses the disc; dashed: passes just outside. Top of the drawing is up. In the table, ✗ is how far outside the edge it passes.</div></section>' +
        '<section class="panel"><h3><span>Satellite by satellite</span><span>' + (from === 'spot' ? 'best spot' : esc(R.locName)) + '</span></h3>' +
          '<div class="tablewrap"><table class="ttable"><thead><tr><th>#</th><th>Starlink</th><th>Time</th><th>Gap</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
          '<div class="note">' + bodyName(e.body) + ' ' + deg(e.bodyPos.el, 1) + ' high, ' + cmp(e.bodyPos.az) + '. Each Starlink is about 30 m wide, ' + Math.round(e.sat.range) + ' km away: roughly ' + (30 / 1000 / e.sat.range / Sky.D * 3600).toFixed(0) + '″, so use a long lens. Fresh trains change orbit daily: re-check a few hours before.</div></section>' +
      '</div></div>';
    var m = newMap('tMap');
    var acc = api.cssVar('--accent'), ink = api.night() ? '#ecebe4' : '#0a0a0a';
    L.circle([R.loc.lat, R.loc.lon], { radius: R.radius * 1000, color: ink, weight: 1.5, dashArray: '5 6', fill: false, interactive: false }).addTo(m);
    e.members.forEach(function (mm) {
      L.polygon(mm.left.concat(mm.right.slice().reverse()), { stroke: false, fillColor: acc, fillOpacity: 0.1, interactive: false }).addTo(m);
      L.polyline(mm.line.map(function (p) { return [p[0], p[1]]; }), { color: acc, weight: 1.5, opacity: 0.9 }).bindTooltip(esc(mm.name) + ' · ' + tFull(mm.t, true), { sticky: true }).addTo(m);
    });
    L.marker(e.spot, { icon: api.divIcon('mk-land', 16) }).bindTooltip('Best spot · ' + e.nAtSpot + ' satellites', { direction: 'top' }).addTo(m);
    L.marker([R.loc.lat, R.loc.lon], { icon: api.divIcon('mk-you', 16) }).bindTooltip(esc(R.locName), { direction: 'top' }).addTo(m);
    var c = L.latLng(e.spot), half = Math.max(e.distKm, 20) * 1.3;
    m.fitBounds(L.latLngBounds([[R.loc.lat, R.loc.lon], e.spot]).pad(0.5), { padding: [20, 20], maxZoom: 11, animate: false });
  }

  function trainDiscSvg(e, shown, view) {
    var sun = e.body === 'sun', parts = '', labels = '';
    shown.forEach(function (m, k) {
      var w = view(m);
      if (w.sepRadii > 2.6) return;
      var pts = w.path.map(function (p) { return (p[0] * 100).toFixed(1) + ',' + (-p[1] * 100).toFixed(1); }).join(' ');
      parts += (w.inside ? '<polyline points="' + pts + '" class="d-tunder"/>' : '') + '<polyline points="' + pts + '" class="' + (w.inside ? 'd-tin' : 'd-tout') + '"/>';
      // number where the path enters the drawing area
      var q = null;
      for (var j = 0; j < w.path.length; j++) { if (Math.abs(w.path[j][0]) < 1.25 && Math.abs(w.path[j][1]) < 1.25) { q = w.path[j]; break; } }
      if (q) labels += '<text x="' + (q[0] * 100).toFixed(1) + '" y="' + (-q[1] * 100 - 6).toFixed(1) + '" class="d-num">' + (k + 1) + '</text>';
    });
    return '<svg class="disc" viewBox="-135 -135 270 270" role="img" aria-label="Paths of the train satellites across the ' + bodyName(e.body) + '">' +
      '<defs><clipPath id="dc2"><rect x="-135" y="-135" width="270" height="270"/></clipPath></defs>' +
      '<circle r="100" class="' + (sun ? 'd-sun' : 'd-moon') + '"/><g clip-path="url(#dc2)">' + parts + labels + '</g>' +
      '<text x="0" y="-118" class="d-lbl">UP</text></svg>';
  }

  function discSvg(e) {
    var sun = e.body === 'sun';
    var pts = function (arr) { return (arr || []).map(function (p) { return (p[0] * 100).toFixed(1) + ',' + (-p[1] * 100).toFixed(1); }).join(' '); };
    var showYou = e.pathYou && e.fromYou && e.fromYou.sepDeg < 3;
    var a = e.pathCenter, arrow = '', wasIn = false;
    // arrowhead where the path leaves the disc, pointing the way it moves
    for (var k = 1; k < a.length; k++) {
      var r = Math.hypot(a[k][0], a[k][1]);
      if (r < 1) wasIn = true;
      if (wasIn && r >= 1.12) {
        var dx = a[k][0] - a[k - 1][0], dy = -(a[k][1] - a[k - 1][1]), L = Math.hypot(dx, dy) || 1;
        var ux = dx / L, uy = dy / L, tx = a[k][0] * 100, ty = -a[k][1] * 100;
        var p1 = [tx + ux * 16, ty + uy * 16], p2 = [tx - uy * 9, ty + ux * 9], p3 = [tx + uy * 9, ty - ux * 9];
        arrow = '<polygon class="d-arrowhead" points="' + [p1, p2, p3].map(function (q) { return q[0].toFixed(1) + ',' + q[1].toFixed(1); }).join(' ') + '"/>';
        break;
      }
    }
    return '<svg class="disc" viewBox="-135 -135 270 270" role="img" aria-label="Path of the satellite across the ' + bodyName(e.body) + '">' +
      '<defs><clipPath id="dc"><rect x="-135" y="-135" width="270" height="270"/></clipPath></defs>' +
      '<circle r="100" class="' + (sun ? 'd-sun' : 'd-moon') + '"/>' +
      '<g clip-path="url(#dc)">' +
      (showYou ? '<polyline points="' + pts(e.pathYou) + '" class="d-you"/>' : '') +
      '<polyline points="' + pts(a) + '" class="d-under"/><polyline points="' + pts(a) + '" class="d-path"/>' + arrow + '</g>' +
      '<text x="0" y="-118" class="d-lbl">UP</text></svg>';
  }

  /* ---------- TRAINS ---------- */
  var trainBusy = null;
  function trainData(force) {
    return api.fetchTracked(force ? 120 : 240).then(function (T) {
      return { ts: T.ts, groups: Trains.groups(T.starlink || []) };
    });
  }

  async function computePasses(groups) {
    var key = S.loc ? [S.loc.lat, S.loc.lon, groups.ts, new Date().toDateString()].join('|') : null;
    if (S.passes && S.passes.key === key) return S.passes;
    var o = obs(), start = Date.now() - 600000, days = 3;
    var sunTrack = new Sky.BodyTrack('sun', start, start + days * 864e5);
    var byDes = {}, infos = {};
    for (var i = 0; i < groups.groups.length; i++) {
      var g = groups.groups[i], inf = Trains.info(g, Date.now());
      infos[g.des] = inf;
      if (inf.state === 'dispersed' && inf.ageDays > 21) { byDes[g.des] = []; continue; }
      byDes[g.des] = (await Trains.passes(g, o, { startMs: start, days: days, sunTrack: sunTrack })).filter(function (p) { return !p.invisible; });
    }
    S.passes = { key: key, byDes: byDes, infos: infos, groups: groups };
    return S.passes;
  }

  function renderTrains() {
    var v = $('#skyView');
    v.innerHTML = locPanel() + '<div id="trBody"><div class="empty">Loading Starlink orbits…</div></div>';
    trainData(false).then(function (G) {
      if (!G.groups.length) { $('#trBody').innerHTML = '<div class="empty">No Starlink satellites launched in the last 30 days are in CelesTrak\'s list right now.</div>'; return; }
      var infos = G.groups.map(function (g) { return Trains.info(g, Date.now()); });
      var html = '<section class="panel"><h3><span>Recent Starlink launches</span><span>' + api.agoText(G.ts) + '</span></h3><div class="glist">' +
        G.groups.map(function (g, i) {
          var f = infos[i];
          return '<a class="grow" href="#/train/' + esc(g.des) + '"><span class="gname">' + esc(trainName(g.des)) + '</span>' +
            '<span class="badge st-' + f.state + '">' + (f.state === 'tight' ? 'Tight train' : f.state === 'stretched' ? 'Stretched train' : 'Spread out') + '</span>' +
            '<span class="note">' + (f.ageDays != null ? f.ageDays.toFixed(1) + ' days up · ' : '') + f.n + ' satellites · ' + Math.round(f.altKm) + ' km high · ' + (f.trainSec < 3600 ? 'train ' + dur(f.trainSec) + ' long' : 'no longer a train') + '</span></a>';
        }).join('') + '</div><div class="links"><button class="btn" type="button" id="trRefresh">Update orbits</button></div>' +
        '<div class="note">Fresh trains (first 1–2 weeks, low and tight) are the brightest. They change orbit almost daily, so pass times can shift by minutes: check again on the day.</div></section>' +
        '<div id="trPasses">' + (S.loc ? '<div class="empty">Working out passes over ' + esc(S.loc.name) + '…</div>' : '<div class="empty">Set your location to see when the trains pass over you.</div>') + '</div>';
      $('#trBody').innerHTML = html;
      if (!S.loc) return;
      computePasses(G).then(function (P) {
        if (location.hash !== '#/trains') return;
        var all = [];
        Object.keys(P.byDes).forEach(function (d) { P.byDes[d].forEach(function (p, i) { all.push({ p: p, i: i }); }); });
        all.sort(function (a, b) { return a.p.start - b.p.start; });
        var el = $('#trPasses');
        if (!all.length) { el.innerHTML = '<div class="day"><span>Visible passes · next 3 days</span><span>0</span></div><div class="empty">No train passes in dark sky over ' + esc(S.loc.name) + ' in the next 3 days.</div>'; return; }
        el.innerHTML = '<div class="day"><span>Visible passes over ' + esc(S.loc.name) + ' · next 3 days</span><span>' + all.length + '</span></div><div class="grid">' + all.map(passCard).join('') + '</div>';
      });
    }).catch(function (e) {
      $('#trBody').innerHTML = '<div class="empty">Could not load Starlink orbits from CelesTrak: ' + esc(e.message || e) + '</div>';
    });
  }

  function passCard(x) {
    var p = x.p;
    return '<a class="card" href="#/pass/' + esc(p.des) + '/' + x.i + '">' +
      '<span class="row"><span class="badge st-' + p.rating.toLowerCase() + '">' + p.rating + '</span><span class="count" data-net="' + iso(p.start) + '"></span></span>' +
      '<span class="bigtime">' + tHM(p.start) + '<small> – ' + tHM(p.end) + '</small></span>' +
      '<span class="when">' + esc(tDay(p.start)) + ' · ' + esc(zone()) + '</span>' +
      '<span class="mission">' + esc(trainName(p.des)) + '</span>' +
      '<span class="meta"><span>Appears ' + cmp(p.appear.az) + ' → highest ' + deg(p.peak.el) + ' ' + cmp(p.peak.az) + ' → ' + (p.vanish.intoShadow ? 'fades ' : 'sets ') + cmp(p.vanish.az) + '</span>' +
      '<span>' + p.nLit + ' satellites over ' + dur(p.trainSec) + ' · Sun ' + deg(p.sunAlt) + '</span></span></a>';
  }

  function renderTrainGroup(des) {
    var v = $('#skyView');
    v.innerHTML = '<div class="empty">Loading…</div>';
    trainData(false).then(function (G) {
      var g = G.groups.filter(function (x) { return x.des === des; })[0];
      if (!g) { v.innerHTML = '<div class="empty">Starlink ' + esc(des) + ' is not in CelesTrak\'s last-30-days list (yet, or any more). <a href="#/trains">Back to trains</a></div>'; return; }
      var f = Trains.info(g, Date.now()), l = api.launchByDes(des);
      v.innerHTML =
        '<div class="d-head"><div class="top-row"><a class="btn" href="#/trains">← Trains</a>' + (l ? '<a class="btn" href="#/launch/' + encodeURIComponent(l.id) + '">Launch details</a>' : '') + '</div>' +
          '<div class="by">Starlink · ' + esc(des) + '</div><h2>' + esc(trainName(des)) + '</h2>' +
          '<div class="sub">' + (f.ageDays != null ? 'Launched ' + f.ageDays.toFixed(1) + ' days ago · ' : '') + f.n + ' satellites · ' + Math.round(f.altMin) + '–' + Math.round(f.altMax) + ' km · ' + deg(f.incl, 1) + ' orbit</div></div>' +
        '<div class="d-grid"><div class="detail">' +
          '<section class="panel"><h3><span>Live</span><span id="liveClock"></span></h3>' +
            '<div class="mapwrap"><div id="liveMap" class="midmap" role="img" aria-label="Live map of the train"></div></div>' +
            '<div class="legend"><span><i class="lit"></i>In sunlight</span><span><i class="dark"></i>In Earth\'s shadow</span><span><i></i>Next 15 min</span><span><i class="you"></i>You</span></div>' +
            '<div class="note" id="liveNote"></div>' +
            '<div class="links"><button class="btn" type="button" id="liveFollow" aria-pressed="true">Follow the train</button></div>' +
          '</section>' +
        '</div><div class="detail">' +
          '<section class="panel"><h3><span>Train</span><span class="badge st-' + f.state + '">' + f.state + '</span></h3><dl class="facts">' +
            '<dt>Length</dt><dd>' + (f.trainSec < 3600 ? dur(f.trainSec) + ' from first to last satellite' : 'spread around the orbit') + '</dd>' +
            '<dt>Height</dt><dd>' + Math.round(f.altKm) + ' km (median)' + (f.altKm < 350 ? ' · still climbing to its working orbit' : '') + '</dd>' +
            '<dt>Orbits</dt><dd>CelesTrak, ' + api.agoText(G.ts) + '</dd></dl></section>' +
          '<section class="panel"><h3><span>Passes over you · 3 days</span><span id="gpN"></span></h3><div id="gPasses">' + (S.loc ? '<div class="note">Working out…</div>' : '<div class="note">Set your location on the Trains page.</div>') + '</div></section>' +
        '</div></div>';
      startLive(g);
      if (S.loc) computePasses(G).then(function (P) {
        var list = P.byDes[des] || [];
        var el = $('#gPasses'); if (!el) return;
        $('#gpN').textContent = list.length;
        el.innerHTML = list.length ? '<div class="grid1">' + list.map(function (p, i) { return passCard({ p: p, i: i }); }).join('') + '</div>' : '<div class="note">No visible passes in dark sky over ' + esc(S.loc.name) + ' in the next 3 days.</div>';
      });
    }).catch(function (e) { v.innerHTML = '<div class="empty">Could not load Starlink orbits: ' + esc(e.message || e) + '</div>'; });
  }

  function startLive(g) {
    var m = newMap('liveMap');
    m.setView([20, 0], 2);
    you(m);
    var lineLayer = L.layerGroup().addTo(m), dots = L.layerGroup().addTo(m);
    var follow = true, first = true;
    var o = obs();
    function tick() {
      if (!document.getElementById('liveMap')) { killMap(); return; }
      var now = Date.now(), sunP = Sky.bodyEcefExact('sun', now);
      var pos = Trains.live(g, now, sunP);
      dots.clearLayers(); lineLayer.clearLayers();
      // future track of the middle satellite
      var mid = g.sats[Math.floor(g.sats.length / 2)], tr = [];
      for (var t = now; t <= now + 900000; t += 20000) { var p = Sky.satEcef(mid.rec, t); if (p) { var gg = Sky.ecefToGeodetic(p); tr.push([gg.lat, gg.lon]); } }
      for (var k = 1; k < tr.length; k++) { while (tr[k][1] - tr[k - 1][1] > 180) tr[k][1] -= 360; while (tr[k][1] - tr[k - 1][1] < -180) tr[k][1] += 360; }
      var ink = api.night() ? '#ecebe4' : '#0a0a0a';
      if (tr.length > 1) L.polyline(tr, { color: ink, weight: 2, dashArray: '6 6', opacity: 0.8, interactive: false }).addTo(lineLayer);
      var up = 0, upLit = 0, best = null, c = [0, 0];
      pos.forEach(function (s) {
        var lon = s.lon; if (tr.length) { while (lon - tr[0][1] > 180) lon -= 360; while (lon - tr[0][1] < -180) lon += 360; }
        L.circleMarker([s.lat, lon], { radius: 4.5, weight: 1.5, color: '#0a0a0a', fillColor: s.lit ? api.cssVar('--accent') : '#7d7d78', fillOpacity: 1 }).bindTooltip(esc(s.name) + ' · ' + Math.round(s.alt) + ' km', { direction: 'top' }).addTo(dots);
        c[0] += s.lat; c[1] += lon;
        if (o) { var lk = Sky.look(o, s.p); if (lk.el > 0) { up++; if (s.lit) upLit++; if (!best || lk.el > best.el) best = lk; } }
      });
      c = [c[0] / pos.length, c[1] / pos.length];
      if (follow) { if (first) { m.setView(c, 3, { animate: false }); first = false; } else m.panTo(c, { animate: false }); }
      var clk = $('#liveClock'); if (clk) clk.textContent = tFull(now) + ' ' + zone();
      var note = $('#liveNote');
      if (note) {
        var sunAlt = o ? Sky.look(o, sunP).el : null;
        note.textContent = !o ? 'Set your location to see whether the train is above you.' :
          up ? up + ' of ' + pos.length + ' above your horizon now (' + upLit + ' in sunlight); highest ' + best.el.toFixed(0) + '° ' + cmp(best.az) + (sunAlt > -6 ? ' — but the sky is still too bright.' : '.') :
          'None above your horizon right now. Over ' + Math.round(Sky.haversineKm(S.loc.lat, S.loc.lon, c[0], ((c[1] + 540) % 360) - 180)) + ' km away.';
      }
    }
    tick();
    S.live = setInterval(tick, 1000);
    var fb = $('#liveFollow');
    if (fb) fb.addEventListener('click', function () { follow = !follow; fb.setAttribute('aria-pressed', String(follow)); fb.textContent = follow ? 'Follow the train' : 'Free map'; });
    m.on('dragstart', function () { if (follow) { follow = false; if (fb) { fb.setAttribute('aria-pressed', 'false'); fb.textContent = 'Free map'; } } });
  }

  function renderPass(des, i) {
    var v = $('#skyView');
    var P = S.passes && S.passes.byDes[des] && S.passes.byDes[des][i];
    if (!P) {
      v.innerHTML = '<div class="empty">Working out the pass…</div>';
      trainData(false).then(computePasses).then(function () {
        if (S.passes.byDes[des] && S.passes.byDes[des][i]) renderPass(des, i);
        else v.innerHTML = '<div class="empty">This pass is no longer in the list. <a href="#/trains">Back to trains</a></div>';
      }).catch(function (e) { v.innerHTML = '<div class="empty">' + esc(e.message || e) + '</div>'; });
      return;
    }
    var p = P, mem = p.members;
    var rows = [
      ['First satellite', tFull(mem[0].t) + ' · highest ' + deg(mem[0].el) + ' ' + cmp(mem[0].az)],
      ['Appears', tFull(p.appear.t) + ' · ' + cmp(p.appear.az) + ' (' + deg(p.appear.az) + '), ' + deg(p.appear.el) + ' up'],
      ['Highest', tFull(p.peak.t) + ' · ' + deg(p.peak.el) + ' ' + cmp(p.peak.az) + ' · ' + Math.round(p.peak.range) + ' km away'],
      [p.vanish.intoShadow ? 'Fades into shadow' : 'Sets', tFull(p.vanish.t) + ' · ' + cmp(p.vanish.az) + ' (' + deg(p.vanish.az) + '), ' + deg(p.vanish.el) + ' up'],
      ['Last satellite', tFull(mem[mem.length - 1].t) + ' · highest ' + deg(mem[mem.length - 1].el) + ' ' + cmp(mem[mem.length - 1].az)],
      ['Train', p.nLit + ' of ' + p.n + ' satellites in sunlight, passing over ' + dur(p.trainSec)],
      ['Sky', 'Sun ' + deg(p.sunAlt, 1) + (p.sunAlt < -12 ? ' (dark)' : p.sunAlt < -9 ? ' (nautical twilight)' : ' (twilight)')]
    ];
    v.innerHTML =
      '<div class="d-head"><div class="top-row"><a class="btn" href="#/train/' + esc(des) + '">← Train</a><span class="bigcount sm" data-net="' + iso(p.start) + '"></span></div>' +
        '<div class="by">' + esc(trainName(des)) + ' · ' + esc(tDay(p.start)) + '</div><h2>' + tHM(p.start) + ' – ' + tHM(p.end) + '</h2>' +
        '<div class="sub">' + esc(zone()) + ' · ' + p.rating + ' · highest ' + deg(p.maxEl) + '</div></div>' +
      '<div class="d-grid"><div class="detail">' +
        '<section class="panel"><h3><span>Sky</span><span>compass view</span></h3>' + skyChart(p) +
          '<div class="note">Like a compass held flat: north at the top, east to the right, the centre straight overhead. Orange: in sunlight (visible); grey: in Earth\'s shadow.</div></section>' +
      '</div><div class="detail">' +
        '<section class="panel"><h3>Times</h3><dl class="facts">' + rows.map(function (r) { return '<dt>' + r[0] + '</dt><dd>' + r[1] + '</dd>'; }).join('') + '</dl></section>' +
        '<section class="panel"><h3><span>Ground track</span><span>during the pass</span></h3><div class="mapwrap"><div id="pMap" class="smallmap"></div></div></section>' +
      '</div></div>';
    var m = newMap('pMap');
    var tr = p.track.map(function (x) { return [x[0], x[1]]; });
    for (var k = 1; k < tr.length; k++) { while (tr[k][1] - tr[k - 1][1] > 180) tr[k][1] -= 360; while (tr[k][1] - tr[k - 1][1] < -180) tr[k][1] += 360; }
    var acc = api.cssVar('--accent');
    var seg = [], lit = null;
    p.track.forEach(function (x, j) {
      if (lit !== null && x[2] !== lit) { L.polyline(seg, { color: lit ? acc : '#7d7d78', weight: 4 }).addTo(m); seg = [seg[seg.length - 1]]; }
      seg.push(tr[j]); lit = x[2];
    });
    if (seg.length > 1) L.polyline(seg, { color: lit ? acc : '#7d7d78', weight: 4 }).addTo(m);
    you(m);
    m.fitBounds(L.latLngBounds(tr.concat([[S.loc.lat, S.loc.lon]])), { padding: [20, 20], animate: false });
  }

  function skyChart(p) {
    var R = 130;
    function xy(az, el) { var r = (90 - Math.max(0, el)) / 90 * R, a = az * Math.PI / 180; return [(r * Math.sin(a)).toFixed(1), (-r * Math.cos(a)).toFixed(1)]; }
    var segs = '', cur = [], lit = null;
    p.path.forEach(function (q) {
      if (lit !== null && q.lit !== lit) { segs += '<polyline class="' + (lit ? 's-lit' : 's-dark') + '" points="' + cur.join(' ') + '"/>'; cur = [cur[cur.length - 1]]; }
      cur.push(xy(q.az, q.el).join(',')); lit = q.lit;
    });
    if (cur.length > 1) segs += '<polyline class="' + (lit ? 's-lit' : 's-dark') + '" points="' + cur.join(' ') + '"/>';
    function dot(pt, cls, label, dx, dy) { var c = xy(pt.az, pt.el); return '<circle cx="' + c[0] + '" cy="' + c[1] + '" r="5" class="' + cls + '"/><text x="' + (+c[0] + (dx || 8)) + '" y="' + (+c[1] + (dy || -8)) + '" class="s-lbl">' + label + '</text>'; }
    return '<svg class="skychart" viewBox="-150 -150 300 300" role="img" aria-label="Sky chart of the pass">' +
      '<circle r="' + R + '" class="s-ring"/><circle r="' + (R * 2 / 3) + '" class="s-ring2"/><circle r="' + (R / 3) + '" class="s-ring2"/>' +
      '<line x1="0" y1="-' + R + '" x2="0" y2="' + R + '" class="s-ring2"/><line x1="-' + R + '" y1="0" x2="' + R + '" y2="0" class="s-ring2"/>' +
      '<text x="0" y="-136" class="s-card">N</text><text x="142" y="4" class="s-card">E</text><text x="0" y="146" class="s-card">S</text><text x="-142" y="4" class="s-card">W</text>' +
      '<text x="3" y="' + (-R * 2 / 3 + 11) + '" class="s-deg">30°</text><text x="3" y="' + (-R / 3 + 11) + '" class="s-deg">60°</text>' +
      segs + dot(p.appear, 's-a', tHM(p.appear.t)) + dot(p.peak, 's-p', deg(p.peak.el)) + dot(p.vanish, 's-v', tHM(p.vanish.t), 8, 14) +
      '</svg>';
  }

  /* ---------- routing ---------- */
  function rerender() { show(location.hash); }
  function handles(h) { return /^#\/(transits|transit\/|trains|train\/|pass\/)/.test(h); }
  function show(h) {
    stopAir(h === '#/transits' && S.tmode === 'air');
    killMap();
    var v = $('#skyView');
    v.classList.remove('hidden');
    var m;
    if (h === '#/transits') renderTransits();
    else if ((m = /^#\/transit\/(\d+)/.exec(h))) renderTransitDetail(+m[1]);
    else if (h === '#/trains') renderTrains();
    else if ((m = /^#\/train\/([\d-]+)/.exec(h))) renderTrainGroup(m[1]);
    else if ((m = /^#\/pass\/([\d-]+)\/(\d+)/.exec(h))) renderPass(m[1], +m[2]);
    if (!/^#\/(transits|trains)$/.test(h)) window.scrollTo(0, 0);
  }
  function hide() { stopAir(true); killMap(); var v = $('#skyView'); if (v) { v.classList.add('hidden'); v.innerHTML = ''; } }
  function onTheme() { if (handles(location.hash) && !$('#skyView').classList.contains('hidden')) rerender(); }

  function init(a) {
    api = a;
    loadAll();
    document.addEventListener('click', function (ev) {
      if (!handles(location.hash)) return;
      var t = ev.target; if (!t || !t.closest) return;
      if (onLocClick(t)) return;
      var tm = t.closest('[data-tmode]');
      if (tm && location.hash === '#/transits') { S.tmode = tm.getAttribute('data-tmode'); api.save('transitMode', S.tmode); if (S.tmode !== 'air') stopAir(); renderTransits(); return; }
      if (location.hash === '#/transits' && S.tmode === 'air' && onAircraftClick(t)) return;
      if (/^#\/transits/.test(location.hash) && onTransitClick(t)) return;
      if (t.closest('#trRefresh')) {
        api.toast('Updating Starlink orbits…', 2000);
        S.passes = null;
        trainData(true).then(function () { renderTrains(); }).catch(function (e) { api.toast(String(e.message || e)); });
        return;
      }
      var tf = t.closest('[data-tfrom]');
      if (tf) { S.trainFrom = tf.getAttribute('data-tfrom'); rerender(); return; }
      if (t.closest('#copySpot')) {
        var e = S.tres && S.tres.events[+((/^#\/transit\/(\d+)/.exec(location.hash) || [])[1])];
        if (!e) return;
        var txt = e.spot[0].toFixed(5) + ', ' + e.spot[1].toFixed(5);
        (navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(txt) : Promise.reject()).then(function () { api.toast('Copied ' + txt); }, function () { api.toast(txt, 6000); });
      }
    });
    document.addEventListener('change', function (ev) {
      if (ev.target && ev.target.id === 'placeSel' && ev.target.value !== '') {
        var p = S.places[+ev.target.value];
        if (p) { setLoc(p); rerender(); }
      }
    });
    document.addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter' && ev.target && ev.target.id === 'locQ') { ev.preventDefault(); findPlace(); }
      if (ev.key === 'Enter' && ev.target && ev.target.id === 'addNorad') { ev.preventDefault(); $('#addSat').click(); }
    });
  }

  window.SkyUI = { init: init, handles: handles, show: show, hide: hide, onTheme: onTheme };
})();
