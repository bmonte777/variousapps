/*
 * Launches — estimated route of a rocket.
 *
 * No free source publishes the real trajectory of every launch, so this
 * works one out from what Launch Library 2 does give: the pad position, the
 * target orbit, the mission and (sometimes) the booster's landing distance.
 *
 *   1. Pick an inclination for the target orbit (ISS 51.6°, Tiangong 41.5°,
 *      Sun-synchronous 97.6°, Starlink shells, GTO = pad latitude, ...).
 *   2. Pick the launch direction usual for that site (Vandenberg south,
 *      Baikonur north-east, Kourou north for polar, ...).
 *   3. Launch azimuth from spherical trigonometry: sin(Az) = cos(i) / cos(lat).
 *   4. Ascent along that great circle to orbit insertion (~1,800 km in ~9 min),
 *      then a circular orbit ground track with the Earth turning underneath.
 *
 * Spherical Earth, circular orbit, no doglegs: good to a few tens of km near
 * the pad and a few hundred km after one orbit. The app labels it as an
 * estimate and lets the user change the inclination and direction.
 *
 * Works in the browser (window.LaunchRoute) and in Node (module.exports).
 */
(function (root) {
  'use strict';

  var R = 6371.0;                 // km, mean Earth radius
  var MU = 398600.4418;           // km^3/s^2
  var OMEGA_E = 7.2921159e-5;     // rad/s, Earth rotation
  var D = Math.PI / 180;

  function clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }
  function norm360(a) { a %= 360; return a < 0 ? a + 360 : a; }
  function periodSec(altKm) { var a = R + altKm; return 2 * Math.PI * Math.sqrt(a * a * a / MU); }

  /* ---------- site habits ---------- */

  // Which way rockets usually leave a site when either direction is possible.
  // 'north' = azimuth below 90° (or above 270° for retrograde), 'south' = 90–270°.
  var SITES = [
    { re: /vandenberg/i, dir: function () { return 'south'; } },
    { re: /cape canaveral|kennedy|florida/i, dir: function (i) { return (i >= 50 && i < 80) ? 'north' : 'south'; } },
    { re: /wallops|mid-atlantic/i, dir: function () { return 'south'; } },
    { re: /baikonur/i, dir: function () { return 'north'; } },
    { re: /plesetsk/i, dir: function () { return 'north'; } },
    { re: /vostochny/i, dir: function () { return 'north'; } },
    { re: /kourou|guiana/i, dir: function (i) { return i > 60 ? 'north' : 'south'; } },
    { re: /jiuquan|taiyuan|xichang|wenchang|hainan|haiyang|oriental spaceport|yellow sea|east china sea/i, dir: function () { return 'south'; } },
    { re: /tanegashima|uchinoura/i, dir: function () { return 'south'; } },
    { re: /satish dhawan|sriharikota/i, dir: function () { return 'south'; } },
    { re: /mahia|onenui|new zealand/i, dir: function (i) { return i > 80 ? 'south' : 'north'; } },
    { re: /starbase|boca chica/i, dir: function () { return 'south'; } },
    { re: /andøya|andoya|saxavord|shetland|esrange|kiruna/i, dir: function () { return 'north'; } },
    { re: /palmachim/i, dir: function () { return 'north'; } },
    { re: /semnan|shahroud|imam khomeini/i, dir: function () { return 'south'; } },
    { re: /sohae|naro|jeju/i, dir: function () { return 'south'; } },
    { re: /kwajalein|omelek|alc[aâ]ntara/i, dir: function () { return 'south'; } }
  ];

  function siteDirection(locationName, incl, lat) {
    var name = locationName || '';
    for (var k = 0; k < SITES.length; k++) {
      if (SITES[k].re.test(name)) return SITES[k].dir(incl, lat);
    }
    // Default: head toward the equator side of the pad.
    return lat >= 0 ? 'south' : 'north';
  }

  /* ---------- what orbit is this launch going to ---------- */

  function text(l) {
    var m = l.mission || {};
    return [l.name, m.name, m.description, m.type].filter(Boolean).join(' ');
  }

  /**
   * Best guess of the flight profile for a Launch Library 2 launch object.
   * Returns { kind, incl, alt, orbits, reason, highOrbitNote, durationMin, downrange }.
   */
  function estimateProfile(l) {
    var pad = l.pad || {};
    var lat = Math.abs(+pad.latitude || 0);
    var loc = ((pad.location && pad.location.name) || '') + ' ' + (pad.name || '');
    var orbit = (l.mission && l.mission.orbit) || {};
    var ab = (orbit.abbrev || '').toUpperCase();
    var oname = orbit.name || '';
    var t = text(l);
    var rocket = ((l.rocket && l.rocket.configuration && (l.rocket.configuration.full_name || l.rocket.configuration.name)) || '');
    var p = { kind: 'orbit', incl: null, alt: 400, orbits: 1, reason: '', highOrbitNote: '' };

    // Suborbital
    if (ab === 'SUB' || /suborbital/i.test(oname)) {
      if (/shepard/i.test(rocket) || /shepard/i.test(t)) {
        p.kind = 'vertical'; p.reason = 'New Shepard flies straight up to about 100 km and lands near the pad';
        return p;
      }
      if (/starship/i.test(rocket) || /starship/i.test(t)) {
        p.kind = 'suborbital-long'; p.incl = Math.max(26.5, lat + 0.5); p.alt = 190; p.durationMin = 60;
        p.reason = 'Starship test flight: near-orbital path east to a splashdown in the Indian Ocean';
        return p;
      }
      p.kind = 'suborbital'; p.downrange = 300; p.incl = lat + 0.5;
      p.reason = 'Suborbital flight: short arc downrange, exact path not published';
      return p;
    }

    // Stations
    if (/\bISS\b|international space station|crew dragon|cargo dragon|\bcrew-\d|\bcrs-|cygnus|progress ms|soyuz ms|axiom|\bax-\d|starliner|htv|dream chaser|haku/i.test(t)) {
      p.incl = 51.64; p.alt = 415; p.exact = true; p.reason = 'Going to the International Space Station (51.6°)';
    } else if (/shenzhou|tianzhou|tiangong|chinese space station|\bcss\b|mengzhou/i.test(t)) {
      p.incl = 41.47; p.alt = 390; p.exact = true; p.reason = 'Going to the Tiangong space station (41.5°)';
    } else if (/starlink/i.test(t)) {
      var g = (t.match(/group\s*(\d+)-/i) || [])[1];
      var west = /vandenberg/i.test(loc);
      if (west) {
        if (g === '17' || g === '13') { p.incl = 97.6; }
        else if (g === '15') { p.incl = 70; }
        else { p.incl = 53; }
      } else {
        p.incl = (g === '6' || g === '12' || g === '8') ? 43 : 53;
      }
      p.alt = 350; p.exact = true; p.reason = 'Starlink' + (g ? ' Group ' + g : '') + ' shell (' + p.incl + '°)';
    } else if (/kuiper/i.test(t)) {
      p.incl = 51.9; p.alt = 450; p.exact = true; p.reason = 'Amazon Kuiper shell (51.9°)';
    } else if (/oneweb/i.test(t)) {
      p.incl = 87.9; p.alt = 450; p.exact = true; p.reason = 'OneWeb near-polar shell (87.9°)';
    } else if (/iridium/i.test(t)) {
      p.incl = 86.4; p.alt = 625; p.exact = true; p.reason = 'Iridium near-polar orbit (86.4°)';
    } else if (/transporter/i.test(t)) {
      p.incl = 97.5; p.alt = 520; p.exact = true; p.reason = 'Transporter rideshare to Sun-synchronous orbit (97.5°)';
    } else if (/bandwagon/i.test(t)) {
      p.incl = 45; p.alt = 520; p.reason = 'Bandwagon rideshare, mid-inclination (~45°)';
    } else if (/\bgps\b|navstar/i.test(t)) {
      p.incl = 55; p.exact = true; p.reason = 'GPS satellite: 55° orbit';
      p.highOrbitNote = 'After this parking orbit the satellite climbs to about 20,200 km.';
    } else if (/galileo/i.test(t)) {
      p.incl = 56; p.exact = true; p.reason = 'Galileo satellite: 56° orbit';
      p.highOrbitNote = 'After this parking orbit the satellites climb to about 23,200 km.';
    } else if (/glonass/i.test(t)) {
      p.incl = 64.8; p.exact = true; p.reason = 'GLONASS satellite: 64.8° orbit';
      p.highOrbitNote = 'After this parking orbit the satellite climbs to about 19,100 km.';
    } else if (/molniya|meridian|tundra/i.test(t)) {
      p.incl = 63.4; p.exact = true; p.reason = 'Highly elliptical Molniya-type orbit (63.4°)';
    }

    if (p.incl == null) {
      switch (ab) {
        case 'SSO': p.incl = 97.6; p.alt = 550; p.exact = true; p.reason = 'Sun-synchronous orbit (~97.6°)'; break;
        case 'PO': p.incl = 88; p.alt = 550; p.reason = 'Polar orbit (~88°)'; break;
        case 'VLEO': p.incl = lat + 0.5; p.alt = 300; p.reason = 'Very low Earth orbit; inclination not published, shown due east from the pad'; break;
        case 'MEO': p.incl = 55; p.reason = 'Medium Earth orbit (~55°)'; break;
        case 'HEO': p.incl = 63.4; p.reason = 'Highly elliptical orbit (~63.4°)'; break;
        case 'LEO': p.incl = lat + 0.5; p.reason = 'Low Earth orbit; inclination not published, shown due east from the pad'; break;
        default: p.incl = lat + 0.5; p.reason = (oname || 'Orbit') + ': shown as a launch due east from the pad';
      }
    }

    // Orbits above LEO: show the parking orbit and say what happens next.
    if (/^(GTO|GEO|GSO|SUPER-?GTO|STO)$/.test(ab) || /geostationary|geosynchronous/i.test(oname)) {
      if (p.reason.indexOf('due east') >= 0 || !p.reason) p.reason = (oname || 'Geostationary transfer') + ': launch close to due east';
      p.alt = 200; p.highOrbitNote = 'After the parking orbit the upper stage boosts the satellite toward 35,786 km.';
    } else if (/^(TLI|LO|EM-L\d|SE-L\d|ES-L\d|HELIO|HELIO-N-EARTH|HELIOCENTRIC)/.test(ab) || /lunar|moon|helio|lagrange|mars|interplanetary|escape/i.test(oname)) {
      p.alt = 200; p.highOrbitNote = 'From this parking orbit the spacecraft leaves Earth (' + (oname || 'deep space') + ').';
    } else if (ab === 'MEO' || ab === 'HEO' || /molniya|meridian|tundra/i.test(t)) {
      p.alt = 200; if (!p.highOrbitNote) p.highOrbitNote = 'This shows the parking orbit; the final orbit is much higher.';
    }

    if (p.incl < lat) p.incl = lat + 0.5;
    return p;
  }

  /* ---------- geometry ---------- */

  /** Launch azimuth (degrees from north, clockwise) for an inclination from a latitude. */
  function launchAzimuth(latDeg, inclDeg, dir) {
    var lat = latDeg * D;
    var lim = Math.abs(latDeg) + 0.01;
    var i = clamp(inclDeg, lim, 180 - lim) * D;
    var s = clamp(Math.cos(i) / Math.cos(lat), -1, 1);
    var beta = Math.asin(s) / D;               // -90..90
    return dir === 'south' ? norm360(180 - beta) : norm360(beta);
  }

  /** Inclination reached by launching on azimuth az from latitude lat: cos i = cos(lat)·sin(az). */
  function inclFromAzimuth(latDeg, azDeg) {
    return Math.acos(clamp(Math.cos(latDeg * D) * Math.sin(azDeg * D), -1, 1)) / D;
  }

  /** Point at distance dKm along a great circle from (lat, lon) on bearing az. */
  function destination(latDeg, lonDeg, azDeg, dKm) {
    var d = dKm / R, lat = latDeg * D, lon = lonDeg * D, az = azDeg * D;
    var lat2 = Math.asin(Math.sin(lat) * Math.cos(d) + Math.cos(lat) * Math.sin(d) * Math.cos(az));
    var lon2 = lon + Math.atan2(Math.sin(az) * Math.sin(d) * Math.cos(lat), Math.cos(d) - Math.sin(lat) * Math.sin(lat2));
    return [lat2 / D, lon2 / D];
  }

  /** Great-circle distance in km. */
  function distanceKm(a, b) {
    var la1 = a[0] * D, la2 = b[0] * D, dl = (b[1] - a[1]) * D;
    var h = Math.sin((la2 - la1) / 2), k = Math.sin(dl / 2);
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(h * h + Math.cos(la1) * Math.cos(la2) * k * k)));
  }

  // Keep longitudes continuous (no jump at ±180°) so the map draws one line.
  function unwrapInto(points, lastLon) {
    for (var k = 0; k < points.length; k++) {
      var lon = points[k][1];
      while (lon - lastLon > 180) lon -= 360;
      while (lon - lastLon < -180) lon += 360;
      points[k][1] = lon; lastLon = lon;
    }
    return points;
  }

  /**
   * Compute the route.
   * pad: { lat, lon, name }   profile: from estimateProfile (may be edited)
   * opts: { incl, dir, orbits, insertionKm, insertionSec, landing: {downrangeKm, lat, lon, rtls} }
   * Returns { azimuth, incl, ascent:[[lat,lon]], orbit:[[lat,lon]], insertion:[lat,lon],
   *           at(tSec) -> [lat,lon], landing:[lat,lon]|null, periodMin }
   */
  function computeRoute(pad, profile, opts) {
    opts = opts || {};
    var lat0 = +pad.lat, lon0 = +pad.lon;
    var kind = profile.kind || 'orbit';
    var incl = opts.incl != null ? +opts.incl : profile.incl;
    var lim = Math.abs(lat0) + 0.01;
    if (incl == null) incl = Math.abs(lat0) + 0.5;
    incl = clamp(incl, lim, 180 - lim);
    var dir, az;
    if (opts.azimuth != null && isFinite(opts.azimuth)) {
      // Direction known (official hazard areas): the inclination follows from it.
      az = norm360(+opts.azimuth);
      incl = inclFromAzimuth(lat0, az);
      dir = (az < 90 || az > 270) ? 'north' : 'south';
    } else {
      dir = opts.dir || siteDirection(pad.name, incl, lat0);
      az = launchAzimuth(lat0, incl, dir);
    }

    var out = { azimuth: az, incl: incl, dir: dir, kind: kind, ascent: [], orbit: [], insertion: null, landing: null, periodMin: null };

    if (kind === 'vertical') {
      out.ascent = [[lat0, lon0]];
      out.at = function () { return [lat0, lon0]; };
      return out;
    }

    var S = opts.insertionKm || (kind === 'suborbital' ? (profile.downrange || 300) : 1800);
    var T = opts.insertionSec || (kind === 'suborbital' ? 360 : 540);
    T = clamp(T, 120, 1500);

    // Downrange distance during ascent: slow at first, fast at the end.
    function sAt(t) { var x = clamp(t / T, 0, 1); return S * x * x; }

    var STEP_A = 10;  // s
    for (var t = 0; t <= T + 1e-6; t += STEP_A) out.ascent.push(destination(lat0, lon0, az, sAt(t)));
    out.insertion = out.ascent[out.ascent.length - 1];

    // Orbit in Earth-fixed coordinates, starting at insertion and continuing
    // the same great circle, with the Earth turning underneath.
    var i = incl * D, ci = Math.cos(i), si = Math.sin(i);
    var latI = out.insertion[0] * D;
    // Heading at insertion = the great circle's bearing there.
    var azI = bearing(out.ascent[Math.max(0, out.ascent.length - 2)], out.insertion);
    if (out.ascent.length < 2) azI = az;
    var u0 = Math.atan2(Math.sin(latI), Math.cos(latI) * Math.cos(azI * D));
    var node = out.insertion[1] * D - Math.atan2(ci * Math.sin(u0), Math.cos(u0));
    var P = periodSec(profile.alt || 400);
    var n = 2 * Math.PI / P;
    out.periodMin = P / 60;

    function orbitPoint(dt) {
      var u = u0 + n * dt;
      var la = Math.asin(clamp(si * Math.sin(u), -1, 1));
      var lo = node + Math.atan2(ci * Math.sin(u), Math.cos(u)) - OMEGA_E * dt;
      return [la / D, lo / D];
    }

    var duration;
    if (kind === 'suborbital') duration = 0;
    else if (kind === 'suborbital-long') duration = (profile.durationMin || 60) * 60 - T;
    else duration = (opts.orbits || profile.orbits || 1) * P;

    var STEP_O = 30;
    for (var dt = 0; dt <= duration + 1e-6; dt += STEP_O) out.orbit.push(orbitPoint(dt));

    unwrapInto(out.ascent, lon0);
    unwrapInto(out.orbit, out.ascent.length ? out.ascent[out.ascent.length - 1][1] : lon0);

    out.at = function (tSec) {
      if (tSec <= T) return unwrapInto([destination(lat0, lon0, az, sAt(tSec))], lon0)[0];
      return unwrapInto([orbitPoint(tSec - T)], out.insertion[1])[0];
    };

    // Booster landing
    var L = opts.landing;
    if (L) {
      if (L.lat != null && L.lon != null && isFinite(L.lat) && isFinite(L.lon)) out.landing = [+L.lat, +L.lon];
      else if (L.rtls) out.landing = destination(lat0, lon0, (az + 180) % 360, 8);
      else if (L.downrangeKm > 0) out.landing = destination(lat0, lon0, az, +L.downrangeKm);
      if (out.landing) unwrapInto([out.landing], lon0);
    }
    return out;
  }

  function bearing(a, b) {
    var la1 = a[0] * D, la2 = b[0] * D, dl = (b[1] - a[1]) * D;
    var y = Math.sin(dl) * Math.cos(la2);
    var x = Math.cos(la1) * Math.sin(la2) - Math.sin(la1) * Math.cos(la2) * Math.cos(dl);
    return norm360(Math.atan2(y, x) / D);
  }

  /** "PT2M26S" / "-PT38M" / "P0D" → seconds. */
  function isoDurationSec(s) {
    if (!s) return null;
    var m = /^(-)?P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:([\d.]+)S)?)?$/.exec(s);
    if (!m) return null;
    var v = (+m[2] || 0) * 86400 + (+m[3] || 0) * 3600 + (+m[4] || 0) * 60 + (+m[5] || 0);
    return m[1] ? -v : v;
  }

  var api = {
    estimateProfile: estimateProfile,
    computeRoute: computeRoute,
    launchAzimuth: launchAzimuth,
    inclFromAzimuth: inclFromAzimuth,
    siteDirection: siteDirection,
    destination: destination,
    distanceKm: distanceKm,
    bearing: bearing,
    periodSec: periodSec,
    isoDurationSec: isoDurationSec
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.LaunchRoute = api;
})(this);
