// A4 flight-set report: overview, aircraft performance, totals, itinerary table and one card
// per flight. Same layout as the desktop app's export. Units: kg, m, nm, kt/Mach, ft.
import { jsPDF } from 'jspdf';
import { AIRCRAFT_BY_NAME, continentName } from './engine/aircraft.ts';
import type { Airport } from './engine/airports.ts';
import { HAULS, type Flight } from './engine/generate.ts';
import * as U from './engine/units.ts';
import { codes, cruiseText, place, runwayText } from './text.ts';

const C = {
  ink: '#14181f', ink2: '#3a414c', muted: '#6b7380', faint: '#9aa1ab', rule: '#dde1e6', panel: '#f4f6f9', zebra: '#f8f9fb',
  accent: '#1a6fb0', accentBg: '#e9f1f9', dep: '#0a7a4a', arr: '#1a6fb0', ok: '#2e8b57', amber: '#d28a00', warn: '#b03a2e',
};

/** The PDF base fonts only cover Latin-1, so other letters become their nearest plain letter. */
const TRANSLIT: Record<string, string> = {
  ı: 'i', İ: 'I', ł: 'l', Ł: 'L', đ: 'd', Đ: 'D', ħ: 'h', Ħ: 'H', ŀ: 'l', Ŀ: 'L', ʻ: "'", ʼ: "'", ʿ: "'", ʾ: "'",
  '‐': '-', '‑': '-', '–': '-', '—': '-', '−': '-', '‘': "'", '’': "'", '“': '"', '”': '"', '…': '...', '•': '·', '→': '->', '≈': '~', Ə: 'E', ə: 'e', œ: 'oe', Œ: 'OE',
};
function clean(s: string): string {
  let out = '';
  for (const ch of String(s)) {
    const t = TRANSLIT[ch];
    if (t !== undefined) {
      out += t;
      continue;
    }
    const code = ch.codePointAt(0)!;
    if ((code >= 0x20 && code <= 0x7e) || (code >= 0xa0 && code <= 0xff)) {
      out += ch;
      continue;
    }
    const base = ch.normalize('NFKD').replace(/[̀-ͯ]/g, '');
    out += [...base].every((c) => c.codePointAt(0)! <= 0xff) && base ? base : '?';
  }
  return out;
}

const fuelColour = (pct: number) => (pct < 80 ? C.ok : pct <= 100 ? C.amber : C.warn);

export function buildPdf(flights: Flight[], filters: string, version: string): Blob {
  const n = flights.length;
  const acNames = [...new Set(flights.map((f) => f.aircraft))];
  const aircraft = acNames.length === 1 ? acNames[0] : 'Mixed aircraft';
  const title = `${n} flight${n === 1 ? '' : 's'} · ${aircraft}`;
  const doc = new jsPDF({ unit: 'pt', format: 'a4', compress: true });
  doc.setProperties({ title: clean(title), author: 'Flight Generator', creator: `Flight Generator ${version}` });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = 40;
  const CW = W - 2 * M;
  const BOTTOM = H - 56;
  let y = 0;

  const font = (f: 'R' | 'B' | 'M' | 'MB', size: number, colour: string) => {
    doc.setFont(f === 'M' || f === 'MB' ? 'courier' : 'helvetica', f === 'B' || f === 'MB' ? 'bold' : 'normal');
    doc.setFontSize(size);
    doc.setTextColor(colour);
  };
  const width = (s: string, f: 'R' | 'B' | 'M' | 'MB', size: number, sp = 0) => {
    font(f, size, C.ink);
    return doc.getTextWidth(clean(s)) + sp * Math.max(clean(s).length - 1, 0);
  };
  const text = (x: number, yy: number, s: string, f: 'R' | 'B' | 'M' | 'MB', size: number, colour: string, align: 'left' | 'right' = 'left', sp = 0) => {
    font(f, size, colour);
    const str = clean(s);
    const xx = align === 'right' ? x - width(str, f, size, sp) : x;
    font(f, size, colour);
    doc.text(str, xx, yy, sp ? { charSpace: sp } : undefined);
  };
  const label = (x: number, yy: number, s: string, colour = C.faint, size = 7.2) => text(x, yy, s.toUpperCase(), 'B', size, colour, 'left', 0.9);
  const rect = (x: number, yy: number, w: number, h: number, fill?: string, stroke?: string, r = 0, lw = 0.6) => {
    if (fill) doc.setFillColor(fill);
    if (stroke) {
      doc.setDrawColor(stroke);
      doc.setLineWidth(lw);
    }
    const style = fill && stroke ? 'FD' : fill ? 'F' : 'S';
    if (r) doc.roundedRect(x, yy, w, h, r, r, style);
    else doc.rect(x, yy, w, h, style);
  };
  const line = (x1: number, y1: number, x2: number, y2: number, colour: string, lw = 0.6, dash?: number[]) => {
    doc.setDrawColor(colour);
    doc.setLineWidth(lw);
    doc.setLineDashPattern(dash || [], 0);
    doc.line(x1, y1, x2, y2);
    doc.setLineDashPattern([], 0);
  };
  const wrap = (s: string, f: 'R' | 'B' | 'M' | 'MB', size: number, maxW: number, maxLines?: number): string[] => {
    font(f, size, C.ink);
    let lines = doc.splitTextToSize(clean(s || '—'), maxW) as string[];
    if (maxLines && lines.length > maxLines) {
      lines = lines.slice(0, maxLines);
      let last = lines[maxLines - 1];
      while (last && doc.getTextWidth(last + '...') > maxW) last = last.slice(0, -1);
      lines[maxLines - 1] = last.trimEnd() + '...';
    }
    return lines;
  };
  const newPage = (first = false) => {
    if (!first) doc.addPage();
    rect(0, 0, W, 5, C.accent);
    y = 44;
  };
  const ensure = (h: number) => {
    if (y + h > BOTTOM) newPage();
  };

  // ── header ──
  newPage(true);
  const now = new Date();
  label(M, y + 8, 'Flight set', C.accent, 8.5);
  text(W - M, y + 8, `Generated ${now.toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}`, 'R', 8.5, C.muted, 'right');
  y += 38;
  for (const l of wrap(title, 'B', 24, CW, 2)) {
    text(M, y, l, 'B', 24, C.ink);
    y += 28;
  }
  if (filters) {
    for (const l of wrap(filters, 'R', 9, CW, 2)) {
      text(M, y, l, 'R', 9, C.muted);
      y += 12.5;
    }
  }
  y += 10;

  const panel = (items: [string, string][], heading: string) => {
    const h = 54;
    rect(M, y, CW, h, C.panel, undefined, 6);
    label(M + 14, y + 16, heading, C.accent);
    const colW = (CW - 28) / items.length;
    items.forEach(([k, v], i) => {
      const x = M + 14 + i * colW;
      label(x, y + 31, k);
      let size = 11;
      while (size > 7 && width(v, 'B', size) > colW - 8) size -= 0.5;
      text(x, y + 45, v, 'B', size, C.ink);
    });
    y += h + 8;
  };

  if (acNames.length === 1) {
    const ac = AIRCRAFT_BY_NAME[aircraft];
    panel(
      [
        ['Max range', U.nm(ac.rangeNm)],
        ['Cruise speed', U.speed(ac.cruiseKt)],
        ['Min runway', `${U.m(ac.minRunwayFt)} ${ac.paved ? 'paved' : 'any surface'}`],
        ['Fuel capacity', U.kg(ac.fuelCapLb)],
        ['Avg fuel burn', U.kgh(ac.fuelPph)],
      ],
      'Aircraft performance',
    );
  }
  const totNm = flights.reduce((s, f) => s + f.distanceNm, 0);
  const totMin = flights.reduce((s, f) => s + f.eteMin, 0);
  const totFuel = flights.reduce((s, f) => s + f.fuelLb, 0);
  const longest = Math.max(...flights.map((f) => f.distanceNm));
  panel(
    [
      ['Flights', String(n)],
      ['Total distance', U.nm(totNm)],
      ['Total flight time', U.hmMin(totMin)],
      ['Total est. fuel', U.kg(totFuel)],
      ['Longest leg', U.nm(longest)],
    ],
    'Totals',
  );
  y += 8;

  // ── itinerary ──
  if (n > 1) {
    const cols: [string, number, 'left' | 'right'][] = [
      ['#', 24, 'left'], ['From', 150, 'left'], ['To', 150, 'left'], ['Length', 52, 'left'], ['Distance', 60, 'right'], ['ETE', 46, 'right'], ['Fuel', CW - 482, 'right'],
    ];
    const rowH = 30;
    ensure(28 + rowH * Math.min(n, 3));
    text(M, y + 10, 'Itinerary', 'B', 13, C.ink);
    y += 22;
    const header = () => {
      let x = M;
      for (const [name, w, al] of cols) {
        if (al === 'right') text(x + w - 8, y + 12, name.toUpperCase(), 'B', 7.2, C.faint, 'right', 0.9);
        else label(x + 8, y + 12, name);
        x += w;
      }
      line(M, y + 18, M + CW, y + 18, C.rule, 0.8);
      y += 20;
    };
    header();
    flights.forEach((f, i) => {
      if (y + rowH > BOTTOM) {
        newPage();
        header();
      }
      if (i % 2 === 1) rect(M, y, CW, rowH, C.zebra);
      let x = M;
      const cells: [string, string | null][] = [
        [String(i + 1), null],
        [codes(f.dep), place(f.dep)],
        [codes(f.arr), place(f.arr)],
        [HAULS[f.haul].short, null],
        [U.nm(f.distanceNm), null],
        [U.hmMin(f.eteMin), null],
        [`${Math.round(f.fuelPct)}%`, null],
      ];
      cols.forEach(([name, w, al], k) => {
        const [main, sub] = cells[k];
        if (name === '#') text(x + 8, y + 18.5, main, 'B', 9, C.faint);
        else if (sub !== null) {
          text(x + 8, y + 13, main, 'MB', 10, C.ink);
          text(x + 8, y + 24, wrap(sub, 'R', 7.8, w - 14, 1)[0], 'R', 7.8, C.muted);
        } else if (al === 'left') text(x + 8, y + 18.5, main, 'B', 8.6, C.ink2);
        else text(x + w - 8, y + 18.5, main, 'B', 9.5, name === 'Fuel' ? fuelColour(f.fuelPct) : C.ink, 'right');
        x += w;
      });
      y += rowH;
    });
    line(M, y, M + CW, y, C.rule, 0.8);
    y += 24;
  }

  // ── cards ──
  const colGap = 44;
  const colW = (CW - 28 - colGap) / 2;
  const colHeight = (a: Airport) => 56 + wrap(a.name, 'B', 10.5, colW, 3).length * 13.5 + 3 + 3 * 11.5 + 4;
  const airportCol = (x: number, yy: number, a: Airport, heading: string, colour: string) => {
    label(x, yy + 10, heading, colour, 7.8);
    text(x, yy + 38, a.icao, 'MB', 26, C.ink);
    if (a.iata) text(x + width(a.icao, 'MB', 26) + 10, yy + 38, '/ ' + a.iata, 'MB', 13, C.muted);
    yy += 56;
    for (const l of wrap(a.name, 'B', 10.5, colW, 3)) {
      text(x, yy, l, 'B', 10.5, C.ink2);
      yy += 13.5;
    }
    yy += 3;
    for (const t of [`${place(a)}  ·  ${continentName(a.continent)}`, `Runway ${runwayText(a)}`, `${a.lat.toFixed(4)}, ${a.lon.toFixed(4)}`]) {
      for (const l of wrap(t, 'R', 8.6, colW, 2)) {
        text(x, yy, l, 'R', 8.6, C.muted);
        yy += 11.5;
      }
    }
    return yy;
  };

  flights.forEach((f, i) => {
    const h = 30 + 14 + Math.max(colHeight(f.dep), colHeight(f.arr)) + 8 + 46 + 34 + 30 + 14 * f.warnings.length;
    ensure(h);
    const top = y;
    rect(M, top, CW, h, undefined, C.rule, 7, 0.9);
    rect(M + 0.45, top + 0.45, CW - 0.9, 28, C.accentBg, undefined, 6.5);
    rect(M + 0.45, top + 18, CW - 0.9, 10.5, C.accentBg);
    label(M + 14, top + 18, `Flight ${i + 1} of ${n}  ·  ${HAULS[f.haul].label}`, C.accent, 8);
    text(M + CW - 14, top + 18, `${f.aircraft}   ·   ${f.flightNo}`, 'B', 8.5, C.ink2, 'right');

    const cy = top + 44;
    const xDep = M + 14;
    const xArr = M + 14 + colW + colGap;
    const endDep = airportCol(xDep, cy, f.dep, 'Departure', C.dep);
    const endArr = airportCol(xArr, cy, f.arr, 'Arrival', C.arr);
    const ax1 = xDep + colW + 10;
    const ax2 = xArr - 12;
    const ay = cy + 30;
    line(ax1, ay, ax2 - 4, ay, C.faint, 1.1);
    doc.setFillColor(C.faint);
    doc.triangle(ax2, ay, ax2 - 7, ay - 3.6, ax2 - 7, ay + 3.6, 'F');

    let sy = Math.max(endDep, endArr) + 8;
    line(M + 14, sy, M + CW - 14, sy, C.rule, 0.7);
    sy += 6;
    const stats: [string, string, number][] = [
      ['Distance', U.nm(f.distanceNm), 0.9],
      ['Cruise ETE', U.hmMin(f.eteMin), 0.85],
      ['Cruise', cruiseText(f), 1.75],
      ['Range used', `${Math.round(f.rangePct)}%`, 0.75],
      ['Est. fuel', U.kg(f.fuelLb), 1.0],
    ];
    const unit = (CW - 28) / stats.reduce((s, x) => s + x[2], 0);
    let sx = M + 14;
    for (const [lab, val, wgt] of stats) {
      const sw = wgt * unit;
      label(sx, sy + 12, lab);
      let size = 12.5;
      while (size > 7.5 && width(val, 'MB', size) > sw - 12) size -= 0.5;
      text(sx, sy + 29, val, 'MB', size, C.ink);
      sx += sw;
    }
    sy += 46;

    const pct = f.fuelPct;
    const barW = CW - 28 - 130;
    label(M + 14, sy + 8, 'Fuel vs capacity');
    rect(M + 14, sy + 14, barW, 7, C.panel, undefined, 3.5);
    rect(M + 14, sy + 14, Math.max(7, (Math.min(pct, 100) / 100) * barW), 7, fuelColour(pct), undefined, 3.5);
    text(M + CW - 14, sy + 21, `${Math.round(pct)}% of ${U.kg(f.fuelCapLb)}`, 'B', 8.6, fuelColour(pct), 'right');
    sy += 34;

    for (const w of f.warnings) {
      text(M + 14, sy + 4, '!  ' + w, 'B', 8.4, C.warn);
      sy += 14;
    }

    const log = ['Off blocks', 'Takeoff', 'Landing', 'On blocks'];
    const lw = (CW - 28) / log.length;
    log.forEach((item, k) => {
      const lx = M + 14 + k * lw;
      label(lx, sy + 12, item);
      const lab = width(item.toUpperCase(), 'B', 7.2, 0.9) + 6;
      line(lx + lab, sy + 13, lx + lw - 12, sy + 13, C.rule, 0.8, [1.5, 2]);
    });
    y = top + h + 14;
  });

  // ── footers ──
  const total = doc.getNumberOfPages();
  for (let p = 1; p <= total; p++) {
    doc.setPage(p);
    line(M, H - 38, W - M, H - 38, C.rule, 0.6);
    text(M, H - 24, `Flight Generator ${version}  ·  ICAO codes cross-checked (OurAirports x mwgg/Airports)  ·  ETE = distance / cruise speed`, 'R', 7.2, C.faint);
    text(W - M, H - 24, `Page ${p} of ${total}`, 'B', 7.2, C.muted, 'right');
  }
  return doc.output('blob');
}
