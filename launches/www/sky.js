/*
 * Launches — shared sky geometry for the Transits and Trains screens.
 *
 * Everything is worked in one Earth-fixed frame (ECEF, km):
 *   - satellites: SGP4 (satellite.js) in TEME, turned by GMST — as satellite.js does;
 *   - Sun and Moon: astronomy-engine geocentric vectors (light-time and
 *     aberration corrected), rotated J2000 → true equator of date, then
 *     turned by apparent sidereal time (GAST).
 * Using real 3-D positions means the Moon's parallax and the observer's
 * height come out of the geometry with no extra corrections.
 *
 * Works in the browser (window.Sky, needs window.satellite and window.Astronomy)
 * and in Node (module.exports, requires both packages).
 */
(function (root) {
  'use strict';

  var sat = root.satellite, A = root.Astronomy;
  if (typeof module !== 'undefined' && module.exports && (!sat || !A)) {
    sat = require('satellite.js');
    A = require('astronomy-engine');
  }

  var D = Math.PI / 180;
  var WGS_A = 6378.137, WGS_F = 1 / 298.257223563, WGS_B = WGS_A * (1 - WGS_F), WGS_E2 = WGS_F * (2 - WGS_F);
  var AU = 149597870.7;
  var SUN_R = 695700, MOON_R = 1737.4;
  var R_MEAN = 6371.0;

  /* ---------- vectors ---------- */
  function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function add(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
  function mul(a, k) { return [a[0] * k, a[1] * k, a[2] * k]; }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function len(a) { return Math.sqrt(dot(a, a)); }
  function unit(a) { var l = len(a); return [a[0] / l, a[1] / l, a[2] / l]; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function angle(a, b) {
    // robust for tiny angles
    var c = cross(a, b);
    return Math.atan2(len(c), dot(a, b));
  }

  /* ---------- Earth ---------- */
  function geodeticToEcef(latDeg, lonDeg, hKm) {
    var la = latDeg * D, lo = lonDeg * D, s = Math.sin(la), c = Math.cos(la);
    var N = WGS_A / Math.sqrt(1 - WGS_E2 * s * s);
    return [(N + hKm) * c * Math.cos(lo), (N + hKm) * c * Math.sin(lo), (N * (1 - WGS_E2) + hKm) * s];
  }
  function ecefToGeodetic(p) {
    var x = p[0], y = p[1], z = p[2];
    var lon = Math.atan2(y, x), r = Math.sqrt(x * x + y * y);
    var lat = Math.atan2(z, r * (1 - WGS_E2)), h = 0;
    for (var i = 0; i < 6; i++) {
      var s = Math.sin(lat), N = WGS_A / Math.sqrt(1 - WGS_E2 * s * s);
      h = r / Math.cos(lat) - N;
      lat = Math.atan2(z, r * (1 - WGS_E2 * N / (N + h)));
    }
    return { lat: lat / D, lon: lon / D, h: h };
  }
  /** East, north, up unit vectors at a geodetic position. */
  function enu(latDeg, lonDeg) {
    var la = latDeg * D, lo = lonDeg * D;
    var sl = Math.sin(la), cl = Math.cos(la), so = Math.sin(lo), co = Math.cos(lo);
    return { e: [-so, co, 0], n: [-sl * co, -sl * so, cl], u: [cl * co, cl * so, sl] };
  }
  /** Observer object reused by all calculations. */
  function observer(latDeg, lonDeg, hKm) {
    var o = { lat: +latDeg, lon: +lonDeg, h: +hKm || 0 };
    o.ecef = geodeticToEcef(o.lat, o.lon, o.h);
    o.b = enu(o.lat, o.lon);
    return o;
  }
  /** Azimuth/elevation (deg) and range (km) of an ECEF point from an observer. */
  function look(obs, p) {
    var v = sub(p, obs.ecef);
    var e = dot(v, obs.b.e), n = dot(v, obs.b.n), u = dot(v, obs.b.u);
    var az = Math.atan2(e, n) / D; if (az < 0) az += 360;
    return { az: az, el: Math.atan2(u, Math.sqrt(e * e + n * n)) / D, range: len(v) };
  }
  /** Local east/north (km) of an ECEF point relative to an observer (flat-plane, for short distances). */
  function enLocal(obs, p) {
    var v = sub(p, obs.ecef);
    return [dot(v, obs.b.e), dot(v, obs.b.n)];
  }
  function haversineKm(lat1, lon1, lat2, lon2) {
    var a = Math.sin((lat2 - lat1) * D / 2), b = Math.sin((lon2 - lon1) * D / 2);
    return 2 * R_MEAN * Math.asin(Math.min(1, Math.sqrt(a * a + Math.cos(lat1 * D) * Math.cos(lat2 * D) * b * b)));
  }
  function bearingDeg(lat1, lon1, lat2, lon2) {
    var la1 = lat1 * D, la2 = lat2 * D, dl = (lon2 - lon1) * D;
    var t = Math.atan2(Math.sin(dl) * Math.cos(la2), Math.cos(la1) * Math.sin(la2) - Math.sin(la1) * Math.cos(la2) * Math.cos(dl)) / D;
    return t < 0 ? t + 360 : t;
  }
  function destination(lat, lon, brgDeg, km) {
    var d = km / R_MEAN, la = lat * D, lo = lon * D, b = brgDeg * D;
    var la2 = Math.asin(Math.sin(la) * Math.cos(d) + Math.cos(la) * Math.sin(d) * Math.cos(b));
    var lo2 = lo + Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(la), Math.cos(d) - Math.sin(la) * Math.sin(la2));
    return [la2 / D, ((lo2 / D + 540) % 360) - 180];
  }

  /**
   * First point where a ray (origin o, direction d) meets the ellipsoid
   * raised by hKm, or null. Used to drop the satellite's "shadow" from the
   * Sun or Moon onto the ground.
   */
  function rayHitEarth(o, d, hKm) {
    var k = (WGS_A + hKm) / (WGS_B + hKm), R = WGS_A + hKm;
    var oz = [o[0], o[1], o[2] * k], dz = [d[0], d[1], d[2] * k];
    var a = dot(dz, dz), b = 2 * dot(oz, dz), c = dot(oz, oz) - R * R;
    var disc = b * b - 4 * a * c;
    if (disc < 0) return null;
    var t = (-b - Math.sqrt(disc)) / (2 * a);
    if (t <= 0) return null;
    return add(o, mul(d, t));
  }

  /* ---------- time / frames ---------- */
  function gmst(ms) { return sat.gstime(new Date(ms)); }
  function rotZ(v, th) {
    var c = Math.cos(th), s = Math.sin(th);
    return [v[0] * c + v[1] * s, -v[0] * s + v[1] * c, v[2]];
  }

  /** Exact geocentric ECEF (km) of 'sun' or 'moon'. */
  function bodyEcefExact(body, ms) {
    var t = new Date(ms);
    var B = body === 'moon' ? A.Body.Moon : A.Body.Sun;
    var v = A.GeoVector(B, t, true);
    var r = A.RotateVector(A.Rotation_EQJ_EQD(t), v);
    var gast = A.SiderealTime(t) * 15 * D;
    return rotZ([r.x * AU, r.y * AU, r.z * AU], gast);
  }

  /**
   * Fast Sun/Moon positions over a time span: true-of-date vectors on a
   * 10-minute grid (interpolated — the Moon moves 0.09° in 10 min, so the
   * error is far below an arcsecond) and the exact Earth rotation per call.
   */
  function BodyTrack(body, startMs, endMs, stepMs) {
    stepMs = stepMs || 600000;
    this.body = body; this.t0 = startMs - stepMs; this.step = stepMs;
    var n = Math.ceil((endMs - this.t0) / stepMs) + 2;
    this.v = []; this.ee = [];
    var B = body === 'moon' ? A.Body.Moon : A.Body.Sun;
    for (var i = 0; i < n; i++) {
      var t = new Date(this.t0 + i * stepMs);
      var g = A.GeoVector(B, t, true);
      var r = A.RotateVector(A.Rotation_EQJ_EQD(t), g);
      this.v.push([r.x * AU, r.y * AU, r.z * AU]);
      var e = A.SiderealTime(t) * 15 * D - gmst(t.getTime());
      while (e > Math.PI) e -= 2 * Math.PI; while (e < -Math.PI) e += 2 * Math.PI;
      this.ee.push(e);
    }
  }
  BodyTrack.prototype.at = function (ms) {
    var f = (ms - this.t0) / this.step, i = Math.floor(f);
    if (i < 0) i = 0; if (i > this.v.length - 2) i = this.v.length - 2;
    var w = f - i, a = this.v[i], b = this.v[i + 1];
    var p = [a[0] + (b[0] - a[0]) * w, a[1] + (b[1] - a[1]) * w, a[2] + (b[2] - a[2]) * w];
    var ee = this.ee[i] + (this.ee[i + 1] - this.ee[i]) * w;
    return rotZ(p, gmst(ms) + ee);
  };

  /* ---------- satellites ---------- */
  /** Satellite record from a CelesTrak JSON (OMM) object, or null. */
  function satrecFromOmm(o) {
    try { var r = sat.json2satrec(o); return r && !r.error ? r : null; } catch (e) { return null; }
  }
  function satrecFromTle(l1, l2) {
    try { var r = sat.twoline2satrec(l1.trim(), l2.trim()); return r && !r.error ? r : null; } catch (e) { return null; }
  }
  /** Satellite ECEF (km) at ms, or null if SGP4 fails (decayed). */
  function satEcef(rec, ms) {
    var d = new Date(ms);
    var pv = sat.propagate(rec, d);
    if (!pv || !pv.position || typeof pv.position === 'boolean') return null;
    var p = pv.position;
    var g = gmst(ms), c = Math.cos(g), s = Math.sin(g);
    return [p.x * c + p.y * s, -p.x * s + p.y * c, p.z];
  }
  /** Is a point in sunlight? Cylindrical Earth shadow (good to a few seconds at the shadow edge). */
  function sunlit(p, sunEcef) {
    var s = unit(sunEcef), k = dot(p, s);
    if (k > 0) return true;
    return Math.sqrt(dot(p, p) - k * k) > WGS_A + 20;
  }

  function sunAngularRadius(distKm) { return Math.asin(SUN_R / distKm); }
  function moonAngularRadius(distKm) { return Math.asin(MOON_R / distKm); }
  function moonIllumination(ms) {
    try { return A.Illumination(A.Body.Moon, new Date(ms)).phase_fraction; } catch (e) { return null; }
  }

  var api = {
    D: D, WGS_A: WGS_A, R_MEAN: R_MEAN,
    sub: sub, add: add, mul: mul, dot: dot, len: len, unit: unit, cross: cross, angle: angle,
    geodeticToEcef: geodeticToEcef, ecefToGeodetic: ecefToGeodetic, enu: enu, observer: observer, look: look, enLocal: enLocal,
    haversineKm: haversineKm, bearingDeg: bearingDeg, destination: destination, rayHitEarth: rayHitEarth,
    gmst: gmst, bodyEcefExact: bodyEcefExact, BodyTrack: BodyTrack,
    satrecFromOmm: satrecFromOmm, satrecFromTle: satrecFromTle, satEcef: satEcef, sunlit: sunlit,
    sunAngularRadius: sunAngularRadius, moonAngularRadius: moonAngularRadius, moonIllumination: moonIllumination
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Sky = api;
})(this);
