/**
 * Plan preview: the flights drawn over Esri satellite imagery, as a JPEG Claude can look at and
 * show. Pure JavaScript (no native modules): tiles decoded with jpeg-js, lines drawn antialiased
 * on an RGBA buffer, labels in a small built-in pixel font.
 */
import jpeg from 'jpeg-js';
import { LocalFrame, type Plan, type LatLon, type Mission } from '../../src/lib/engine';
import { MISSION_COLORS } from '../../src/lib/colors';

/** App colours for known flights; split parts (A1, A2…, S1r40) get distinct colours (never blue or purple). */
const CYCLE = ['#e0245e', '#f08c00', '#13a06a', '#e0a800', '#20c997', '#ff8fab', '#c9184a', '#f26b1d', '#94d82d', '#ffd8a8'];
function colourOf(id: string, i: number) {
  const base = id.replace(/r\d+$/, '');
  return MISSION_COLORS[base] ?? (/\d/.test(base) ? CYCLE[i % CYCLE.length] : '#e0245e');
}
import type { CoverageState } from '../../src/lib/planner';

type RGB = [number, number, number];
const hex = (h: string): RGB => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

class Canvas {
  data: Uint8Array;
  constructor(readonly w: number, readonly h: number) { this.data = new Uint8Array(w * h * 4).fill(255); for (let i = 0; i < w * h; i++) { this.data[i * 4] = 70; this.data[i * 4 + 1] = 74; this.data[i * 4 + 2] = 70; } }
  blend(x: number, y: number, c: RGB, a: number) {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h || a <= 0) return;
    const i = (y * this.w + x) * 4, k = Math.min(1, a);
    this.data[i] += (c[0] - this.data[i]) * k; this.data[i + 1] += (c[1] - this.data[i + 1]) * k; this.data[i + 2] += (c[2] - this.data[i + 2]) * k;
  }
  /** Antialiased thick segment. */
  line(x0: number, y0: number, x1: number, y1: number, width: number, c: RGB, alpha = 1) {
    const r = width / 2;
    const minX = Math.floor(Math.min(x0, x1) - r - 1), maxX = Math.ceil(Math.max(x0, x1) + r + 1);
    const minY = Math.floor(Math.min(y0, y1) - r - 1), maxY = Math.ceil(Math.max(y0, y1) + r + 1);
    const dx = x1 - x0, dy = y1 - y0, L = dx * dx + dy * dy || 1e-9;
    for (let y = Math.max(0, minY); y <= Math.min(this.h - 1, maxY); y++) {
      for (let x = Math.max(0, minX); x <= Math.min(this.w - 1, maxX); x++) {
        const t = Math.max(0, Math.min(1, ((x + 0.5 - x0) * dx + (y + 0.5 - y0) * dy) / L));
        const d = Math.hypot(x + 0.5 - (x0 + t * dx), y + 0.5 - (y0 + t * dy));
        this.blend(x, y, c, Math.max(0, Math.min(1, r + 0.5 - d)) * alpha);
      }
    }
  }
  disc(cx: number, cy: number, r: number, c: RGB, alpha = 1) {
    for (let y = Math.floor(cy - r - 1); y <= Math.ceil(cy + r + 1); y++) for (let x = Math.floor(cx - r - 1); x <= Math.ceil(cx + r + 1); x++) {
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
      this.blend(x, y, c, Math.max(0, Math.min(1, r + 0.5 - d)) * alpha);
    }
  }
  rect(x0: number, y0: number, w: number, h: number, c: RGB, alpha: number) {
    for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) this.blend(x, y, c, alpha);
  }
  text(s: string, x: number, y: number, scale: number, c: RGB) {
    let cx = x;
    for (const ch of s.toUpperCase()) {
      const g = FONT[ch] ?? FONT['?'];
      for (let row = 0; row < 7; row++) for (let col = 0; col < 5; col++) if (g[row][col] === '#') {
        for (let a = 0; a < scale; a++) for (let b = 0; b < scale; b++) this.blend(cx + col * scale + b, y + row * scale + a, c, 1);
      }
      cx += 6 * scale;
    }
    return cx - x;
  }
  textWidth(s: string, scale: number) { return s.length * 6 * scale; }
}

// 5×7 pixel font (capitals, digits, a few signs).
const F = (rows: string) => rows.split('|');
const FONT: Record<string, string[]> = {
  ' ': F('.....|.....|.....|.....|.....|.....|.....'), '?': F('.###.|#...#|....#|...#.|..#..|.....|..#..'),
  '0': F('.###.|#...#|#..##|#.#.#|##..#|#...#|.###.'), '1': F('..#..|.##..|..#..|..#..|..#..|..#..|.###.'),
  '2': F('.###.|#...#|....#|...#.|..#..|.#...|#####'), '3': F('####.|....#|....#|.###.|....#|....#|####.'),
  '4': F('...#.|..##.|.#.#.|#..#.|#####|...#.|...#.'), '5': F('#####|#....|####.|....#|....#|#...#|.###.'),
  '6': F('.###.|#....|#....|####.|#...#|#...#|.###.'), '7': F('#####|....#|...#.|..#..|.#...|.#...|.#...'),
  '8': F('.###.|#...#|#...#|.###.|#...#|#...#|.###.'), '9': F('.###.|#...#|#...#|.####|....#|....#|.###.'),
  A: F('.###.|#...#|#...#|#####|#...#|#...#|#...#'), B: F('####.|#...#|#...#|####.|#...#|#...#|####.'),
  C: F('.###.|#...#|#....|#....|#....|#...#|.###.'), D: F('####.|#...#|#...#|#...#|#...#|#...#|####.'),
  E: F('#####|#....|#....|####.|#....|#....|#####'), F: F('#####|#....|#....|####.|#....|#....|#....'),
  G: F('.###.|#...#|#....|#.###|#...#|#...#|.####'), H: F('#...#|#...#|#...#|#####|#...#|#...#|#...#'),
  I: F('.###.|..#..|..#..|..#..|..#..|..#..|.###.'), J: F('..###|...#.|...#.|...#.|...#.|#..#.|.##..'),
  K: F('#...#|#..#.|#.#..|##...|#.#..|#..#.|#...#'), L: F('#....|#....|#....|#....|#....|#....|#####'),
  M: F('#...#|##.##|#.#.#|#.#.#|#...#|#...#|#...#'), N: F('#...#|##..#|#.#.#|#..##|#...#|#...#|#...#'),
  O: F('.###.|#...#|#...#|#...#|#...#|#...#|.###.'), P: F('####.|#...#|#...#|####.|#....|#....|#....'),
  Q: F('.###.|#...#|#...#|#...#|#.#.#|#..#.|.##.#'), R: F('####.|#...#|#...#|####.|#.#..|#..#.|#...#'),
  S: F('.####|#....|#....|.###.|....#|....#|####.'), T: F('#####|..#..|..#..|..#..|..#..|..#..|..#..'),
  U: F('#...#|#...#|#...#|#...#|#...#|#...#|.###.'), V: F('#...#|#...#|#...#|#...#|#...#|.#.#.|..#..'),
  W: F('#...#|#...#|#...#|#.#.#|#.#.#|#.#.#|.#.#.'), X: F('#...#|#...#|.#.#.|..#..|.#.#.|#...#|#...#'),
  Y: F('#...#|#...#|.#.#.|..#..|..#..|..#..|..#..'), Z: F('#####|....#|...#.|..#..|.#...|#....|#####'),
  '.': F('.....|.....|.....|.....|.....|.##..|.##..'), ',': F('.....|.....|.....|.....|.##..|..#..|.#...'),
  '-': F('.....|.....|.....|#####|.....|.....|.....'), ':': F('.....|.##..|.##..|.....|.##..|.##..|.....'),
  '/': F('....#|....#|...#.|..#..|.#...|#....|#....'), '%': F('##..#|##..#|...#.|..#..|.#...|#..##|#..##'),
  '+': F('.....|..#..|..#..|#####|..#..|..#..|.....'), '(': F('...#.|..#..|.#...|.#...|.#...|..#..|...#.'),
  ')': F('.#...|..#..|...#.|...#.|...#.|..#..|.#...'), '·': F('.....|.....|.....|..#..|.....|.....|.....'),
  '°': F('.##..|#..#.|.##..|.....|.....|.....|.....'), "'": F('..#..|..#..|.....|.....|.....|.....|.....'),
};

// Web Mercator
const TILE = 256;
const px = (lon: number, z: number) => ((lon + 180) / 360) * TILE * 2 ** z;
const py = (lat: number, z: number) => { const s = Math.sin((lat * Math.PI) / 180); return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * TILE * 2 ** z; };

async function tileImage(z: number, x: number, y: number): Promise<{ w: number; h: number; data: Uint8Array } | null> {
  try {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 20000);
    const r = await fetch(`https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`, { signal: ctl.signal, headers: { 'User-Agent': 'MyMavic4/1.0' } });
    clearTimeout(t);
    if (!r.ok) return null;
    const buf = new Uint8Array(await r.arrayBuffer());
    const img = jpeg.decode(buf, { useTArray: true, formatAsRGBA: true, maxMemoryUsageInMB: 64 });
    return { w: img.width, h: img.height, data: img.data };
  } catch { return null; }
}

export interface PreviewInput {
  plan: Plan;
  title: string;
  /** Extra shapes to outline (area polygon, corridor line). */
  shapeLL?: LatLon[];
  shapeClosed?: boolean;
  missions?: string[];
  coverage?: CoverageState | null;
  maxSize?: number;
}

/** JPEG bytes of the plan over satellite imagery, plus how many imagery tiles loaded. */
export async function renderPreview(inp: PreviewInput): Promise<{ jpeg: Uint8Array; tiles: number; missing: number }> {
  const { plan } = inp;
  const fr = new LocalFrame(plan.origin);
  const shown: Mission[] = plan.missions.filter((m) => !inp.missions || inp.missions.includes(m.id));
  const pts: LatLon[] = [
    ...plan.subject.poly.map((q) => fr.toLL(q)),
    fr.toLL(plan.takeoff.pos),
    ...shown.flatMap((m) => m.wps.map((w) => fr.toLL(w))),
    ...(inp.shapeLL ?? []),
  ];
  const lats = pts.map((p) => p.lat), lons = pts.map((p) => p.lon);
  const box = { n: Math.max(...lats), s: Math.min(...lats), e: Math.max(...lons), w: Math.min(...lons) };
  const maxSize = inp.maxSize ?? 1400;
  const margin = 60;
  const legendH = shown.length * 22 + 14 + 12;
  const topPad = 34 + margin, bottomPad = margin + legendH;
  let z = 19;
  while (z > 3 && (px(box.e, z) - px(box.w, z) > maxSize - 2 * margin || py(box.s, z) - py(box.n, z) > maxSize * 0.75 - topPad - bottomPad)) z--;
  const W = Math.max(900, Math.round(px(box.e, z) - px(box.w, z) + 2 * margin));
  const H = Math.max(640, Math.round(py(box.s, z) - py(box.n, z) + topPad + bottomPad));
  const ox = (px(box.e, z) + px(box.w, z)) / 2 - W / 2;
  const oy = (py(box.s, z) + py(box.n, z)) / 2 - (H + topPad - bottomPad) / 2;
  const cv = new Canvas(W, H);

  // Imagery
  let tiles = 0, missing = 0;
  const jobs: Promise<void>[] = [];
  for (let ty = Math.floor(oy / TILE); ty <= Math.floor((oy + H) / TILE); ty++) {
    for (let tx = Math.floor(ox / TILE); tx <= Math.floor((ox + W) / TILE); tx++) {
      jobs.push(tileImage(z, tx, ty).then((img) => {
        if (!img) { missing++; return; }
        tiles++;
        const x0 = Math.round(tx * TILE - ox), y0 = Math.round(ty * TILE - oy);
        for (let y = 0; y < img.h; y++) {
          const Y = y0 + y; if (Y < 0 || Y >= H) continue;
          for (let x = 0; x < img.w; x++) {
            const X = x0 + x; if (X < 0 || X >= W) continue;
            const s = (y * img.w + x) * 4, d = (Y * W + X) * 4;
            cv.data[d] = img.data[s] * 0.82; cv.data[d + 1] = img.data[s + 1] * 0.82; cv.data[d + 2] = img.data[s + 2] * 0.82;
          }
        }
      }));
    }
  }
  await Promise.all(jobs);

  const P = (ll: LatLon) => [px(ll.lon, z) - ox, py(ll.lat, z) - oy] as const;
  const PX = (q: { x: number; y: number }) => P(fr.toLL(q));
  const white: RGB = [255, 255, 255], black: RGB = [20, 20, 20], yellow = hex('#ffd43b'), orange = hex('#f26b1d');

  // Area / corridor shape
  if (inp.shapeLL && inp.shapeLL.length > 1) {
    const s = inp.shapeLL.map(P);
    const n = inp.shapeClosed ? s.length : s.length - 1;
    for (let i = 0; i < n; i++) { const a = s[i], b = s[(i + 1) % s.length]; cv.line(a[0], a[1], b[0], b[1], 2.4, yellow, 0.9); }
  }
  // Subject outline and tall parts
  const subj = plan.subject.poly.map(PX);
  if (subj.length >= 3 && !(inp.shapeLL && inp.shapeLL.length > 1)) {
    for (let i = 0; i < subj.length; i++) { const a = subj[i], b = subj[(i + 1) % subj.length]; cv.line(a[0], a[1], b[0], b[1], 3, yellow); }
  }
  for (const t of plan.subject.tallParts ?? []) {
    const s = t.poly.map(PX);
    for (let i = 0; i < s.length; i++) { const a = s[i], b = s[(i + 1) % s.length]; cv.line(a[0], a[1], b[0], b[1], 1.6, yellow, 0.8); }
  }
  // Coverage weak spots
  if (inp.coverage) {
    const r = inp.coverage.result;
    r.samples.forEach((smp, i) => {
      if (r.cls[i] === 'good') return;
      const [x, y] = PX(smp);
      cv.disc(x, y, 2.2, r.cls[i] === 'none' ? hex('#fa5252') : hex('#fab005'), 0.9);
    });
  }
  // Missions: low ones first so higher flights draw on top
  const colours = new Map(shown.map((m, i) => [m.id, hex(colourOf(m.id, i))]));
  const order = [...shown].sort((a, b) => (a.wps[0]?.h ?? 0) - (b.wps[0]?.h ?? 0));
  for (const m of order) {
    const col = colours.get(m.id)!;
    const s = m.wps.map(PX);
    for (let i = 0; i + 1 < s.length; i++) cv.line(s[i][0], s[i][1], s[i + 1][0], s[i + 1][1], 3.4, black, 0.35);
    for (let i = 0; i + 1 < s.length; i++) cv.line(s[i][0], s[i][1], s[i + 1][0], s[i + 1][1], 2, col);
    for (let i = 0; i < s.length; i++) {
      if (m.wps[i].act !== 'photo' && m.kind !== 'video') continue;
      cv.disc(s[i][0], s[i][1], 3, white); cv.disc(s[i][0], s[i][1], 2, col);
    }
    if (s.length) { cv.disc(s[0][0], s[0][1], 5.5, white); cv.disc(s[0][0], s[0][1], 4.2, col); }
    if (/^P\d*$/.test(m.id)) {
      // Panorama: which way the camera faces at each stop.
      for (let i = 0; i < s.length; i++) {
        const a = (m.wps[i].head * Math.PI) / 180;
        cv.line(s[i][0], s[i][1], s[i][0] + Math.sin(a) * 60, s[i][1] - Math.cos(a) * 60, 1.6, col, 0.85);
      }
    }
  }
  // Take-off
  const [tx0, ty0] = PX(plan.takeoff.pos);
  cv.disc(tx0, ty0, 11, white); cv.disc(tx0, ty0, 9, orange);
  cv.text('H', Math.round(tx0 - 5), Math.round(ty0 - 7), 2, white);

  // Title bar
  cv.rect(0, 0, W, 34, [255, 255, 255], 0.88);
  cv.disc(18, 17, 6, orange);
  cv.text(`${inp.title}`.slice(0, Math.floor((W - 260) / 12)), 32, 10, 2, black);
  const date = plan.createdAt.slice(0, 10);
  cv.text(`MYMAVIC4 · ${date}`, W - cv.textWidth(`MYMAVIC4 · ${date}`, 2) - 12, 10, 2, hex('#6e6e6e'));

  // Legend
  const rows = shown.map((m) => ({ col: colours.get(m.id)!, label: `${m.id}  ${m.wps.length} PTS  ${legendName(m)}` }));
  const lw = Math.min(W - 24, Math.max(...rows.map((r) => cv.textWidth(r.label, 2))) + 44);
  const lh = rows.length * 22 + 14;
  cv.rect(12, H - lh - 12, lw, lh, [255, 255, 255], 0.86);
  rows.forEach((r, i) => {
    const y = H - lh - 12 + 10 + i * 22;
    cv.disc(28, y + 7, 6, r.col);
    cv.text(r.label.slice(0, Math.floor((lw - 44) / 12)), 42, y, 2, black);
  });

  // Scale bar and north
  const mPerPx = (156543.03392 * Math.cos((plan.origin.lat * Math.PI) / 180)) / 2 ** z;
  const nice = [5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000];
  const metres = nice.find((n) => n / mPerPx > 90) ?? 2000;
  const barPx = metres / mPerPx;
  const bx = W - barPx - 24, by = H - 30;
  cv.rect(Math.round(bx - 8), by - 22, Math.round(barPx + 16), 38, [255, 255, 255], 0.86);
  cv.line(bx, by + 6, bx + barPx, by + 6, 3, black);
  cv.line(bx, by, bx, by + 10, 2, black); cv.line(bx + barPx, by, bx + barPx, by + 10, 2, black);
  cv.text(`${metres} M`, Math.round(bx + barPx / 2 - cv.textWidth(`${metres} M`, 2) / 2), by - 16, 2, black);
  cv.disc(W - 34, 62, 16, white, 0.86);
  cv.line(W - 34, 72, W - 34, 50, 2.5, black); cv.line(W - 34, 50, W - 40, 58, 2.5, black); cv.line(W - 34, 50, W - 28, 58, 2.5, black);

  const out = jpeg.encode({ data: cv.data, width: W, height: H }, 86);
  return { jpeg: new Uint8Array(out.data), tiles, missing };
}

function legendName(m: Mission) {
  const n = m.name.replace(/[—–]/g, '-').replace(/[^\x20-\x7e°·]/g, '');
  return n.length > 34 ? `${n.slice(0, 33)}…`.replace('…', '.') : n;
}
