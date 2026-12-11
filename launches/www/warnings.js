/*
 * Launches — official hazard areas for rocket launches.
 *
 * Before a launch, the range publishes navigational warnings that close sea
 * areas under the rocket's path: where the booster, fairings and upper stage
 * fall, and where the second stage is later brought down ("space debris").
 * NGA (msi.nga.mil) republishes the in-force warnings for NAVAREA IV (US
 * Atlantic), NAVAREA XII (US Pacific), HYDROLANT and HYDROPAC (relays from
 * the rest of the world) as daily text files. This file:
 *
 *   parseDaily(text)    → rocket-related warnings with areas and time windows
 *   matchLaunch(...)    → the areas whose times and places fit one launch
 *   azimuthFromAreas()  → the direction the rocket really flies
 *
 * Text format, for example (NAVAREA XII 719/26):
 *   050135Z OCT 26
 *   NAVAREA XII 719/26.
 *   NORTH PACIFIC.
 *   CALIFORNIA.
 *   1. HAZARDOUS OPERATIONS, ROCKET LAUNCHING:
 *      A. 152344Z TO 160407Z OCT, ALTERNATE
 *         162335Z TO 170358Z, ... AND 212250Z TO 220313Z OCT IN AREA BOUND BY
 *         32-01.00N 120-03.00W, 32-01.00N 120-00.00W, ...
 *      B. ...
 *   2. CANCEL THIS MSG 220433Z OCT 26.
 *
 * Works in the browser (window.LaunchWarnings) and in Node (module.exports).
 */
(function (root) {
  'use strict';

  var MONTHS = { JAN: 0, FEB: 1, MAR: 2, APR: 3, MAY: 4, JUN: 5, JUL: 6, AUG: 7, SEP: 8, OCT: 9, NOV: 10, DEC: 11 };
  var MON_RE = /\b(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)\b/;
  var R = 6371;
  var D = Math.PI / 180;

  function utc(y, mo, d, h, mi) { return Date.UTC(y, mo, d, h || 0, mi || 0); }

  /** Next month name at or after position `from` in `s` (index or -1). */
  function nextMonth(s, from) {
    var m = MON_RE.exec(s.slice(from));
    return m ? MONTHS[m[1]] : -1;
  }

  /**
   * All time windows in a piece of warning text, as [{s, e}] in ms (UTC).
   * year/month: from the message header, used when the text leaves them out.
   */
  function parseWindows(str, year, issueMonth) {
    var out = [];
    function yearFor(mo) { return (mo < issueMonth - 6) ? year + 1 : (mo > issueMonth + 6 ? year - 1 : year); }

    // 152344Z TO 160407Z OCT   /   152344Z OCT TO 160407Z OCT
    var re1 = /(\d{2})(\d{2})(\d{2})Z(?:\s+([A-Z]{3}))?\s+TO\s+(\d{2})(\d{2})(\d{2})Z(?:\s+([A-Z]{3}))?/g, m;
    while ((m = re1.exec(str))) {
      var mo2 = m[8] && MONTHS[m[8]] != null ? MONTHS[m[8]] : nextMonth(str, re1.lastIndex);
      if (mo2 < 0) mo2 = issueMonth;
      var mo1 = m[4] && MONTHS[m[4]] != null ? MONTHS[m[4]] : mo2;
      var d1 = +m[1], d2 = +m[5];
      // "302300Z TO 010300Z NOV": the start is still in the month before
      if (!m[4] && d1 > d2) mo1 = (mo2 + 11) % 12;
      var s = utc(yearFor(mo1), mo1, d1, +m[2], +m[3]);
      var e = utc(yearFor(mo2), mo2, d2, +m[6], +m[7]);
      if (e < s) e += 864e5;
      out.push({ s: s, e: e });
    }

    // 1334Z TO 1528Z DAILY 20 THRU 25 OCT   /   0111Z TO 0151Z DAILY 15 SEP THRU 15 OCT
    var re2 = /(\d{2})(\d{2})Z\s+TO\s+(\d{2})(\d{2})Z\s+DAILY\s+(\d{1,2})(?:\s+([A-Z]{3}))?\s+THRU\s+(\d{1,2})\s+([A-Z]{3})/g;
    while ((m = re2.exec(str))) {
      var moEnd = MONTHS[m[8]], moStart = m[6] ? MONTHS[m[6]] : moEnd;
      var day = utc(yearFor(moStart), moStart, +m[5]);
      var last = utc(yearFor(moEnd), moEnd, +m[7]);
      for (var guard = 0; day <= last && guard < 120; day += 864e5, guard++) {
        var s2 = day + (+m[1] * 60 + +m[2]) * 6e4;
        var e2 = day + (+m[3] * 60 + +m[4]) * 6e4;
        if (e2 < s2) e2 += 864e5;
        out.push({ s: s2, e: e2 });
      }
    }
    return out.sort(function (a, b) { return a.s - b.s; });
  }

  function parseCoords(str) {
    var re = /(\d{1,2})-(\d{2}(?:\.\d+)?)([NS])\s+(\d{1,3})-(\d{2}(?:\.\d+)?)([EW])/g, m, pts = [];
    while ((m = re.exec(str))) {
      var lat = +m[1] + +m[2] / 60, lon = +m[4] + +m[5] / 60;
      if (m[3] === 'S') lat = -lat;
      if (m[6] === 'W') lon = -lon;
      if (Math.abs(lat) <= 90 && Math.abs(lon) <= 180) pts.push([lat, lon]);
    }
    return pts;
  }

  /** Parse one NGA daily in-force file. Returns rocket-related warnings only. */
  function parseDaily(text, source) {
    text = String(text || '').replace(/\r\n/g, '\n');
    var parts = text.split(/\n(?=\d{6}Z [A-Z]{3} \d{2}\n)/);
    var out = [];
    parts.forEach(function (msg) {
      var h = /^(\d{2})(\d{2})(\d{2})Z ([A-Z]{3}) (\d{2})\n([^\n]+)\n/.exec(msg);
      if (!h) return;
      var kind = /ROCKET LAUNCH/i.test(msg) ? 'launch' : (/SPACE DEBRIS|SPACE VEHICLE|SPACECRAFT|REENTRY|RE-ENTRY/i.test(msg) ? 'debris' : null);
      if (!kind) return;
      var year = 2000 + +h[5], month = MONTHS[h[4]];
      if (month == null) return;
      var issued = utc(year, month, +h[1], +h[2], +h[3]);
      var id = h[6].trim().replace(/\.$/, '');
      // Item 1 holds the operation; later items are cancellations.
      var body = msg.slice(h[0].length);
      var i1 = body.search(/(^|\n)\s*1\.\s/);
      if (i1 >= 0) body = body.slice(i1);
      var i2 = body.search(/\n\s*2\.\s/);
      var item = i2 >= 0 ? body.slice(0, i2) : body;
      var region = body === msg ? '' : msg.slice(h[0].length, msg.length - body.length).replace(/\n/g, ' ').replace(/\.\s*$/, '').trim();

      // Lettered sub-areas (A., B., ...) each with their own points, and
      // sometimes their own times; otherwise they share the opening times.
      var secs = item.split(/\n\s+(?=[A-Z]{1,2}\.\s)/);
      var pre = secs[0];
      var preWin = parseWindows(pre, year, month);
      var areas = [];
      function addArea(str, label, inheritWin) {
        var pts = parseCoords(str);
        if (!pts.length) return;
        var win = parseWindows(str, year, month);
        if (!win.length) win = inheritWin;
        var circ = /WITHIN\s+(\d+(?:\.\d+)?)\s+(?:NAUTICAL\s+)?MILES?\s+OF/i.exec(str);
        var shape = pts.length >= 3 && /BOUND/i.test(str + pre) ? 'polygon' : (pts.length === 1 && circ ? 'circle' : (pts.length >= 2 ? 'line' : 'point'));
        areas.push({ label: label, shape: shape, pts: pts, radiusNm: circ ? +circ[1] : null, windows: win });
      }
      if (secs.length > 1) {
        for (var k = 1; k < secs.length; k++) {
          var lab = (/^([A-Z]{1,2})\./.exec(secs[k]) || [])[1] || '';
          addArea(secs[k], lab, preWin);
        }
        if (!areas.length) addArea(pre, '', preWin);
      } else addArea(pre, '', preWin);
      if (!areas.length) return;

      var c = /CANCEL THIS MSG (\d{2})(\d{2})(\d{2})Z ([A-Z]{3}) (\d{2})/.exec(msg);
      var expires = c && MONTHS[c[4]] != null ? utc(2000 + +c[5], MONTHS[c[4]], +c[1], +c[2], +c[3]) : null;
      out.push({ id: id, source: source || '', kind: kind, region: region, issued: issued, expires: expires, areas: areas, text: msg.trim() });
    });
    return out;
  }

  /* ---------- geometry ---------- */

  function dist(a, b) {
    var la1 = a[0] * D, la2 = b[0] * D, dl = (b[1] - a[1]) * D;
    var h = Math.sin((la2 - la1) / 2), k = Math.sin(dl / 2);
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(h * h + Math.cos(la1) * Math.cos(la2) * k * k)));
  }
  function bearing(a, b) {
    var la1 = a[0] * D, la2 = b[0] * D, dl = (b[1] - a[1]) * D;
    var y = Math.sin(dl) * Math.cos(la2);
    var x = Math.cos(la1) * Math.sin(la2) - Math.sin(la1) * Math.cos(la2) * Math.cos(dl);
    var t = Math.atan2(y, x) / D;
    return t < 0 ? t + 360 : t;
  }
  function centroid(pts) {
    // average on the unit sphere (safe across ±180°)
    var x = 0, y = 0, z = 0;
    pts.forEach(function (p) {
      var la = p[0] * D, lo = p[1] * D;
      x += Math.cos(la) * Math.cos(lo); y += Math.cos(la) * Math.sin(lo); z += Math.sin(la);
    });
    var hyp = Math.sqrt(x * x + y * y);
    return [Math.atan2(z, hyp) / D, Math.atan2(y, x) / D];
  }

  /**
   * Areas from `warnings` that belong to a launch at netMs from pad [lat, lon].
   * A warning belongs to the launch when
   *   - one of its time windows covers the launch time (from 15 min before
   *     the window opens to its close), and
   *   - one of its areas reaches the pad (within 150 km): every range closes
   *     the sea right off the pad, so this keeps other sites' launches out.
   * Far-away space-debris areas (upper stage brought down an orbit or two
   * later) are left out: nothing in the text ties them to one launch.
   * Returns [{warning, area, dist, window}], rocket-launching areas first.
   */
  function matchLaunch(netMs, pad, warnings) {
    var res = [];
    if (!isFinite(netMs) || !pad || !isFinite(pad[0])) return res;
    var EARLY = 15 * 6e4;
    function coverWin(a) {
      for (var k = 0; k < a.windows.length; k++) { var x = a.windows[k]; if (netMs >= x.s - EARLY && netMs <= x.e) return x; }
      return null;
    }
    function near(a) {
      var d = Infinity;
      a.pts.forEach(function (p) { d = Math.min(d, dist(pad, p)); });
      if (a.shape === 'polygon' && a.pts.length >= 3 && inside(pad, a.pts)) d = 0;
      return d;
    }
    var own = [];
    (warnings || []).forEach(function (w) {
      var hits = [], reaches = false;
      w.areas.forEach(function (a) {
        var win = coverWin(a);
        if (!win) return;
        var dn = near(a);
        if (dn <= 150) reaches = true;
        hits.push({ warning: w, area: a, window: win, dist: dist(pad, centroid(a.pts)) });
      });
      if (reaches && hits.length) { own.push(w); res = res.concat(hits); }
    });
    return res.sort(function (p, q) { return (p.warning.kind === 'launch' ? 0 : 1) - (q.warning.kind === 'launch' ? 0 : 1) || p.dist - q.dist; });
  }

  /** Point-in-polygon on a small area (lat/lon treated as flat). */
  function inside(pt, poly) {
    var x = pt[1], y = pt[0], c = false;
    for (var i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      var xi = poly[i][1], yi = poly[i][0], xj = poly[j][1], yj = poly[j][0];
      if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) c = !c;
    }
    return c;
  }

  /**
   * Direction of flight from the rocket-launching areas: bearing from the
   * pad to the centre of the farthest area (at least 60 km out).
   * Returns { azimuth, km, from: warning id } or null.
   */
  function azimuthFromAreas(pad, matches) {
    var best = null;
    (matches || []).forEach(function (m) {
      if (m.warning.kind !== 'launch') return;
      var c = centroid(m.area.pts);
      var d = dist(pad, c);
      if (d >= 60 && (!best || d > best.km)) best = { azimuth: bearing(pad, c), km: d, from: m.warning.id, label: m.area.label };
    });
    return best;
  }

  var api = { parseDaily: parseDaily, parseWindows: parseWindows, parseCoords: parseCoords, matchLaunch: matchLaunch, azimuthFromAreas: azimuthFromAreas, centroid: centroid, distanceKm: dist, bearing: bearing };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.LaunchWarnings = api;
})(this);
