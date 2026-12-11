/*
 * Launches — reentry predictions (data side, no interface).
 *
 * Sources, both free:
 *   - The Aerospace Corporation, CORDS reentry list (aerospace.org/reentries/grid).
 *     No account. Rows give the object, its NORAD number, type, launch date and the
 *     predicted reentry time with a ± window, in UTC.
 *   - Space-Track.org (US Space Command), with a free account:
 *       decay class  long-range predictions for everything tracked (weeks ahead),
 *                    with the radar size (SMALL / MEDIUM / LARGE);
 *       tip class    Tracking and Impact Predictions for risky objects in their
 *                    last 4 days: time, ± window, and the point under the object.
 *     Login and query go in one POST to /ajaxauth/login, so no cookies are needed.
 *
 * Orbits for the ground track come from CelesTrak (see reentry-ui.js) and are
 * propagated here with satellite.js.
 *
 * Works in the app (window.Reentries) and in Node for tests (module.exports).
 */
(function (root) {
  'use strict';

  var ST = 'https://www.space-track.org';
  var AERO = 'https://aerospace.org';
  var H = 3600e3;

  /* ---------- small helpers ---------- */

  var MONTHS = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };

  function decodeEntities(s) {
    return String(s)
      .replace(/&nbsp;|&#160;/g, ' ')
      .replace(/&plusmn;|&#177;|&#xB1;/gi, '±')
      .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'")
      .replace(/&#(\d+);/g, function (m, n) { return String.fromCharCode(+n); });
  }
  function textOf(html) {
    return decodeEntities(String(html).replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
  }
  /** "Dec 10, 2026 20:43:44" (UTC) → ms */
  function parseAeroDate(s) {
    var m = /([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2}),?\s+(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/.exec(s || '');
    if (!m) return null;
    var mo = MONTHS[m[1].toLowerCase()];
    if (mo == null) return null;
    return Date.UTC(+m[3], mo, +m[2], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0));
  }
  /** "± 8 hours" / "± 45 minutes" / "± 2 days" → hours */
  function parseWindow(s) {
    var m = /±\s*([\d.]+)\s*(min|minute|minutes|hour|hours|hr|hrs|h|day|days|d)\b/i.exec(s || '');
    if (!m) return null;
    var v = +m[1], u = m[2].toLowerCase();
    if (u.indexOf('min') === 0) return v / 60;
    if (u.charAt(0) === 'd') return v * 24;
    return v;
  }
  /** Space-Track "2026-12-10 20:43:00" (UTC) → ms */
  function parseStDate(s) {
    if (!s) return null;
    var m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/.exec(String(s));
    if (!m) { var t = Date.parse(s); return isFinite(t) ? t : null; }
    return Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0));
  }

  /* ---------- Aerospace (CORDS) ---------- */

  var TYPES = ['Rocket Body', 'Payload', 'Debris', 'Unknown'];
  var LABELS = /^(Object|Mission|Reentry Type|Launched|Predicted Reentry Time)\s*:?\s*/i;

  /**
   * Rows of aerospace.org/reentries/grid → [{ norad, name, mission, type, launched, at, winH, src }].
   * Reads table cells when there is a table and falls back to the plain text of each row,
   * so small markup changes on their side do not break it.
   */
  function parseAerospace(html) {
    var out = [], seen = {};
    var rows = String(html || '').split(/<tr[\s>]/i).slice(1);
    if (!rows.length) rows = String(html || '').split(/<(?:article|li|div)[^>]*class="[^"]*(?:views-row|reentry)[^"]*"[^>]*>/i).slice(1);
    rows.forEach(function (row) {
      row = row.split(/<\/tr>/i)[0];
      var cells = row.split(/<t[dh][\s>]/i).slice(1).map(function (c) { return textOf('<x ' + c).replace(LABELS, ''); });
      var all = textOf('<x ' + row);
      var idm = /^(.*?)\s*\(ID\s*(\d+)\)/i.exec(cells[0] || '') || /(\S.*?)\s*\(ID\s*(\d+)\)/i.exec(all);
      if (!idm) return;
      var name = idm[1].replace(LABELS, '').trim(), norad = +idm[2];
      var at = null, winH = null, type = '', mission = '', launched = null;
      if (cells.length >= 5) {
        mission = cells[1] || '';
        type = cells[2] || '';
        launched = parseAeroDate(cells[3]);
        at = parseAeroDate(cells[4]); winH = parseWindow(cells[4]);
      }
      if (at == null) {
        // text fallback: the last date with a time is the prediction, the one before is the launch
        var rest = all.slice(all.indexOf(idm[0]) + idm[0].length);
        var dates = rest.match(/[A-Z][a-z]{2}\s+\d{1,2},\s+\d{4}(?:\s+\d{1,2}:\d{2}(?::\d{2})?)?/g) || [];
        var timed = dates.filter(function (d) { return /:\d{2}/.test(d); });
        if (!timed.length) return;
        at = parseAeroDate(timed[timed.length - 1]);
        winH = parseWindow(rest);
        var plain = dates.filter(function (d) { return !/:\d{2}/.test(d); });
        launched = plain.length ? parseAeroDate(plain[0]) : null;
        TYPES.forEach(function (t) { if (!type && rest.indexOf(t) >= 0) type = t; });
        var mi = rest.indexOf(type);
        mission = mi > 0 ? rest.slice(0, mi).replace(LABELS, '').trim() : '';
      }
      if (at == null || seen[norad]) return;
      seen[norad] = 1;
      out.push({
        norad: norad, name: name, mission: mission.replace(/^Mission\s*/i, ''), type: normType(type, name),
        launched: launched, at: at, winH: winH, src: 'aerospace'
      });
    });
    return out;
  }

  function normType(t, name) {
    t = String(t || '').toLowerCase();
    if (/rocket/.test(t) || /\bR\/B\b/i.test(name || '')) return 'rocket';
    if (/payload/.test(t)) return 'payload';
    if (/debris/.test(t) || /\bDEB\b/i.test(name || '')) return 'debris';
    return 'unknown';
  }

  /* ---------- Space-Track ---------- */

  /** First words of a server answer, for error messages. */
  function snippet(t) {
    var x = textOf(String(t || '')).slice(0, 140);
    return x || '(empty)';
  }

  /**
   * Space-Track's own limits (space-track.org/documentation#/api):
   *   decay  once a day   predictions for objects due from yesterday on, messages of the last 30 days
   *   tip    once an hour (every 10 min while an object is within 12 h): only TIPs inserted since
   *          the last check, so the app keeps what it already has
   * Written exactly as their documentation writes them (%3E for ">"), no ranges, no "+".
   */
  function stQueries(tipDays) {
    var q = ST + '/basicspacedata/query/class/';
    var d = Math.min(4, Math.max(0.005, tipDays || 4));
    return {
      decay: q + 'decay/DECAY_EPOCH/%3Enow-1/MSG_EPOCH/%3Enow-30/format/json',
      tip: q + 'tip/INSERT_EPOCH/%3Enow-' + d.toFixed(3) + '/format/json'
    };
  }
  function stLoginBody(user, pass, query) {
    return 'identity=' + encodeURIComponent(user) + '&password=' + encodeURIComponent(pass) + '&query=' + encodeURIComponent(query);
  }
  /** Space-Track answers a failed login with {"Login":"Failed"} or an HTML page. */
  function stParse(text) {
    var j = null;
    try { j = JSON.parse(text); } catch (e) {}
    if (j && !Array.isArray(j) && (j.Login === 'Failed' || j.error)) { var e1 = new Error(j.error || 'Space-Track login failed: check the e-mail and password'); e1.login = true; throw e1; }
    if (!Array.isArray(j)) { var e2 = new Error('Space-Track sent an unexpected answer: ' + snippet(text)); throw e2; }
    return j;
  }
  /** decay rows → newest prediction per object */
  function parseDecay(rows) {
    var by = {};
    (rows || []).forEach(function (r) {
      var n = +(r.NORAD_CAT_ID || r.OBJECT_NUMBER);
      var at = parseStDate(r.DECAY_EPOCH), msg = parseStDate(r.MSG_EPOCH) || 0;
      if (!n || at == null) return;
      if (by[n] && by[n].msg >= msg) return;
      by[n] = {
        norad: n, name: (r.OBJECT_NAME || '').trim(), intl: r.INTLDES || r.OBJECT_ID || '',
        country: r.COUNTRY || '', rcs: (r.RCS_SIZE || '').toUpperCase() || rcsFromNumber(r.RCS),
        at: at, msg: msg, src: 'decay', type: normType('', r.OBJECT_NAME)
      };
    });
    return Object.keys(by).map(function (k) { return by[k]; });
  }
  function rcsFromNumber(v) {
    var x = parseFloat(v);
    if (!isFinite(x)) return '';
    return x >= 1 ? 'LARGE' : x >= 0.1 ? 'MEDIUM' : 'SMALL';
  }
  /** tip rows → newest message per object */
  function parseTip(rows) {
    var by = {};
    (rows || []).forEach(function (r) {
      var n = +(r.NORAD_CAT_ID || r.OBJECT_NUMBER);
      var at = parseStDate(r.DECAY_EPOCH), msg = parseStDate(r.MSG_EPOCH) || 0;
      if (!n || at == null) return;
      if (by[n] && by[n].msg >= msg) return;
      var lat = parseFloat(r.LAT), lon = parseFloat(r.LON), w = parseFloat(r.WINDOW);
      by[n] = {
        norad: n, at: at, msg: msg, winH: isFinite(w) ? w / 60 : null,
        lat: isFinite(lat) ? lat : null, lon: isFinite(lon) ? lon : null,
        dir: r.DIRECTION || '', next: parseStDate(r.NEXT_REPORT), high: String(r.HIGH_INTEREST || '').toUpperCase() === 'Y',
        incl: parseFloat(r.INCL), src: 'tip'
      };
    });
    return by;
  }

  /**
   * Usual spread of a prediction made some time ahead (CNR studies: about ±20 % of the time
   * still to go), for Space-Track decay rows, which carry no window.
   */
  function guessWindowH(at, issued) {
    var left = Math.max(1, (at - (issued || Date.now())) / H);
    return Math.max(1, Math.round(left * 0.2));
  }

  /* ---------- merge and filter ---------- */

  /**
   * One entry per object. Time and window come from the best source:
   * TIP (last days, most accurate) > Aerospace > Space-Track decay.
   */
  function merge(aero, decay, tipBy, now) {
    now = now || Date.now();
    var by = {};
    function get(n) { return by[n] || (by[n] = { norad: n, sources: {} }); }
    (decay || []).forEach(function (d) {
      var o = get(d.norad);
      o.sources.decay = { at: d.at, msg: d.msg };
      o.name = o.name || d.name; o.intl = d.intl; o.country = d.country; o.rcs = d.rcs;
      if (!o.type || o.type === 'unknown') o.type = d.type;
    });
    (aero || []).forEach(function (a) {
      var o = get(a.norad);
      o.sources.aerospace = { at: a.at, winH: a.winH };
      o.name = a.name || o.name; o.mission = a.mission; o.launched = a.launched;
      if (a.type && a.type !== 'unknown') o.type = a.type; else o.type = o.type || a.type;
    });
    Object.keys(tipBy || {}).forEach(function (k) {
      var t = tipBy[k], o = by[t.norad];
      if (!o) o = get(t.norad);
      o.sources.tip = t;
    });
    return Object.keys(by).map(function (k) {
      var o = by[k], s = o.sources;
      var best = s.tip || s.aerospace || s.decay;
      o.at = best.at;
      o.winH = best.winH != null ? best.winH : guessWindowH(best.at, s.decay && s.decay.msg);
      o.windowGuessed = best.winH == null;
      o.best = s.tip ? 'tip' : s.aerospace ? 'aerospace' : 'decay';
      o.type = o.type || normType('', o.name);
      o.name = o.name || ('NORAD ' + o.norad);
      o.large = isLarge(o);
      o.over = o.at + o.winH * H < now;
      return o;
    }).sort(function (a, b) { return a.at - b.at; });
  }

  /** Rocket stages and anything with a large radar size; not Starlinks or small debris. */
  function isLarge(o) {
    if (o.rcs === 'LARGE') return true;
    if (o.type === 'rocket') return true;
    if (o.rcs === 'SMALL') return false;
    if (/^STARLINK|^ONEWEB|^KUIPER|\bDEB\b|^OBJECT [A-Z]+$/i.test(o.name || '')) return false;
    if (o.type === 'payload' && o.rcs === 'MEDIUM') return false;
    return o.type === 'payload' && !o.rcs && !!(o.sources && o.sources.tip && o.sources.tip.high);
  }

  /** Large objects whose window has not closed and that are due within `hours`. */
  function dueWithin(list, hours, now) {
    now = now || Date.now();
    return (list || []).filter(function (o) {
      return o.large && o.at + o.winH * H >= now && o.at - now <= hours * H;
    });
  }

  /* ---------- ground track and Portugal ---------- */

  var PLACES = [
    { name: 'Lisbon', lat: 38.72, lon: -9.14 }, { name: 'Porto', lat: 41.15, lon: -8.61 },
    { name: 'Faro', lat: 37.02, lon: -7.93 }, { name: 'Bragança', lat: 41.81, lon: -6.76 },
    { name: 'Ponta Delgada', lat: 37.74, lon: -25.67 }, { name: 'Horta', lat: 38.53, lon: -28.63 },
    { name: 'Flores', lat: 39.45, lon: -31.2 }, { name: 'Funchal', lat: 32.65, lon: -16.91 }
  ];
  var NEAR_KM = 900;   // a breaking-up stage at 80 km is seen bright from roughly this far

  function distKm(a, b, c, d) {
    var r = Math.PI / 180, x = Math.sin((c - a) * r / 2), y = Math.sin((d - b) * r / 2);
    return 2 * 6371 * Math.asin(Math.sqrt(x * x + Math.cos(a * r) * Math.cos(c * r) * y * y));
  }
  function regionOf(p) { return /Ponta|Horta|Flores/.test(p) ? 'Azores' : p === 'Funchal' ? 'Madeira' : 'Mainland'; }

  /**
   * Ground track of an object over [t0, t1] from its orbit (CelesTrak OMM JSON),
   * as line pieces split at the date line, plus the times it passes near Portugal.
   */
  function track(omm, t0, t1, sat) {
    sat = sat || root.satellite;
    if (!sat || !omm) return null;
    var rec;
    try { rec = sat.json2satrec(omm); } catch (e) { return null; }
    if (!rec || rec.error) return null;
    var step = 30e3, pieces = [], cur = [], near = [], last = null, inside = null;
    for (var t = t0; t <= t1; t += step) {
      var d = new Date(t), pv;
      try { pv = sat.propagate(rec, d); } catch (e) { pv = null; }
      if (!pv || !pv.position || typeof pv.position === 'boolean') { if (cur.length > 1) pieces.push(cur); cur = []; last = null; continue; }
      var g = sat.eciToGeodetic(pv.position, sat.gstime(d));
      var lat = sat.degreesLat(g.latitude), lon = sat.degreesLong(g.longitude), alt = g.height;
      if (alt < 60) break;   // the model has it on the ground: stop drawing
      if (last != null && Math.abs(lon - last) > 180) { if (cur.length > 1) pieces.push(cur); cur = []; }
      cur.push([lat, lon, t]); last = lon;
      var best = null;
      for (var i = 0; i < PLACES.length; i++) {
        var km = distKm(lat, lon, PLACES[i].lat, PLACES[i].lon);
        if (km < NEAR_KM && (!best || km < best.km)) best = { km: km, place: PLACES[i].name };
      }
      if (best) {
        if (!inside || t - inside.end > 5 * 60e3) { inside = { start: t, end: t, km: best.km, place: best.place, region: regionOf(best.place) }; near.push(inside); }
        else { inside.end = t; if (best.km < inside.km) { inside.km = best.km; inside.place = best.place; inside.region = regionOf(best.place); } }
      }
    }
    if (cur.length > 1) pieces.push(cur);
    return { pieces: pieces, near: near };
  }

  /** Window to draw: the ± window, capped so a far-off prediction does not paint the whole Earth. */
  function trackSpan(o, capH) {
    var w = Math.min(o.winH || 2, capH || 12);
    return [o.at - w * H, o.at + w * H];
  }

  /* ---------- export ---------- */

  var api = {
    AERO_LIST: AERO + '/reentries/grid',
    aeroPage: function (n) { return AERO + '/reentries/' + n; },
    ST_LOGIN: ST + '/ajaxauth/login',
    PLACES: PLACES,
    parseAerospace: parseAerospace, parseWindow: parseWindow, parseAeroDate: parseAeroDate,
    stQueries: stQueries, snippet: snippet, stLoginBody: stLoginBody, stParse: stParse,
    parseDecay: parseDecay, parseTip: parseTip, parseStDate: parseStDate,
    merge: merge, isLarge: isLarge, dueWithin: dueWithin, guessWindowH: guessWindowH,
    track: track, trackSpan: trackSpan, distKm: distKm
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Reentries = api;
})(typeof window !== 'undefined' ? window : globalThis);
