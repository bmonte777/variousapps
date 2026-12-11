// Simulated internet for the test run: Overpass, Open-Meteo, Esri tiles and geocoding.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const jpeg = require('jpeg-js');

const O = { lat: 39.2073, lon: -7.6575 };
const mLat = (m) => m / 110574, mLon = (m) => m / (111320 * Math.cos((O.lat * Math.PI) / 180));
const rect = (cx, cy, w, h) => { const p = [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2], [-w / 2, -h / 2]]; return p.map(([x, y]) => ({ lat: O.lat + mLat(cy + y), lon: O.lon + mLon(cx + x) })); };
let id = 1000;
const way = (tags, geometry) => ({ type: 'way', id: id++, tags, geometry });
const node = (tags, x, y) => ({ type: 'node', id: id++, tags, lat: O.lat + mLat(y), lon: O.lon + mLon(x) });
const OVERPASS = { elements: [
  way({ historic: 'castle', name: 'Castelo de Alter', building: 'castle', height: '13' }, rect(0, 0, 46, 40)),
  way({ man_made: 'tower', name: 'Torre de Menagem', height: '24' }, rect(14, 12, 9, 9)),
  way({ building: 'church', name: 'Igreja Matriz' }, rect(-70, 40, 18, 30)),
  ...[[-55, -35], [-40, -55], [55, -20], [60, 20], [45, 50], [-20, 55], [0, 62], [-60, -5]].map(([x, y]) => way({ building: 'house', 'building:levels': '2' }, rect(x, y, 12, 10))),
  ...[[30, -45], [35, -50], [-30, -40], [20, 40], [-35, 30]].map(([x, y]) => node({ natural: 'tree' }, x, y)),
  way({ power: 'line' }, [{ lat: O.lat + mLat(-160), lon: O.lon + mLon(-200) }, { lat: O.lat + mLat(-150), lon: O.lon + mLon(200) }]),
] };

function hash(x, y, s) { let h = (x * 374761393 + y * 668265263 + s * 2246822519) >>> 0; h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0; return (h & 0xffff) / 65535; }
function tileJpeg(z, x, y) {
  const data = Buffer.alloc(256 * 256 * 4);
  for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) {
    const gx = x * 256 + i, gy = y * 256 + j;
    const v = hash(Math.floor(gx / 40), Math.floor(gy / 40), 1) * 0.5 + hash(Math.floor(gx / 9), Math.floor(gy / 9), 2) * 0.2 + hash(gx, gy, 3) * 0.1;
    const k = (j * 256 + i) * 4;
    data[k] = 120 + v * 70; data[k + 1] = 130 + v * 50; data[k + 2] = 90 + v * 30; data[k + 3] = 255;
  }
  return Buffer.from(jpeg.encode({ data, width: 256, height: 256 }, 80).data);
}
function forecastJson() {
  const t0 = new Date(); t0.setHours(0, 0, 0, 0);
  const H = 24 * 14, time = [], c = [], cl = [], w10 = [], g = [], w80 = [], d = [], pp = [], pr = [], tt = [];
  for (let i = 0; i < H; i++) {
    const t = new Date(t0.getTime() + i * 3600e3);
    time.push(`${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}T${String(t.getHours()).padStart(2, '0')}:00`);
    const day = Math.floor(i / 24), hh = i % 24;
    const cloud = [3, 80, 97, 2, 40][day % 5];
    c.push(cloud); cl.push(cloud * 0.6); const v = 8 + 6 * Math.sin(((hh - 8) / 24) * 2 * Math.PI);
    w10.push(v); g.push(v * 1.6); w80.push(v * 1.3); d.push(310); pp.push(cloud > 90 ? 60 : 5); pr.push(0); tt.push(9 + 6 * Math.sin(((hh - 9) / 24) * 2 * Math.PI));
  }
  return { hourly: { time, cloud_cover: c, cloud_cover_low: cl, wind_speed_10m: w10, wind_gusts_10m: g, wind_speed_80m: w80, wind_direction_80m: d, precipitation_probability: pp, precipitation: pr, temperature_2m: tt } };
}

const json = (o) => new Response(JSON.stringify(o), { status: 200, headers: { 'content-type': 'application/json' } });
globalThis.__calls = [];
globalThis.fetch = async (input, init = {}) => {
  const url = String(input instanceof URL ? input : input.url ?? input);
  globalThis.__calls.push(url.split('?')[0]);
  if (/overpass/.test(url) || /kumi|private\.coffee|mail\.ru/.test(url)) return json(OVERPASS);
  if (url.includes('open-meteo.com/v1/elevation')) {
    const q = new URL(url).searchParams; const n = q.get('latitude').split(',').length;
    const la = q.get('latitude').split(',').map(Number), lo = q.get('longitude').split(',').map(Number);
    return json({ elevation: la.map((a, i) => 260 + 6 * Math.sin((a - O.lat) * 4000) + 4 * Math.cos((lo[i] - O.lon) * 3000)) });
  }
  if (url.includes('open-meteo.com/v1/forecast')) return json(forecastJson());
  const m = url.match(/World_Imagery\/MapServer\/tile\/(\d+)\/(\d+)\/(\d+)/);
  if (m) return new Response(tileJpeg(+m[1], +m[3], +m[2]), { status: 200, headers: { 'content-type': 'image/jpeg' } });
  if (url.includes('arcgis.com') && url.includes('findAddressCandidates')) return json({ candidates: [{ address: 'Castelo de Alter do Chão, Portugal', location: { x: O.lon, y: O.lat }, score: 100, attributes: {} }] });
  if (url.includes('nominatim')) return json([{ display_name: 'Castelo de Alter do Chão', lat: String(O.lat), lon: String(O.lon) }]);
  return new Response('blocked in test', { status: 503 });
};
