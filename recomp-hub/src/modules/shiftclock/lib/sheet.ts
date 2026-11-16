// Reading spreadsheet files with SheetJS (.xlsx, .xls, .ods) and CSV/TSV text.

import * as XLSXns from 'xlsx';
import { cleanCell, decodeText, parseDelimited, trimGrid, type Sheet } from './importer.ts';

// Node (tests) sees SheetJS as a CommonJS default export; Vite sees named exports.
const XLSX: typeof XLSXns = (XLSXns as unknown as { read?: unknown }).read ? XLSXns : (XLSXns as unknown as { default: typeof XLSXns }).default;

const pad = (n: number) => String(n).padStart(2, '0');

function cellText(v: unknown): string {
  if (v instanceof Date) {
    // SheetJS gives dates as local-midnight Date objects; Excel times (no date part) come as 1899-12-30/31.
    const y = v.getFullYear();
    const hhmm = `${pad(v.getHours())}:${pad(v.getMinutes())}`;
    if (y < 1901) return hhmm;
    const d = `${y}-${pad(v.getMonth() + 1)}-${pad(v.getDate())}`;
    return hhmm === '00:00' ? d : `${d} ${hhmm}`;
  }
  if (typeof v === 'number') {
    // whole numbers stay as typed (8, 16, 24); fractions of a day are Excel times
    if (v > 0 && v < 1) {
      const m = Math.round(v * 1440);
      return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
    }
    return String(Math.round(v * 1000) / 1000);
  }
  return cleanCell(v);
}

export function readWorkbook(bytes: Uint8Array, fileName: string): Sheet[] {
  const low = fileName.toLowerCase();
  if (low.endsWith('.csv') || low.endsWith('.tsv') || low.endsWith('.txt')) {
    return [{ name: fileName.replace(/\.[^.]+$/, ''), grid: parseDelimited(decodeText(bytes)) }];
  }
  const wb = XLSX.read(bytes, { type: 'array', cellDates: true, cellNF: false, cellText: false });
  return wb.SheetNames.map((name) => {
    const ws = wb.Sheets[name];
    const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, raw: true, defval: '', blankrows: true });
    return { name, grid: trimGrid(rows.map((r) => (r as unknown[]).map(cellText))) };
  }).filter((s) => s.grid.length);
}
