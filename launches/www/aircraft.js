/*
 * Launches — live aircraft transits of the Sun and Moon.
 *
 * Planes broadcast their position, GPS height, ground speed, track, turn
 * rate and climb rate every second (ADS-B). Volunteer receiver networks
 * share them for free:
 *   adsb.lol   https://api.adsb.lol/v2/point/{lat}/{lon}/{nm}
 *   adsb.fi    https://opendata.adsb.fi/api/v2/lat/{lat}/lon/{lon}/dist/{nm}   (backup)
 *
 * For each plane the next 10 minutes are extrapolated (steady turn for up
 * to 90 s, then straight; steady climb or descent), and the closest approach
 * to the Sun or Moon as seen from you is found. A plane is only ~10 km up,
 * so its strip on the ground is just 100–300 m wide; the app works out the
 * centerline near you and says how far, and which way, to step.
 *
 * Works in the browser (window.Aircraft, needs Sky) and in Node.
 */
(function (root) {
  'use strict';
  var Sky = root.Sky;
  if (!Sky && typeof require === 'function') Sky = require('./sky.js');
  var D = Sky.D;
  var FT = 0.3048, KT = 0.514444, FPM = 0.3048 / 60;
  var HORIZON_S = 600;

  /** Rough length (m) of common types, for apparent size; default 40 m. */
  var SIZES = {
    A19N: 34, A20N: 38, A21N: 45, A318: 31, A319: 34, A320: 38, A321: 45, A332: 59, A333: 64, A338: 59, A339: 64, A343: 64, A346: 75,
    A359: 67, A35K: 74, A388: 73, BCS1: 35, BCS3: 39, B737: 31, B738: 40, B739: 42, B38M: 40, B39M: 42, B37M: 36, B744: 71, B748: 76,
    B752: 47, B763: 55, B764: 61, B772: 64, B77L: 64, B77W: 74, B788: 57, B789: 63, B78X: 68, E170: 30, E175: 32, E190: 36, E195: 39,
    E290: 36, E295: 42, AT72: 27, AT75: 27, AT76: 27, DH8D: 33, CRJ9: 36, C130: 30, C30J: 30, A400: 45, PC12: 14, C172: 8, C152: 7
  };

  /** Normalise one aircraft from either feed. */
  function norm(a, nowMs) {
    if (a.lat == null || a.lon == null || a.gs == null || a.track == null) return null;
    if (a.alt_baro === 'ground') return null;
    var altFt = a.alt_geom != null ? a.alt_geom : a.alt_baro;
    if (typeof altFt !== 'number' || altFt < 300) return null;
    var vr = a.geom_rate != null ? a.geom_rate : (a.baro_rate != null ? a.baro_rate : 0);
    return {
      hex: a.hex, flight: (a.flight || '').trim(), reg: a.r || '', type: a.t || '', desc: a.desc || '',
      lat: a.lat, lon: a.lon, altM: altFt * FT, geo: a.alt_geom != null,
      speed: a.gs * KT, track: a.track, turn: a.track_rate != null ? Math.max(-3, Math.min(3, a.track_rate)) : 0,
      climb: vr * FPM, t0: nowMs - (a.seen_pos || 0) * 1000,
      size: SIZES[a.t] || 40
    };
  }

  /** Parse a feed answer (adsb.lol: {ac:[]}, adsb.fi: {aircraft:[]}) taken at nowMs. */
  function parseFeed(json, nowMs) {
    var list = json && (json.ac || json.aircraft) || [];
    var t = json && json.now ? (json.now > 1e12 ? json.now : json.now * 1000) : nowMs;
    return list.map(function (a) { return norm(a, t); }).filter(Boolean);
  }

  /** Position of a plane dt seconds after its report: { lat, lon, altM }. */
  function at(p, dt) {
    var lat = p.lat, lon = p.lon, trk = p.track, step = 1, t = 0;
    var turnFor = Math.min(Math.abs(dt), 90);
    // integrate in 1-s steps (exact enough for turns; cheap)
    var n = Math.floor(Math.abs(dt)), sgn = dt < 0 ? -1 : 1;
    for (var i = 0; i <= n; i++) {
      var h = i < n ? step : Math.abs(dt) - n;
      if (h <= 0) break;
      var q = Sky.destination(lat, lon, sgn > 0 ? trk : trk + 180, p.speed * h / 1000);
      lat = q[0]; lon = q[1];
      if (t < turnFor) trk += sgn * p.turn * h;
      t += h;
    }
    return { lat: lat, lon: lon, altM: Math.max(0, p.altM + p.climb * dt), track: trk };
  }

  function ecefAt(p, dt) { var q = at(p, dt); return Sky.geodeticToEcef(q.lat, q.lon, q.altM / 1000); }

  function bodyRadius(body, obs, bp) {
    var d = Sky.len(Sky.sub(bp, obs.ecef));
    return body === 'moon' ? Sky.moonAngularRadius(d) : Sky.sunAngularRadius(d);
  }

  /** Path of the plane every second for the horizon: [{ dt, p (ECEF) }] — reused for every body. */
  function path(p, fromDt, toDt) {
    var out = [], lat = p.lat, lon = p.lon, trk = p.track, t = 0;
    // walk forward from the report to fromDt, then record
    for (var s = 0; s <= toDt; s++) {
      if (s >= fromDt) out.push({ dt: s, p: Sky.geodeticToEcef(lat, lon, Math.max(0, p.altM + p.climb * s) / 1000) });
      var q = Sky.destination(lat, lon, trk, p.speed / 1000);
      lat = q[0]; lon = q[1];
      if (t < 90) trk += p.turn;
      t++;
    }
    return out;
  }

  /**
   * Upcoming close passes in front of the Sun/Moon.
   * opts: { obs, planes, bodies: ['sun','moon'], nowMs, horizonS, tracks,
   *         maxRadii (default 3: within one disc-width outside the edge),
   *         maxStepKm (default 2: or its centre line passes this close to you) }
   */
  function predict(opts) {
    var obs = opts.obs, now = opts.nowMs, H = opts.horizonS || HORIZON_S, maxR = opts.maxRadii || 3;
    var maxStep = opts.maxStepKm != null ? opts.maxStepKm : 2;
    var tracks = opts.tracks || {};
    opts.bodies.forEach(function (b) { if (!tracks[b]) tracks[b] = new Sky.BodyTrack(b, now - 600000, now + (H + 600) * 1000); });
    var bodiesUp = opts.bodies.filter(function (b) { return Sky.look(obs, tracks[b].at(now)).el > 1; });
    var out = [];
    if (!bodiesUp.length) return out;
    opts.planes.forEach(function (p) {
      var age = (now - p.t0) / 1000;               // seconds since the report
      if (age > 60) return;                          // stale
      var pts = path(p, Math.max(0, Math.floor(age)), Math.floor(age) + H);
      bodiesUp.forEach(function (b) {
        var tr = tracks[b], best = null;
        for (var i = 0; i < pts.length; i++) {
          var ms = p.t0 + pts[i].dt * 1000;
          var bp = tr.at(ms), lk = Sky.look(obs, pts[i].p);
          if (lk.el < 1) continue;
          var sep = Sky.angle(Sky.sub(pts[i].p, obs.ecef), Sky.sub(bp, obs.ecef));
          if (!best || sep < best.sep) best = { i: i, sep: sep, range: lk.range };
        }
        if (!best) return;
        var rad = bodyRadius(b, obs, tr.at(p.t0 + pts[best.i].dt * 1000));
        // skip planes nowhere near before refining (angle covered by stepping maxStep km sideways, generously)
        if (best.sep > Math.max(rad * (maxR + 2), rad + 2.5 * maxStep / best.range)) return;
        var ev = refine(p, b, tr, obs, pts[best.i].dt);
        if (ev && (ev.sepRadii <= maxR || ev.step.km <= maxStep) && ev.t >= now - 2000) out.push(ev);
      });
    });
    return out.sort(function (a, b) { return a.t - b.t; });
  }

  /** Separation (rad) of plane from body as seen by o at plane time dt (s since report). */
  function sepAt(p, tr, o, dt) {
    var pp = ecefAt(p, dt), bp = tr.at(p.t0 + dt * 1000);
    return Sky.angle(Sky.sub(pp, o.ecef), Sky.sub(bp, o.ecef));
  }
  /** Closest approach seen from o near dtGuess: { dt, sep } (golden-section, ±3 s). */
  function closest(p, tr, o, dtGuess) {
    var a = dtGuess - 3, b = dtGuess + 3, g = 0.6180339887;
    var c = b - g * (b - a), d = a + g * (b - a), fc = sepAt(p, tr, o, c), fd = sepAt(p, tr, o, d);
    for (var i = 0; i < 40; i++) {
      if (fc < fd) { b = d; d = c; fd = fc; c = b - g * (b - a); fc = sepAt(p, tr, o, c); }
      else { a = c; c = d; fc = fd; d = a + g * (b - a); fd = sepAt(p, tr, o, d); }
    }
    var dt = (a + b) / 2;
    return { dt: dt, sep: sepAt(p, tr, o, dt) };
  }

  /** Ground point (ECEF) where the line from the body through the plane meets your height. */
  function shadow(p, tr, obs, dt) {
    var pp = ecefAt(p, dt), bp = tr.at(p.t0 + dt * 1000);
    return Sky.rayHitEarth(pp, Sky.unit(Sky.sub(pp, bp)), obs.h);
  }

  function refine(p, body, tr, obs, dtGuess) {
    var mine = closest(p, tr, obs, dtGuess);
    var ms = p.t0 + mine.dt * 1000, bp = tr.at(ms), pp = ecefAt(p, mine.dt);
    var rad = bodyRadius(body, obs, bp);
    var lkP = Sky.look(obs, pp), lkB = Sky.look(obs, bp);
    // angular speed across the sky (rad/s), relative to the body
    var s1 = sepVec(p, tr, obs, mine.dt - 0.2), s2 = sepVec(p, tr, obs, mine.dt + 0.2);
    var w = Math.hypot(s2[0] - s1[0], s2[1] - s1[1]) / 0.4;
    var inside = mine.sep < rad;
    // centerline near you: shadow points around the crossing, closest one to you
    var line = [], bestK = null;
    for (var k = -40; k <= 40; k++) {
      var dt = mine.dt + k * 0.25, g = shadow(p, tr, obs, dt);
      if (!g) continue;
      var e = Sky.enLocal(obs, g), d = Math.hypot(e[0], e[1]);
      var gg = Sky.ecefToGeodetic(g);
      line.push({ dt: dt, lat: gg.lat, lon: gg.lon, d: d });
      if (!bestK || d < bestK.d) bestK = line[line.length - 1];
    }
    if (!bestK) return null;
    // fine search of the closest centerline point
    var lo = bestK.dt - 0.25, hi = bestK.dt + 0.25;
    for (var it = 0; it < 30; it++) {
      var m1 = lo + (hi - lo) / 3, m2 = hi - (hi - lo) / 3;
      var d1 = dist(shadow(p, tr, obs, m1), obs), d2 = dist(shadow(p, tr, obs, m2), obs);
      if (d1 < d2) hi = m2; else lo = m1;
    }
    var dtC = (lo + hi) / 2, gC = Sky.ecefToGeodetic(shadow(p, tr, obs, dtC));
    var stepKm = Sky.haversineKm(obs.lat, obs.lon, gC.lat, gC.lon);
    var stepBrg = Sky.bearingDeg(obs.lat, obs.lon, gC.lat, gC.lon);
    // strip half-width: sideways from the centerline until the plane only grazes the limb
    var l1 = line[0], l2 = line[line.length - 1];
    var along = Sky.bearingDeg(l1.lat, l1.lon, l2.lat, l2.lon);
    var oC = Sky.observer(gC.lat, gC.lon, obs.h);
    var cC = closest(p, tr, oC, dtC);
    var q = Sky.destination(gC.lat, gC.lon, along + 90, 0.05), oQ = Sky.observer(q[0], q[1], obs.h);
    var sQ = closest(p, tr, oQ, dtC).sep;
    var slope = Math.max(1e-12, (sQ - cC.sep) / 0.05);
    var half = Math.max(0.005, (rad - cC.sep) / slope);
    var radC = bodyRadius(body, oC, tr.at(p.t0 + cC.dt * 1000));
    var wC = (function () { var a = sepVec(p, tr, oC, cC.dt - 0.2), b = sepVec(p, tr, oC, cC.dt + 0.2); return Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.4; })();
    // sky path across the disc as seen from you (in body radii, x right / y up)
    var pathPts = [];
    var span = Math.max(2 * rad / Math.max(w, 1e-6), 1);
    for (var j = -12; j <= 12; j++) { var v = sepVec(p, tr, obs, mine.dt + j * span / 12 * 0.8); pathPts.push([v[0] / rad, v[1] / rad]); }
    var pathC = [], spanC = Math.max(2 * radC / Math.max(wC, 1e-6), 1);
    for (var jc = -12; jc <= 12; jc++) { var vc = sepVec(p, tr, oC, cC.dt + jc * spanC / 12 * 0.8); pathC.push([vc[0] / radC, vc[1] / radC]); }
    var pos = at(p, mine.dt);
    return {
      type: 'aircraft', body: body, hex: p.hex, flight: p.flight, reg: p.reg, acType: p.type, desc: p.desc,
      t: ms, sep: mine.sep, sepRadii: mine.sep / rad, inside: inside,
      duration: inside ? 2 * Math.sqrt(rad * rad - mine.sep * mine.sep) / w : 0,
      durationCenter: 2 * Math.sqrt(Math.max(0, radC * radC - cC.sep * cC.sep)) / wC,
      missArcmin: inside ? 0 : (mine.sep - rad) / D * 60,
      radiusArcmin: rad / D * 60,
      range: lkP.range, altM: pos.altM, sizeArcmin: p.size / 1000 / lkP.range / D * 60,
      plane: { az: lkP.az, el: lkP.el, lat: pos.lat, lon: pos.lon, speed: p.speed, track: pos.track },
      bodyPos: { az: lkB.az, el: lkB.el },
      step: { km: stepKm, bearing: stepBrg, lat: gC.lat, lon: gC.lon, t: p.t0 + cC.dt * 1000 },
      halfWidthKm: half, along: along, inStrip: stepKm <= half,
      line: line.map(function (x) { return [x.lat, x.lon]; }),
      path: pathPts, pathCenter: pathC,
      track: [0, 30, 60, 90, 120, 180, 240].map(function (s) { var r = at(p, Math.max(0, (Date.now() - p.t0) / 1000) + s); return [r.lat, r.lon]; }),
      geoAlt: p.geo
    };
  }

  function dist(g, obs) { if (!g) return Infinity; var e = Sky.enLocal(obs, g); return Math.hypot(e[0], e[1]); }

  /** Plane's offset from the body centre seen by o, on a plane facing the body, zenith up: [x, y] (rad). */
  function sepVec(p, tr, o, dt) {
    var pp = ecefAt(p, dt), bp = tr.at(p.t0 + dt * 1000);
    var b = Sky.unit(Sky.sub(bp, o.ecef)), s = Sky.unit(Sky.sub(pp, o.ecef));
    var yv = Sky.sub(o.b.u, Sky.mul(b, Sky.dot(o.b.u, b)));
    if (Sky.len(yv) < 1e-9) yv = o.b.n;
    yv = Sky.unit(yv);
    var xv = Sky.mul(Sky.cross(yv, b), -1), k = Sky.dot(s, b);
    return [Sky.dot(s, xv) / k, Sky.dot(s, yv) / k];
  }

  function feedUrls(lat, lon, nm) {
    var la = lat.toFixed(4), lo = lon.toFixed(4), r = Math.round(Math.min(250, Math.max(5, nm)));
    return [
      { name: 'adsb.lol', url: 'https://api.adsb.lol/v2/point/' + la + '/' + lo + '/' + r },
      { name: 'adsb.fi', url: 'https://opendata.adsb.fi/api/v2/lat/' + la + '/lon/' + lo + '/dist/' + r }
    ];
  }

  var api = { parseFeed: parseFeed, norm: norm, at: at, predict: predict, refine: refine, feedUrls: feedUrls, SIZES: SIZES, HORIZON_S: HORIZON_S };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Aircraft = api;
})(this);
