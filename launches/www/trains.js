/*
 * Launches — Starlink trains.
 *
 * A fresh Starlink batch flies as a "train": 20–30 satellites in a line on
 * the same orbit, a few seconds apart, bright because they are low and
 * still in their launch attitude. Over one to three weeks they climb and
 * spread out until the train is gone.
 *
 *   groups()   the Starlink satellites from CelesTrak's last-30-days file,
 *              by launch (international designator, e.g. 2026-232)
 *   info()     age, height, and how long the train is (seconds between the
 *              first and last satellite)
 *   passes()   visible passes for an observer: dark sky (Sun below −6°),
 *              satellites in sunlight, 10° or more above the horizon
 *   live()     where every satellite of a train is right now
 *
 * Works in the browser (window.Trains, needs Sky) and in Node.
 */
(function (root) {
  'use strict';
  var Sky = root.Sky;
  if (!Sky && typeof require === 'function') Sky = require('./sky.js');
  var D = Sky.D;
  var MIN_EL = 10;

  /** Group CelesTrak OMM objects by launch; Starlink only. */
  function groups(omms) {
    var by = {};
    (omms || []).forEach(function (o) {
      if (!/^STARLINK/i.test(o.OBJECT_NAME || '')) return;
      var m = /^(\d{4}-\d{3})/.exec(o.OBJECT_ID || '');
      if (!m) return;
      var rec = Sky.satrecFromOmm(o);
      if (!rec) return;
      (by[m[1]] = by[m[1]] || []).push({ name: o.OBJECT_NAME, norad: o.NORAD_CAT_ID, id: o.OBJECT_ID, rec: rec, omm: o });
    });
    return Object.keys(by).sort().reverse().map(function (des) { return { des: des, sats: by[des] }; });
  }

  /** Signed along-track angle (deg) of each satellite from the group's middle one, at ms. */
  function alongTrack(g, ms) {
    var d = new Date(ms), ref = null, out = [];
    var pos = g.sats.map(function (s) {
      var pv = root.satellite ? root.satellite.propagate(s.rec, d) : require('satellite.js').propagate(s.rec, d);
      return pv && pv.position && typeof pv.position !== 'boolean' ? pv : null;
    });
    var ok = pos.filter(Boolean);
    if (!ok.length) return null;
    // reference: the satellite whose position is closest to the mean direction
    var mean = [0, 0, 0];
    ok.forEach(function (p) { var u = Sky.unit([p.position.x, p.position.y, p.position.z]); mean = Sky.add(mean, u); });
    mean = Sky.unit(mean);
    var best = -2;
    ok.forEach(function (p) { var u = Sky.unit([p.position.x, p.position.y, p.position.z]), c = Sky.dot(u, mean); if (c > best) { best = c; ref = p; } });
    var r0 = [ref.position.x, ref.position.y, ref.position.z], v0 = [ref.velocity.x, ref.velocity.y, ref.velocity.z];
    var h = Sky.unit(Sky.cross(r0, v0));
    pos.forEach(function (p, i) {
      if (!p) { out.push(null); return; }
      var r = [p.position.x, p.position.y, p.position.z];
      out.push(Math.atan2(Sky.dot(Sky.cross(r0, r), h), Sky.dot(r0, r)) / D);
    });
    return out;
  }

  /** Age, height, train length. */
  function info(g, ms) {
    var revs = 0, epochMs = 0, mm = 0, alts = [];
    g.sats.forEach(function (s) {
      var o = s.omm;
      if (o.REV_AT_EPOCH > revs) { revs = o.REV_AT_EPOCH; epochMs = Date.parse(o.EPOCH + (/Z$/.test(o.EPOCH) ? '' : 'Z')); mm = o.MEAN_MOTION; }
      var p = Sky.satEcef(s.rec, ms);
      if (p) alts.push(Sky.ecefToGeodetic(p).h);
    });
    var launchMs = mm ? epochMs - revs / mm * 864e5 : null;
    var at = alongTrack(g, ms) || [];
    var vals = at.filter(function (x) { return x != null; });
    var spreadDeg = vals.length ? Math.max.apply(null, vals) - Math.min.apply(null, vals) : 0;
    var periodSec = mm ? 86400 / mm : 5400;
    var trainSec = spreadDeg / 360 * periodSec;
    alts.sort(function (a, b) { return a - b; });
    return {
      des: g.des, n: g.sats.length,
      launchMs: launchMs, ageDays: launchMs ? (ms - launchMs) / 864e5 : null,
      altKm: alts.length ? alts[Math.floor(alts.length / 2)] : null,
      altMin: alts[0], altMax: alts[alts.length - 1],
      incl: g.sats[0].omm.INCLINATION,
      trainSec: trainSec,
      state: trainSec < 180 ? 'tight' : trainSec < 900 ? 'stretched' : 'dispersed'
    };
  }

  function lookAt(rec, obs, ms) {
    var p = Sky.satEcef(rec, ms);
    if (!p) return null;
    var l = Sky.look(obs, p); l.p = p; return l;
  }

  function golden(f, a, b, iters) {
    var gr = 0.6180339887, c = b - gr * (b - a), d = a + gr * (b - a), fc = f(c), fd = f(d);
    for (var i = 0; i < (iters || 30); i++) {
      if (fc > fd) { b = d; d = c; fd = fc; c = b - gr * (b - a); fc = f(c); }
      else { a = c; c = d; fc = fd; d = a + gr * (b - a); fd = f(d); }
    }
    return (a + b) / 2;
  }
  function crossing(f, a, b, level) {
    // f(a) and f(b) on opposite sides of level
    for (var i = 0; i < 30; i++) { var m = (a + b) / 2; if ((f(m) - level) * (f(a) - level) > 0) a = m; else b = m; }
    return (a + b) / 2;
  }

  function sleep0() { return new Promise(function (r) { setTimeout(r, 0); }); }

  /**
   * Visible passes of a train over an observer.
   * opts: { startMs, days, maxSunAlt (default −6), minEl (default 10) }
   */
  async function passes(g, obs, opts) {
    var start = opts.startMs, end = start + (opts.days || 3) * 864e5;
    var maxSun = opts.maxSunAlt != null ? opts.maxSunAlt : -6, minEl = opts.minEl || MIN_EL;
    var sun = opts.sunTrack || new Sky.BodyTrack('sun', start, end);
    var inf = info(g, start);
    var at = alongTrack(g, start) || [];
    // middle satellite of the train as reference
    var order = g.sats.map(function (s, i) { return { s: s, a: at[i] }; }).filter(function (x) { return x.a != null; }).sort(function (p, q) { return p.a - q.a; });
    if (!order.length) return [];
    var rep = order[Math.floor(order.length / 2)].s.rec;
    var elRep = function (t) { var l = lookAt(rep, obs, t); return l ? l.el : -90; };

    var out = [], prevEl = -90, rise = null, last = Date.now();
    for (var t = start; t <= end; t += 30000) {
      var el = elRep(t);
      if (el > 0 && prevEl <= 0) rise = t - 30000;
      if (el <= 0 && prevEl > 0 && rise != null) {
        var p = onePass(g, obs, rep, sun, rise, t, inf, maxSun, minEl);
        if (p) out.push(p);
        rise = null;
      }
      prevEl = el;
      if (Date.now() - last > 40) { await sleep0(); last = Date.now(); }
    }
    return out;
  }

  function onePass(g, obs, rep, sun, a, b, inf, maxSun, minEl) {
    var elRep = function (t) { var l = lookAt(rep, obs, t); return l ? l.el : -90; };
    var tc = golden(elRep, a, b, 34);
    var peak = lookAt(rep, obs, tc);
    if (!peak || peak.el < minEl) return null;
    var sunAlt = Sky.look(obs, sun.at(tc)).el;
    if (sunAlt > maxSun) return null;
    var t10a = crossing(elRep, a, tc, minEl), t10b = crossing(elRep, tc, b, minEl);

    // the reference satellite through the pass, every 10 s: sky path, sunlight
    var path = [], track = [], visA = null, visB = null, maxVis = null;
    for (var t = t10a; t <= t10b + 1; t += 10000) {
      var l = lookAt(rep, obs, t);
      if (!l) continue;
      var lit = Sky.sunlit(l.p, sun.at(t));
      path.push({ t: t, az: l.az, el: l.el, lit: lit });
      var gg = Sky.ecefToGeodetic(l.p); track.push([gg.lat, gg.lon, lit]);
      if (lit) { if (visA == null) visA = t; visB = t; if (!maxVis || l.el > maxVis.el) maxVis = { t: t, el: l.el, az: l.az }; }
    }
    if (visA == null) return { invisible: true, t: tc };

    // every satellite: its own culmination near the reference's
    var infNow = info(g, tc);
    var W = Math.max(300000, infNow.trainSec * 1000 / 2 + 240000), members = [];
    g.sats.forEach(function (s) {
      var bestT = null, bestEl = -90;
      for (var t2 = tc - W; t2 <= tc + W; t2 += 10000) { var l2 = lookAt(s.rec, obs, t2); if (l2 && l2.el > bestEl) { bestEl = l2.el; bestT = t2; } }
      if (bestT == null || bestEl < minEl) return;
      var tm = golden(function (x) { var l3 = lookAt(s.rec, obs, x); return l3 ? l3.el : -90; }, bestT - 10000, bestT + 10000, 22);
      var lm = lookAt(s.rec, obs, tm);
      var shift = tm - tc;
      var litAny = Sky.sunlit(lm.p, sun.at(tm)) || Sky.sunlit((lookAt(s.rec, obs, visA + shift) || lm).p, sun.at(visA + shift));
      members.push({ name: s.name, t: tm, el: lm.el, az: lm.az, range: lm.range, lit: litAny });
    });
    if (!members.length) return null;
    var lit = members.filter(function (m) { return m.lit; });
    if (!lit.length) return { invisible: true, t: tc };
    var first = Math.min.apply(null, members.map(function (m) { return m.t; }));
    var lastT = Math.max.apply(null, members.map(function (m) { return m.t; }));
    var lA = lookAt(rep, obs, visA), lB = lookAt(rep, obs, visB);

    var mv = maxVis || { el: peak.el, az: peak.az, t: tc };
    var rating = mv.el >= 45 && sunAlt <= -9 ? 'Excellent' : mv.el >= 30 ? 'Good' : mv.el >= 18 ? 'Fair' : 'Low';
    return {
      des: g.des,
      t: tc, start: visA - (tc - first), end: visB + (lastT - tc),
      appear: { t: visA, az: lA.az, el: lA.el },
      peak: { t: mv.t, az: mv.az, el: mv.el, range: (lookAt(rep, obs, mv.t) || peak).range },
      vanish: { t: visB, az: lB.az, el: lB.el, intoShadow: visB < t10b - 10000 },
      maxEl: peak.el, sunAlt: sunAlt,
      n: members.length, nLit: lit.length, trainSec: (lastT - first) / 1000,
      path: path, track: track, members: members.sort(function (p, q) { return p.t - q.t; }),
      rating: rating, state: infNow.state, ageDays: infNow.ageDays
    };
  }

  /** Current position of every satellite of a train. */
  function live(g, ms, sunP) {
    sunP = sunP || Sky.bodyEcefExact('sun', ms);
    return g.sats.map(function (s) {
      var p = Sky.satEcef(s.rec, ms);
      if (!p) return null;
      var gg = Sky.ecefToGeodetic(p);
      return { name: s.name, lat: gg.lat, lon: gg.lon, alt: gg.h, lit: Sky.sunlit(p, sunP), p: p };
    }).filter(Boolean);
  }

  var api = { groups: groups, info: info, passes: passes, live: live, alongTrack: alongTrack, MIN_EL: MIN_EL };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Trains = api;
})(this);
