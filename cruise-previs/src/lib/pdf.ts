// Printable storyboard: A4 landscape, a cover page and then one page per phase. Each phase page has
// the drone camera's picture at the middle of the phase (rendered by the simulator with the current
// look), a north-up map of where the phase happens, the camera settings, the stick plan by thirds,
// and the safety and abort notes. All numbers and words come from the ship's plan file.
import type { PDFFont, PDFPage, RGB } from 'pdf-lib';
import { PAD_Z, clock, compass, mmss, type Phase, type StickSeg } from './flight';
import type { MapFrame, Sim, Snapshot } from './sim';

const W = 841.89, H = 595.28, M = 30;                 // A4 landscape in points
const FRAME_W = 462, FRAME_H = FRAME_W * 9 / 16;      // drone picture
const COL2 = M + FRAME_W + 16, COL2_W = W - M - COL2; // right column
const MAP_H = 196, MAP_ASPECT = COL2_W / MAP_H;
const TOP = M + 40;                                   // top of the content, under the header (from the page top)

const TYPE_LABEL: Record<string, string> = { shot: 'Video shot', stills: 'Stills', reposition: 'Reposition', transit: 'Transit', return: 'Return', takeoff: 'Take-off', landing: 'Landing', preflight: 'On the ground' };
const TYPE_COLOUR: Record<string, [number, number, number]> = { shot: [0.914, 0.635, 0.122], stills: [0.70, 0.50, 0.86], preflight: [0.54, 0.56, 0.58], takeoff: [0.54, 0.56, 0.58], landing: [0.54, 0.56, 0.58] };
const MOVE: [number, number, number] = [0.42, 0.60, 0.68];

// The built-in PDF fonts only hold Western (WinAnsi) characters: swap the few others the plan uses.
const SWAP: Record<string, string> = { '→': 'to', '←': 'from', '≥': 'at least ', '≤': 'at most ', '≈': '~', '−': '-', '′': "'", '″': '"', '⟲': '', '⟳': '', ' ': ' ', ' ': ' ', '₁': '1', '₀': '0', '∞': 'infinity' };
const WIN = new Set('€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ');
export function winAnsi(s: string): string {
  let out = '';
  for (const ch of s) {
    const c = ch.codePointAt(0)!;
    if (ch in SWAP) out += SWAP[ch];
    else if ((c >= 32 && c <= 126) || (c >= 161 && c <= 255) || WIN.has(ch)) out += ch;
    else if (ch === '\n' || ch === '\t') out += ' ';
    else out += '?';
  }
  return out.replace(/ {2,}/g, ' ');
}

const metres = (m: number) => (m >= 1000 ? (m / 1000).toFixed(2) + ' km' : Math.round(m) + ' m');
const range = (r: [number, number], unit: string, dp = 0) => { const u = unit === '°' ? unit : ' ' + unit; return Math.abs(r[0] - r[1]) < 10 ** -dp / 2 ? `${r[0].toFixed(dp)}${u}` : `${r[0].toFixed(dp)} to ${r[1].toFixed(dp)}${u}`; };
const jpeg = (c: HTMLCanvasElement, q: number) => new Promise<Uint8Array>((res, rej) => c.toBlob(async (b) => (b ? res(new Uint8Array(await b.arrayBuffer())) : rej(new Error('Could not encode a picture'))), 'image/jpeg', q));
const pause = () => new Promise<void>((r) => setTimeout(r, 0));

export interface StoryboardProgress { done: number; total: number; label: string }

/** `only` limits the phase pages to those ids (the cover still lists every phase). */
export async function buildStoryboardPdf(sim: Sim, onProgress?: (p: StoryboardProgress) => void, cancelled?: () => boolean, only?: string[]): Promise<Blob> {
  const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib');
  const d = sim.model.data, all = sim.model.phases, phases = only?.length ? all.filter((p) => only.includes(p.id)) : all;
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica), bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const ink = rgb(0.09, 0.11, 0.13), muted = rgb(0.38, 0.42, 0.45), line = rgb(0.80, 0.82, 0.84), soft = rgb(0.955, 0.96, 0.965), red = rgb(0.75, 0.16, 0.12), white = rgb(1, 1, 1);
  const colourOf = (type: string): RGB => rgb(...(TYPE_COLOUR[type] ?? MOVE));
  doc.setTitle(winAnsi(`${d.meta.title} - ${d.ship.name} - storyboard`)); doc.setAuthor('Cruise Pre-Vis'); doc.setCreator('Cruise Pre-Vis'); doc.setSubject(winAnsi(`Plan v${d.meta.version}, generated ${d.meta.generated}`));

  // ---- small drawing helpers (y is the top of the text line, growing downwards)
  const text = (pg: PDFPage, s: string, x: number, y: number, size: number, f: PDFFont = font, color: RGB = ink) => pg.drawText(winAnsi(s), { x, y: H - y - size * 0.80, size, font: f, color });
  const textR = (pg: PDFPage, s: string, xr: number, y: number, size: number, f: PDFFont = font, color: RGB = ink) => { const t = winAnsi(s); pg.drawText(t, { x: xr - f.widthOfTextAtSize(t, size), y: H - y - size * 0.80, size, font: f, color }); };
  const wrap = (s: string, f: PDFFont, size: number, width: number): string[] => {
    const out: string[] = []; let cur = '';
    for (const word of winAnsi(s).split(' ')) {
      const next = cur ? cur + ' ' + word : word;
      if (cur && f.widthOfTextAtSize(next, size) > width) { out.push(cur); cur = word; } else cur = next;
    }
    if (cur) out.push(cur);
    return out;
  };
  /** Draw a wrapped paragraph; returns the y under it. With `measure`, nothing is drawn. */
  const para = (pg: PDFPage | null, s: string, x: number, y: number, width: number, size: number, f: PDFFont = font, color: RGB = ink, lead = 1.32) => {
    for (const l of wrap(s, f, size, width)) { if (pg) text(pg, l, x, y, size, f, color); y += size * lead; }
    return y;
  };
  const heading = (pg: PDFPage | null, s: string, x: number, y: number, width: number, color: RGB = muted) => {
    if (pg) { text(pg, s.toUpperCase(), x, y, 6.6, bold, color); pg.drawLine({ start: { x, y: H - y - 9.5 }, end: { x: x + width, y: H - y - 9.5 }, thickness: 0.5, color: line }); }
    return y + 13.5;
  };
  const bullets = (pg: PDFPage | null, items: string[], x: number, y: number, width: number, size: number, color: RGB = ink) => {
    for (const it of items) {
      if (pg) pg.drawCircle({ x: x + 2.2, y: H - y - size * 0.47, size: 1.1, color });
      y = para(pg, it, x + 8, y, width - 8, size, font, color) + size * 0.22;
    }
    return y;
  };
  const footer = (pg: PDFPage, n: number, total: number) => {
    pg.drawLine({ start: { x: M, y: M - 6 }, end: { x: W - M, y: M - 6 }, thickness: 0.5, color: line });
    text(pg, `Cruise Pre-Vis storyboard - ${d.ship.name} - plan v${d.meta.version}, generated ${d.meta.generated} - pre-visualisation from assumed ship track and light: confirm on the day`, M, H - M + 10, 6.4, font, muted);
    textR(pg, `${n} / ${total}`, W - M, H - M + 10, 6.8, bold, muted);
  };
  /** North arrow and scale bar over a map picture drawn at (x, yTop, w, h). */
  const mapFurniture = (pg: PDFPage, x: number, yTop: number, w: number, h: number, mf: MapFrame) => {
    const ptPerM = h / (2 * mf.half);
    const nice = [20, 50, 100, 200, 500, 1000, 2000, 5000].filter((v) => v * ptPerM <= w * 0.34).pop() ?? 20;
    const bw = nice * ptPerM, bx = x + 8, by = H - (yTop + h) + 9;
    pg.drawRectangle({ x: bx - 4, y: by - 5, width: bw + 8, height: 18, color: white, opacity: 0.82 });
    pg.drawRectangle({ x: bx, y: by, width: bw, height: 2.2, color: ink });
    pg.drawRectangle({ x: bx, y: by, width: bw / 2, height: 2.2, color: white, borderColor: ink, borderWidth: 0.5 });
    text(pg, nice >= 1000 ? `${nice / 1000} km` : `${nice} m`, bx, H - by - 10, 6.2, bold);
    const nx = x + w - 15, ny = H - yTop - 26;
    pg.drawCircle({ x: nx, y: ny + 5, size: 10.5, color: white, opacity: 0.82 });
    pg.drawSvgPath('M 0 -9 L 3.6 1.2 L 0 -0.8 L -3.6 1.2 Z', { x: nx, y: ny + 5, color: ink });
    text(pg, 'N', nx - 2.1, H - (ny + 5 - 8.4) - 5.8 * 0.8, 5.8, bold);
  };
  /** Legend under a map; wraps inside `width` and returns the y under it. */
  const mapKey = (pg: PDFPage, x0: number, y: number, width: number) => {
    const items: [string, RGB, 'line' | 'dot' | 'ring'][] = [['this phase', rgb(0.2, 0.2, 0.2), 'line'], ['video', colourOf('shot'), 'line'], ['stills', colourOf('stills'), 'line'], ['moves', colourOf('transit'), 'line'], ['drone', rgb(1, 0.23, 0.19), 'dot'], ['take-off', rgb(0.95, 0.76, 0.19), 'dot'], ['40 m from the hull', rgb(1, 0.42, 0.42), 'ring']];
    let x = x0;
    for (const [label, col, kind] of items) {
      const w = 12 + font.widthOfTextAtSize(label, 5.8);
      if (x + w > x0 + width) { x = x0; y += 9; }
      if (kind === 'line') pg.drawLine({ start: { x, y: H - y - 2.6 }, end: { x: x + 9, y: H - y - 2.6 }, thickness: label === 'this phase' ? 2.2 : 1.4, color: col });
      else if (kind === 'dot') pg.drawCircle({ x: x + 4.5, y: H - y - 2.6, size: 2.2, color: col });
      else pg.drawCircle({ x: x + 4.5, y: H - y - 2.6, size: 2.4, borderColor: col, borderWidth: 0.7 });
      text(pg, label, x + 12, y, 5.8, font, muted); x += w + 8;
    }
    return y + 9;
  };
  /** A stick gate with the mean deflection of one third. */
  const stickBox = (pg: PDFPage, x: number, yTop: number, s: number, dx: number, dy: number) => {
    const cx = x + s / 2, cy = H - yTop - s / 2, r = s / 2 - 1.5;
    pg.drawRectangle({ x, y: H - yTop - s, width: s, height: s, color: white, borderColor: line, borderWidth: 0.6 });
    pg.drawLine({ start: { x: cx - r, y: cy }, end: { x: cx + r, y: cy }, thickness: 0.3, color: line });
    pg.drawLine({ start: { x: cx, y: cy - r }, end: { x: cx, y: cy + r }, thickness: 0.3, color: line });
    const px = cx + Math.max(-1, Math.min(1, dx)) * r, py = cy + Math.max(-1, Math.min(1, dy)) * r;
    pg.drawLine({ start: { x: cx, y: cy }, end: { x: px, y: py }, thickness: 0.9, color: ink });
    pg.drawCircle({ x: px, y: py, size: 1.9, color: ink });
  };

  const total = phases.length + 1;
  const frameCv = document.createElement('canvas'); frameCv.width = 1280; frameCv.height = 720;
  const mapCv = document.createElement('canvas'); mapCv.height = 640; mapCv.width = Math.round(640 * MAP_ASPECT);
  const report = (done: number, label: string) => onProgress?.({ done, total, label });

  // ------------------------------------------------------------------ cover
  {
    report(0, 'Cover');
    const pg = doc.addPage([W, H]);
    text(pg, 'STORYBOARD', M, M, 7.5, bold, muted);
    text(pg, d.ship.name, M, M + 12, 21, bold);
    text(pg, d.meta.title, M, M + 39, 9.5, font, muted);
    const c = d.meta.conventions as { t0_local?: string; timezone?: string };
    const date = (c.t0_local ?? '').slice(0, 10);
    textR(pg, `${d.aircraft.model} - ${d.aircraft.controller}, Mode 2`, W - M, M + 2, 8.5, bold);
    textR(pg, `${date}, ${c.timezone ?? 'local time'} - sunrise ${d.environment.sunrise_local} - plan v${d.meta.version}`, W - M, M + 15, 8, font, muted);
    textR(pg, `Take-off from Cacilhas - ship alongside ${clock(d.ship.t_berthed)}`, W - M, M + 27, 8, font, muted);
    pg.drawLine({ start: { x: M, y: H - M - 54 }, end: { x: W - M, y: H - M - 54 }, thickness: 0.8, color: ink });

    // phase table
    const tx = M, tw = 500, ty = M + 66;
    const cols: [string, number, 'l' | 'r'][] = [['Phase', 0, 'l'], ['Starts', 36, 'l'], ['Length', 104, 'r'], ['What happens', 114, 'l'], ['Kind', 300, 'l'], ['Lens', 358, 'l'], ['Height above pad', 470, 'r'], ['Page', 500, 'r']];
    for (const [label, x, a] of cols) (a === 'r' ? textR : text)(pg, label.toUpperCase(), tx + x, ty, 6.2, bold, muted);
    const rowH = Math.min(13.2, (H - M - 12 - (ty + 12)) / all.length);
    const fs = Math.min(7.8, rowH * 0.62);
    all.forEach((p, i) => {
      const y = ty + 12 + i * rowH;
      if (i === 0 || all[i - 1].flightId !== p.flightId) pg.drawLine({ start: { x: tx, y: H - y + 1.5 }, end: { x: tx + tw, y: H - y + 1.5 }, thickness: 0.6, color: ink });
      else pg.drawLine({ start: { x: tx, y: H - y + 1.5 }, end: { x: tx + tw, y: H - y + 1.5 }, thickness: 0.3, color: line });
      const cy = y + (rowH - fs) / 2 - 1;
      pg.drawRectangle({ x: tx, y: H - y - rowH + 3.2, width: 26, height: rowH - 3.4, color: colourOf(p.type) });
      text(pg, p.id, tx + 4, cy, fs, bold);
      text(pg, p.clock_start, tx + 36, cy, fs);
      textR(pg, mmss(p.duration_s), tx + 104, cy, fs);
      let name = winAnsi(p.name); while (bold.widthOfTextAtSize(name, fs) > 180) name = name.slice(0, -2).trimEnd() + '…';
      text(pg, name, tx + 114, cy, fs, p.camera?.recording || p.camera?.stills ? bold : font);
      text(pg, TYPE_LABEL[p.type] ?? p.type, tx + 300, cy, fs, font, muted);
      text(pg, p.camera && (p.camera.recording || p.camera.stills) ? p.camera.lens_label.split('—')[0].trim() + ' ' + (p.camera.lens_label.match(/(\d+) mm/)?.[1] ?? '') + ' mm' : '-', tx + 358, cy, fs, font, muted);
      textR(pg, range([p.altitude_range_m[0] - PAD_Z, p.altitude_range_m[1] - PAD_Z], 'm'), tx + 470, cy, fs);
      const pageNo = phases.indexOf(p); textR(pg, pageNo < 0 ? '-' : String(pageNo + 2), tx + 500, cy, fs, font, muted);
    });

    // mission map and the two flights
    const mx = tx + tw + 18, mw = W - M - mx, mh = 250, mf = sim.missionMapFrame(mw / mh);
    const cv = document.createElement('canvas'); cv.height = 760; cv.width = Math.round(760 * mw / mh);
    sim.capture(all.find((p) => p.type === 'shot')?.t_start ?? sim.model.t0, cv, mf, false);
    pg.drawImage(await doc.embedJpg(await jpeg(cv, 0.86)), { x: mx, y: H - (ty - 4) - mh, width: mw, height: mh });
    pg.drawRectangle({ x: mx, y: H - (ty - 4) - mh, width: mw, height: mh, borderColor: line, borderWidth: 0.6 });
    mapFurniture(pg, mx, ty - 4, mw, mh, mf);
    let y = ty + mh + 4;
    y = mapKey(pg, mx, y, mw) + 7;
    for (const f of d.flights) {
      y = heading(pg, f.name, mx, y, mw);
      y = para(pg, `Take-off ${clock(f.t_takeoff)}, landed ${clock(f.t_landed)} - ${mmss(f.airborne_s)} in the air - battery ${f.battery} - ${f.nd_filter} filter`, mx, y, mw, 7.6) + 6;
    }
    y = heading(pg, 'How to read the pages', mx, y, mw);
    y = bullets(pg, [
      'The picture is the drone camera at the middle of the phase, with the planned lens and light.',
      'Heights are above the take-off pad (the H shown in DJI Fly). The pad is 2 m above the water.',
      'Stick figures are averages over each third of the phase, Mode 2, Normal mode, linear response.',
      'Ship track, speed and light are assumed: this is a plan to adapt on the day, not a recording.',
    ], mx, y, mw, 7.2, muted);
    footer(pg, 1, total);
  }

  // ------------------------------------------------------------------ one page per phase
  for (let i = 0; i < phases.length; i++) {
    if (cancelled?.()) throw new Error('Storyboard cancelled');
    const p: Phase & { flightId: string } = phases[i];
    report(i + 1, `${p.id} ${p.name}`);
    await pause();
    const tMid = (p.t_start + p.t_end) / 2;
    const mf = sim.phaseMapFrame(p, MAP_ASPECT);
    const s: Snapshot = sim.capture(tMid, frameCv);
    sim.capture(tMid, mapCv, mf);
    const [fj, mj] = [await doc.embedJpg(await jpeg(frameCv, 0.86)), await doc.embedJpg(await jpeg(mapCv, 0.84))];
    const pg = doc.addPage([W, H]);
    const cam = p.camera, live = !!cam && (cam.recording || cam.stills), col = colourOf(p.type);

    // header
    const idW = bold.widthOfTextAtSize(p.id, 15) + 14;
    pg.drawRectangle({ x: M, y: H - M - 24, width: idW, height: 24, color: col });
    text(pg, p.id, M + 7, M + 5, 15, bold);
    text(pg, p.name, M + idW + 10, M + 1, 15, bold);
    text(pg, `${TYPE_LABEL[p.type] ?? p.type} - ${d.flights.find((f) => f.id === p.flightId)?.name ?? ''}`, M + idW + 10, M + 18.5, 7.6, font, muted);
    textR(pg, `${p.clock_start} to ${p.clock_end}`, W - M, M + 1, 13, bold);
    textR(pg, `${mmss(p.duration_s)} - ${d.ship.name}`, W - M, M + 18.5, 7.6, font, muted);
    pg.drawLine({ start: { x: M, y: H - M - 31 }, end: { x: W - M, y: H - M - 31 }, thickness: 0.8, color: ink });

    // drone picture
    pg.drawImage(fj, { x: M, y: H - TOP - FRAME_H, width: FRAME_W, height: FRAME_H });
    for (const f of [1 / 3, 2 / 3]) {
      pg.drawLine({ start: { x: M + FRAME_W * f, y: H - TOP }, end: { x: M + FRAME_W * f, y: H - TOP - FRAME_H }, thickness: 0.35, color: white, opacity: 0.45 });
      pg.drawLine({ start: { x: M, y: H - TOP - FRAME_H * f }, end: { x: M + FRAME_W, y: H - TOP - FRAME_H * f }, thickness: 0.35, color: white, opacity: 0.45 });
    }
    pg.drawRectangle({ x: M, y: H - TOP - FRAME_H, width: FRAME_W, height: FRAME_H, borderColor: ink, borderWidth: 0.6 });
    const tag = cam?.recording ? 'REC' : cam?.stills ? 'PHOTO' : 'STANDBY';
    const tagW = bold.widthOfTextAtSize(tag, 6.6) + 8;
    pg.drawRectangle({ x: M + 6, y: H - TOP - 17, width: tagW, height: 11, color: cam?.recording ? red : rgb(0.1, 0.1, 0.1), opacity: 0.9 });
    text(pg, tag, M + 10, TOP + 8.2, 6.6, bold, white);
    let y = TOP + FRAME_H + 6;
    text(pg, `Drone camera at ${clock(tMid)} (middle of the phase)`, M, y, 7, bold, muted);
    textR(pg, `H ${(s.st.z - PAD_Z).toFixed(0)} m - ${s.st.speed.toFixed(1)} m/s - heading ${s.st.heading.toFixed(0)}° ${compass(s.st.heading)} - gimbal ${s.st.gimbal.toFixed(0)}° - ${metres(s.st.distShip)} to the ship`, M + FRAME_W, y, 7, font, muted);
    y += 15;

    // left column, under the picture: purpose, envelope, stick plan
    const leftBottom = H - M - 12;
    const drawLeft = (pgOrNull: PDFPage | null, fsz: number) => {
      let yy = y;
      yy = heading(pgOrNull, 'Purpose', M, yy, FRAME_W);
      yy = para(pgOrNull, p.purpose, M, yy, FRAME_W, fsz + 0.6) + 2;
      yy = para(pgOrNull, `Ship: ${p.ship.activity}${p.ship.speed_kn > 0.05 ? `, ${p.ship.speed_kn.toFixed(1)} kn` : ''}, heading ${p.ship.heading.toFixed(0)}°.`, M, yy, FRAME_W, fsz, font, muted) + 5;
      yy = heading(pgOrNull, 'Flight envelope', M, yy, FRAME_W);
      const env: [string, string][] = [
        ['Height above pad', range([p.altitude_range_m[0] - PAD_Z, p.altitude_range_m[1] - PAD_Z], 'm')],
        ['Speed', range(p.speed_range_ms, 'm/s', 1)], ['Gimbal', range(p.gimbal_range_deg, '°')],
        ['To the ship', range(p.distance_to_ship_m, 'm')], ['Closest to the hull', `${Math.round(p.min_hull_clearance_m)} m`], ['To home', range(p.distance_to_home_m, 'm')],
      ];
      const cw = FRAME_W / 6;
      env.forEach(([k, v], j) => { if (pgOrNull) { text(pgOrNull, k, M + j * cw, yy, 6, font, muted); text(pgOrNull, v, M + j * cw, yy + 8, fsz + 0.4, bold); } });
      yy += 8 + (fsz + 0.4) * 1.3 + 6;
      yy = heading(pgOrNull, `Stick plan by thirds - Mode 2${p.flight_mode ? ', ' + p.flight_mode : ''}`, M, yy, FRAME_W);
      if (!p.sticks.length) yy = para(pgOrNull, 'The aircraft is on the ground: no stick input in this phase.', M, yy, FRAME_W, fsz, font, muted);
      const box = Math.max(15, fsz * 2.5), tw = (FRAME_W - 58 - 2 * (box + 6) - 10) / 2;
      const lx = M + 58, rx = lx + box + 6 + tw + 10;
      p.sticks.forEach((sg: StickSeg) => {
        const l = wrap(sg.left_stick, font, fsz, tw), r = wrap(sg.right_stick, font, fsz, tw);
        const rowH = Math.max(box, Math.max(l.length, r.length) * fsz * 1.28 + 7) + 5;
        if (pgOrNull) {
          text(pgOrNull, clock(sg.t_from), M, yy + 1, fsz, bold); text(pgOrNull, `to ${clock(sg.t_to)}`, M, yy + 1 + fsz * 1.28, fsz, font, muted);
          stickBox(pgOrNull, lx, yy, box, sg.mean.yaw, sg.mean.throttle); stickBox(pgOrNull, rx, yy, box, sg.mean.roll, sg.mean.pitch);
          text(pgOrNull, 'LEFT STICK', lx + box + 6, yy, 5.4, bold, muted); text(pgOrNull, 'RIGHT STICK', rx + box + 6, yy, 5.4, bold, muted);
          l.forEach((t, k) => text(pgOrNull, t, lx + box + 6, yy + 7 + k * fsz * 1.28, fsz)); r.forEach((t, k) => text(pgOrNull, t, rx + box + 6, yy + 7 + k * fsz * 1.28, fsz));
        }
        yy += rowH;
      });
      return yy;
    };
    let fl = 7.8; while (fl > 5.6 && drawLeft(null, fl) > leftBottom) fl -= 0.3;
    drawLeft(pg, fl);

    // right column: map, camera, safety, abort
    pg.drawImage(mj, { x: COL2, y: H - TOP - MAP_H, width: COL2_W, height: MAP_H });
    pg.drawRectangle({ x: COL2, y: H - TOP - MAP_H, width: COL2_W, height: MAP_H, borderColor: line, borderWidth: 0.6 });
    mapFurniture(pg, COL2, TOP, COL2_W, MAP_H, mf);
    mapKey(pg, COL2, TOP + MAP_H + 5, COL2_W);
    const y2 = TOP + MAP_H + 19;
    const drawRight = (pgOrNull: PDFPage | null, fsz: number) => {
      let yy = y2;
      yy = heading(pgOrNull, 'Camera', COL2, yy, COL2_W);
      if (cam) {
        yy = para(pgOrNull, cam.lens_label, COL2, yy, COL2_W, fsz + 0.4, bold) + 1.5;
        const rows: [string, string][] = [
          [cam.stills ? 'Stills' : 'Video', live ? `${cam.resolution}${cam.fps ? `, ${cam.fps} fps` : ''}` : 'Standby, not recording'],
          ['Shutter', `${cam.shutter}${cam.shutter_angle_deg && cam.fps ? ` (${cam.shutter_angle_deg}°)` : ''}`],
          ['ISO', String(cam.iso)], ['Aperture', cam.aperture], ['ND filter', cam.nd], ['White bal.', cam.white_balance.split(',')[0]],
          ['Focus', `${metres(s.focusM)}, on the ship`], ['Sharp from', `${metres(s.dofNear)} to ${Number.isFinite(s.dofFar) ? metres(s.dofFar) : 'infinity'}`],
          ['Light', `EV ${cam.scene_ev100} at ISO 100`], ['Sun', `${cam.sun_elevation_deg}° high, bearing ${Math.round(cam.sun_azimuth_deg)}°`],
        ];
        const half = COL2_W / 2, kw = 44;
        for (let r = 0; r < rows.length; r += 2) {
          let hLine = 1;
          for (let c = 0; c < 2 && r + c < rows.length; c++) {
            const [k, v] = rows[r + c]; const ls = wrap(v, font, fsz, half - kw - 6); hLine = Math.max(hLine, ls.length);
            if (pgOrNull) { text(pgOrNull, k, COL2 + c * half, yy, fsz - 0.6, font, muted); ls.forEach((t, n) => text(pgOrNull, t, COL2 + c * half + kw, yy + n * fsz * 1.28, fsz, bold)); }
          }
          yy += hLine * fsz * 1.28 + 1.6;
        }
        yy = para(pgOrNull, cam.color_profile, COL2, yy + 0.5, COL2_W, fsz - 0.4, font, muted) + 1;
        if (p.focus_exposure) yy = para(pgOrNull, p.focus_exposure, COL2, yy + 1, COL2_W, fsz) + 1;
      } else {
        yy = para(pgOrNull, `Not recording in this phase. ${p.focus_exposure ?? ''}`, COL2, yy, COL2_W, fsz) + 1;
      }
      yy += 4;
      if (p.safety?.length) { yy = heading(pgOrNull, 'Safety', COL2, yy, COL2_W); yy = bullets(pgOrNull, p.safety, COL2, yy, COL2_W, fsz) + 4; }
      if (p.abort?.length) {
        yy = heading(pgOrNull, 'Abort if', COL2, yy, COL2_W, red);
        yy = bullets(pgOrNull, p.abort, COL2, yy, COL2_W, fsz) + 1;
        const ls = wrap(`Then: ${p.abort_action}`, bold, fsz, COL2_W - 12);
        if (pgOrNull) pgOrNull.drawRectangle({ x: COL2, y: H - yy - ls.length * fsz * 1.3 - 6, width: COL2_W, height: ls.length * fsz * 1.3 + 7, color: soft, borderColor: red, borderWidth: 0.5 });
        ls.forEach((t, n) => { if (pgOrNull) text(pgOrNull, t, COL2 + 6, yy + 4 + n * fsz * 1.3, fsz, bold); });
        yy += ls.length * fsz * 1.3 + 8;
      }
      return yy;
    };
    let fr = 7.8; while (fr > 5.2 && drawRight(null, fr) > leftBottom) fr -= 0.3;
    drawRight(pg, fr);
    footer(pg, i + 2, total);
  }
  report(total, 'Saving');
  const bytes = await doc.save();
  return new Blob([bytes as BlobPart], { type: 'application/pdf' });
}
