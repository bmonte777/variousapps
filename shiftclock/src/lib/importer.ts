// Roster import: turns a grid of cells (from Excel, CSV or a paste) into roster days.
// Two layouts:
//   list — one row per day: date + shift code (+ maybe start / end times)
//   grid — a month sheet: days across the columns, people down the rows; you pick your row.
// A grid row can hold codes (M, T, N, F) or start hours (8, 16, 0); an end-hours row and a
// notes row underneath are picked up automatically, as in Bruno's roster.

import type { RosterDay, ShiftType } from './models.ts';
import { daysInMonth, hm, MONTHS, parseDateText, toHm } from './time.ts';

export type Grid = string[][];
export interface Sheet {
  name: string;
  grid: Grid;
}

export const NOTE = '#note';
export const IGNORE = '';

export interface ImportMapping {
  layout: 'list' | 'grid';
  sheet?: string;
  // list layout
  dateCol?: number;
  codeCol?: number | null;
  startCol?: number | null;
  endCol?: number | null;
  firstRow?: number;
  dateOrder?: 'dmy' | 'mdy';
  // grid layout
  rowLabel?: string;
  labelCol?: number;
  firstDayCol?: number;
  dayHeaderRow?: number | null;
  valueMode?: 'codes' | 'times';
  endRowOffset?: number | null;
  noteRowOffset?: number | null;
  // both: roster token → shift type id, NOTE (keep as a note) or IGNORE
  codeMap: Record<string, string>;
  savedAt?: number;
}

export interface CandidateRow {
  index: number;
  label: string;
  preview: string[];
}

export interface Detection {
  layout: 'list' | 'grid';
  mapping: ImportMapping;
  rows: CandidateRow[];
  month: { year: number; month: number } | null;
  notes: string[];
}

export interface ParsedDay {
  date: string;
  typeId: string | null;
  start?: string;
  end?: string;
  note?: string;
  raw: string;
}

export interface ParseResult {
  days: ParsedDay[];
  unknown: string[]; // tokens with no mapping yet
  warnings: string[];
}

// ---------------- reading text ----------------

export function cleanCell(v: unknown): string {
  if (v == null) return '';
  return String(v).replace(/[   ﻿]/g, ' ').replace(/\s+/g, ' ').trim();
}

/** UTF-8 if it decodes cleanly, else Windows-1252 (what Excel uses for CSV on Windows). */
export function decodeText(bytes: Uint8Array): string {
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) bytes = bytes.subarray(3);
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes.subarray(2));
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

/** CSV / TSV / semicolon text → grid. Works for files and for cells pasted from Excel or Google Sheets. */
export function parseDelimited(text: string): Grid {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const sample = lines.slice(0, 20).filter((l) => l.trim());
  const cands = ['\t', ';', ',', '|'];
  let delim = '\t';
  let bestScore = -1;
  for (const c of cands) {
    const counts = sample.map((l) => l.split(c).length - 1);
    const min = counts.length ? Math.min(...counts) : 0;
    const avg = counts.reduce((a, b) => a + b, 0) / (counts.length || 1);
    const score = min > 0 ? avg + min * 2 : avg * 0.1;
    if (score > bestScore) {
      bestScore = score;
      delim = c;
    }
  }
  const out: Grid = [];
  let row: string[] = [];
  let cell = '';
  let q = false;
  const s = text.replace(/\r\n?/g, '\n');
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (q) {
      if (ch === '"') {
        if (s[i + 1] === '"') {
          cell += '"';
          i++;
        } else q = false;
      } else cell += ch;
    } else if (ch === '"' && cell === '') q = true;
    else if (ch === delim) {
      row.push(cleanCell(cell));
      cell = '';
    } else if (ch === '\n') {
      row.push(cleanCell(cell));
      out.push(row);
      row = [];
      cell = '';
    } else cell += ch;
  }
  if (cell !== '' || row.length) {
    row.push(cleanCell(cell));
    out.push(row);
  }
  return trimGrid(out);
}

export function trimGrid(g: Grid): Grid {
  const rows = g.map((r) => {
    const x = r.map(cleanCell);
    while (x.length && x[x.length - 1] === '') x.pop();
    return x;
  });
  while (rows.length && rows[rows.length - 1].length === 0) rows.pop();
  return rows;
}

// ---------------- tokens ----------------

const cell = (g: Grid, r: number, c: number) => (g[r] && g[r][c]) || '';

/** '8', '08', '8:30', '08h30', '24', '8.5'? → minutes; null if not a time. */
export function timeToken(v: string): number | null {
  const t = v.trim();
  let m = /^(\d{1,2})(?:[:h](\d{2}))?h?$/i.exec(t);
  if (m) {
    const h = +m[1];
    const mi = +(m[2] || 0);
    if (h > 24 || mi > 59 || (h === 24 && mi)) return null;
    return h * 60 + mi;
  }
  m = /^(\d{1,2}):(\d{2}):\d{2}$/.exec(t);
  if (m) return +m[1] * 60 + +m[2];
  return null;
}

export function splitTokens(v: string): string[] {
  return v
    .split(/[/,;+&]+/)
    .map((x) => x.trim())
    .filter(Boolean);
}

const norm = (t: string) => t.trim().toUpperCase();

/** Best guess for what a roster token means. */
export function suggestCode(token: string, types: ShiftType[], inNotes = false): string {
  const t = norm(token);
  const live = types.filter((x) => !x.deleted);
  const byCode = live.find((x) => norm(x.code) === t);
  if (byCode && !inNotes) return byCode.id;
  const off = live.find((x) => x.kind === 'off' && !/holiday|f[ée]rias|vacation/i.test(x.name));
  const hol = live.find((x) => x.kind === 'off' && /holiday|f[ée]rias|vacation/i.test(x.name)) || off;
  const standby = live.find((x) => x.kind === 'standby');
  const byWord = (re: RegExp) => live.find((x) => x.kind === 'work' && re.test(x.name));
  if (/^(D|DS|DC|DF|F|FOLGA|OFF|R|REST|L|LIVRE|DESC|DESCANSO|FOL)$/.test(t)) return inNotes ? NOTE : off?.id || IGNORE;
  if (/^(FE|FER|F[ÉE]RIAS|V|VAC|VACATION|HOL|HOLIDAY|AL|AN|FERIADO)$/.test(t)) return hol?.id || IGNORE;
  if (/^(P|PREV|PREVEN[ÇC][ÃA]O|OC|ONCALL|ON-CALL|SB|STANDBY|PIQUETE)$/.test(t)) return standby?.id || NOTE;
  if (inNotes) return byCode && byCode.kind !== 'off' ? byCode.id : NOTE;
  if (/^(NOITE|NIGHT|NT)$/.test(t)) return byWord(/night|noite/i)?.id || IGNORE;
  if (/^(MANH[ÃA]|MORNING|EARLY|E)$/.test(t)) return byWord(/morning|manh|early/i)?.id || IGNORE;
  if (/^(TARDE|AFTERNOON|LATE|A)$/.test(t)) return byWord(/afternoon|tarde|late/i)?.id || IGNORE;
  return IGNORE;
}

/** Pick the work type whose middle is closest to this shift's middle. */
export function typeForTimes(startMin: number, endMin: number | null, types: ShiftType[]): ShiftType | null {
  const work = types.filter((t) => !t.deleted && t.kind === 'work');
  if (!work.length) return null;
  let e = endMin == null ? startMin + 480 : endMin;
  if (e <= startMin) e += 1440;
  const mid = ((startMin + e) / 2) % 1440;
  let best: ShiftType | null = null;
  let bestD = Infinity;
  for (const t of work) {
    const s = hm(t.start);
    let te = hm(t.end);
    if (te <= s) te += 1440;
    const tm = ((s + te) / 2) % 1440;
    const d = Math.min(Math.abs(tm - mid), 1440 - Math.abs(tm - mid));
    if (d < bestD) {
      bestD = d;
      best = t;
    }
  }
  return best;
}

// ---------------- detection ----------------

const MONTH_WORDS: [RegExp, number][] = [
  [/\b(jan(uary)?|janeiro|enero)\b/i, 1],
  [/\b(feb(ruary)?|fev(ereiro)?|febrero)\b/i, 2],
  [/\b(mar(ch)?|mar[çc]o|marzo)\b/i, 3],
  [/\b(apr(il)?|abr(il)?)\b/i, 4],
  [/\b(may|mai(o)?|mayo)\b/i, 5],
  [/\b(jun(e)?|junho|junio)\b/i, 6],
  [/\b(jul(y)?|julho|julio)\b/i, 7],
  [/\b(aug(ust)?|ago(sto)?)\b/i, 8],
  [/\b(sep(t(ember)?)?|set(embro)?|septiembre)\b/i, 9],
  [/\b(oct(ober)?|out(ubro)?|octubre)\b/i, 10],
  [/\b(nov(ember)?|novembro|noviembre)\b/i, 11],
  [/\b(dec(ember)?|dez(embro)?|dic(iembre)?)\b/i, 12],
];

/** Month (and year if present) from a file name or header text. */
export function detectMonth(text: string, now = new Date()): { year: number; month: number } | null {
  const s = text.replace(/[_\-.]+/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2');
  let month = 0;
  for (const [re, n] of MONTH_WORDS) if (re.test(s)) {
    month = n;
    break;
  }
  if (!month) {
    // glued names like "brunoroster_november": look anywhere
    const low = text.toLowerCase();
    const names = MONTHS.map((x) => x.toLowerCase());
    const pt = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
    for (let i = 0; i < 12; i++) if (low.includes(names[i]) || low.includes(pt[i])) {
      month = i + 1;
      break;
    }
  }
  if (!month) return null;
  const ym = /\b(20\d{2})\b/.exec(s);
  let year = ym ? +ym[1] : now.getFullYear();
  if (!ym && month < now.getMonth() + 1 - 2) year += 1;
  return { year, month };
}

export function defaultMonth(now = new Date()): { year: number; month: number } {
  const d = now.getDate() >= 15 ? new Date(now.getFullYear(), now.getMonth() + 1, 1) : now;
  return { year: d.getFullYear(), month: d.getMonth() + 1 };
}

function findDayHeader(g: Grid): { row: number; firstCol: number; cols: number[] } | null {
  for (let r = 0; r < Math.min(g.length, 15); r++) {
    const row = g[r];
    for (let c = 0; c < row.length; c++) {
      if (row[c] !== '1' && row[c] !== '01') continue;
      const cols = [c];
      let k = 2;
      for (let x = c + 1; x < row.length && k <= 31; x++) {
        const v = row[x].replace(/^0/, '');
        if (v === String(k)) {
          cols.push(x);
          k++;
        } else if (v !== '') break;
      }
      if (cols.length >= 28) return { row: r, firstCol: c, cols };
    }
  }
  return null;
}

function rowLabel(g: Grid, r: number, labelCol: number): string {
  return cell(g, r, labelCol);
}

export function detect(g: Grid, fileName = '', types: ShiftType[] = [], now = new Date()): Detection {
  const notes: string[] = [];
  const width = Math.max(0, ...g.map((r) => r.length));
  const headerText = g.slice(0, 4).flat().join(' ');
  const month = detectMonth(`${fileName} ${headerText}`, now);

  // list layout: a column full of dates
  let dateCol = -1;
  let dateHits = 0;
  for (let c = 0; c < width; c++) {
    let hits = 0;
    for (let r = 0; r < g.length; r++) if (parseDateText(cell(g, r, c), 'dmy')) hits++;
    if (hits > dateHits) {
      dateHits = hits;
      dateCol = c;
    }
  }
  if (dateHits >= 3 && dateHits >= g.filter((r) => r.some(Boolean)).length * 0.4) {
    let firstRow = 0;
    while (firstRow < g.length && !parseDateText(cell(g, firstRow, dateCol), 'dmy')) firstRow++;
    const dataRows = g.slice(firstRow);
    // mdy if any first field > 12 in second position
    let mdy = false;
    for (const r of dataRows) {
      const m = /^(\d{1,2})[/.-](\d{1,2})[/.-]/.exec(r[dateCol] || '');
      if (m && +m[2] > 12) mdy = true;
      if (m && +m[1] > 12) {
        mdy = false;
        break;
      }
    }
    let codeCol: number | null = null;
    let codeScore = 0;
    const timeCols: number[] = [];
    for (let c = 0; c < width; c++) {
      if (c === dateCol) continue;
      let codes = 0;
      let times = 0;
      const distinct = new Set<string>();
      for (const r of dataRows) {
        const v = r[c] || '';
        if (!v) continue;
        if (/^\d{1,2}[:h]\d{2}/.test(v)) times++;
        else if (/^[A-Za-zÀ-ÿ][A-Za-zÀ-ÿ0-9/ -]{0,11}$/.test(v) && !/^(mon|tue|wed|thu|fri|sat|sun|seg|ter|qua|qui|sex|s[áa]b|dom)/i.test(v)) {
          codes++;
          distinct.add(v.toUpperCase());
        }
      }
      const score = codes ? codes + Math.min(distinct.size, 8) * 2 : 0;
      if (score > codeScore) {
        codeScore = score;
        codeCol = c;
      }
      if (times >= dataRows.length * 0.3) timeCols.push(c);
    }
    const mapping: ImportMapping = {
      layout: 'list',
      dateCol,
      codeCol,
      startCol: timeCols[0] ?? null,
      endCol: timeCols[1] ?? null,
      firstRow,
      dateOrder: mdy ? 'mdy' : 'dmy',
      codeMap: {},
    };
    seedCodes(g, mapping, types);
    return { layout: 'list', mapping, rows: [], month, notes };
  }

  // grid layout
  const header = findDayHeader(g);
  const labelCol = 0;
  const firstDayCol = header ? header.firstCol : labelCol + 1;
  const rows: CandidateRow[] = [];
  for (let r = 0; r < g.length; r++) {
    if (header && r === header.row) continue;
    const label = rowLabel(g, r, labelCol);
    const filled = g[r].slice(firstDayCol).filter(Boolean).length;
    if (!label || filled < 5) continue;
    rows.push({ index: r, label, preview: g[r].slice(firstDayCol, firstDayCol + 10) });
  }
  if (!header) notes.push('No day numbers found across the top — the first column after the names is taken as day 1.');
  const mapping: ImportMapping = {
    layout: 'grid',
    labelCol,
    firstDayCol,
    dayHeaderRow: header ? header.row : null,
    valueMode: 'codes',
    endRowOffset: null,
    noteRowOffset: null,
    codeMap: {},
  };
  if (rows.length) pickRow(g, mapping, rows[0].index, types);
  return { layout: 'grid', mapping, rows, month, notes };
}

/** Choose "my row" in a grid and work out what the rows beneath it hold. */
export function pickRow(g: Grid, mapping: ImportMapping, r: number, types: ShiftType[] = []) {
  const first = mapping.firstDayCol ?? 1;
  const vals = (row: number) => (g[row] || []).slice(first, first + 31);
  const mine = vals(r);
  const filled = mine.filter(Boolean);
  const nums = filled.filter((v) => timeToken(v) != null).length;
  mapping.rowLabel = rowLabel(g, r, mapping.labelCol ?? 0);
  mapping.valueMode = filled.length && nums / filled.length >= 0.4 ? 'times' : 'codes';
  mapping.endRowOffset = null;
  mapping.noteRowOffset = null;
  let nextFree = 1;
  if (mapping.valueMode === 'times') {
    for (const off of [1, 2]) {
      const other = vals(r + off);
      let pairs = 0;
      let good = 0;
      mine.forEach((v, i) => {
        if (timeToken(v) == null) return;
        pairs++;
        if (timeToken(other[i] || '') != null) good++;
      });
      if (pairs && good / pairs >= 0.7) {
        mapping.endRowOffset = off;
        nextFree = off + 1;
        break;
      }
    }
  }
  // notes row: unlabelled, mostly letters, right below
  for (const off of [nextFree, nextFree + 1]) {
    const row = r + off;
    if (!g[row]) break;
    if (rowLabel(g, row, mapping.labelCol ?? 0)) break; // next person
    const v = vals(row).filter(Boolean);
    if (v.length && v.filter((x) => /[A-Za-zÀ-ÿ]/.test(x)).length / v.length >= 0.6) {
      mapping.noteRowOffset = off;
      break;
    }
  }
  seedCodes(g, mapping, types);
}

/** Collect every token the mapping will meet and pre-fill a best guess for each. */
export function seedCodes(g: Grid, mapping: ImportMapping, types: ShiftType[]) {
  const { main, notes } = tokensFor(g, mapping);
  for (const t of main) if (!(t in mapping.codeMap)) {
    const s = suggestCode(t, types, false);
    if (s !== IGNORE) mapping.codeMap[t] = s;
  }
  for (const t of notes) if (!(t in mapping.codeMap)) mapping.codeMap[t] = suggestCode(t, types, true);
}

export function tokensFor(g: Grid, mapping: ImportMapping): { main: string[]; notes: string[] } {
  const main = new Set<string>();
  const notes = new Set<string>();
  const addMain = (v: string) => {
    if (!v || timeToken(v) != null) return;
    for (const t of splitTokens(v)) if (timeToken(t) == null) main.add(norm(t));
  };
  if (mapping.layout === 'list') {
    const first = mapping.firstRow ?? 0;
    for (let r = first; r < g.length; r++) if (mapping.codeCol != null) addMain(cell(g, r, mapping.codeCol));
  } else {
    const r = findRow(g, mapping);
    if (r >= 0) {
      const cols = dayColumns(g, mapping);
      for (const c of cols) {
        addMain(cell(g, r, c));
        if (mapping.noteRowOffset != null) for (const t of splitTokens(cell(g, r + mapping.noteRowOffset, c))) if (timeToken(t) == null) notes.add(norm(t));
      }
    }
  }
  return { main: [...main], notes: [...notes].filter((t) => !main.has(t)) };
}

export function findRow(g: Grid, mapping: ImportMapping): number {
  if (!mapping.rowLabel) return -1;
  const want = norm(mapping.rowLabel);
  const lc = mapping.labelCol ?? 0;
  for (let r = 0; r < g.length; r++) if (norm(cell(g, r, lc)) === want) return r;
  return -1;
}

function dayColumns(g: Grid, mapping: ImportMapping): number[] {
  if (mapping.dayHeaderRow != null) {
    const h = findDayHeader(g);
    if (h) return h.cols;
  }
  const first = mapping.firstDayCol ?? 1;
  const width = Math.max(0, ...g.map((r) => r.length));
  const cols: number[] = [];
  for (let c = first; c < width && cols.length < 31; c++) cols.push(c);
  return cols;
}

// ---------------- applying a mapping ----------------

function hmStr(min: number): string {
  return min >= 1440 ? '24:00' : toHm(min);
}

function dayFrom(date: string, raw: string, primary: string, endV: string, noteV: string, mapping: ImportMapping, types: ShiftType[], unknown: Set<string>): ParsedDay | null {
  const byId = new Map(types.map((t) => [t.id, t]));
  const day: ParsedDay = { date, typeId: null, raw };
  const notes: string[] = [];
  const st = timeToken(primary);
  if (primary && st != null && (mapping.layout === 'grid' ? mapping.valueMode === 'times' : true)) {
    const et = timeToken(endV);
    const t = typeForTimes(st, et, types);
    if (t) {
      day.typeId = t.id;
      const s = hmStr(st);
      if (s !== t.start) day.start = s;
      if (et != null) {
        const e = hmStr(et);
        if (e !== t.end || day.start) day.end = e;
        if (day.start && !day.end) day.end = t.end;
      } else if (day.start) day.end = hmStr(st + 480);
    }
  } else if (primary) {
    for (const tok of splitTokens(primary)) {
      if (timeToken(tok) != null) continue;
      const k = norm(tok);
      const v = mapping.codeMap[k];
      if (v === undefined) {
        unknown.add(k);
        continue;
      }
      if (v === NOTE) notes.push(tok);
      else if (v !== IGNORE && byId.has(v) && !day.typeId) day.typeId = v;
    }
  }
  if (noteV) {
    for (const tok of splitTokens(noteV)) {
      const k = norm(tok);
      const v = mapping.codeMap[k] ?? NOTE;
      const t = byId.get(v);
      if (t && (t.kind === 'standby' || t.kind === 'work')) {
        // an on-call / work note wins over a rest code, and keeps the day's hours
        if (!day.typeId || byId.get(day.typeId)?.kind !== 'work' || t.kind === 'standby') {
          const keepS = day.start ?? (day.typeId ? byId.get(day.typeId)?.start : undefined);
          const keepE = day.end ?? (day.typeId ? byId.get(day.typeId)?.end : undefined);
          const had = day.typeId && byId.get(day.typeId)?.kind === 'work';
          day.typeId = t.id;
          day.start = had && keepS !== t.start ? keepS : undefined;
          day.end = had && keepE !== t.end ? keepE : undefined;
          if (day.start && !day.end) day.end = keepE;
          if (day.end && !day.start) day.start = keepS;
        }
        notes.push(tok);
      } else if (t && t.kind === 'off') {
        if (!day.typeId) day.typeId = t.id;
      } else if (v !== IGNORE) notes.push(tok);
    }
  }
  if (notes.length) day.note = notes.join(' / ');
  if (!day.typeId && !day.note) return null;
  return day;
}

export function applyMapping(g: Grid, mapping: ImportMapping, types: ShiftType[], ym?: { year: number; month: number }): ParseResult {
  const unknown = new Set<string>();
  const warnings: string[] = [];
  const days: ParsedDay[] = [];
  if (mapping.layout === 'list') {
    const first = mapping.firstRow ?? 0;
    for (let r = first; r < g.length; r++) {
      const date = parseDateText(cell(g, r, mapping.dateCol ?? 0), mapping.dateOrder || 'dmy');
      if (!date) continue;
      const code = mapping.codeCol != null ? cell(g, r, mapping.codeCol) : '';
      const s = mapping.startCol != null ? cell(g, r, mapping.startCol) : '';
      const e = mapping.endCol != null ? cell(g, r, mapping.endCol) : '';
      let d: ParsedDay | null;
      if (code && (!s || mapping.codeMap[norm(code)] !== undefined || timeToken(s) == null)) {
        d = dayFrom(date, code, code, '', '', mapping, types, unknown);
        if (d && d.typeId && s && timeToken(s) != null) {
          const t = types.find((x) => x.id === d!.typeId);
          if (t && t.kind !== 'off') {
            const ss = hmStr(timeToken(s)!);
            const ee = timeToken(e) != null ? hmStr(timeToken(e)!) : t.end;
            if (ss !== t.start || ee !== t.end) {
              d.start = ss;
              d.end = ee;
            }
          }
        }
      } else d = dayFrom(date, [s, e].filter(Boolean).join('–'), s, e, '', mapping, types, unknown);
      if (d) days.push(d);
    }
  } else {
    const r = findRow(g, mapping);
    if (r < 0) {
      warnings.push(`Row "${mapping.rowLabel}" isn't in this sheet.`);
      return { days, unknown: [], warnings };
    }
    if (!ym) {
      warnings.push('Choose the month this sheet is for.');
      return { days, unknown: [], warnings };
    }
    const cols = dayColumns(g, mapping);
    const n = daysInMonth(ym.year, ym.month);
    const used = cols.filter((c, i) => i < n && (cell(g, r, c) || (mapping.endRowOffset != null && cell(g, r + mapping.endRowOffset, c)))).length;
    const lastFilled = cols.reduce((m, c, i) => (cell(g, r, c) ? i + 1 : m), 0);
    if (lastFilled && lastFilled !== n) warnings.push(`This row has ${lastFilled} days but ${MONTHS[ym.month - 1]} has ${n} — check the month.`);
    void used;
    for (let i = 0; i < Math.min(n, cols.length); i++) {
      const c = cols[i];
      const date = `${ym.year}-${String(ym.month).padStart(2, '0')}-${String(i + 1).padStart(2, '0')}`;
      const p = cell(g, r, c);
      const e = mapping.endRowOffset != null ? cell(g, r + mapping.endRowOffset, c) : '';
      const nv = mapping.noteRowOffset != null ? cell(g, r + mapping.noteRowOffset, c) : '';
      const d = dayFrom(date, [p, e, nv].filter(Boolean).join(' · '), p, e, nv, mapping, types, unknown);
      if (d) days.push(d);
    }
  }
  return { days, unknown: [...unknown], warnings };
}

export function toRosterDays(parsed: ParsedDay[], src: RosterDay['src'], now = Date.now()): RosterDay[] {
  return parsed
    .filter((d) => d.typeId)
    .map((d) => {
      const out: RosterDay = { date: d.date, typeId: d.typeId!, src, updatedAt: now };
      if (d.start) out.start = d.start;
      if (d.end) out.end = d.end;
      if (d.note) out.note = d.note;
      return out;
    });
}
