/*
 * Launches — satellite transits of the Sun and Moon.
 *
 * Same idea as transit-finder.com / satellitemap.space: the line from the
 * Sun (or Moon) through the satellite is extended to the ground. Where it
 * lands is the "shadow" point; as the satellite moves, that point draws the
 * centerline. Anyone on the centerline sees the satellite cross the middle
 * of the disc; the strip either side where it still crosses the disc is a
 * few km wide.
 *
 *   1. coarse 20 s scan: keep the times the satellite is within reach of
 *      the observer (above the horizon from somewhere within the radius);
 *   2. 1 s scan of those windows: drop the shadow point, and test each
 *      1-s piece of centerline for passing within the radius;
 *   3. refine: closest point of the centerline, transit time there,
 *      duration, strip width, and what you see from your own spot.
 *
 * Works in the browser (window.Transits, needs Sky) and in Node.
 */
(function (root) {
  'use strict';
  var Sky = root.Sky;
  if (!Sky && typeof require === 'function') Sky = require('./sky.js');
  var D = Sky.D;

  /** Known satellites: NORAD number, name, and largest dimension (m) for apparent size. */
  var KNOWN = {
    25544: { name: 'ISS', size: 109 },
    48274: { name: 'Tiangong', size: 57 },
    20580: { name: 'Hubble', size: 13.2 }
  };

  function bodyRadius(body, dist) { return body === 'moon' ? Sky.moonAngularRadius(dist) : Sky.sunAngularRadius(dist); }

  /** Shadow point of the satellite from a body, on the ground raised to hKm; or null. */
  function shadowPoint(satP, bodyP, hKm) {
    return Sky.rayHitEarth(satP, Sky.unit(Sky.sub(satP, bodyP)), hKm);
  }

  /**
   * Sky offsets of the satellite from the body's centre as seen by obs,
   * in radians, on a plane facing the body with "up" toward the zenith:
   * returns [x (right), y (up)].
   */
  function skyOffset(obs, satP, bodyP) {
    var b = Sky.unit(Sky.sub(bodyP, obs.ecef)), s = Sky.unit(Sky.sub(satP, obs.ecef));
    var up = obs.b.u;
    var yv = Sky.sub(up, Sky.mul(b, Sky.dot(up, b)));
    if (Sky.len(yv) < 1e-9) yv = obs.b.n;
    yv = Sky.unit(yv);
    var xv = Sky.cross(yv, b); // right-handed: x to the right when facing the body
    xv = Sky.mul(xv, -1);
    // gnomonic projection
    var k = Sky.dot(s, b);
    return [Sky.dot(s, xv) / k, Sky.dot(s, yv) / k];
  }

  /**
   * Closest approach of the satellite to the body's centre as seen by obs
   * near time tGuess: { t, sep (rad), speed (rad/s), off: [x, y] }.
   * Uses the straight-line motion of the satellite across the disc
   * (fine over a second or two).
   */
  function closestApproach(rec, track, obs, tGuess) {
    var t = tGuess, res = null;
    for (var it = 0; it < 4; it++) {
      var h = 250;
      var pA = Sky.satEcef(rec, t - h), pB = Sky.satEcef(rec, t + h);
      if (!pA || !pB) return null;
      var a = skyOffset(obs, pA, track.at(t - h)), b = skyOffset(obs, pB, track.at(t + h));
      var vx = (b[0] - a[0]) / (2 * h), vy = (b[1] - a[1]) / (2 * h); // rad per ms
      var mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
      var v2 = vx * vx + vy * vy;
      if (!(v2 > 0)) return null;
      var dt = -(mx * vx + my * vy) / v2;
      t = t + dt;
      var cx = mx + vx * dt, cy = my + vy * dt;
      res = { t: t, sep: Math.sqrt(cx * cx + cy * cy), speed: Math.sqrt(v2) * 1000, off: [cx, cy], vel: [vx * 1000, vy * 1000] };
      if (Math.abs(dt) < 0.5) break;
    }
    return res;
  }

  function sleep0() { return new Promise(function (r) { setTimeout(r, 0); }); }

  /**
   * Search transits.
   * opts: { sats: [{ norad, name, rec, size }], bodies: ['sun','moon'],
   *         obs: Sky.observer(...), startMs, days, radiusKm, onProgress(f) }
   * Resolves to events sorted by time.
   */
  async function search(opts) {
    var obs = opts.obs, R = opts.radiusKm, h = obs.h;
    var start = opts.startMs, end = start + opts.days * 864e5;
    var tracks = {};
    opts.bodies.forEach(function (b) { tracks[b] = new Sky.BodyTrack(b, start, end); });
    var events = [];
    var totalSteps = opts.sats.length * (end - start) / 20000, done = 0, lastYield = Date.now();

    for (var si = 0; si < opts.sats.length; si++) {
      var S = opts.sats[si], rec = S.rec;
      // 1. windows in reach
      var windows = [], cur = null;
      for (var t = start; t <= end; t += 20000) {
        var p = Sky.satEcef(rec, t);
        done++;
        if (Date.now() - lastYield > 40) { if (opts.onProgress) opts.onProgress(done / totalSteps); await sleep0(); lastYield = Date.now(); }
        if (!p) continue;
        var r = Sky.len(p);
        var reach = Math.acos(Math.min(1, Sky.WGS_A / r)) + (R + 50) / Sky.R_MEAN;
        var near = Sky.angle(p, obs.ecef) < reach;
        if (near) { if (!cur) cur = [t - 20000, t + 20000]; else cur[1] = t + 20000; }
        else if (cur) { windows.push(cur); cur = null; }
      }
      if (cur) windows.push(cur);

      // 2. 1-s shadow scan in each window, per body
      for (var wi = 0; wi < windows.length; wi++) {
        var W = windows[wi];
        for (var bi = 0; bi < opts.bodies.length; bi++) {
          var body = opts.bodies[bi], tr = tracks[body];
          var mid = (W[0] + W[1]) / 2;
          if (Sky.look(obs, tr.at(mid)).el < -3 && Sky.look(obs, tr.at(W[0])).el < -3 && Sky.look(obs, tr.at(W[1])).el < -3) continue;
          var prev = null, best = null;
          for (var t2 = W[0]; t2 <= W[1]; t2 += 1000) {
            var sp = Sky.satEcef(rec, t2);
            if (!sp) { prev = null; continue; }
            var hit = shadowPoint(sp, tr.at(t2), h);
            if (!hit) { prev = null; continue; }
            var en = Sky.enLocal(obs, hit);
            if (prev) {
              // closest approach of segment prev→en to the observer (0,0)
              var dx = en[0] - prev.en[0], dy = en[1] - prev.en[1], L2 = dx * dx + dy * dy;
              var u = L2 > 0 ? Math.max(0, Math.min(1, -(prev.en[0] * dx + prev.en[1] * dy) / L2)) : 0;
              var cx = prev.en[0] + u * dx, cy = prev.en[1] + u * dy, dd = Math.sqrt(cx * cx + cy * cy);
              if (dd < R + 2 && (!best || dd < best.d)) best = { d: dd, t: prev.t + u * 1000 };
            }
            prev = { t: t2, en: en };
          }
          if (best) {
            var ev = refine(S, body, tr, obs, best.t, R);
            if (ev && ev.distKm <= R) events.push(ev);
          }
        }
      }
    }
    if (opts.onProgress) opts.onProgress(1);
    return events.sort(function (a, b) { return a.t - b.t; });
  }

  /** Shadow ground point (ECEF) at time t, or null. */
  function shadowAt(rec, track, t, h) {
    var sp = Sky.satEcef(rec, t);
    return sp ? shadowPoint(sp, track.at(t), h) : null;
  }

  /** Full details of one transit near time tGuess. */
  function refine(S, body, tr, obs, tGuess, R) {
    var rec = S.rec, h = obs.h;
    // closest point of centerline to the observer: golden-section on distance
    function dist(t) { var p = shadowAt(rec, tr, t, h); if (!p) return Infinity; var e = Sky.enLocal(obs, p); return Math.hypot(e[0], e[1]); }
    var a = tGuess - 1500, b = tGuess + 1500, gr = 0.6180339887;
    var c = b - gr * (b - a), d = a + gr * (b - a), fc = dist(c), fd = dist(d);
    for (var i = 0; i < 40; i++) {
      if (fc < fd) { b = d; d = c; fd = fc; c = b - gr * (b - a); fc = dist(c); }
      else { a = c; c = d; fc = fd; d = a + gr * (b - a); fd = dist(d); }
    }
    var tC = (a + b) / 2;
    var pC = shadowAt(rec, tr, tC, h);
    if (!pC) return null;
    var gC = Sky.ecefToGeodetic(pC);
    var distKm = Sky.haversineKm(obs.lat, obs.lon, gC.lat, gC.lon);

    // ground speed and direction of the centerline
    var p1 = shadowAt(rec, tr, tC - 200, h), p2 = shadowAt(rec, tr, tC + 200, h);
    if (!p1 || !p2) return null;
    var speed = Sky.len(Sky.sub(p2, p1)) / 0.4; // km/s

    // observer on the centerline at the closest point
    var obsC = Sky.observer(gC.lat, gC.lon, h);
    var ca = closestApproach(rec, tr, obsC, tC);
    if (!ca) return null;
    var satP = Sky.satEcef(rec, ca.t), bodyP = tr.at(ca.t);
    var lkS = Sky.look(obsC, satP), lkB = Sky.look(obsC, bodyP);
    var rad = bodyRadius(body, Sky.len(Sky.sub(bodyP, obsC.ecef)));
    var duration = 2 * Math.sqrt(Math.max(0, rad * rad - ca.sep * ca.sep)) / ca.speed;

    // strip half-width: step sideways across the centerline until the
    // satellite only grazes the edge of the disc
    var g1 = Sky.ecefToGeodetic(p1), g2 = Sky.ecefToGeodetic(p2);
    var along = Sky.bearingDeg(g1.lat, g1.lon, g2.lat, g2.lon);
    function sepAtOffset(km) {
      var q = Sky.destination(gC.lat, gC.lon, along + 90, km), o = Sky.observer(q[0], q[1], h);
      var r = closestApproach(rec, tr, o, ca.t);
      return r ? r.sep : Infinity;
    }
    var s1 = sepAtOffset(1), slope = Math.max(1e-9, s1 - ca.sep);
    var half = rad / slope;
    var sAt = sepAtOffset(half); if (isFinite(sAt) && sAt > ca.sep) half = half * rad / sAt;

    // what you see from your own location
    var mine = closestApproach(rec, tr, obs, tC);
    var mineRad = mine ? bodyRadius(body, Sky.len(Sky.sub(tr.at(mine.t), obs.ecef))) : rad;
    var fromYou = mine ? {
      t: mine.t, sepDeg: mine.sep / D, insideDisc: mine.sep < mineRad,
      duration: mine.sep < mineRad ? 2 * Math.sqrt(mineRad * mineRad - mine.sep * mine.sep) / mine.speed : 0,
      missArcmin: Math.max(0, (mine.sep - mineRad) / D * 60)
    } : null;

    // centerline across the search circle (plus a margin), and strip edges
    var T = Math.min(60000, (R * 1.4 + 20) / speed * 1000), line = [], left = [], right = [];
    for (var k = -40; k <= 40; k++) {
      var tt = tC + k * T / 40, pp = shadowAt(rec, tr, tt, h);
      if (!pp) continue;
      var gg = Sky.ecefToGeodetic(pp);
      line.push([gg.lat, gg.lon, tt]);
    }
    for (var j = 0; j < line.length; j++) {
      var nb = line[Math.min(line.length - 1, j + 1)], pb = line[Math.max(0, j - 1)];
      var brg = Sky.bearingDeg(pb[0], pb[1], nb[0], nb[1]);
      left.push(Sky.destination(line[j][0], line[j][1], brg - 90, half));
      right.push(Sky.destination(line[j][0], line[j][1], brg + 90, half));
    }

    // path across the disc as seen from the centerline (and from you)
    function path(o, tc) {
      var pts = [], span = Math.max(2 * rad / ca.speed * 1000, 400);
      for (var m = -12; m <= 12; m++) {
        var tq = tc + m * span / 12 * 0.8, pq = Sky.satEcef(rec, tq);
        if (!pq) continue;
        var off = skyOffset(o, pq, tr.at(tq));
        pts.push([off[0] / rad, off[1] / rad]);
      }
      return pts;
    }

    var sunP = body === 'sun' ? bodyP : Sky.bodyEcefExact('sun', ca.t);
    return {
      norad: S.norad, satName: S.name, body: body,
      t: ca.t, distKm: distKm, bearing: Sky.bearingDeg(obs.lat, obs.lon, gC.lat, gC.lon),
      spot: [gC.lat, gC.lon],
      duration: duration, widthKm: 2 * half, groundSpeed: speed, along: along,
      sat: { az: lkS.az, el: lkS.el, range: lkS.range, sizeArcsec: S.size ? S.size / 1000 / lkS.range / D * 3600 : null, sunlit: Sky.sunlit(satP, sunP) },
      bodyPos: { az: lkB.az, el: lkB.el, radiusArcmin: rad / D * 60 },
      sunAlt: Sky.look(obsC, sunP).el,
      moonIllum: body === 'moon' ? Sky.moonIllumination(ca.t) : null,
      fromYou: fromYou,
      line: line, left: left, right: right,
      pathCenter: path(obsC, ca.t), pathYou: mine ? path(obs, mine.t) : null
    };
  }

  /* ---------- Starlink trains ---------- */

  /** Shortest distance (km) from a point to a centerline [[lat, lon, t], ...] (local flat plane). */
  function distToLine(lat, lon, line) {
    var kx = Math.cos(lat * D) * 111.32, ky = 110.57, best = Infinity;
    for (var i = 1; i < line.length; i++) {
      var ax = (line[i - 1][1] - lon) * kx, ay = (line[i - 1][0] - lat) * ky;
      var bx = (line[i][1] - lon) * kx, by = (line[i][0] - lat) * ky;
      var dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy;
      var u = L2 > 0 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / L2)) : 0;
      var cx = ax + u * dx, cy = ay + u * dy;
      best = Math.min(best, Math.sqrt(cx * cx + cy * cy));
    }
    return best;
  }

  /**
   * Transits of a whole Starlink train: every satellite is searched, the
   * crossings of one pass are grouped into one event, and the spot where
   * most of the satellites cross the disc is found.
   * opts: same as search(), plus { des, label }. opts.sats = the train's satellites.
   */
  async function searchTrain(opts) {
    var each = await search(opts);
    var bySat = {};
    opts.sats.forEach(function (s) { bySat[s.norad] = s; });
    var out = [];
    opts.bodies.forEach(function (body) {
      var list = each.filter(function (e) { return e.body === body; }).sort(function (a, b) { return a.t - b.t; });
      var group = [];
      function flush() { if (group.length) { var ev = trainEvent(group, body, bySat, opts); if (ev) out.push(ev); } group = []; }
      list.forEach(function (e) {
        if (group.length && e.t - group[group.length - 1].t > 15 * 60000) flush();
        group.push(e);
      });
      flush();
    });
    return out.sort(function (a, b) { return a.t - b.t; });
  }

  function trainEvent(group, body, bySat, opts) {
    var obs = opts.obs, h = obs.h;
    // candidate spots: points along every satellite's centerline near you
    var best = null;
    group.forEach(function (e) {
      e.line.forEach(function (p, k) {
        if (k % 2) return;
        var dUser = Sky.haversineKm(obs.lat, obs.lon, p[0], p[1]);
        if (dUser > opts.radiusKm * 1.15) return;
        var n = 0;
        group.forEach(function (f) { if (distToLine(p[0], p[1], f.line) <= f.widthKm / 2 * 0.95) n++; });
        if (!best || n > best.n || (n === best.n && dUser < best.d)) best = { n: n, d: dUser, lat: p[0], lon: p[1] };
      });
    });
    if (!best) return null;
    var t0 = group[0].t - 3600e3, t1 = group[group.length - 1].t + 3600e3;
    var tr = new Sky.BodyTrack(body, t0, t1);
    var spot = Sky.observer(best.lat, best.lon, h);

    function seenFrom(o, e) {
      var S = bySat[e.norad], ca = closestApproach(S.rec, tr, o, e.t);
      if (!ca) return null;
      var rad = bodyRadius(body, Sky.len(Sky.sub(tr.at(ca.t), o.ecef)));
      var inside = ca.sep < rad;
      var pts = [];
      var span = Math.max(2 * rad / ca.speed * 1000, 400);
      for (var m = -10; m <= 10; m++) {
        var tq = ca.t + m * span / 10 * 0.8, pq = Sky.satEcef(S.rec, tq);
        if (!pq) continue;
        var off = skyOffset(o, pq, tr.at(tq));
        pts.push([off[0] / rad, off[1] / rad]);
      }
      return {
        t: ca.t, inside: inside, sepRadii: ca.sep / rad,
        duration: inside ? 2 * Math.sqrt(rad * rad - ca.sep * ca.sep) / ca.speed : 0,
        missArcmin: inside ? 0 : (ca.sep - rad) / D * 60, path: pts
      };
    }

    var members = group.map(function (e) {
      var atSpot = seenFrom(spot, e), atYou = seenFrom(obs, e);
      return {
        norad: e.norad, name: bySat[e.norad].name, t: e.t,
        widthKm: e.widthKm, duration: e.duration, distKm: e.distKm, bearing: e.bearing, spot: e.spot,
        line: e.line, left: e.left, right: e.right,
        atSpot: atSpot, atYou: atYou, sizeArcsec: e.sat.sizeArcsec, range: e.sat.range, sunlit: e.sat.sunlit
      };
    }).filter(function (m) { return m.atSpot; }).sort(function (a, b) { return a.atSpot.t - b.atSpot.t; });
    if (!members.length) return null;
    var crossing = members.filter(function (m) { return m.atSpot.inside; });
    var mid = group[Math.floor(group.length / 2)];
    return {
      type: 'train', des: opts.des, satName: opts.label || ('Starlink ' + opts.des), body: body,
      t: (crossing[0] || members[0]).atSpot.t,
      tEnd: (crossing[crossing.length - 1] || members[members.length - 1]).atSpot.t,
      n: members.length, nAtSpot: crossing.length, nAtYou: members.filter(function (m) { return m.atYou && m.atYou.inside; }).length,
      spot: [best.lat, best.lon], distKm: best.d, bearing: Sky.bearingDeg(obs.lat, obs.lon, best.lat, best.lon),
      widthKm: mid.widthKm, duration: mid.duration, groundSpeed: mid.groundSpeed, along: mid.along,
      bodyPos: mid.bodyPos, sunAlt: mid.sunAlt, moonIllum: mid.moonIllum,
      sat: { range: mid.sat.range, sizeArcsec: null, sunlit: mid.sat.sunlit },
      members: members
    };
  }

  var api = { KNOWN: KNOWN, search: search, searchTrain: searchTrain, distToLine: distToLine, shadowPoint: shadowPoint, closestApproach: closestApproach, skyOffset: skyOffset, refine: refine };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Transits = api;
})(this);
