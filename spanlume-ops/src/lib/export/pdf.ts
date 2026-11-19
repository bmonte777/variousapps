// The Spanlume report PDF (Phase 4 brand applications): dark A4 cover, white inner pages with a running
// header, 4-tile severity summary, conditions log, findings table, overview map, per-finding sheets, appendix.
import { jsPDF } from 'jspdf';
import { crsFor } from '../geo';
import type { Finding, Flight, Job, Lang, Reading, ReportMeta, Severity } from '../models';
import { fmtDate, fmtNum, fmtTime, service } from '../models';
import { projected, SEV_ACTION, SEV_LABEL, sortFindings } from './gis';
import { RT } from './reportText';

export interface ReportInput {
  job: Job;
  meta: ReportMeta;
  findings: Finding[];
  readings: Reading[];
  flights: Flight[];
  fileName: string;
  operator: string;
  operatorNo: string;
  rpic: string;
  images: Record<string, string>; // blob id → data URL (JPEG)
  deliverables: string[];
  rawFiles: string[];
  fonts: Record<string, string>; // file name → base64 TTF
}

const C = {
  night: '#0B141C',
  nightRaised: '#132029',
  ink: '#0E1A24',
  muted: '#4A5864',
  faint: '#6E7A84',
  line: '#DCD5CA',
  sunken: '#ECE6DD',
  paper: '#F6F3EE',
  lume: '#FF8A1F',
  lumeText: '#A04A00',
  thermal: '#27B5C9',
  white: '#FFFFFF',
};
const SEV: Record<Severity, { fill: string; text: string }> = {
  critical: { fill: '#B3261E', text: '#FFFFFF' },
  serious: { fill: '#E8590C', text: '#0E1A24' },
  moderate: { fill: '#F5C518', text: '#0E1A24' },
  minor: { fill: '#4A90D2', text: '#0E1A24' },
};

const PW = 210;
const PH = 297;
const M = 18;

function registerFonts(doc: jsPDF, fonts: Record<string, string>) {
  const add = (file: string, family: string, style: string) => {
    if (!fonts[file]) return false;
    doc.addFileToVFS(file, fonts[file]);
    doc.addFont(file, family, style);
    return true;
  };
  const ok = add('IBMPlexSans-Regular.ttf', 'Plex', 'normal');
  add('IBMPlexSans-SemiBold.ttf', 'Plex', 'bold');
  add('IBMPlexSans-Italic.ttf', 'Plex', 'italic');
  add('IBMPlexMono-Regular.ttf', 'PlexMono', 'normal');
  add('IBMPlexMono-Medium.ttf', 'PlexMono', 'bold');
  add('Manrope-ExtraBold.ttf', 'Manrope', 'bold');
  return ok;
}

export function buildReport(input: ReportInput): Uint8Array {
  const { job, meta } = input;
  const lang: Lang = job.reportLang;
  const t = RT[lang];
  const svc = service(job.service);
  const findings = sortFindings(input.findings);
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
  const hasFonts = registerFonts(doc, input.fonts);
  const F = {
    sans: hasFonts ? 'Plex' : 'helvetica',
    mono: hasFonts ? 'PlexMono' : 'courier',
    display: hasFonts ? 'Manrope' : 'helvetica',
  };
  const font = (fam: 'sans' | 'mono' | 'display', style: 'normal' | 'bold' | 'italic' = 'normal', size = 10.5, color = C.ink) => {
    doc.setFont(F[fam], fam === 'display' ? 'bold' : style);
    doc.setFontSize(size);
    doc.setTextColor(color);
  };
  const num = (v: number | undefined, d = 1) => fmtNum(v, d, lang);

  // ---------- drawing helpers ----------
  const symbol = (x: number, y: number, s: number, onDark: boolean) => {
    // "Frame + Lume": four brackets and the split dot, on a 100-unit grid
    const k = s / 100;
    doc.setDrawColor(onDark ? '#EEF0EE' : C.ink);
    doc.setLineWidth(7.5 * k);
    doc.setLineCap('round');
    doc.setLineJoin('round');
    const br = (pts: [number, number][]) => doc.lines(pts.slice(1).map((p, i) => [(p[0] - pts[i][0]) * k, (p[1] - pts[i][1]) * k]), x + pts[0][0] * k, y + pts[0][1] * k, [1, 1], 'S');
    br([[8, 30], [8, 8], [30, 8]]);
    br([[70, 8], [92, 8], [92, 30]]);
    br([[92, 70], [92, 92], [70, 92]]);
    br([[30, 92], [8, 92], [8, 70]]);
    // dot halves: approximate each half circle with a polygon
    const half = (cx: number, dir: -1 | 1, color: string) => {
      const pts: [number, number][] = [];
      for (let i = 0; i <= 24; i++) {
        const a = -Math.PI / 2 + (i / 24) * Math.PI;
        pts.push([cx + dir * Math.cos(a) * 17.5, 50 + Math.sin(a) * 17.5]);
      }
      doc.setFillColor(color);
      doc.lines(pts.slice(1).map((p, i) => [(p[0] - pts[i][0]) * k, (p[1] - pts[i][1]) * k]), x + pts[0][0] * k, y + pts[0][1] * k, [1, 1], 'F', true);
    };
    half(48.8, -1, C.lume);
    half(51.2, 1, C.thermal);
    doc.setLineCap('butt');
  };

  const sevShape = (sev: Severity, cx: number, cy: number, r: number) => {
    doc.setFillColor(SEV[sev].fill);
    const poly = (pts: [number, number][]) => doc.lines(pts.slice(1).map((p, i) => [p[0] - pts[i][0], p[1] - pts[i][1]]), pts[0][0], pts[0][1], [1, 1], 'F', true);
    if (sev === 'critical') {
      const pts: [number, number][] = [];
      for (let i = 0; i < 8; i++) {
        const a = Math.PI / 8 + (i * Math.PI) / 4;
        pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
      }
      poly(pts);
    } else if (sev === 'serious') poly([[cx, cy - r], [cx + r * 1.05, cy + r * 0.8], [cx - r * 1.05, cy + r * 0.8]]);
    else if (sev === 'moderate') poly([[cx, cy - r], [cx + r, cy], [cx, cy + r], [cx - r, cy]]);
    else doc.circle(cx, cy, r * 0.92, 'F');
  };

  let pageNo = 0;
  const header = () => {
    pageNo++;
    doc.setFillColor(C.white);
    doc.rect(0, 0, PW, PH, 'F');
    symbol(M, 10, 7, false);
    font('display', 'bold', 10, C.ink);
    doc.text('spanlume', M + 9, 15.2);
    font('mono', 'normal', 7.5, C.muted);
    doc.text(input.fileName, PW - M, 15, { align: 'right' });
    doc.setDrawColor(C.line);
    doc.setLineWidth(0.25);
    doc.line(M, 20, PW - M, 20);
  };
  let y = 0;
  const newPage = () => {
    doc.addPage();
    header();
    y = 30;
  };
  const ensure = (h: number) => {
    if (y + h > PH - 22) newPage();
  };
  const h1 = (s: string) => {
    if (y > 32) y += 5;
    ensure(18);
    font('display', 'bold', 17, C.ink);
    doc.text(s, M, y);
    y += 9;
  };
  const h3 = (s: string) => {
    ensure(10);
    font('sans', 'bold', 11, C.ink);
    doc.text(s, M, y);
    y += 6;
  };
  const para = (s: string, size = 10.5, color = C.ink, width = PW - 2 * M) => {
    if (!s.trim()) return;
    font('sans', 'normal', size, color);
    const lines = doc.splitTextToSize(s, width) as string[];
    for (const l of lines) {
      ensure(5.4);
      doc.text(l, M, y);
      y += size * 0.5;
    }
    y += 2;
  };
  const eyebrow = (s: string, x: number, yy: number, color = C.muted, align: 'left' | 'right' = 'left') => {
    font('sans', 'bold', 7.5, color);
    doc.setCharSpace(0.4);
    doc.text(s.toUpperCase(), x, yy, { align });
    doc.setCharSpace(0);
  };
  const table = (cols: { h: string; w: number; mono?: boolean; align?: 'left' | 'right' }[], rows: string[][], opts: { sevCol?: number; sevs?: Severity[] } = {}) => {
    const rowPad = 1.8;
    const hasHead = cols.some((c) => c.h);
    const drawHead = () => {
      if (!hasHead) {
        doc.setDrawColor(C.line);
        doc.setLineWidth(0.2);
        doc.line(M, y - 3, PW - M, y - 3);
        y += 1;
        return;
      }
      font('sans', 'bold', 6.6, C.muted);
      doc.setCharSpace(0.25);
      const heads = cols.map((c) => doc.splitTextToSize(c.h.toUpperCase(), c.w - 3) as string[]);
      const lines = Math.max(...heads.map((h) => h.length));
      doc.setFillColor(C.sunken);
      doc.rect(M, y - 4, PW - 2 * M, 4 + lines * 3, 'F');
      let x = M + 2;
      cols.forEach((c, i) => {
        heads[i].forEach((l, li) => doc.text(l, c.align === 'right' ? x + c.w - 4 : x, y + 0.2 + li * 3, { align: c.align === 'right' ? 'right' : 'left' }));
        x += c.w;
      });
      doc.setCharSpace(0);
      y += 3 + lines * 3;
    };
    ensure(14);
    drawHead();
    rows.forEach((r, ri) => {
      const cells = r.map((v, i) => {
        font(cols[i].mono ? 'mono' : 'sans', 'normal', 8.6, C.ink);
        return doc.splitTextToSize(v || '—', cols[i].w - 4) as string[];
      });
      const lines = Math.max(...cells.map((c) => c.length));
      const h = lines * 3.9 + rowPad * 2;
      if (y + h > PH - 22) {
        newPage();
        drawHead();
      }
      let x = M + 2;
      cells.forEach((c, i) => {
        font(cols[i].mono ? 'mono' : 'sans', 'normal', 8.6, C.ink);
        let tx = x;
        if (opts.sevCol === i && opts.sevs) {
          sevShape(opts.sevs[ri], x + 1.6, y + rowPad - 0.6, 1.6);
          tx = x + 4.5;
        }
        c.forEach((line, li) => doc.text(line, cols[i].align === 'right' ? x + cols[i].w - 4 : tx, y + rowPad + li * 3.9, { align: cols[i].align === 'right' ? 'right' : 'left' }));
        x += cols[i].w;
      });
      y += h;
      doc.setDrawColor(C.line);
      doc.setLineWidth(0.2);
      doc.line(M, y - 3, PW - M, y - 3);
    });
    y += 4;
  };

  // ---------- cover ----------
  doc.setFillColor(C.night);
  doc.rect(0, 0, PW, PH, 'F');
  symbol(M, 20, 22, true);
  font('display', 'bold', 13, '#EEF0EE');
  doc.text('spanlume', M + 26, 34.5);
  // brackets frame motif around the title block
  doc.setDrawColor(C.lume);
  doc.setLineWidth(1.2);
  doc.lines([[0, -10], [10, 0]], M, 110, [1, 1], 'S');
  doc.lines([[10, 0], [0, 10]], PW - M - 10, 100, [1, 1], 'S');
  eyebrow(`${t.report} · ${svc.code}`, M + 4, 116, '#A2AFB8');
  font('display', 'bold', 30, '#EEF0EE');
  const titleLines = doc.splitTextToSize(svc.name[lang], PW - 2 * M - 8) as string[];
  titleLines.forEach((l, i) => doc.text(l, M + 4, 130 + i * 12));
  let cy = 130 + titleLines.length * 12 + 4;
  font('sans', 'normal', 14, '#A2AFB8');
  (doc.splitTextToSize(`${job.site}${job.size ? ` · ${job.size}` : ''}`, PW - 2 * M - 8) as string[]).forEach((l) => {
    doc.text(l, M + 4, cy);
    cy += 7;
  });
  const coverRows: [string, string][] = [
    [t.client, job.client],
    [t.date, fmtDate(job.date)],
    [t.ref, job.bookingRef || '—'],
    [t.standard, svc.standard],
    [t.version, `v${String(job.version).padStart(2, '0')}`],
  ];
  let ry = 222;
  for (const [k, v] of coverRows) {
    eyebrow(k, M + 4, ry, '#7D8A94');
    font('sans', 'normal', 11, '#EEF0EE');
    doc.text(v, M + 50, ry);
    ry += 8;
  }
  font('mono', 'normal', 8, '#7D8A94');
  doc.text(input.fileName, M + 4, PH - 16);
  doc.text(`${input.operator} · ${input.operatorNo}`, PW - M, PH - 16, { align: 'right' });

  // ---------- summary ----------
  newPage();
  h1(t.summary);
  const counts: Record<Severity, number> = { critical: 0, serious: 0, moderate: 0, minor: 0 };
  for (const f of findings) counts[f.severity]++;
  const tileW = (PW - 2 * M - 9) / 4;
  (['critical', 'serious', 'moderate', 'minor'] as Severity[]).forEach((s, i) => {
    const x = M + i * (tileW + 3);
    doc.setFillColor(C.paper);
    doc.setDrawColor(C.line);
    doc.roundedRect(x, y, tileW, 29, 2.5, 2.5, 'FD');
    sevShape(s, x + 6, y + 7, 2.6);
    font('sans', 'bold', 8.5, C.ink);
    doc.text(SEV_LABEL[lang][s], x + 10.5, y + 8.2);
    font('display', 'bold', 22, C.ink);
    doc.text(String(counts[s]), x + 4, y + 19);
    font('sans', 'normal', 7.2, C.muted);
    doc.text(SEV_ACTION[lang][s], x + 4, y + 25);
  });
  y += 37;
  para(meta.summary || (findings.length ? '' : t.noFindings));
  h3(t.keyFacts);
  const crs = crsFor(job.country, job.lng);
  const conformity = meta.conformity === 'full' ? `${t.conformFull} ${svc.standard}.` : `${t.conformCondition} ${svc.standard}.`;
  table(
    [
      { h: '', w: 52 },
      { h: '', w: PW - 2 * M - 52 },
    ],
    [
      [t.service, `${svc.code} · ${svc.name[lang]}`],
      [t.site, [job.site, job.address].filter(Boolean).join(' · ')],
      [t.capacity, job.size || '—'],
      [t.date, `${fmtDate(job.date)} ${job.time}`],
      [t.standard, svc.standard],
      [t.conformity, conformity],
      [t.crs, crs.name],
    ],
  );

  // ---------- scope, method, conditions ----------
  h1(t.scopeMethod);
  if (meta.scope) {
    h3(t.scope);
    para(meta.scope);
  }
  if (meta.method) {
    h3(t.method);
    para(meta.method);
  }
  if (input.readings.length) {
    h3(t.conditions);
    const thermalT4 = job.service === 'T4';
    const cols = [
      { h: t.time, w: 18, mono: true },
      { h: t.irradiance, w: 26, mono: true, align: 'right' as const },
      { h: t.wind, w: 18, mono: true, align: 'right' as const },
      { h: t.cloud, w: 16, mono: true, align: 'right' as const },
      { h: t.ambient, w: 16, mono: true, align: 'right' as const },
      { h: thermalT4 ? t.insideT : t.humidity, w: 20, mono: true, align: 'right' as const },
      { h: t.emissivity, w: 14, mono: true, align: 'right' as const },
      { h: t.reflected, w: 18, mono: true, align: 'right' as const },
      { h: '', w: PW - 2 * M - 146 },
    ];
    table(
      cols,
      [...input.readings]
        .sort((a, b) => a.at - b.at)
        .map((r) => [fmtTime(r.at), num(r.irradiance, 0), num(r.wind), num(r.cloud, 0), num(r.ambient), thermalT4 ? num(r.insideT) : num(r.humidity, 0), num(r.emissivity, 2), num(r.reflected), r.notes || '']),
    );
  }
  h3(t.equipment);
  para(meta.equipment);
  if (meta.calibration) para(`${t.calibration}: ${meta.calibration}`, 9.5, C.muted);
  para(`${t.pilot}: ${input.rpic} · ${t.thermographer}: ${meta.thermographer}`, 9.5, C.muted);

  // ---------- findings table ----------
  newPage();
  h1(t.findings);
  if (!findings.length) para(t.noFindings);
  else
    table(
      [
        { h: t.id, w: 13, mono: true },
        { h: t.severity, w: 25 },
        { h: t.class, w: 33 },
        { h: t.location, w: 26 },
        { h: t.dT, w: 17, mono: true, align: 'right' },
        { h: t.action, w: PW - 2 * M - 140 },
        { h: t.actBy, w: 26, mono: true },
      ],
      findings.map((f) => [f.code, SEV_LABEL[lang][f.severity], f.cls, f.location, f.dT != null ? `${num(f.dT)} K` : '—', f.action, fmtDate(f.actBy)]),
      { sevCol: 1, sevs: findings.map((f) => f.severity) },
    );

  // ---------- overview map ----------
  const pts = projected(job, findings);
  if (pts.length) {
    ensure(110);
    h3(t.map);
    const box = { x: M, y, w: PW - 2 * M, h: 100 };
    doc.setFillColor(C.paper);
    doc.setDrawColor(C.line);
    doc.rect(box.x, box.y, box.w, box.h, 'FD');
    const xs = pts.map((p) => p.x);
    const ys = pts.map((p) => p.y);
    let minX = Math.min(...xs);
    let maxX = Math.max(...xs);
    let minY = Math.min(...ys);
    let maxY = Math.max(...ys);
    const span = Math.max(maxX - minX, maxY - minY, 20) * 1.15;
    const cx = (minX + maxX) / 2;
    const cyy = (minY + maxY) / 2;
    const scale = Math.min((box.w - 16) / span, (box.h - 16) / span);
    minX = cx - (box.w / 2) / scale;
    maxY = cyy + (box.h / 2) / scale;
    // grid every "nice" step
    const raw = span / 5;
    const pow = 10 ** Math.floor(Math.log10(raw));
    const step = [1, 2, 5, 10].map((m) => m * pow).find((s) => s >= raw) || raw;
    doc.setDrawColor('#E4DED4');
    doc.setLineWidth(0.15);
    for (let gx = Math.ceil(minX / step) * step; (gx - minX) * scale < box.w; gx += step) doc.line(box.x + (gx - minX) * scale, box.y, box.x + (gx - minX) * scale, box.y + box.h);
    for (let gy = Math.floor(maxY / step) * step; (maxY - gy) * scale < box.h; gy -= step) doc.line(box.x, box.y + (maxY - gy) * scale, box.x + box.w, box.y + (maxY - gy) * scale);
    for (const p of pts) {
      const px = box.x + (p.x - minX) * scale;
      const py = box.y + (maxY - p.y) * scale;
      doc.setFillColor(C.white);
      doc.circle(px, py, 2.6, 'F');
      sevShape(p.f.severity, px, py, 2);
      font('mono', 'bold', 7, C.ink);
      doc.text(p.f.code, px + 3, py - 2);
    }
    // north arrow
    doc.setFillColor(C.ink);
    doc.lines([[2.2, 6], [-2.2, -1.6], [-2.2, 1.6]], box.x + box.w - 8, box.y + 5, [1, 1], 'F', true);
    font('sans', 'bold', 7, C.ink);
    doc.text('N', box.x + box.w - 8, box.y + 15, { align: 'center' });
    font('mono', 'normal', 7, C.muted);
    doc.text(`${t.scaleNote} ${step} m · ${crs.name}`, box.x + 3, box.y + box.h - 3);
    y += box.h + 8;
  }

  // ---------- finding sheets ----------
  for (const f of findings) {
    if (y > 40) newPage();
    else ensure(120);
    eyebrow(`${t.findingSheet} ${f.code}`, M, y);
    const pillW = 30;
    doc.setFillColor(SEV[f.severity].fill);
    doc.roundedRect(PW - M - pillW, y - 4, pillW, 6, 1, 1, 'F');
    font('sans', 'bold', 7.5, SEV[f.severity].text);
    doc.text(SEV_LABEL[lang][f.severity].toUpperCase(), PW - M - pillW / 2, y - 0.1, { align: 'center' });
    y += 6;
    font('display', 'bold', 14, C.ink);
    doc.text(`${f.cls || '—'}`, M, y);
    y += 6;
    font('sans', 'normal', 9.5, C.muted);
    doc.text(f.location || '', M, y);
    y += 5;
    const imgW = (PW - 2 * M - 4) / 2;
    const imgH = imgW * 0.8;
    const draw = (id: string | undefined, x: number, label: string) => {
      doc.setFillColor(C.sunken);
      doc.rect(x, y, imgW, imgH, 'F');
      const src = id ? input.images[id] : '';
      if (src) {
        try {
          const p = doc.getImageProperties(src);
          const r = Math.min(imgW / p.width, imgH / p.height);
          doc.addImage(src, 'JPEG', x + (imgW - p.width * r) / 2, y + (imgH - p.height * r) / 2, p.width * r, p.height * r);
        } catch {
          /* unreadable image: keep the grey frame */
        }
      }
      eyebrow(label, x, y + imgH + 4);
    };
    draw(f.thumbId, M, `${t.thermal}${f.thermalImage ? ` · ${f.thermalImage}` : ''}`);
    draw(f.visualThumbId, M + imgW + 4, `${t.visual}${f.visualImage ? ` · ${f.visualImage}` : ''}`);
    y += imgH + 9;
    table(
      [
        { h: '', w: 46 },
        { h: '', w: PW - 2 * M - 46 },
      ],
      [
        [t.tMax, f.tMax != null ? `${num(f.tMax)} °C` : '—'],
        [t.tRef, f.tRef != null ? `${num(f.tRef)} °C` : '—'],
        [t.dT, f.dT != null ? `${num(f.dT)} K` : '—'],
        [t.loss, f.loss || '—'],
        [t.coords, f.lat != null && f.lng != null ? `${f.lat.toFixed(6)}, ${f.lng.toFixed(6)} (WGS84)` : '—'],
        [t.action, f.action || '—'],
        [t.actBy, `${fmtDate(f.actBy)} · ${SEV_ACTION[lang][f.severity]}`],
      ].concat(f.notes ? [['', f.notes]] : []),
    );
  }

  // ---------- appendix ----------
  newPage();
  h1(t.appendix);
  h3(t.severityScale);
  table(
    [
      { h: t.severity, w: 40 },
      { h: '', w: PW - 2 * M - 40 },
    ],
    (['critical', 'serious', 'moderate', 'minor'] as Severity[]).map((s) => [SEV_LABEL[lang][s], SEV_ACTION[lang][s]]),
    { sevCol: 0, sevs: ['critical', 'serious', 'moderate', 'minor'] },
  );
  h3(t.deliverables);
  table([{ h: t.file, w: PW - 2 * M }], input.deliverables.map((d) => [d]));
  if (meta.orthoUrl) {
    h3(t.large);
    para(`${meta.orthoUrl}${meta.orthoNote ? ` — ${meta.orthoNote}` : ''}`, 9.5);
  }
  if (input.flights.length) {
    h3(t.flights);
    table(
      [
        { h: '#', w: 10, mono: true },
        { h: t.time, w: 30, mono: true },
        { h: t.battery, w: 24, mono: true },
        { h: '%', w: 24, mono: true },
        { h: '', w: PW - 2 * M - 88 },
      ],
      input.flights.map((f) => [`F${f.n}`, `${fmtTime(f.takeoff)}–${fmtTime(f.landing)}`, f.battery, f.startPct != null ? `${f.startPct}→${f.endPct ?? '—'}` : '—', f.mission]),
    );
  }
  if (input.rawFiles.length) {
    h3(t.rawIndex);
    para(input.rawFiles.join(' · '), 8, C.muted);
  }
  y += 4;
  para(`${t.prepared}: ${meta.thermographer} · ${input.operator} · ${input.operatorNo}`, 9.5, C.muted);

  // page numbers (inner pages)
  const total = doc.getNumberOfPages();
  for (let i = 2; i <= total; i++) {
    doc.setPage(i);
    font('mono', 'normal', 7.5, C.faint);
    doc.text(`${t.page} ${i - 1} ${t.of} ${total - 1}`, PW - M, PH - 10, { align: 'right' });
    doc.text(`${input.operator} · ${fmtDate(job.date)}`, M, PH - 10);
  }
  void pageNo;
  return new Uint8Array(doc.output('arraybuffer'));
}
